import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import type { HostMessage } from '../shared/protocol.js';
import { replaceText } from './declare-variant.js';
import { noteSavedRows } from './own-edits.js';
import { ProjectDiagnostics } from './project-diagnostics.js';
import {
  changeDocument,
  FakeUri,
  fakePanel,
  fromWebview,
  reset,
  saveDocument,
  tellDirty,
  world,
} from './vscode-fake.testing.js';
import {
  CANONICAL,
  DOCUMENT,
  FRONT,
  OTHER,
  PROJECT,
  STYLESHEET,
  diagnosticsPosted,
  files,
  newProvider,
  open,
  posted,
  settled,
  workspaceState,
} from './editor-session.testing.js';

vi.mock('vscode', async () => {
  const fake = await import('./vscode-fake.testing.js');
  return fake.createFakeVscode();
});

beforeEach(() => {
  workspaceState.clear();
  open();
});

describe('starting', () => {
  it('sends the images of the title block after the document, as data URLs (item 222)', async () => {
    open(
      CANONICAL,
      '\n',
      files({
        '/w/p/styles/default.yaml': `${STYLESHEET}page-templates:\n  page:\n    title-block:\n      - image: assets/logo.png\n`,
      }),
    );
    // The start of a PNG of 4 by 2 pixels: enough for its size to be read.
    const logo = new Uint8Array(33);
    logo.set([
      137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 4, 0, 0, 0, 2,
    ]);
    world.binary.set('/w/p/assets/logo.png', logo);
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(world.posted).toContainEqual({
        type: 'images',
        images: {
          'assets/logo.png': `data:image/png;base64,${Buffer.from(logo).toString('base64')}`,
        },
      });
    });
    const types = (world.posted as HostMessage[]).map((message) => message.type);
    expect(types.indexOf('init')).toBeLessThan(types.indexOf('images'));
    expect(types.filter((type) => type === 'images')).toHaveLength(1);
  });

  it('keeps dismissed hints in the workspace state, not the files, and sends them on (ADR 0132)', async () => {
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()[0]).toMatchObject({ type: 'init' });
    });
    expect(posted()[0]).not.toHaveProperty('dismissedHints');
    fromWebview({ type: 'dismissed-hints', keys: ['bold-line-heading:text:Water damage'] });
    await settled(() => {
      expect([...workspaceState.values()]).toContainEqual(['bold-line-heading:text:Water damage']);
    });
    expect(world.edits).toEqual([]);
    open();
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()[0]).toMatchObject({
        type: 'init',
        dismissedHints: ['bold-line-heading:text:Water damage'],
      });
    });
  });

  it('keeps the folded sections of the Properties tab in the workspace state, for every document (B-481)', async () => {
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()[0]).toMatchObject({ type: 'init' });
    });
    expect(posted()[0]).not.toHaveProperty('foldedSections');
    fromWebview({ type: 'folded-sections', kinds: ['style', 'marks'] });
    await settled(() => {
      expect([...workspaceState.values()]).toContainEqual(['style', 'marks']);
    });
    expect(world.edits).toEqual([]);
    open();
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()[0]).toMatchObject({ type: 'init', foldedSections: ['style', 'marks'] });
    });
  });

  it('sends project link schemes initially and refreshes changed or removed settings without source edits', async () => {
    open(
      CANONICAL,
      '\n',
      files({
        '/w/p/keimeno.yaml': `${PROJECT}link-schemes:\n  jira: https://example.org/{id}\n`,
      }),
    );
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()[0]).toMatchObject({
        type: 'init',
        linkSchemes: { jira: 'https://example.org/{id}' },
      });
    });
    for (const [definition, schemes] of [
      [
        'link-schemes:\n  jira: https://other.example/{id}\n',
        { jira: 'https://other.example/{id}' },
      ],
      ['', {}],
    ] as const) {
      const text = PROJECT + definition;
      world.files.set('/w/p/keimeno.yaml', text);
      const document = {
        uri: new FakeUri('/w/p/keimeno.yaml'),
        fileName: '/w/p/keimeno.yaml',
        getText: () => text,
      };
      for (const listener of world.changeListeners) listener({ document, contentChanges: [{}] });
      await settled(() => {
        expect(world.posted).toContainEqual({ type: 'link-schemes', schemes });
      });
    }
    expect(world.edits).toEqual([]);
    expect(world.text).toBe(CANONICAL);
  });

  it('shows locally checked content before another document finishes loading, then enables editing with project IDs', async () => {
    const read = vscode.workspace.fs.readFile.bind(vscode.workspace.fs);
    let release = (): void => {
      throw new Error('The project load has not started.');
    };
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const spy = vi.spyOn(vscode.workspace.fs, 'readFile').mockImplementation(async (uri) => {
      const bytes = await read(uri);
      if (uri.path.endsWith('/other.k.md')) await gate;
      return bytes;
    });
    try {
      fromWebview({ type: 'ready' });
      await settled(() => {
        expect(world.posted).toContainEqual(
          expect.objectContaining({ type: 'init', projectReady: false }),
        );
      });
      expect(
        world.posted.some((message) => (message as HostMessage).type === 'project-ready'),
      ).toBe(false);
      expect(world.edits).toEqual([]);
      release();
      await settled(() => {
        expect(world.posted).toContainEqual({
          type: 'project-ready',
          usedIds: ['a1b2c3d4e5'],
          dataSets: [],
          // The headings of the other document, for the list of references (B-125).
          otherHeadings: [
            {
              path: 'documents/other.k.md',
              title: 'T',
              headings: [{ id: 'a1b2c3d4e5', kind: 'heading', level: 1, text: 'Other' }],
            },
          ],
        });
      });
    } finally {
      release();
      spy.mockRestore();
    }
  });

  it('uses the tree/diagnostics snapshot for a warm open without rereading other documents', async () => {
    reset({ ...files(), [DOCUMENT]: CANONICAL }, DOCUMENT, CANONICAL);
    const diagnostics = new ProjectDiagnostics();
    const root = new FakeUri('/w/p') as unknown as vscode.Uri;
    await diagnostics.load(root);
    const read = vi.spyOn(vscode.workspace.fs, 'readFile');
    try {
      newProvider(diagnostics).resolveCustomTextEditor(
        world.document as unknown as vscode.TextDocument,
        fakePanel() as unknown as vscode.WebviewPanel,
      );
      fromWebview({ type: 'ready' });
      await settled(() => {
        expect(world.posted).toContainEqual(
          expect.objectContaining({
            type: 'init',
            projectReady: true,
            usedIds: ['a1b2c3d4e5'],
          }),
        );
      });
      expect(read).not.toHaveBeenCalled();
    } finally {
      read.mockRestore();
      diagnostics.dispose();
    }
  });

  it('does not enable preview editing when project discovery fails', async () => {
    const spy = vi
      .spyOn(vscode.workspace.fs, 'readDirectory')
      .mockRejectedValue(new Error('Cannot scan project'));
    try {
      fromWebview({ type: 'ready' });
      await settled(() => {
        expect(world.posted).toContainEqual(
          expect.objectContaining({ type: 'refused', title: 'The project could not be loaded' }),
        );
      });
      expect(world.posted).toContainEqual(
        expect.objectContaining({ type: 'init', projectReady: false }),
      );
      expect(
        world.posted.some((message) => (message as HostMessage).type === 'project-ready'),
      ).toBe(false);
    } finally {
      spy.mockRestore();
    }
  });

  it.each([false, true])(
    'keeps editing gated with unreadable project IDs, including cached snapshots (cached=%s)',
    async (cached) => {
      reset({ ...files(), [DOCUMENT]: CANONICAL }, DOCUMENT, CANONICAL);
      const diagnostics = new ProjectDiagnostics();
      const read = vscode.workspace.fs.readFile.bind(vscode.workspace.fs);
      const spy = vi
        .spyOn(vscode.workspace.fs, 'readFile')
        .mockImplementation((uri) =>
          uri.path.endsWith('/other.k.md') ? Promise.reject(new Error('Access denied')) : read(uri),
        );
      try {
        if (cached) await diagnostics.load(new FakeUri('/w/p') as unknown as vscode.Uri);
        newProvider(diagnostics).resolveCustomTextEditor(
          world.document as unknown as vscode.TextDocument,
          fakePanel() as unknown as vscode.WebviewPanel,
        );
        fromWebview({ type: 'ready' });
        await settled(() => {
          expect(world.posted).toContainEqual(
            expect.objectContaining({
              type: 'refused',
              title: 'The project ID index is incomplete',
            }),
          );
        });
        expect(
          world.posted.some((message) => (message as HostMessage).type === 'project-ready'),
        ).toBe(false);
        expect(world.posted).toContainEqual(
          expect.objectContaining({ type: 'init', projectReady: false }),
        );
      } finally {
        spy.mockRestore();
        diagnostics.dispose();
      }
    },
  );
  it('sends a preview, then the project IDs before enabling editing', async () => {
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
    expect(posted()[0]).toEqual({
      type: 'init',
      documentText: CANONICAL,
      stylesheetText: STYLESHEET,
      defaults: {},
      usedIds: [],
      projectReady: false,
    });
    await settled(() => {
      expect(world.posted).toContainEqual({
        type: 'project-ready',
        usedIds: ['a1b2c3d4e5'],
        dataSets: [],
        // The headings of the other document, for the list of references (B-125).
        otherHeadings: [
          {
            path: 'documents/other.k.md',
            title: 'T',
            headings: [{ id: 'a1b2c3d4e5', kind: 'heading', level: 1, text: 'Other' }],
          },
        ],
      });
    });
  });

  it('shows what is wrong with the project in the Problems panel', async () => {
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
    // The other document has a heading with an ID and the document has one too: no problem files.
    expect(world.diagnostics.size).toBe(0);
    open(`${FRONT}# No ID\n`);
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
    expect(world.diagnostics.get(DOCUMENT)).toHaveLength(1);
  });

  it('refuses a file with no project, with the way out', async () => {
    open(CANONICAL, '\n', { '/w/p/documents/other.k.md': OTHER });
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
    expect(posted()[0]).toMatchObject({ type: 'refused', canFormat: false });
  });

  it('refuses a project with an error in its stylesheet, and says which', async () => {
    open(CANONICAL, '\n', files({ '/w/p/styles/default.yaml': 'keimeno-format: 1\nbad: [' }));
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
    const message = posted()[0];
    expect(message?.type).toBe('refused');
    expect(JSON.stringify(message)).toContain('styles/default.yaml');
  });

  it('says that a project or a document needs a newer Stanza, and offers no format (ADR 0209)', async () => {
    const newer = (text: string): string => text.replace('keimeno-format: 1', 'keimeno-format: 9');
    for (const [text, others, title] of [
      [
        CANONICAL,
        { '/w/p/keimeno.yaml': 'keimeno-format: 9\nlater: x\n' },
        'This project needs a newer Stanza',
      ],
      [newer(CANONICAL), {}, 'This document needs a newer Stanza'],
    ] as const) {
      open(text, '\n', files(others));
      fromWebview({ type: 'ready' });
      await settled(() => {
        expect(posted()).toHaveLength(1);
      });
      expect(posted()[0]).toMatchObject({ type: 'refused', title, canFormat: false });
      expect(JSON.stringify(posted()[0])).toContain('Update Stanza');
    }
  });

  it('takes a document with CRLF line endings, and sends it with LF', async () => {
    open(CANONICAL, '\r\n');
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
    expect(posted()[0]).toMatchObject({ type: 'init', documentText: CANONICAL });
  });
});

describe('the defaults of the project', () => {
  const WITH_DEFAULTS = `${PROJECT}defaults:\n  classification: 'Internal'\n  authors:\n    - 'A'\n  page-template: 'page'\n`;

  it('sends them with the document, for the values of the header and the cover', async () => {
    open(CANONICAL, '\n', files({ '/w/p/keimeno.yaml': WITH_DEFAULTS }));
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
    expect(posted()[0]).toMatchObject({
      type: 'init',
      defaults: { classification: 'Internal', authors: ['A'], pageTemplate: 'page' },
    });
  });

  it('sends them again when the project file changes, and not when it does not', async () => {
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
    const changeProject = (): void => {
      const document = { uri: { toString: () => 'project' }, fileName: '/w/p/keimeno.yaml' };
      for (const listener of world.changeListeners) listener({ document } as never);
    };
    changeProject();
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(posted()).toHaveLength(1);

    world.files.set('/w/p/keimeno.yaml', WITH_DEFAULTS);
    changeProject();
    await settled(() => {
      expect(posted()).toHaveLength(2);
    });
    expect(posted()[1]).toEqual({
      type: 'defaults',
      defaults: { classification: 'Internal', authors: ['A'], pageTemplate: 'page' },
    });
  });
});

describe('files that are not taken', () => {
  it('refuses a file that is not canonical and offers to format it', async () => {
    open(`${FRONT}* one\n* two\n`);
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
    expect(posted()[0]).toMatchObject({ type: 'refused', canFormat: true });
  });

  it('refuses a file with something the model cannot hold, without a way to format it', async () => {
    open(`${FRONT}Text.\n\n<div>raw</div>\n`);
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
    expect(posted()[0]).toMatchObject({ type: 'refused', canFormat: false });
  });

  it('formats on request with one edit, and then opens the file', async () => {
    open(`${FRONT}* one\n* two\n`);
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
    fromWebview({ type: 'format' });
    await settled(() => {
      expect(posted().map((message) => message.type)).toEqual(['refused', 'init']);
    });
    expect(world.edits).toHaveLength(1);
    expect(world.text).toBe(`${FRONT}- one\n- two\n`);
  });

  it('opens as text on request', async () => {
    fromWebview({ type: 'open-as-text' });
    await settled(() => {
      expect(world.commands).toEqual(['workbench.action.reopenTextEditor']);
    });
  });
});

describe('document properties', () => {
  const replies = (): Extract<HostMessage, { type: 'metadata-result' }>[] =>
    posted().filter(
      (message): message is Extract<HostMessage, { type: 'metadata-result' }> =>
        message.type === 'metadata-result',
    );
  async function started(): Promise<void> {
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(world.posted).toContainEqual(expect.objectContaining({ type: 'project-ready' }));
    });
  }
  it('applies one metadata edit after queued body typing, leaves the file unsaved, and supports host undo/redo', async () => {
    open(CANONICAL, '\r\n');
    await started();
    const body = CANONICAL.replace('Some text.', 'Unsaved typing.');
    const after = body.replace('title: "T"', 'title: "New title"');
    fromWebview({ type: 'change', text: body });
    fromWebview({ type: 'metadata-change', before: body, text: after });
    await settled(() => {
      expect(world.posted).toContainEqual({
        type: 'metadata-result',
        ok: true,
        message: '',
        text: after,
      });
    });
    expect(world.text).toBe(after);
    expect(world.document?.getText()).toBe(after.replace(/\n/g, '\r\n'));
    expect(world.files.get(DOCUMENT)).toBe(CANONICAL);
    expect(world.saved).toEqual([]);
    expect(world.edits).toHaveLength(2);
    expect(world.edits[1]).toEqual({ start: [2, 0], end: [3, 0], text: 'title: "New title"\n' });
    changeDocument(body, 1);
    await settled(() => {
      expect(world.posted).toContainEqual({ type: 'external-text', text: body, mark: false });
    });
    changeDocument(after, 2);
    await settled(() => {
      expect(world.posted).toContainEqual({ type: 'external-text', text: after, mark: false });
    });
  });

  it('refuses stale drafts, body changes and unsupported metadata without applying them', async () => {
    await started();
    const external = CANONICAL.replace('Some text.', 'External typing.');
    changeDocument(external);
    fromWebview({
      type: 'metadata-change',
      before: CANONICAL,
      text: CANONICAL.replace('title: "T"', 'title: "Draft"'),
    });
    await settled(() => {
      expect(replies().at(-1)?.message).toContain('changed');
    });
    expect(replies().at(-1)?.ok).toBe(false);
    fromWebview({
      type: 'metadata-change',
      before: external,
      text: external.replace('External typing.', 'Smuggled body edit.'),
    });
    await settled(() => {
      expect(replies().at(-1)?.message).toContain('content');
    });
    expect(replies().at(-1)?.ok).toBe(false);
    fromWebview({
      type: 'metadata-change',
      before: external,
      text: external.replace('title: "T"', 'title: [bad]'),
    });
    await settled(() => {
      expect(replies().at(-1)?.message).toContain('canonical');
    });
    expect(replies().at(-1)?.ok).toBe(false);
    expect(world.text).toBe(external);
    expect(world.edits).toEqual([]);
  });

  it('reports failed buffer application instead of accepting the draft', async () => {
    await started();
    world.failEdits = true;
    fromWebview({
      type: 'metadata-change',
      before: CANONICAL,
      text: CANONICAL.replace('title: "T"', 'title: "New"'),
    });
    await settled(() => {
      expect(replies().at(-1)?.message).toContain('not applied');
    });
    expect(replies().at(-1)).toMatchObject({ ok: false, text: CANONICAL });
    expect(world.text).toBe(CANONICAL);
    expect(world.edits).toEqual([]);
  });

  it('resynchronizes an old draft even when the current source was its own last accepted edit', async () => {
    await started();
    const text = CANONICAL.replace('title: "T"', 'title: "Accepted"');
    fromWebview({ type: 'metadata-change', before: CANONICAL, text });
    await settled(() => {
      expect(replies().at(-1)?.ok).toBe(true);
    });
    fromWebview({
      type: 'metadata-change',
      before: CANONICAL,
      text: CANONICAL.replace('title: "T"', 'title: "Stale"'),
    });
    await settled(() => {
      expect(replies().at(-1)?.ok).toBe(false);
    });
    expect(world.posted).toContainEqual({ type: 'external-text', text, mark: false });
    expect(world.edits).toHaveLength(1);
    expect(world.text).toBe(text);
  });

  it('reports a concurrent change during application and resynchronizes without overwriting it', async () => {
    await started();
    const text = CANONICAL.replace('title: "T"', 'title: "Applied"');
    const concurrent = text.replace('Some text.', 'Concurrent edit.');
    const apply = vscode.workspace.applyEdit.bind(vscode.workspace);
    const spy = vi.spyOn(vscode.workspace, 'applyEdit').mockImplementation(async (edit) => {
      const applied = await apply(edit);
      changeDocument(concurrent);
      return applied;
    });
    try {
      fromWebview({ type: 'metadata-change', before: CANONICAL, text });
      await settled(() => {
        expect(replies().at(-1)?.message).toContain('changed while applying');
      });
      expect(replies().at(-1)).toMatchObject({ ok: false, text: concurrent });
      expect(world.text).toBe(concurrent);
      // It is sent once, as a change from outside, so the page marks it (B-505).
      const texts = (world.posted as HostMessage[]).filter((each) => each.type === 'external-text');
      expect(texts).toEqual([{ type: 'external-text', text: concurrent }]);
    } finally {
      spy.mockRestore();
    }
  });

  it('sends declared fields initially and refreshes empty/removed declarations; opening their definition does not edit it', async () => {
    const declared = `${PROJECT}metadata-fields:\n  doc-no:\n    type: string\n    required: true\n    label: Document number\n`;
    open(CANONICAL, '\n', files({ '/w/p/keimeno.yaml': declared }));
    await started();
    expect(posted()[0]).toMatchObject({
      type: 'init',
      fields: [{ name: 'doc-no', type: 'string', required: true, label: 'Document number' }],
    });
    const changeProject = (text: string): void => {
      world.files.set('/w/p/keimeno.yaml', text);
      const document = {
        uri: new FakeUri('/w/p/keimeno.yaml'),
        fileName: '/w/p/keimeno.yaml',
        getText: () => text,
      };
      for (const listener of world.changeListeners) listener({ document, contentChanges: [{}] });
    };
    changeProject(`${PROJECT}metadata-fields: {}\n`);
    await settled(() => {
      expect(world.posted).toContainEqual({ type: 'metadata-fields', fields: [] });
    });
    changeProject(PROJECT);
    await settled(() => {
      expect(world.posted).toContainEqual({ type: 'metadata-fields' });
    });
    fromWebview({ type: 'open-project', setting: 'authors' });
    await settled(() => {
      expect(world.commands).toContain('stanza.projectSettings');
    });
    expect(world.commandArgs.at(-1)).toMatchObject([{ setting: 'authors' }]);
    expect(world.edits).toEqual([]);
    expect(world.files.get('/w/p/keimeno.yaml')).toBe(PROJECT);
  });
});

describe('writing to the file', () => {
  async function started(): Promise<void> {
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
  }

  it('applies only the lines that differ, and does not send its own change back', async () => {
    await started();
    const changed = CANONICAL.replace('Some text.', 'Some more text.');
    fromWebview({ type: 'change', text: changed });
    await settled(() => {
      expect(world.text).toBe(changed);
    });
    expect(world.edits).toEqual([{ start: [8, 0], end: [9, 0], text: 'Some more text.\n' }]);
    // Give the queue time to show that nothing else is sent.
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(posted()).toHaveLength(1);
  });

  it('keeps the line endings of the file', async () => {
    open(CANONICAL, '\r\n');
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
    const changed = CANONICAL.replace('Some text.', 'Some more text.');
    fromWebview({ type: 'change', text: changed });
    await settled(() => {
      expect(world.text).toBe(changed);
    });
    expect(world.document?.getText()).toBe(changed.replace(/\n/g, '\r\n'));
    expect(world.edits).toHaveLength(1);
  });

  it('takes several changes in a row in order, and sends none of them back', async () => {
    await started();
    const first = CANONICAL.replace('Some text.', 'One.');
    const second = CANONICAL.replace('Some text.', 'Two.');
    fromWebview({ type: 'change', text: first });
    fromWebview({ type: 'change', text: second });
    await settled(() => {
      expect(world.text).toBe(second);
    });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(posted()).toHaveLength(1);
  });

  it('ignores a message that is not of the protocol, and an edit that changes nothing', async () => {
    await started();
    fromWebview({ type: 'change', text: 42 });
    fromWebview('nonsense');
    fromWebview({ type: 'change', text: CANONICAL });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(world.edits).toEqual([]);
    expect(posted()).toHaveLength(1);
  });

  it('puts the content back in the editor when VS Code does not apply an edit', async () => {
    await started();
    world.failEdits = true;
    fromWebview({ type: 'change', text: CANONICAL.replace('Some text.', 'Lost.') });
    await settled(() => {
      expect(posted()).toHaveLength(2);
    });
    expect(posted()[1]).toEqual({ type: 'external-text', text: CANONICAL, mark: false });
  });
});

describe('changes from outside', () => {
  it('sends an undo and a redo with the flag that says they are not to be marked', async () => {
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
    const undone = CANONICAL.replace('Some text.', 'Undone.');
    changeDocument(undone, 1);
    await settled(() => {
      expect(posted()).toHaveLength(2);
    });
    expect(posted()[1]).toEqual({ type: 'external-text', text: undone, mark: false });
    const redone = CANONICAL.replace('Some text.', 'Redone.');
    changeDocument(redone, 2);
    await settled(() => {
      expect(posted()).toHaveLength(3);
    });
    expect(posted()[2]).toEqual({ type: 'external-text', text: redone, mark: false });
    const agent = CANONICAL.replace('Some text.', 'An agent.');
    changeDocument(agent);
    await settled(() => {
      expect(posted()).toHaveLength(4);
    });
    expect(posted()[3]).toEqual({ type: 'external-text', text: agent });
  });

  it('does not mark an undo that VS Code follows with word that the file is saved or not (B-488)', async () => {
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
    const undone = CANONICAL.replace('Some text.', 'Undone.');
    changeDocument(undone, 1);
    tellDirty();
    await settled(() => {
      expect(posted()).toContainEqual({ type: 'external-text', text: undone, mark: false });
    });
    expect(posted()).not.toContainEqual({ type: 'external-text', text: undone });
  });

  it('does not mark an edit that Stanza makes itself, here or elsewhere (B-488)', async () => {
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
    const formatted = CANONICAL.replace('Some text.', 'Formatted.');
    const document = world.document as unknown as vscode.TextDocument;
    expect(await replaceText(document, CANONICAL, formatted)).toBe(true);
    await settled(() => {
      expect(posted()).toHaveLength(2);
    });
    expect(posted()[1]).toEqual({ type: 'external-text', text: formatted, mark: false });
  });

  it('sends the new text when the document changes in another way', async () => {
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
    const text = CANONICAL.replace('Some text.', 'A checkout.');
    changeDocument(text);
    await settled(() => {
      expect(posted()).toHaveLength(2);
    });
    expect(posted()[1]).toEqual({ type: 'external-text', text });
  });

  it('refuses when the text becomes something the editor cannot take, and opens again when fixed', async () => {
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
    changeDocument(`${CANONICAL}\n<div>raw</div>\n`);
    await settled(() => {
      expect(posted()).toHaveLength(2);
    });
    expect(posted()[1]).toMatchObject({ type: 'refused' });
    changeDocument(CANONICAL);
    await settled(() => {
      expect(posted()).toHaveLength(3);
    });
    expect(posted()[2]).toMatchObject({ type: 'init', documentText: CANONICAL });
  });
});

describe('allowing a mark in a style', () => {
  const SHEET = '/w/p/styles/default.yaml';
  const ALLOWED = STYLESHEET.replace(
    '  body: { space-after: 6 }\n',
    '  body: { space-after: 6, variants: { strong: { bold: true } } }\n',
  );

  async function started(): Promise<void> {
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
  }

  it('edits the open stylesheet, sends it, and then answers', async () => {
    await started();
    fromWebview({ type: 'declare-variant', style: 'body', mark: 'strong' });
    await settled(() => {
      expect(posted()).toHaveLength(3);
    });
    expect(posted()[1]).toEqual({ type: 'stylesheet', text: ALLOWED });
    expect(posted()[2]).toEqual({ type: 'declared', ok: true, message: '' });
    expect(world.open.get(SHEET)?.text).toBe(ALLOWED);
  });

  it('adds the styles of a table of contents, and then answers (B-525)', async () => {
    await started();
    fromWebview({ type: 'add-contents-styles', depth: 2 });
    await settled(() => {
      expect(posted()).toHaveLength(3);
    });
    expect(posted()[1]).toMatchObject({ type: 'stylesheet' });
    expect(posted()[2]).toEqual({ type: 'declared', ok: true, message: '' });
    expect(world.open.get(SHEET)?.text).toContain('toc-2');
    expect(world.open.get(SHEET)?.isDirty).toBe(true);
  });

  it('does not save the stylesheet until the document is saved', async () => {
    await started();
    fromWebview({ type: 'declare-variant', style: 'body', mark: 'strong' });
    await settled(() => {
      expect(posted()).toHaveLength(3);
    });
    expect(world.open.get(SHEET)?.isDirty).toBe(true);
    expect(world.files.get(SHEET)).toBe(STYLESHEET);
    expect(world.saved).toEqual([]);

    saveDocument();
    await settled(() => {
      expect(world.saved).toEqual([SHEET]);
    });
    expect(world.files.get(SHEET)).toBe(ALLOWED);
    expect(world.open.get(SHEET)?.isDirty).toBe(false);
  });

  it('saves the stylesheet with the document once, and not with the next save', async () => {
    await started();
    fromWebview({ type: 'declare-variant', style: 'body', mark: 'strong' });
    await settled(() => {
      expect(posted()).toHaveLength(3);
    });
    saveDocument();
    await settled(() => {
      expect(world.saved).toHaveLength(1);
    });
    saveDocument();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(world.saved).toHaveLength(1);
  });

  it('answers that it is done when the variant is declared already, and sends no stylesheet', async () => {
    await started();
    fromWebview({ type: 'declare-variant', style: 'body', mark: 'strong' });
    await settled(() => {
      expect(posted()).toHaveLength(3);
    });
    fromWebview({ type: 'declare-variant', style: 'body', mark: 'strong' });
    await settled(() => {
      expect(posted()).toHaveLength(4);
    });
    expect(posted()[3]).toEqual({ type: 'declared', ok: true, message: '' });
  });

  it.each([
    ['a style that is not there', 'nope', 'strong', 'no paragraph style "nope"'],
    ['a mark that is not one', 'body', 'underline', 'could not be declared'],
    ['a name that is not a style name', 'Not A Style', 'strong', 'could not be declared'],
  ])('refuses %s, and changes nothing', async (_what, style, mark, message) => {
    await started();
    fromWebview({ type: 'declare-variant', style, mark });
    await settled(() => {
      expect(posted()).toHaveLength(2);
    });
    expect(posted()[1]).toMatchObject({ type: 'declared', ok: false });
    expect(posted()[1]).toMatchObject({ message: expect.stringContaining(message) as string });
    expect(world.open.get(SHEET)?.isDirty ?? false).toBe(false);
  });

  it('says so when VS Code does not apply the edit', async () => {
    await started();
    world.failEdits = true;
    fromWebview({ type: 'declare-variant', style: 'body', mark: 'strong' });
    await settled(() => {
      expect(posted()).toHaveLength(2);
    });
    expect(posted()[1]).toEqual({
      type: 'declared',
      ok: false,
      message: 'The edit of the stylesheet was not applied.',
    });
  });
});

describe('the diagnostics of the document', () => {
  it('sends none for a document that is in order, after the document', async () => {
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(diagnosticsPosted()).toHaveLength(1);
    });
    expect(diagnosticsPosted()[0]?.diagnostics).toEqual([]);
  });

  it('sends what the checks say about the blocks of this document, with the path', async () => {
    open(`${FRONT}# No ID\n`);
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(diagnosticsPosted()).toHaveLength(1);
    });
    expect(diagnosticsPosted()[0]?.diagnostics).toEqual([
      expect.objectContaining({ severity: 'warning', code: 'missing-id', path: 'blocks[0]' }),
    ]);
  });

  it('leaves out what the checks say about the other documents of the project', async () => {
    open(CANONICAL, '\n', files({ '/w/p/documents/other.k.md': `${FRONT}# No ID\n` }));
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(diagnosticsPosted()).toHaveLength(1);
    });
    expect(diagnosticsPosted()[0]?.diagnostics).toEqual([]);
  });

  it('sends them again when they change, and not when they do not', async () => {
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(diagnosticsPosted()).toHaveLength(1);
    });
    const changeOther = (): void => {
      const document = {
        uri: { toString: () => 'other' },
        fileName: '/w/p/documents/other.k.md',
      };
      for (const listener of world.changeListeners) listener({ document } as never);
    };
    changeOther();
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(diagnosticsPosted()).toHaveLength(1);

    changeDocument(`${FRONT}# No ID\n`);
    await settled(() => {
      expect(diagnosticsPosted()).toHaveLength(2);
    });
    expect(diagnosticsPosted()[1]?.diagnostics).toEqual([
      expect.objectContaining({ code: 'missing-id' }),
    ]);
  });
});

describe('the data of views (ADRs 0111, 0112)', () => {
  const WITH_DATA = `${PROJECT}record-types:
  risk:
    fields:
      title: { type: text }
data:
  risks: { source: 'data/risks.csv', type: risk }
`;
  const RISKS = '/w/p/data/risks.csv';
  /** The titles of the records of the set, as the host sent them last. */
  const titles = (): unknown[] | undefined => {
    const sent = (world.posted as HostMessage[]).flatMap((message) =>
      message.type === 'data-sets'
        ? [message.sets]
        : (message.type === 'init' || message.type === 'project-ready') &&
            message.dataSets !== undefined
          ? [message.dataSets]
          : [],
    );
    return sent
      .at(-1)
      ?.find((set) => set.name === 'risks')
      ?.records.map((record) => record.values['title']);
  };
  const start = async (): Promise<void> => {
    open(CANONICAL, '\n', files({ '/w/p/keimeno.yaml': WITH_DATA, [RISKS]: 'title\nFlood\n' }));
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(titles()).toEqual(['Flood']);
    });
  };

  it('sends the record types of the project, for forms, and again when they change (ADR 0113)', async () => {
    await start();
    const typeNames = (): unknown => {
      const sent = (world.posted as HostMessage[]).flatMap((message) =>
        message.type === 'record-types'
          ? [message.types]
          : message.type === 'init' && message.recordTypes !== undefined
            ? [message.recordTypes]
            : [],
      );
      return sent.at(-1)?.map((type) => type.name);
    };
    expect(typeNames()).toEqual(['risk']);
    world.files.set('/w/p/keimeno.yaml', PROJECT);
    const document = {
      uri: new FakeUri('/w/p/keimeno.yaml'),
      fileName: '/w/p/keimeno.yaml',
      getText: () => PROJECT,
    };
    for (const listener of world.changeListeners) listener({ document, contentChanges: [{}] });
    await settled(() => {
      expect(typeNames()).toEqual([]);
    });
  });

  it('reads a set again when its file changes on disk, and sends it', async () => {
    await start();
    world.files.set(RISKS, 'title\nFlood\nFire\n');
    for (const watcher of world.fileWatchers) {
      const { pattern } = watcher.pattern as { pattern?: string };
      if (pattern?.includes('csv') !== true) continue;
      for (const listener of watcher.change) listener(new FakeUri(RISKS));
    }
    await settled(() => {
      expect(titles()).toEqual(['Flood', 'Fire']);
    });
  });

  it('reads a set again when the buffer of its file changes', async () => {
    await start();
    world.files.set(RISKS, 'title\nDrought\n');
    const document = { uri: { toString: () => 'risks' }, fileName: RISKS };
    for (const listener of world.changeListeners) listener({ document } as never);
    await settled(() => {
      expect(titles()).toEqual(['Drought']);
    });
  });
});

describe('sections that get properties from the page (ADR 0177)', () => {
  const NOTE = `${FRONT}<!-- keimeno: #k7m2q9x4zb -->
# Note

<!-- keimeno: #rr00000000 -->
## Requirements

<!-- keimeno: #ff00000001 -->
### Single sign-on

- owner: Ann
`;
  const sets = (): string[] => {
    const sent = (world.posted as HostMessage[]).flatMap((message) =>
      message.type === 'data-sets' ? [message.sets] : [],
    );
    return (sent.at(-1) ?? []).map((set) => `${set.name}: ${String(set.records.length)}`);
  };
  const started = async (extra: Record<string, string> = {}): Promise<void> => {
    open(NOTE, '\n', files(extra));
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect((world.posted as HostMessage[]).some((m) => m.type === 'project-ready')).toBe(true);
    });
  };

  it('writes the type and the document, and sends the page the records', async () => {
    await started();
    fromWebview({
      type: 'make-section-data',
      under: 'rr00000000',
      name: 'requirements',
      label: 'Requirements',
      fields: [{ name: 'owner', label: 'Owner', type: { kind: 'text' }, required: false }],
    });
    await settled(() => {
      expect(sets()).toEqual(['requirements: 1']);
    });
    expect(world.warnings).toEqual([]);
    expect(world.document?.getText()).toContain('#rr00000000 records="requirements" -->');
    expect(diagnosticsPosted().at(-1)?.diagnostics ?? []).toEqual([]);
    // Ctrl+Z takes back the file of the type too (B-489).
    expect(world.files.has('/w/p/types/requirements.yaml')).toBe(true);
    changeDocument(NOTE, 1);
    await settled(() => {
      expect(world.files.has('/w/p/types/requirements.yaml')).toBe(false);
    });
  });

  it('puts them in a set of their own beside a data file of the type', async () => {
    await started({
      '/w/p/keimeno.yaml': `${PROJECT}record-types:
  need:
    fields:
      title: { type: text, required: true }
      owner: { type: text }
data:
  need: { source: 'data/needs.csv', type: need }
`,
      '/w/p/data/needs.csv': 'title,owner\nFirst,Ann\n',
    });
    fromWebview({ type: 'use-section-type', under: 'rr00000000', recordType: 'need' });
    await settled(() => {
      expect(sets()).toEqual(['need: 1', 'need-sections: 1']);
    });
    expect(world.document?.getText()).toContain('records="need" set="need-sections"');
  });
});

describe('undo of a new property of the sections (ADR 0204)', () => {
  const TYPE = '/w/p/types/need.yaml';
  const NEED = 'fields:\n  title: { type: text, required: true }\n  owner: { type: text }\n';
  const note = (lines: string): string =>
    `${FRONT.replace('keimeno-format: 1', 'keimeno-format: 3')}<!-- keimeno: #rr00000000 records="need" -->\n## Needs\n\n<!-- keimeno: #ff00000001 -->\n### First\n\n<!-- keimeno: #ff00000002 -->\n- owner: Ann\n${lines}`;
  const add = {
    type: 'add-record-field',
    recordType: 'need',
    name: 'reviewer',
    label: 'Reviewed by',
    guess: 'text',
    at: 2,
  };
  const has = (): boolean => world.files.get(TYPE)?.includes('reviewer') === true;
  /** What the queue has to do is done once a later message is answered. */
  const idle = async (): Promise<void> => {
    const sent = posted().filter((message) => message.type === 'init').length;
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted().filter((message) => message.type === 'init')).toHaveLength(sent + 1);
    });
  };
  const made = async (extra: Record<string, string> = {}): Promise<void> => {
    open(note(''), '\n', files({ [TYPE]: NEED, ...extra }));
    await idle();
    fromWebview(add);
    fromWebview({ type: 'change', text: note('- reviewer:\n') });
    await settled(() => {
      expect(world.text).toBe(note('- reviewer:\n'));
    });
    expect(has()).toBe(true);
  };

  it('takes the property out of the type with its line, and puts it back on a redo', async () => {
    await made();
    expect(world.files.get(TYPE)).toContain('Reviewed by');
    fromWebview({ type: 'change', text: note('- reviewer: Ben\n') });
    await idle();
    // The first undo takes the value, the next the line.
    changeDocument(note('- reviewer:\n'), 1);
    await idle();
    expect(has()).toBe(true);
    changeDocument(note(''), 1);
    await idle();
    expect(world.files.get(TYPE)).toBe(NEED);
    changeDocument(note('- reviewer:\n'), 2);
    await idle();
    expect(has()).toBe(true);
    expect(world.warnings).toEqual([]);
  });

  it('keeps the property when its line was deleted by hand, or another document has a value', async () => {
    await made();
    changeDocument(note(''));
    changeDocument(`${note('')}\nMore.\n`);
    changeDocument(note(''), 1);
    await idle();
    expect(has()).toBe(true);
    changeDocument(note('- reviewer:\n'), 1);
    world.files.set(
      '/w/p/documents/other.k.md',
      note('- reviewer: Ben\n').replace(/#(rr|ff)0/g, '#$11'),
    );
    changeDocument(note(''), 1);
    await idle();
    expect(has()).toBe(true);
  });

  it('gives the page the types as they are when the file cannot be written', async () => {
    open(note(''), '\n', files({ [TYPE]: NEED }));
    await idle();
    const before = posted().filter((message) => message.type === 'record-types').length;
    fromWebview({ ...add, name: 'owner' });
    await settled(() => {
      expect(posted().filter((message) => message.type === 'record-types')).toHaveLength(
        before + 1,
      );
    });
    expect(world.warnings.at(-1)).toContain('the property was not set up');
  });
});

describe('undo of a table that became data (B-489)', () => {
  const TABLE = `${FRONT}<!-- keimeno: #tb00000001 -->\n| Name | Flow |\n| --- | --- |\n| P1 | 4 |\n`;
  const TYPE = '/w/p/types/pump.yaml';
  const make = {
    type: 'make-table-data',
    table: 'tb00000001',
    name: 'pump',
    label: 'Pump',
    fields: [
      { name: 'name', label: 'Name', type: { kind: 'text' }, required: true },
      { name: 'flow', label: 'Flow', type: { kind: 'number' }, required: false },
    ],
    key: 'name',
  };
  /** Makes the table data, and gives the text it then has. */
  const made = async (extra: Record<string, string> = {}): Promise<string> => {
    open(TABLE, '\n', files(extra));
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
    fromWebview(make);
    await settled(() => {
      expect(world.infos).toHaveLength(1);
    });
    expect(world.files.has(TYPE)).toBe(true);
    expect(world.text).toContain('type="pump"');
    return world.text;
  };

  it('sends the page the new text once, also when VS Code says that it is not saved (B-505)', async () => {
    const typed = await made();
    tellDirty();
    // The queue is empty once a later message is answered.
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted().at(-1)).toMatchObject({ type: 'init' });
    });
    const texts = posted().filter((message) => message.type === 'external-text');
    expect(texts).toEqual([expect.objectContaining({ text: typed })]);
  });

  it('takes back the file of its type with Ctrl+Z, and writes it again on a redo', async () => {
    const typed = await made();
    const type = world.files.get(TYPE);
    changeDocument(TABLE, 1);
    await settled(() => {
      expect(world.files.has(TYPE)).toBe(false);
    });
    changeDocument(typed, 2);
    await settled(() => {
      expect(world.files.get(TYPE)).toBe(type);
    });
    expect(world.warnings).toEqual([]);
  });

  it('writes the file again when an undo gives back a later text that names the type (B-545)', async () => {
    const typed = await made();
    const type = world.files.get(TYPE);
    changeDocument(TABLE, 1);
    await settled(() => {
      expect(world.files.has(TYPE)).toBe(false);
    });
    changeDocument(`${typed}\nMore.\n`, 1);
    await settled(() => {
      expect(world.files.get(TYPE)).toBe(type);
    });
    expect(world.warnings).toEqual([]);
  });

  it('keeps the file for an edit after it, and when another document uses the type', async () => {
    const typed = await made();
    changeDocument(`${typed}\nMore.\n`);
    changeDocument(typed, 1);
    world.files.set(
      '/w/p/documents/other.k.md',
      `${FRONT}<!-- keimeno: #tb00000002 type="pump" -->\n| Name | Flow |\n| --- | --- |\n| P2 | 5 |\n`,
    );
    changeDocument(TABLE, 1);
    await settled(() => {
      expect(posted().at(-1)).toMatchObject({ type: 'external-text', text: TABLE });
    });
    // The queue is empty once a later message is answered.
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted().at(-1)).toMatchObject({ type: 'init' });
    });
    expect(world.files.has(TYPE)).toBe(true);
  });

  it('says why when the file changed since', async () => {
    await made();
    const document = await vscode.workspace.openTextDocument(vscode.Uri.file(TYPE));
    (document as unknown as { text: string }).text = 'label: Mine\n';
    changeDocument(TABLE, 1);
    await settled(() => {
      expect(world.warnings.at(-1)).toContain('types/pump.yaml changed since');
    });
    expect(world.files.has(TYPE)).toBe(true);
  });
});

describe('typing and a text from the host at the same time', () => {
  const started = async (): Promise<void> => {
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted().at(-1)).toMatchObject({ type: 'init' });
    });
  };
  const texts = (): HostMessage[] => posted().filter(({ type }) => type === 'external-text');

  it('sends nothing for the save of a document that was just opened (B-508)', async () => {
    await started();
    tellDirty();
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted().filter(({ type }) => type === 'init').length).toBeGreaterThan(1);
    });
    expect(texts()).toEqual([]);
  });

  it('undoes after the edit that was sent before it (B-509)', async () => {
    await started();
    const typed = CANONICAL.replace('Some text.', 'Some text. Typed');
    fromWebview({ type: 'change', text: typed });
    fromWebview({ type: 'history', step: 'undo' });
    await settled(() => {
      expect(world.commands).toContain('undo');
    });
    expect(world.text).toBe(typed);
  });

  it('leaves the cursor for the rows of views that a save writes, and marks nothing (B-513)', async () => {
    await started();
    const rows = `${CANONICAL}\nRows.\n`;
    noteSavedRows(new FakeUri(DOCUMENT) as unknown as vscode.Uri, rows);
    changeDocument(rows);
    await settled(() => {
      expect(texts()).toEqual([{ type: 'external-text', text: rows, mark: false, cursor: 'stay' }]);
    });
    const outside = `${rows}\nMore.\n`;
    changeDocument(outside);
    await settled(() => {
      expect(texts().at(-1)).toEqual({ type: 'external-text', text: outside });
    });
  });
});

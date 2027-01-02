import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import type { StylesHostMessage } from '../shared/styles-protocol.js';
import {
  StylesEditorProvider,
  projectProperties,
  requestDocumentLayout,
  requestOrigin,
  requestStyleSelection,
  useCounts,
  useViews,
  type OpenDocument,
} from './styles-provider.js';
import type { StyleUse } from '@stanza/project';
import type { ProjectSettings, StyleName } from '@stanza/core';
import { parseStylesheet } from '@stanza/format';
import {
  changeDocument,
  fakePanel,
  fromWebview,
  reset,
  saveDocument,
  world,
} from './vscode-fake.testing.js';

vi.mock('vscode', async () => {
  const fake = await import('./vscode-fake.testing.js');
  return fake.createFakeVscode();
});

const PROJECT = `keimeno-format: 1
title: 'Project'
stylesheet: 'styles/default.yaml'
`;
const STYLESHEET = 'keimeno-format: 1\nparagraph-styles:\n  body: {}\n';
const SHEET = '/w/p/styles/default.yaml';
const log = { appendLine: () => undefined } as unknown as vscode.OutputChannel;

function open(
  path: string,
  text: string,
  files: Record<string, string>,
  openDocument?: OpenDocument,
): ReturnType<typeof fakePanel> {
  reset(files, path, text);
  const panel = fakePanel();
  new StylesEditorProvider(
    { extensionUri: { path: '/ext' } } as unknown as vscode.ExtensionContext,
    log,
    openDocument,
  ).resolveCustomTextEditor(
    world.document as unknown as vscode.TextDocument,
    panel as unknown as vscode.WebviewPanel,
  );
  return panel;
}

/** What the host sent, apart from the samples, the count of changes and the uses, which have tests of their own. */
const posted = (): StylesHostMessage[] =>
  (world.posted as StylesHostMessage[]).filter(
    (message) => !['samples', 'changes', 'usage', 'properties', 'layouts'].includes(message.type),
  );
const sentOf = <T extends StylesHostMessage['type']>(type: T) =>
  (world.posted as StylesHostMessage[]).filter(
    (message): message is Extract<StylesHostMessage, { type: T }> => message.type === type,
  );
const settled = async (check: () => void): Promise<void> => {
  await vi.waitFor(check);
};
const project = (extra: Record<string, string> = {}): Record<string, string> => ({
  '/w/p/keimeno.yaml': PROJECT,
  [SHEET]: STYLESHEET,
  ...extra,
});

let panel: ReturnType<typeof fakePanel>;

beforeEach(() => {
  panel = open(SHEET, STYLESHEET, project());
});

describe('the page of the style editor', () => {
  it('has a policy with a nonce, and the script of the style editor', () => {
    expect(panel.webview.html).toContain("script-src 'nonce-");
    expect(panel.webview.html).toContain('/ext/dist/styles.js');
    expect(panel.webview.options).toMatchObject({ enableScripts: true });
  });
});

describe('starting', () => {
  it('sends the text of the stylesheet when the webview is ready', async () => {
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
    expect(posted()[0]).toEqual({ type: 'init', text: STYLESHEET });
  });

  it('refuses a file that is not the stylesheet of its project, and says which is', async () => {
    panel = open('/w/p/styles/other.yaml', 'keimeno-format: 1\n', {
      ...project(),
      '/w/p/styles/other.yaml': 'keimeno-format: 1\n',
    });
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
    expect(posted()[0]).toEqual({
      type: 'refused',
      title: 'This file is not the stylesheet of its project',
      reasons: [{ message: 'The stylesheet of the project is styles/default.yaml.' }],
    });
  });

  it('refuses the project file itself', async () => {
    open('/w/p/keimeno.yaml', PROJECT, project());
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
    expect(posted()[0]).toMatchObject({ type: 'refused' });
  });

  it('refuses a file with no project', async () => {
    open(SHEET, STYLESHEET, { [SHEET]: STYLESHEET });
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
    expect(posted()[0]).toMatchObject({
      type: 'refused',
      title: 'This file is not in a Stanza project',
    });
  });

  it('refuses a project with an error in its project file, and says which', async () => {
    open(SHEET, STYLESHEET, project({ '/w/p/keimeno.yaml': 'keimeno-format: 1\n' }));
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
    expect(posted()[0]).toMatchObject({ type: 'refused', title: 'The project has errors' });
    expect(JSON.stringify(posted()[0])).toContain('keimeno.yaml');
  });

  it('does not open a stylesheet or a project of a newer Stanza, and says to update (ADR 0209)', async () => {
    const newer = (text: string): string => text.replace('keimeno-format: 1', 'keimeno-format: 9');
    for (const [sheet, config, title] of [
      [newer(STYLESHEET), PROJECT, 'This stylesheet needs a newer Stanza'],
      [STYLESHEET, newer(PROJECT), 'This project needs a newer Stanza'],
    ] as const) {
      open(SHEET, sheet, project({ [SHEET]: sheet, '/w/p/keimeno.yaml': config }));
      fromWebview({ type: 'ready' });
      await settled(() => {
        expect(posted()).toHaveLength(1);
      });
      expect(posted()[0]).toMatchObject({ type: 'refused', title });
      expect(JSON.stringify(posted()[0])).toContain('Update Stanza');
    }
  });
});

describe('changes from the page', () => {
  const SIZE = ['paragraph-styles', 'body', 'size'];
  const READY = { type: 'ready' };

  async function ready(): Promise<void> {
    fromWebview(READY);
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
  }

  it('sets a property in the open stylesheet, as an edit of the lines that differ', async () => {
    await ready();
    fromWebview({ type: 'set', path: SIZE, value: 12 });
    await settled(() => {
      expect(world.text).toBe('keimeno-format: 1\nparagraph-styles:\n  body:\n    size: 12\n');
    });
    expect(world.edits).toHaveLength(1);
    // The page is told of the new text by the change of the document, as for any change.
    await settled(() => {
      expect(posted()[1]).toMatchObject({ type: 'text' });
    });
  });

  it('adds a new color and uses it in one edit, and refuses a name that is taken (ADR 0205)', async () => {
    await ready();
    const message = {
      type: 'set',
      path: ['paragraph-styles', 'body', 'color'],
      value: 'sand',
      color: { name: 'sand', hex: '#F4E9D8' },
    };
    fromWebview(message);
    await settled(() => {
      expect(world.text).toContain('    color: sand\n');
    });
    expect(world.text).toMatch(/tokens:\n {2}colors:\n {4}sand: ['"]#F4E9D8['"]\n/);
    expect(world.edits).toHaveLength(1);
    fromWebview({ ...message, color: { name: 'sand', hex: '#000000' } });
    await settled(() => {
      expect(posted().at(-1)).toMatchObject({
        type: 'edit-refused',
        message: 'There is a color sand in the theme already.',
      });
    });
    expect(world.edits).toHaveLength(1);
  });

  it('writes a block, such as a cover that the panel wrote, in place of the lines it had (ADR 0091)', async () => {
    const before =
      'keimeno-format: 1\nparagraph-styles:\n  body: {}\npage-templates:\n  page:\n    size: A4\n';
    open(SHEET, before, project());
    await ready();
    fromWebview({
      type: 'set-block',
      path: ['page-templates', 'page', 'cover'],
      source: "- text: 'Hello'",
    });
    await settled(() => {
      expect(world.text).toBe(`${before}    cover:\n      - text: 'Hello'\n`);
    });
    fromWebview({ type: 'set-block', path: ['page-templates', 'page', 'cover'], source: null });
    await settled(() => {
      expect(world.text).toBe(before);
    });
  });

  it('makes a cover preset the cover of a template, with the styles it uses (ADR 0100)', async () => {
    const before = [
      'keimeno-format: 1',
      'paragraph-styles:',
      ...['body', 'heading-1', 'heading-2', 'heading-3', 'heading-4', 'heading-5', 'heading-6']
        .concat(['code', 'list-bulleted', 'list-numbered'])
        .map((name) => `  ${name}: {}`),
      'table-styles:',
      '  table: {}',
      'page-templates:',
      '  page:',
      '    size: A4',
      '',
    ].join('\n');
    open(SHEET, before, project());
    await ready();
    fromWebview({ type: 'apply-preset', template: 'page', preset: 'lower-third' });
    await settled(() => {
      expect(world.text).toContain('    cover:\n      rows:\n');
    });
    expect(world.text).toContain('  cover-title:\n');
    expect(world.text).toContain("    cover-accent: '#1F4E79'");
  });

  it('sends the images of the project after the stylesheet, as data URLs (ADR 0091)', async () => {
    const logo = new Uint8Array(33);
    logo.set([
      137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 4, 0, 0, 0, 2,
    ]);
    open(SHEET, 'keimeno-format: 1\nparagraph-styles:\n  body: {}\n', {
      ...project(),
      '/w/p/assets/logo.png': '',
    });
    world.binary.set('/w/p/assets/logo.png', logo);
    fromWebview(READY);
    await settled(() => {
      expect(posted()).toHaveLength(2);
    });
    expect(posted()[1]).toEqual({
      type: 'images',
      images: {
        'assets/logo.png': `data:image/png;base64,${Buffer.from(logo).toString('base64')}`,
      },
    });
  });

  it('removes a property, and writes a style that has nothing left as {}', async () => {
    open(SHEET, 'keimeno-format: 1\nparagraph-styles:\n  body:\n    size: 12\n', project());
    await ready();
    fromWebview({ type: 'unset', path: SIZE });
    await settled(() => {
      expect(world.text).toBe('keimeno-format: 1\nparagraph-styles:\n  body: {}\n');
    });
  });

  it('tells the page why a change was refused, and changes nothing', async () => {
    await ready();
    fromWebview({ type: 'set', path: SIZE, value: -1 });
    await settled(() => {
      expect(posted()).toHaveLength(2);
    });
    expect(posted()[1]).toMatchObject({
      type: 'edit-refused',
      message: expect.stringContaining('must be greater than zero') as string,
    });
    expect(world.edits).toEqual([]);
  });

  it('does not change a file that has not been shown to be the stylesheet of its project', async () => {
    fromWebview({ type: 'set', path: SIZE, value: 12 });
    open('/w/p/styles/other.yaml', 'keimeno-format: 1\n', {
      ...project(),
      '/w/p/styles/other.yaml': 'keimeno-format: 1\n',
    });
    fromWebview(READY);
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
    fromWebview({ type: 'set', path: SIZE, value: 12 });
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(world.edits).toEqual([]);
    expect(posted()).toHaveLength(1);
  });
});

describe('properties of the project (ADR 0206)', () => {
  const property = { name: 'client', label: 'Our client' };
  const PATH = ['paragraph-styles', 'body', 'label'];
  const yaml = (): string => world.files.get('/w/p/keimeno.yaml') ?? '';
  const set = { type: 'set', path: PATH, value: 'For [](keimeno:field:client)', property };

  const SHEET_TEXT = `keimeno-format: 1
paragraph-styles:
${['body', 'heading-1', 'heading-2', 'heading-3', 'heading-4', 'heading-5', 'heading-6', 'code', 'list-bulleted', 'list-numbered'].map((name) => `  ${name}: { size: 11 }\n`).join('')}table-styles:
  table: {}
`;

  async function ready(): Promise<void> {
    panel = open(SHEET, SHEET_TEXT, project({ [SHEET]: SHEET_TEXT }));
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(sentOf('properties')).toHaveLength(1);
    });
  }

  it('sends the properties that the project declares, with those of its document types', () => {
    const types = [{ name: 'note', fields: [{ name: 'owner', label: 'Owner' }] }];
    const settings = {
      fields: new Map([['cost-center', {}]]),
      recordTypes: types,
      documentTypes: [{ name: 'note', record: 'note' }],
    } as unknown as ProjectSettings;
    expect(projectProperties(settings)).toEqual({
      listed: true,
      fields: [
        { name: 'cost-center', label: 'Cost center' },
        { name: 'owner', label: 'Owner' },
      ],
    });
    expect(projectProperties(undefined)).toEqual({ listed: false, fields: [] });
  });

  it('declares a property with the change that shows it, and follows Undo and Redo', async () => {
    await ready();
    expect(sentOf('properties')[0]?.properties).toEqual({ listed: false, fields: [] });
    fromWebview(set);
    await settled(() => {
      expect(world.text).toContain('keimeno:field:client');
    });
    const changed = world.text;
    expect(yaml()).toContain("  client: { type: string, label: 'Our client' }");
    expect(sentOf('properties').at(-1)?.properties).toEqual({ listed: true, fields: [property] });
    changeDocument(SHEET_TEXT, 1);
    await settled(() => {
      expect(yaml()).toBe(PROJECT);
    });
    changeDocument(changed, 2);
    await settled(() => {
      expect(yaml()).toContain('client:');
    });
  });

  it('changes neither file when the property cannot be declared', async () => {
    await ready();
    fromWebview({ ...set, property: { name: 'title', label: 'Title' } });
    await settled(() => {
      expect(sentOf('edit-refused')).toHaveLength(1);
    });
    expect(world.text).toBe(SHEET_TEXT);
    expect(yaml()).toBe(PROJECT);
  });

  it('declares a property that the stylesheet shows already', async () => {
    await ready();
    fromWebview({ type: 'declare-property', property });
    await settled(() => {
      expect(yaml()).toContain('client:');
    });
    expect(world.text).toBe(SHEET_TEXT);
  });
});

describe('while it is open', () => {
  it('sends the text again when the stylesheet changes, with LF', async () => {
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
    changeDocument('keimeno-format: 1\nparagraph-styles:\n  body:\n    size: 11\n');
    await settled(() => {
      expect(posted()).toHaveLength(2);
    });
    expect(posted()[1]).toEqual({
      type: 'text',
      text: 'keimeno-format: 1\nparagraph-styles:\n  body:\n    size: 11\n',
    });
  });

  it('opens the file as text when asked', async () => {
    fromWebview({ type: 'open-as-text' });
    await settled(() => {
      expect(world.commands).toEqual(['workbench.action.reopenTextEditor']);
    });
  });

  it('ignores a message that is not one of the protocol', async () => {
    fromWebview({ type: 'format' });
    fromWebview('ready');
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(posted()).toEqual([]);
    expect(world.commands).toEqual([]);
  });
});

describe('adding and deleting styles', () => {
  const READY = { type: 'ready' };
  const FULL = `keimeno-format: 1
paragraph-styles:
  body: {}
  heading-1: { based-on: body }
  heading-2: { based-on: body }
  heading-3: { based-on: body }
  heading-4: { based-on: body }
  heading-5: { based-on: body }
  heading-6: { based-on: body }
  code: { based-on: body }
  list-bulleted: { based-on: body }
  list-numbered: { based-on: body }
  note: { based-on: body }
  loose: { based-on: body }
  warning-note: { based-on: note }
character-styles:
  status: { bold: true }
table-styles:
  table: {}
`;
  const DOCUMENT =
    '---\nkeimeno-format: 1\ntitle: "Doc"\n---\n\n<!-- keimeno: #efwkbkgsbr .loose -->\nText.\n';

  async function ready(extra: Record<string, string> = {}): Promise<void> {
    open(SHEET, FULL, project({ [SHEET]: FULL, ...extra }));
    fromWebview(READY);
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
  }
  const refusal = async (): Promise<string> => {
    await settled(() => {
      expect(posted()).toHaveLength(2);
    });
    const message = posted()[1];
    if (message?.type !== 'edit-refused') throw new Error('Not refused.');
    return message.message;
  };

  it('adds an empty style that is based on another', async () => {
    await ready();
    fromWebview({ type: 'add-style', kind: 'paragraph-style', name: 'tip', basedOn: 'note' });
    await settled(() => {
      expect(world.text).toContain('  tip: { based-on: note }\n');
    });
  });

  it('adds a style that is based on none', async () => {
    await ready();
    fromWebview({ type: 'add-style', kind: 'character-style', name: 'marker' });
    await settled(() => {
      expect(world.text).toContain('  marker: {}\n');
    });
  });

  it('refuses a name that is not kebab-case, one that is taken, and a base that is not there', async () => {
    await ready();
    fromWebview({ type: 'add-style', kind: 'paragraph-style', name: 'Not Kebab' });
    expect(await refusal()).toContain('small letters, digits and hyphens');
    fromWebview({ type: 'add-style', kind: 'paragraph-style', name: 'note' });
    await settled(() => {
      expect(posted()).toHaveLength(3);
    });
    expect(JSON.stringify(posted()[2])).toContain('There is a paragraph style \\"note\\" already.');
    fromWebview({ type: 'add-style', kind: 'table-style', name: 'grid', basedOn: 'nothing' });
    await settled(() => {
      expect(posted()).toHaveLength(4);
    });
    expect(JSON.stringify(posted()[3])).toContain('There is no table style \\"nothing\\"');
    expect(world.edits).toEqual([]);
  });

  it('deletes a style that nothing uses, after the person says yes', async () => {
    await ready();
    world.warningChoice = 'Delete';
    fromWebview({ type: 'delete-style', kind: 'character-style', name: 'status' });
    await settled(() => {
      expect(world.text).not.toContain('status');
    });
    expect(world.warnings[0]).toContain('Delete the character style "status"');
  });

  it('leaves the style when the person does not say yes', async () => {
    await ready();
    fromWebview({ type: 'delete-style', kind: 'character-style', name: 'status' });
    await settled(() => {
      expect(world.warnings).toHaveLength(1);
    });
    expect(world.edits).toEqual([]);
  });

  it('refuses to delete a style that a document uses, and says where', async () => {
    await ready({ '/w/p/documents/a.k.md': DOCUMENT });
    fromWebview({ type: 'delete-style', kind: 'paragraph-style', name: 'loose' });
    expect(await refusal()).toContain('The documents use it: documents/a.k.md (1 block).');
    expect(world.warnings).toEqual([]);
    expect(world.edits).toEqual([]);
  });

  it('refuses to delete a style that another style is based on', async () => {
    await ready();
    fromWebview({ type: 'delete-style', kind: 'paragraph-style', name: 'note' });
    expect(await refusal()).toContain('The paragraph style "warning-note" is based on it.');
  });

  it('refuses to delete a style that every stylesheet needs', async () => {
    await ready();
    fromWebview({ type: 'delete-style', kind: 'table-style', name: 'table' });
    expect(await refusal()).toContain('every stylesheet needs');
  });

  it('refuses when the project has errors, since the documents cannot be known', async () => {
    await ready({ '/w/p/keimeno.yaml': `${PROJECT}defaults:\n  page-template: nowhere\n` });
    fromWebview({ type: 'delete-style', kind: 'paragraph-style', name: 'loose' });
    expect(await refusal()).toContain('cannot be known');
  });
});

describe('selecting a style on request', () => {
  const uri = (): vscode.Uri => world.document?.uri as unknown as vscode.Uri;
  const selection = { kind: 'table-style', name: 'table' } as const;

  it('selects the style after the start when it was asked for before', async () => {
    requestStyleSelection(uri(), selection);
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()).toHaveLength(2);
    });
    expect(posted()[0]).toMatchObject({ type: 'init' });
    expect(posted()[1]).toEqual({ type: 'select-style', kind: 'table-style', name: 'table' });
  });

  it('selects the style at once when the editor is open, and only once', async () => {
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
    requestStyleSelection(uri(), selection);
    await settled(() => {
      expect(posted()).toHaveLength(2);
    });
    expect(posted()[1]).toMatchObject({ type: 'select-style', name: 'table' });
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()).toHaveLength(3);
    });
    expect(posted()[2]).toMatchObject({ type: 'init' });
  });

  it('opens the layout of a document that asked for it (ADR 0207)', async () => {
    requestDocumentLayout(uri(), { name: 'page', document: 'one.k.md', open: true });
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()[1]).toEqual({
        type: 'document-layout',
        name: 'page',
        document: 'one.k.md',
        open: true,
      });
    });
  });

  it('selects the cell of a mark in the marks grid when a mark is given (ADR 0107)', async () => {
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
    requestStyleSelection(uri(), { kind: 'paragraph-style', name: 'heading-1', mark: 'strong' });
    await settled(() => {
      expect(posted()).toHaveLength(2);
    });
    expect(posted()[1]).toEqual({
      type: 'select-style',
      kind: 'paragraph-style',
      name: 'heading-1',
      mark: 'strong',
    });
  });

  it('does not select anything in an editor that was refused', async () => {
    panel = open('/w/p/styles/other.yaml', 'keimeno-format: 1\n', {
      ...project(),
      '/w/p/styles/other.yaml': 'keimeno-format: 1\n',
    });
    requestStyleSelection(uri(), selection);
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
    expect(posted()[0]).toMatchObject({ type: 'refused' });
  });
});

describe('the Styles view (ADR 0107)', () => {
  const READY = { type: 'ready' };
  const RESERVED = [
    'body',
    'heading-1',
    'heading-2',
    'heading-3',
    'heading-4',
    'heading-5',
    'heading-6',
    'code',
    'list-bulleted',
    'list-numbered',
  ]
    .map((style) => `  ${style}: {}\n`)
    .join('');
  const FULL = `keimeno-format: 1\nparagraph-styles:\n${RESERVED}table-styles:\n  table: {}\n`;
  const DOCUMENT =
    '---\nkeimeno-format: 1\ntitle: "Doc"\n---\n\n# Harbour pump station\n\nThe new intake.\n';

  async function ready(extra: Record<string, string> = {}): Promise<void> {
    open(SHEET, FULL, project({ [SHEET]: FULL, ...extra }));
    fromWebview(READY);
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
  }

  it('sends the text of the samples from the documents of the project', async () => {
    await ready({ '/w/p/documents/a.k.md': DOCUMENT });
    await settled(() => {
      expect(sentOf('samples')).toHaveLength(1);
    });
    expect(sentOf('samples')[0]?.paragraphStyles).toEqual({
      'heading-1': 'Harbour pump station',
      body: 'The new intake.',
    });
  });

  it('sends how often each style is used in the project', async () => {
    await ready({ '/w/p/documents/a.k.md': DOCUMENT });
    await settled(() => {
      expect(sentOf('usage')).toHaveLength(1);
    });
    const usage = sentOf('usage')[0]?.usage;
    expect(usage?.['paragraph-style']['heading-1']).toEqual({
      blocks: 1,
      documents: 1,
      inherited: 0,
    });
    expect(usage?.['paragraph-style']['list-bulleted']).toEqual({
      blocks: 0,
      documents: 0,
      inherited: 0,
    });
  });

  it('sends the levels the project sets for checks, for the checks of how it looks (B-383)', async () => {
    open(
      SHEET,
      FULL,
      project({
        [SHEET]: FULL,
        '/w/p/keimeno.yaml': `${PROJECT}checks:\n  heading-like-body: 'off'\n`,
        '/w/p/documents/a.k.md': DOCUMENT,
      }),
    );
    fromWebview(READY);
    await settled(() => {
      expect(sentOf('check-levels')).toEqual([
        { type: 'check-levels', levels: { 'heading-like-body': 'off' } },
      ]);
    });
    // A level changed in keimeno.yaml reaches the open Style editor once that file is saved.
    world.files.set('/w/p/keimeno.yaml', `${PROJECT}checks:\n  heading-like-body: error\n`);
    saveDocument('/w/p/keimeno.yaml');
    await settled(() => {
      expect(sentOf('check-levels').at(-1)).toEqual({
        type: 'check-levels',
        levels: { 'heading-like-body': 'error' },
      });
    });
  });

  it('counts a block once, and a use through a base only where the style is not used itself', () => {
    const use = (kind: StyleUse['kind'], file: string, path: string): StyleUse => ({
      kind,
      file,
      path,
    });
    const counts = useCounts(
      new Map([
        [
          'body' as StyleName,
          [
            use('direct', 'a.k.md', 'blocks[0]'),
            use('default', 'a.k.md', 'blocks[1]'),
            use('default', 'b.k.md', 'blocks[0]'),
            use('inherited', 'a.k.md', 'blocks[0]'),
            use('inherited', 'a.k.md', 'blocks[4]'),
          ],
        ],
      ]),
    );
    expect(counts['body']).toEqual({ blocks: 3, documents: 2, inherited: 1 });
  });

  it('sends every use of a style when asked, with the text of its block', async () => {
    await ready({ '/w/p/documents/a.k.md': DOCUMENT });
    fromWebview({ type: 'request-uses', kind: 'paragraph-style', name: 'heading-1' });
    await settled(() => {
      expect(sentOf('uses')).toHaveLength(1);
    });
    expect(sentOf('uses')[0]).toEqual({
      type: 'uses',
      kind: 'paragraph-style',
      name: 'heading-1',
      uses: [
        {
          file: 'documents/a.k.md',
          block: 0,
          kind: 'default',
          text: 'Harbour pump station',
        },
      ],
    });
  });

  it('lists a block and kind of use once, at its top-level block', () => {
    const use = (kind: StyleUse['kind'], path: string, via?: string): StyleUse => ({
      kind,
      file: 'a.k.md',
      path,
      ...(via === undefined ? {} : { via: via as StyleName }),
    });
    const views = useViews(
      [
        use('direct', 'blocks[3].items[0].blocks[1]'),
        use('direct', 'blocks[3].items[0].blocks[1]'),
        use('inherited', 'blocks[4]', 'note'),
      ],
      [],
    );
    expect(views).toEqual([
      { file: 'a.k.md', block: 3, kind: 'direct', text: '' },
      { file: 'a.k.md', block: 4, kind: 'inherited', via: 'note', text: '' },
    ]);
  });

  it('opens a document of the project at the block of a use', async () => {
    const openDocument = vi.fn<OpenDocument>(() => Promise.resolve());
    open(SHEET, FULL, project({ [SHEET]: FULL }), openDocument);
    fromWebview(READY);
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
    fromWebview({ type: 'open-use', file: 'documents/a.k.md', block: 4 });
    fromWebview({ type: 'open-use', file: '../out.k.md', block: 1 });
    await settled(() => {
      expect(openDocument).toHaveBeenCalledOnce();
    });
    expect(openDocument.mock.calls[0]?.[0].path).toBe('/w/p/documents/a.k.md');
    expect(openDocument.mock.calls[0]?.[1]).toBe(4);
  });

  it('offers Back to document while that document editor is open, and brings it to the front', async () => {
    await ready();
    const from = vscode.Uri.file('/w/p/documents/a.k.md');
    world.openTabs = [{ input: new vscode.TabInputCustom(from, 'stanza.editor') }];
    requestOrigin(world.document?.uri as unknown as vscode.Uri, from);
    await settled(() => {
      expect(sentOf('origin')).toEqual([{ type: 'origin', document: 'a.k.md' }]);
    });
    fromWebview({ type: 'back-to-document' });
    await settled(() => {
      expect(world.commands).toContain('vscode.openWith');
    });
    expect(world.commandArgs.at(-1)).toEqual([from, 'stanza.editor']);
    world.openTabs = [];
    for (const listener of world.tabListeners) listener();
    await settled(() => {
      expect(sentOf('origin').at(-1)).toEqual({ type: 'origin' });
    });
  });

  it('has no Back to document when opened another way', async () => {
    await ready();
    requestOrigin(world.document?.uri as unknown as vscode.Uri, undefined);
    await settled(() => {
      expect(sentOf('origin')).toEqual([{ type: 'origin' }]);
    });
    fromWebview({ type: 'back-to-document' });
    expect(world.commands).not.toContain('vscode.openWith');
  });

  it('counts the changes against the saved file, and none once it is saved', async () => {
    await ready();
    fromWebview({ type: 'set', path: ['paragraph-styles', 'body', 'size'], value: 12 });
    await settled(() => {
      expect(sentOf('changes').at(-1)).toEqual({ type: 'changes', count: 1 });
    });
    world.files.set(SHEET, world.text);
    saveDocument();
    await settled(() => {
      expect(sentOf('changes').at(-1)).toEqual({ type: 'changes', count: 0 });
    });
  });

  it('shows Diff against the saved version of the file', async () => {
    await ready();
    fromWebview({ type: 'diff' });
    await settled(() => {
      expect(world.commands).toContain('vscode.diff');
    });
    const [saved, current, title] = world.commandArgs[world.commands.indexOf('vscode.diff')] ?? [];
    expect(saved).toMatchObject({ scheme: 'stanza-saved', query: `file://${SHEET}` });
    expect(current).toMatchObject({ path: SHEET });
    expect(title).toBe('default.yaml (saved) ↔ changes');
  });

  it('writes a built-in style in full on its first change', async () => {
    await ready();
    fromWebview({ type: 'set', path: ['paragraph-styles', 'caption', 'size'], value: 9 });
    await settled(() => {
      expect(world.text).toContain('caption:');
    });
    const caption = parseStylesheet(world.text).stylesheet.paragraphStyles.get('caption' as never);
    expect(caption).toEqual({
      basedOn: 'body',
      text: { sizePt: 9 },
      paragraph: { alignment: 'center', spaceBeforePt: 4, spaceAfterPt: 10, keepTogether: true },
      variants: {},
    });
  });

  it('writes the style of a kind of note on its first change, based on note (B-435)', async () => {
    await ready();
    fromWebview({ type: 'set', path: ['note-styles', 'warning', 'padding'], value: 10 });
    await settled(() => {
      expect(world.text).toContain('note-styles:');
    });
    const styles = () => parseStylesheet(world.text).stylesheet.noteStyles;
    expect(styles()?.get('warning' as never)).toEqual({
      label: 'Warning',
      basedOn: 'note',
      paddingPt: 10,
    });
    // The style `note` is still the built-in one, until it is changed itself.
    fromWebview({ type: 'set', path: ['note-styles', 'note', 'padding'], value: 8 });
    await settled(() => {
      expect(styles()?.get('note' as never)).toEqual({
        border: { widthPt: 1, color: { kind: 'token', name: 'note' } },
        background: { kind: 'token', name: 'note-surface' },
        paddingPt: 8,
        spaceAfterPt: 6,
      });
      const { colors } = parseStylesheet(world.text).stylesheet.tokens;
      expect([colors.get('note'), colors.get('note-surface')]).toEqual(['#8C8C8C', '#F2F2F2']);
    });
  });

  it('writes the built-in break on its first change, so that it keeps its * * * (ADR 0117, 0139)', async () => {
    await ready();
    fromWebview({ type: 'set', path: ['break-styles', 'break', 'label'], value: 'Scene' });
    await settled(() => {
      expect(world.text).toContain('break-styles:');
    });
    expect(parseStylesheet(world.text).stylesheet.breakStyles?.get('break' as never)).toEqual({
      text: '* * *',
      label: 'Scene',
    });
  });
});

describe('page layouts (ADR 0217)', () => {
  const SHEET_TEXT = `keimeno-format: 1
paragraph-styles:
${['body', 'heading-1', 'heading-2', 'heading-3', 'heading-4', 'heading-5', 'heading-6', 'code', 'list-bulleted', 'list-numbered'].map((name) => `  ${name}: { size: 11 }\n`).join('')}table-styles:
  table: {}
page-templates:
  page:
    size: A4
  plain:
    size: Letter
`;
  const A = '---\ntitle: "A"\npage-template: "page"\n---\n\n# A\n';
  const B = '---\ntitle: "B"\n---\n\n# B\n';
  const fileOf = (name: string): string => world.files.get(`/w/p/${name}`) ?? '';

  async function ready(extra: Record<string, string> = {}): Promise<void> {
    panel = open(
      SHEET,
      SHEET_TEXT,
      project({ [SHEET]: SHEET_TEXT, '/w/p/a.k.md': A, '/w/p/b.k.md': B, ...extra }),
    );
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(sentOf('layouts')).toHaveLength(1);
    });
  }
  const refusal = (): string | undefined => sentOf('edit-refused').at(-1)?.message;

  it('sends which documents use which layout', async () => {
    await ready();
    expect(sentOf('layouts')[0]?.layouts).toEqual({
      fallback: 'page',
      used: { page: 2 },
      named: { page: 1 },
      stays: {
        page: 'These documents use the layout page: a.k.md, b.k.md. Give them another layout first.',
      },
    });
  });

  it('adds a copy of a layout', async () => {
    await ready();
    fromWebview({ type: 'add-layout', name: 'letter', from: 'page' });
    await settled(() => {
      expect(world.text).toContain('  page:\n    size: A4\n  letter:\n    size: A4\n  plain:\n');
    });
    fromWebview({ type: 'add-layout', name: 'plain', from: 'page' });
    await settled(() => {
      expect(refusal()).toBe('There is a layout plain already.');
    });
  });

  it('renames a layout with what names it, and follows Undo and Redo', async () => {
    await ready();
    fromWebview({ type: 'rename-layout', name: 'page', to: 'letter' });
    await settled(() => {
      expect(fileOf('a.k.md')).toBe(A.replace('"page"', '"letter"'));
    });
    const renamed = world.text;
    expect(renamed).toBe(SHEET_TEXT.replace('  page:', '  letter:'));
    // Document B names no layout: the default keeps its look.
    expect(fileOf('b.k.md')).toBe(B);
    expect(fileOf('keimeno.yaml')).toMatch(/defaults:\n {2}page-template: '?"?letter/);
    await settled(() => {
      expect(sentOf('layouts').at(-1)?.layouts).toMatchObject({
        fallback: 'letter',
        used: { letter: 2 },
      });
    });
    changeDocument(SHEET_TEXT, 1);
    await settled(() => {
      expect(fileOf('a.k.md')).toBe(A);
      expect(fileOf('keimeno.yaml')).toBe(PROJECT);
    });
    changeDocument(renamed, 2);
    await settled(() => {
      expect(fileOf('a.k.md')).toContain('"letter"');
      expect(fileOf('keimeno.yaml')).toContain('letter');
    });
  });

  it('removes a layout that nothing uses, and says what keeps another', async () => {
    await ready();
    fromWebview({ type: 'remove-layout', name: 'page' });
    await settled(() => {
      expect(refusal()).toMatch(/^These documents use the layout page: a\.k\.md, b\.k\.md\./);
    });
    fromWebview({ type: 'remove-layout', name: 'plain' });
    await settled(() => {
      expect(world.text).not.toContain('plain');
    });
    expect(world.text).toContain('  page:\n    size: A4\n');
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as vscode from 'vscode';
import {
  OPEN_AT_COMMAND,
  OUTLINE_VIEW,
  StanzaTree,
  registerStanzaTree,
  type RecordDrag,
} from './stanza-tree.js';
import type { StanzaEditorProvider } from './provider.js';
import { ProjectDiagnostics } from './project-diagnostics.js';
import { reset, world } from './vscode-fake.testing.js';

vi.mock('vscode', async () => {
  const fake = await import('./vscode-fake.testing.js');
  return fake.createFakeVscode();
});

const PROJECT = `stanza-format: 1
title: 'Example'
stylesheet: 'styles/default.yaml'
`;
const STYLESHEET = `stanza-format: 1
paragraph-styles:
  body: {}
  heading-1:
    numbered: true
  heading-2:
    based-on: heading-1
  heading-3: {}
  heading-4: {}
  heading-5: {}
  heading-6: {}
  code: {}
  list-bulleted: {}
  list-numbered: {}
table-styles:
  table: {}
`;
const FRONT = (title: string): string => `---\nstanza-format: 1\ntitle: "${title}"\n---\n\n`;
const INTRO = `${FRONT('Introduction')}# Scope\n\nText.\n\n## Aim\n\n# Method\n`;
const REFERENCE = `${FRONT('Reference')}# Terms\n`;

const files = (extra: Record<string, string> = {}): Record<string, string> => ({
  '/w/p/stanza.yaml': PROJECT,
  '/w/p/styles/default.yaml': STYLESHEET,
  '/w/p/documents/introduction.stanza.md': INTRO,
  '/w/p/documents/reference.stanza.md': REFERENCE,
  ...extra,
});

type Node = Awaited<ReturnType<StanzaTree['getChildren']>>[number];

const open = vi.fn<(uri: vscode.Uri, block?: number) => Promise<void>>(() => Promise.resolve());
let registered: vscode.Disposable | undefined;
let diagnostics: ProjectDiagnostics | undefined;

function show(projectFiles = files()): StanzaTree {
  reset(projectFiles, '/w/p/documents/introduction.stanza.md', INTRO);
  diagnostics = new ProjectDiagnostics();
  registered = registerStanzaTree({ open } as unknown as StanzaEditorProvider, diagnostics);
  return world.treeProviders.get(OUTLINE_VIEW) as StanzaTree;
}

function only(nodes: readonly Node[], index = 0): Node {
  const node = nodes[index];
  if (node === undefined) throw new Error(`The tree has no node ${String(index)}.`);
  return node;
}

/** The labels, descriptions and commands of the children of a node. */
async function listing(tree: StanzaTree, node?: Node) {
  const children = await tree.getChildren(node);
  return children.map((child) => {
    const item = tree.getTreeItem(child);
    return { label: item.label, description: item.description, command: item.command };
  });
}

beforeEach(() => {
  open.mockClear();
});
afterEach(() => {
  registered?.dispose();
  diagnostics?.dispose();
  registered = undefined;
  vi.useRealTimers();
});

describe('the Stanza tree', () => {
  it('shows the project by its title, then its documents, then the headings with numbers', async () => {
    const tree = show();
    const project = only(await tree.getChildren());
    expect(tree.getTreeItem(project).label).toBe('Example');
    expect(await listing(tree, project)).toEqual([
      expect.objectContaining({ label: 'Introduction', description: 'introduction.stanza.md' }),
      expect.objectContaining({ label: 'Reference', description: 'reference.stanza.md' }),
    ]);
    const introduction = only(await tree.getChildren(project));
    expect(await listing(tree, introduction)).toEqual([
      expect.objectContaining({ label: '1 Scope' }),
      expect.objectContaining({ label: '2 Method' }),
    ]);
    const scope = only(await tree.getChildren(introduction));
    expect(await listing(tree, scope)).toEqual([expect.objectContaining({ label: '1.1 Aim' })]);
  });

  it('shows the groups and the order of the list of documents, and the documents it leaves out last', async () => {
    const tree = show(
      files({
        '/w/p/stanza.yaml': `${PROJECT}documents:\n  - group: Part one\n    items:\n      - documents/reference.stanza.md\n`,
      }),
    );
    const project = only(await tree.getChildren());
    expect(await listing(tree, project)).toEqual([
      expect.objectContaining({ label: 'Part one' }),
      expect.objectContaining({
        label: 'Introduction',
        description: 'introduction.stanza.md (not listed)',
      }),
    ]);
    const group = only(await tree.getChildren(project));
    expect(tree.getTreeItem(group).id).toContain('group:0');
    expect(await listing(tree, group)).toEqual([
      expect.objectContaining({ label: 'Reference', description: 'reference.stanza.md' }),
    ]);
  });

  it('opens a document at its heading when a heading is clicked, and at its start for a document', async () => {
    const tree = show();
    const introduction = only(await tree.getChildren(only(await tree.getChildren())));
    const document = tree.getTreeItem(introduction).command;
    expect(document?.command).toBe(OPEN_AT_COMMAND);
    expect(document?.arguments).toHaveLength(1);
    const method = tree.getTreeItem(only(await tree.getChildren(introduction), 1)).command;
    expect(method?.command).toBe(OPEN_AT_COMMAND);
    expect(method?.arguments?.[1]).toBe(3);
    expect((method?.arguments?.[0] as vscode.Uri).path).toBe(
      '/w/p/documents/introduction.stanza.md',
    );
  });

  it('runs the command by asking the editors to open the document at the block', async () => {
    show();
    const handler = world.commandHandlers.get(OPEN_AT_COMMAND) as (
      uri: vscode.Uri,
      block?: number,
    ) => Promise<void>;
    const uri = { path: '/w/p/documents/introduction.stanza.md' } as vscode.Uri;
    await handler(uri, 4);
    await handler(uri);
    expect(open.mock.calls).toEqual([
      [uri, 4],
      [uri, undefined],
    ]);
  });

  it('says that there is no project when the workspace has none', async () => {
    const tree = show({});
    expect(await listing(tree)).toEqual([
      expect.objectContaining({ label: 'No Stanza project in the workspace' }),
    ]);
    expect(await tree.getChildren(only(await tree.getChildren()))).toEqual([]);
  });

  it('marks a project that has errors, and shows no documents for it', async () => {
    const tree = show(files({ '/w/p/styles/default.yaml': 'stanza-format: 1\nbad: [' }));
    const project = only(await tree.getChildren());
    expect(tree.getTreeItem(project).description).toBe('has errors');
    expect(await tree.getChildren(project)).toEqual([]);
  });

  it('is made again after a change to a document, when nothing changes for a moment', () => {
    vi.useFakeTimers();
    const tree = show();
    const changed = vi.fn();
    tree.onDidChangeTreeData(changed);
    for (const listener of world.changeListeners) {
      listener({
        document: { fileName: '/w/p/documents/introduction.stanza.md' } as never,
        contentChanges: [],
      });
      listener({
        document: { fileName: '/w/p/documents/introduction.stanza.md' } as never,
        contentChanges: [],
      });
    }
    expect(changed).not.toHaveBeenCalled();
    vi.advanceTimersByTime(400);
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it('ignores changes to other files', () => {
    vi.useFakeTimers();
    const tree = show();
    const changed = vi.fn();
    tree.onDidChangeTreeData(changed);
    for (const listener of world.changeListeners) {
      listener({ document: { fileName: '/w/p/notes.txt' } as never, contentChanges: [] });
    }
    vi.advanceTimersByTime(400);
    expect(changed).not.toHaveBeenCalled();
  });
});

describe('dragging the heading of a record (ADR 0185)', () => {
  const BACKLOG = `---
stanza-format: 1
title: "Backlog"
type: "backlog"
---

<!-- stanza: #aaaaaaaaaa -->
## Now

<!-- stanza: #bbbbbbbbbb -->
### B-1: One

<!-- stanza: #cccccccccc -->
### B-2: Two

<!-- stanza: #dddddddddd -->
### B-3: Three

<!-- stanza: #eeeeeeeeee -->
## Later

<!-- stanza: #ffffffffff -->
### B-4: Four
`;
  const PATH = '/w/p/documents/backlog.stanza.md';
  const TYPES = `record-types:
  item:
    key: number
    fields:
      number: { type: text, required: true }
      title: { type: text, required: true }
      theme: { type: text }
document-types:
  backlog:
    records:
      type: item
      level: 3
      group: { level: 2, field: theme }
      heading: '{number}: {title}'
data:
  items: { sections: [backlog] }
`;

  /** Drags the heading with a key to another, and gives the keys as the document then has them. */
  async function drag(from: string, to: string): Promise<string[]> {
    const tree = show(files({ '/w/p/stanza.yaml': PROJECT + TYPES, [PATH]: BACKLOG }));
    const document = only(await tree.getChildren(only(await tree.getChildren())));
    const groups = await tree.getChildren(document);
    const records = (await Promise.all(groups.map((group) => tree.getChildren(group)))).flat();
    const find = (text: string): Node => {
      const found = [...groups, ...records].find(
        (node) => node.kind === 'heading' && node.heading.title.includes(text),
      );
      if (found === undefined) throw new Error(`No heading ${text}.`);
      return found;
    };
    const items = new Map<string, vscode.DataTransferItem>();
    const data = {
      get: (type: string) => items.get(type),
      set: (type: string, item: vscode.DataTransferItem) => items.set(type, item),
    } as unknown as vscode.DataTransfer;
    const controller = world.treeDrags.get(OUTLINE_VIEW) as RecordDrag;
    controller.handleDrag([find(from)], data);
    await controller.handleDrop(find(to), data);
    const text = world.open.get(PATH)?.text ?? BACKLOG;
    return (text.match(/B-\d/g) ?? []).map(String);
  }

  it('puts the record in the place of the one it is dropped on, and saves the document', async () => {
    expect(await drag('B-3', 'B-1')).toEqual(['B-3', 'B-1', 'B-2', 'B-4']);
    expect(world.saved).toEqual([PATH]);
    expect(await drag('B-1', 'B-2')).toEqual(['B-2', 'B-1', 'B-3', 'B-4']);
    expect(await drag('B-1', 'B-3')).toEqual(['B-2', 'B-3', 'B-1', 'B-4']);
    expect(world.warnings).toEqual([]);
  });

  it('keeps a record in its group, and other headings where they are', async () => {
    const same = ['B-1', 'B-2', 'B-3', 'B-4'];
    expect(await drag('B-1', 'B-4')).toEqual(same);
    expect(world.warnings.at(-1)).toMatch(/B-4 is not in the group of B-1/);
    expect(await drag('B-1', 'Later')).toEqual(same);
    expect(world.warnings.at(-1)).toMatch(/drop B-1 on another record of its group/);
    expect(await drag('Now', 'Later')).toEqual(same);
    expect(world.warnings.at(-1)).toMatch(/only the heading of a record/);
  });
});

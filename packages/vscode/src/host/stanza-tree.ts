import * as vscode from 'vscode';
import type { ProjectDiagnostics } from './project-diagnostics.js';
import type { HeadingNode } from './headings.js';
import { outlineOf, type OutlineDocument, type OutlineGroup, type OutlineItem } from './outline.js';
import { moveInDocument } from './record-moves.js';
import { sectionRecordsOf, type SectionRecord } from './record-rooms.js';
import { uriInProject } from './project-files.js';
import type { StanzaEditorProvider } from './provider.js';

export const OUTLINE_VIEW = 'stanza.outline';
/** The command that a click in the tree runs: opens a document, at a block when one is given. */
export const OPEN_AT_COMMAND = 'stanza.openAt';

/** After a change, the tree is made again when nothing has changed for this long. */
const REFRESH_DELAY_MS = 300;

type Node =
  | {
      readonly kind: 'project';
      readonly root: vscode.Uri;
      readonly title: string;
      readonly inOrder: boolean;
      readonly items: readonly OutlineItem[];
    }
  | {
      readonly kind: 'group';
      readonly root: vscode.Uri;
      readonly group: OutlineGroup;
      /** Where the group is in the outline, to tell it from the others. */
      readonly trail: string;
    }
  | {
      readonly kind: 'document';
      readonly root: vscode.Uri;
      readonly uri: vscode.Uri;
      readonly document: OutlineDocument;
      readonly alone: boolean;
    }
  | {
      readonly kind: 'heading';
      readonly root: vscode.Uri;
      readonly uri: vscode.Uri;
      readonly path: string;
      readonly heading: HeadingNode;
    }
  | { readonly kind: 'none' };

const folderName = (root: vscode.Uri): string => root.path.slice(root.path.lastIndexOf('/') + 1);

/** The node of an entry of the outline: a document, or a group with its entries below it. */
function nodeOf(root: vscode.Uri, item: OutlineItem, alone: boolean, trail: string): Node {
  if (item.kind === 'group') return { kind: 'group', root, group: item, trail };
  return { kind: 'document', root, uri: uriInProject(root, item.path), document: item, alone };
}

/** The projects of the workspace, their documents and the headings of each (item 111). */
export class StanzaTree implements vscode.TreeDataProvider<Node>, vscode.Disposable {
  constructor(private readonly diagnostics: ProjectDiagnostics) {}
  private readonly changed = new vscode.EventEmitter<Node | undefined>();
  readonly onDidChangeTreeData = this.changed.event;

  refresh(): void {
    this.changed.fire(undefined);
  }

  dispose(): void {
    this.changed.dispose();
  }

  async getChildren(node?: Node): Promise<Node[]> {
    if (node === undefined) return this.projects();
    switch (node.kind) {
      case 'project':
        return node.items.map((item, index) =>
          nodeOf(node.root, item, node.items.length === 1, String(index)),
        );
      case 'group':
        return node.group.items.map((item, index) =>
          nodeOf(node.root, item, false, `${node.trail}.${String(index)}`),
        );
      case 'document':
        return node.document.headings.map((heading) => ({
          kind: 'heading',
          root: node.root,
          uri: node.uri,
          path: node.document.path,
          heading,
        }));
      case 'heading':
        return node.heading.children.map((heading) => ({
          kind: 'heading',
          root: node.root,
          uri: node.uri,
          path: node.path,
          heading,
        }));
      case 'none':
        return [];
    }
  }

  getTreeItem(node: Node): vscode.TreeItem {
    switch (node.kind) {
      case 'project': {
        const item = new vscode.TreeItem(node.title, vscode.TreeItemCollapsibleState.Expanded);
        item.id = node.root.toString();
        item.contextValue = 'stanzaProject';
        item.iconPath = new vscode.ThemeIcon('root-folder');
        if (!node.inOrder) item.description = 'has errors';
        return item;
      }
      case 'group': {
        const item = new vscode.TreeItem(
          node.group.title,
          vscode.TreeItemCollapsibleState.Expanded,
        );
        item.id = `${node.root.toString()}#group:${node.trail}`;
        item.iconPath = new vscode.ThemeIcon('folder');
        return item;
      }
      case 'document': {
        const item = new vscode.TreeItem(
          node.document.title,
          node.alone || node.document.headings.length === 0
            ? vscode.TreeItemCollapsibleState.Expanded
            : vscode.TreeItemCollapsibleState.Collapsed,
        );
        item.id = node.uri.toString();
        item.contextValue = node.document.listed ? 'stanzaDocument' : 'stanzaUnlistedDocument';
        const file = node.document.path.slice(node.document.path.lastIndexOf('/') + 1);
        item.description = node.document.listed ? file : `${file} (not listed)`;
        item.iconPath = new vscode.ThemeIcon('file');
        item.command = { command: OPEN_AT_COMMAND, title: 'Open', arguments: [node.uri] };
        return item;
      }
      case 'heading': {
        const { heading, uri } = node;
        const label =
          heading.number === undefined ? heading.title : `${heading.number} ${heading.title}`;
        const item = new vscode.TreeItem(
          label,
          heading.children.length > 0
            ? vscode.TreeItemCollapsibleState.Expanded
            : vscode.TreeItemCollapsibleState.None,
        );
        item.id = `${uri.toString()}#${String(heading.block)}`;
        item.command = {
          command: OPEN_AT_COMMAND,
          title: 'Go to heading',
          arguments: [uri, heading.block],
        };
        return item;
      }
      case 'none': {
        const item = new vscode.TreeItem('No Stanza project in the workspace');
        item.description = 'a folder with a stanza.yaml file';
        return item;
      }
    }
  }

  private async projects(): Promise<Node[]> {
    const found = await vscode.workspace.findFiles('**/stanza.yaml', '**/node_modules/**', 20);
    const roots = found
      .map((file) => vscode.Uri.joinPath(file, '..'))
      .sort((a, b) => a.path.localeCompare(b.path));
    if (roots.length === 0) return [{ kind: 'none' }];
    return Promise.all(
      roots.map(async (root): Promise<Node> => {
        const loaded = await this.diagnostics.load(root);
        return {
          kind: 'project',
          root,
          title: loaded.settings?.title ?? folderName(root),
          inOrder: loaded.settings !== undefined && loaded.stylesheet !== undefined,
          items: outlineOf(loaded),
        };
      }),
    );
  }
}

const RECORD_DRAG = 'application/vnd.code.tree.stanza.outline';
type DraggedHeading = Pick<Extract<Node, { kind: 'heading' }>, 'root' | 'path'> & {
  readonly id: string;
  readonly block: number;
};

/**
 * Dragging the heading of a record in the tree (ADR 0185): it takes the place of the record it is
 * dropped on, in its own group. Other headings stay: moving a chapter is a larger act.
 */
export class RecordDrag implements vscode.TreeDragAndDropController<Node> {
  readonly dragMimeTypes = [RECORD_DRAG];
  readonly dropMimeTypes = [RECORD_DRAG];
  constructor(private readonly diagnostics: ProjectDiagnostics) {}

  handleDrag(nodes: readonly Node[], data: vscode.DataTransfer): void {
    const [node] = nodes;
    if (nodes.length !== 1 || node?.kind !== 'heading' || node.heading.id === undefined) return;
    const { root, path, heading } = node;
    const dragged: DraggedHeading = { root, path, id: node.heading.id, block: heading.block };
    data.set(RECORD_DRAG, new vscode.DataTransferItem(dragged));
  }

  async handleDrop(target: Node | undefined, data: vscode.DataTransfer): Promise<void> {
    const dragged = data.get(RECORD_DRAG)?.value as DraggedHeading | undefined;
    if (dragged === undefined || typeof dragged !== 'object') return;
    const refused = await this.move(dragged, target);
    if (refused !== undefined) await vscode.window.showWarningMessage(`Stanza: ${refused}`);
  }

  /** Moves the record, or gives why it stays. */
  private async move(
    dragged: DraggedHeading,
    target: Node | undefined,
  ): Promise<string | undefined> {
    const { root, path } = dragged;
    const project = await this.diagnostics.load(root);
    const records = sectionRecordsOf(project);
    const record = records.get(`${path}#${dragged.id}`);
    if (record === undefined) {
      return 'only the heading of a record of a data set can be moved here.';
    }
    const on =
      target?.kind === 'heading' && target.heading.id !== undefined
        ? records.get(`${target.path}#${target.heading.id}`)
        : undefined;
    if (target?.kind !== 'heading' || on === undefined || on.set !== record.set) {
      return `drop ${record.key} on another record of its group to move it there.`;
    }
    if (on.key === record.key) return undefined;
    if (on.room !== record.room) {
      return `${on.key} is not in the group of ${record.key}, and a record moves only in its own.`;
    }
    // Dropped on one below it, it goes after that one, so that it takes its place.
    const beside = [...records.values()].filter((each: SectionRecord) => each.room === record.room);
    const at = beside.findIndex((each) => each.key === on.key);
    const next = target.heading.block > dragged.block ? beside[at + 1] : on;
    const moved = await moveInDocument(root, project, {
      set: record.set,
      record: { key: record.key },
      ...(next !== undefined ? { before: { key: next.key } } : {}),
    });
    return 'refused' in moved ? moved.refused : undefined;
  }
}

const isProjectFile = (fileName: string): boolean =>
  fileName.endsWith('.stanza.md') || fileName.endsWith('.yaml');

/** Shows the tree in the Explorer, keeps it up to date, and opens a document where it is clicked. */
export function registerStanzaTree(
  editors: StanzaEditorProvider,
  diagnostics: ProjectDiagnostics,
): vscode.Disposable {
  const tree = new StanzaTree(diagnostics);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const schedule = (): void => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      tree.refresh();
    }, REFRESH_DELAY_MS);
  };
  const watchers = ['**/*.stanza.md', '**/*.yaml'].map((pattern) =>
    vscode.workspace.createFileSystemWatcher(pattern),
  );
  const parts: vscode.Disposable[] = [
    tree,
    vscode.window.createTreeView(OUTLINE_VIEW, {
      treeDataProvider: tree,
      dragAndDropController: new RecordDrag(diagnostics),
    }),
    vscode.commands.registerCommand(OPEN_AT_COMMAND, (uri: vscode.Uri, block?: number) =>
      editors.open(uri, block),
    ),
    vscode.workspace.onDidChangeTextDocument((event) => {
      if (isProjectFile(event.document.fileName)) schedule();
    }),
    vscode.workspace.onDidChangeWorkspaceFolders(schedule),
    ...watchers.flatMap((watcher) => [
      watcher,
      watcher.onDidCreate(schedule),
      watcher.onDidChange(schedule),
      watcher.onDidDelete(schedule),
    ]),
  ];
  return {
    dispose: () => {
      clearTimeout(timer);
      for (const part of parts) part.dispose();
    },
  };
}

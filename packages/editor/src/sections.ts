import { Extension } from '@tiptap/core';
import type { Node as EditorNode } from '@tiptap/pm/model';
import {
  Plugin,
  PluginKey,
  TextSelection,
  type EditorState,
  type Transaction,
} from '@tiptap/pm/state';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';

/**
 * Collapsed sections (ADR 0125, item 328): a heading of the top level and what follows it, up to
 * the next heading of the same or a higher level, can be collapsed to its heading. It is a view of
 * the editor only: the set of collapsed headings, by ID, is the state of a plugin, and the hidden
 * blocks are decorations, so nothing reaches the document. The hidden blocks get
 * `hidden="until-found"`, so that the find of the page can match their text, and a section opens
 * again when find matches in it or the cursor goes into it.
 */

export const SECTION_CONTROL_CLASS = 'stanza-section-control';
export const SECTION_COUNT_CLASS = 'stanza-section-count';
export const COLLAPSED_CLASS = 'stanza-collapsed';

/** A section: its heading's ID, place and level, and the index after its last block. */
export interface Section {
  readonly id: string;
  readonly index: number;
  readonly pos: number;
  readonly level: number;
  readonly end: number;
}

export type SectionAction = 'collapse' | 'expand' | 'collapse-all' | 'expand-all';

interface State {
  readonly collapsed: ReadonlySet<string>;
  readonly decorations: DecorationSet;
}

interface Meta {
  readonly collapsed: ReadonlySet<string>;
}

export const sectionsKey = new PluginKey<State>('stanza-sections');

/** The sections of a document: one for each heading of the top level that has an ID. */
export function sectionsOf(doc: EditorNode): Section[] {
  const open: { id: string; index: number; pos: number; level: number }[] = [];
  const sections: Section[] = [];
  let pos = 0;
  const close = (level: number, index: number): void => {
    while (open.length > 0 && (open.at(-1)?.level ?? 0) >= level) {
      const done = open.pop();
      if (done !== undefined) sections.push({ ...done, end: index });
    }
  };
  doc.forEach((node, _offset, index) => {
    const level: unknown = node.attrs['level'];
    const id: unknown = node.attrs['id'];
    if (node.type.name === 'heading' && typeof level === 'number') {
      close(level, index);
      if (typeof id === 'string' && id !== '') open.push({ id, index, pos, level });
    }
    pos += node.nodeSize;
  });
  close(0, doc.childCount);
  return sections.sort((a, b) => a.index - b.index);
}

/** For each hidden block of the top level, the collapsed sections that hide it. */
export function hiddenBlocks(
  sections: readonly Section[],
  collapsed: ReadonlySet<string>,
): Map<number, string[]> {
  const hidden = new Map<number, string[]>();
  for (const section of sections) {
    if (!collapsed.has(section.id)) continue;
    for (let index = section.index + 1; index < section.end; index += 1) {
      hidden.set(index, [...(hidden.get(index) ?? []), section.id]);
    }
  }
  return hidden;
}

const blocksText = (count: number): string =>
  count === 1 ? '· 1 block' : `· ${String(count)} blocks`;

function build(doc: EditorNode, collapsed: ReadonlySet<string>): DecorationSet {
  const sections = sectionsOf(doc);
  const hidden = hiddenBlocks(sections, collapsed);
  const found: Decoration[] = [];
  for (const section of sections) {
    if (hidden.has(section.index)) continue;
    const closed = collapsed.has(section.id);
    found.push(
      Decoration.widget(section.pos + 1, (view) => control(view, section.id, closed), {
        side: -2,
        key: `section-${section.id}-${String(closed)}`,
        ignoreSelection: true,
      }),
    );
    if (closed) {
      const heading = doc.child(section.index);
      found.push(
        Decoration.widget(
          section.pos + heading.nodeSize - 1,
          (view) => {
            const span = view.dom.ownerDocument.createElement('span');
            span.className = SECTION_COUNT_CLASS;
            span.setAttribute('contenteditable', 'false');
            span.textContent = blocksText(section.end - section.index - 1);
            return span;
          },
          { side: 1, key: `count-${section.id}-${String(section.end - section.index)}` },
        ),
      );
    }
  }
  let pos = 0;
  doc.forEach((node, _offset, index) => {
    if (hidden.has(index)) {
      found.push(
        Decoration.node(pos, pos + node.nodeSize, {
          class: COLLAPSED_CLASS,
          hidden: 'until-found',
        }),
      );
    }
    pos += node.nodeSize;
  });
  return DecorationSet.create(doc, found);
}

/** The ▾ or ▸ before a heading, which collapses or expands its section. */
function control(view: EditorView, id: string, closed: boolean): HTMLElement {
  const button = view.dom.ownerDocument.createElement('span');
  button.className = closed ? `${SECTION_CONTROL_CLASS} closed` : SECTION_CONTROL_CLASS;
  button.setAttribute('contenteditable', 'false');
  button.setAttribute('role', 'button');
  button.setAttribute('aria-expanded', String(!closed));
  button.setAttribute('aria-label', closed ? 'Expand section' : 'Collapse section');
  button.title = closed
    ? 'Expand this section (Ctrl+Shift+])'
    : 'Collapse this section (Ctrl+Shift+[)';
  button.textContent = closed ? '▸' : '▾';
  // The editor must not take the click as a place for the cursor.
  button.addEventListener('mousedown', (event) => {
    event.preventDefault();
    const now = collapsedSections(view.state);
    const next = new Set(now);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    view.dispatch(withCollapsed(view.state, next));
  });
  return button;
}

/** The IDs of the collapsed headings, in document order. */
export function collapsedSections(state: EditorState): readonly string[] {
  const collapsed = sectionsKey.getState(state)?.collapsed ?? new Set<string>();
  return sectionsOf(state.doc)
    .map((section) => section.id)
    .filter((id) => collapsed.has(id));
}

/**
 * A transaction that collapses these sections and no others. A cursor that would be hidden goes to
 * the end of the heading of the outermost section that hides it. It is not a step of the history.
 */
export function withCollapsed(state: EditorState, ids: Iterable<string>): Transaction {
  const collapsed = new Set(ids);
  const tr = state.tr.setMeta(sectionsKey, { collapsed } satisfies Meta);
  tr.setMeta('addToHistory', false);
  const sections = sectionsOf(state.doc);
  const covering = hiddenBlocks(sections, collapsed).get(state.selection.$head.index(0));
  const outer = sections.find((section) => covering?.includes(section.id) === true);
  if (outer !== undefined) {
    const heading = state.doc.child(outer.index);
    tr.setSelection(TextSelection.create(tr.doc, outer.pos + heading.nodeSize - 1));
  }
  return tr;
}

/**
 * What an action makes of the collapsed sections: the innermost open section at the cursor
 * collapses, the innermost collapsed one there expands, or all of them do.
 */
export function sectionsAfter(state: EditorState, action: SectionAction): readonly string[] {
  const sections = sectionsOf(state.doc);
  const now = new Set(collapsedSections(state));
  if (action === 'collapse-all') return sections.map((section) => section.id);
  if (action === 'expand-all') return [];
  const at = state.selection.$head.index(0);
  const around = sections.filter((section) => section.index <= at && at < section.end).reverse();
  const chosen = around.find((section) =>
    action === 'collapse' ? !now.has(section.id) : now.has(section.id),
  );
  if (chosen === undefined) return [...now];
  if (action === 'collapse') now.add(chosen.id);
  else now.delete(chosen.id);
  return [...now];
}

export interface SectionsOptions {
  /** Told the collapsed headings whenever they change, to keep them with the view (ADR 0106). */
  readonly changed: (ids: readonly string[]) => void;
}

export const Sections = Extension.create<SectionsOptions>({
  name: 'sections',
  addOptions: () => ({ changed: () => undefined }),
  addProseMirrorPlugins() {
    const { changed } = this.options;
    return [
      new Plugin<State>({
        key: sectionsKey,
        state: {
          init: (_config, state) => ({
            collapsed: new Set(),
            decorations: DecorationSet.create(state.doc, []),
          }),
          apply: (tr, previous, _old, state) => {
            const meta = tr.getMeta(sectionsKey) as Meta | undefined;
            if (meta === undefined && !tr.docChanged && !tr.selectionSet) return previous;
            let collapsed = meta?.collapsed ?? previous.collapsed;
            if (collapsed.size > 0) {
              // A section opens when the cursor goes into it.
              const covering = hiddenBlocks(sectionsOf(state.doc), collapsed).get(
                state.selection.$head.index(0),
              );
              if (covering !== undefined) {
                collapsed = new Set([...collapsed].filter((id) => !covering.includes(id)));
              }
            }
            if (meta === undefined && !tr.docChanged && collapsed === previous.collapsed) {
              return previous;
            }
            return { collapsed, decorations: build(state.doc, collapsed) };
          },
        },
        props: {
          decorations: (state) => sectionsKey.getState(state)?.decorations,
          handleDOMEvents: {
            // The find of the page matched text in a hidden block, and has shown it (ADR 0125).
            beforematch: (view, event) => {
              if (!(event.target instanceof Node)) return false;
              const pos = view.posAtDOM(event.target, 0);
              const index = view.state.doc.resolve(pos).index(0);
              const now = sectionsKey.getState(view.state)?.collapsed ?? new Set<string>();
              const covering = hiddenBlocks(sectionsOf(view.state.doc), now).get(index);
              if (covering === undefined) return false;
              const tr = view.state.tr.setMeta(sectionsKey, {
                collapsed: new Set([...now].filter((id) => !covering.includes(id))),
              } satisfies Meta);
              view.dispatch(tr.setMeta('addToHistory', false));
              return false;
            },
          },
        },
        view: () => ({
          update: (view, before) => {
            const now = sectionsKey.getState(view.state)?.collapsed;
            if (now !== sectionsKey.getState(before)?.collapsed) {
              changed(collapsedSections(view.state));
            }
          },
        }),
      }),
    ];
  },
});

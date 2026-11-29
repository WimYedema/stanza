import { Extension } from '@tiptap/core';
import type { Node as EditorNode } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { captionStyle, type CaptionKind, type Stylesheet } from '@stanza/core';

/**
 * Captions in the editor (ADR 0102). A caption is a node of its own at the top level, drawn where
 * the stylesheet puts captions of its kind: right before the figure or table it belongs to, or
 * right after it. Its `side` says which of the two it belongs to, so that an edit next to it never
 * gives it to another block. The file keeps captions after their block; that is only how it is
 * stored. The conversion makes the node the caption of its block, or, when that block is gone, a
 * paragraph of the style `caption`, which the checks report. Its number is drawn in front of it,
 * cannot be edited, and is never stored.
 */

export const CAPTION_NUMBER_CLASS = 'stanza-caption-number';

/** Where the captions of each kind are drawn. */
export type CaptionPositions = Readonly<Record<CaptionKind, 'above' | 'below'>>;

export const DEFAULT_CAPTION_POSITIONS: CaptionPositions = { figure: 'below', table: 'above' };

export function captionPositions(stylesheet: Stylesheet): CaptionPositions {
  return {
    figure: captionStyle(stylesheet, 'figure').position,
    table: captionStyle(stylesheet, 'table').position,
  };
}

const kindOf = (node: EditorNode | undefined): CaptionKind | undefined =>
  node?.type.name === 'figure' ? 'figure' : node?.type.name === 'table' ? 'table' : undefined;

interface Owned {
  readonly kind: CaptionKind;
  /** The top-level index of the figure or table. */
  readonly owner: number;
}

/**
 * The caption nodes that belong to a block, by their top-level index: a caption drawn below
 * belongs to the block before it, one drawn above to the block after it, when that is a figure or
 * a table that has no caption yet. Other caption nodes belong to nothing.
 */
export function captionOwners(doc: EditorNode): ReadonlyMap<number, Owned> {
  const owned = new Map<number, Owned>();
  const taken = new Set<number>();
  doc.forEach((node, _pos, index) => {
    if (node.type.name !== 'caption') return;
    const owner = node.attrs['side'] === 'above' ? index + 1 : index - 1;
    const kind = owner >= 0 && owner < doc.childCount ? kindOf(doc.child(owner)) : undefined;
    if (kind === undefined || taken.has(owner)) return;
    taken.add(owner);
    owned.set(index, { kind, owner });
  });
  return owned;
}

/** The block that the top-level node at `index` is the caption of, if it is one. */
export function captionOwner(doc: EditorNode, index: number): Owned | undefined {
  return captionOwners(doc).get(index);
}

/** The caption node of the block at `owner`, if it has one. */
export function captionIndex(doc: EditorNode, owner: number): number | undefined {
  for (const [index, owned] of captionOwners(doc)) if (owned.owner === owner) return index;
  return undefined;
}

/**
 * The top-level node of the editor for a top-level block of the document, which counts a block
 * and its caption as one.
 */
export function editorIndex(doc: EditorNode, block: number): number | undefined {
  const owned = captionOwners(doc);
  let found = -1;
  for (let index = 0; index < doc.childCount; index += 1) {
    if (owned.has(index)) continue;
    found += 1;
    if (found === block) return index;
  }
  return undefined;
}

/**
 * The number of each captioned figure and table of the editor by its ID, as a computed reference
 * shows it: "Figure 3" (ADR 0102). It counts as the document does.
 */
export function editorNumbers(
  doc: EditorNode,
  stylesheet: Stylesheet,
): ReadonlyMap<string, string> {
  const owned = captionOwners(doc);
  const counts: Record<CaptionKind, number> = { figure: 0, table: 0 };
  const numbers = new Map<string, string>();
  doc.forEach((_node, _pos, index) => {
    const caption = owned.get(index);
    if (caption === undefined) return;
    counts[caption.kind] += 1;
    const id: unknown = doc.child(caption.owner).attrs['id'];
    const { label } = captionStyle(stylesheet, caption.kind);
    if (typeof id === 'string') numbers.set(id, `${label} ${String(counts[caption.kind])}`.trim());
  });
  return numbers;
}

function decorations(doc: EditorNode, stylesheet: Stylesheet): DecorationSet {
  const counts: Record<CaptionKind, number> = { figure: 0, table: 0 };
  const found: Decoration[] = [];
  const owned = captionOwners(doc);
  doc.forEach((_node, pos, index) => {
    const kind = owned.get(index)?.kind;
    if (kind === undefined) return;
    counts[kind] += 1;
    const { label, separator } = captionStyle(stylesheet, kind);
    const prefix = `${`${label} ${String(counts[kind])}`.trim()}${separator}`;
    found.push(
      Decoration.widget(
        pos + 1,
        (view) => {
          const span = view.dom.ownerDocument.createElement('span');
          span.className = CAPTION_NUMBER_CLASS;
          span.contentEditable = 'false';
          span.textContent = prefix;
          return span;
        },
        { side: -1, key: `${kind}-${prefix}`, ignoreSelection: true },
      ),
    );
  });
  return DecorationSet.create(doc, found);
}

export interface CaptionNumbersOptions {
  readonly stylesheet: () => Stylesheet;
}

export const captionNumbersKey = new PluginKey<DecorationSet>('stanza-caption-numbers');

export const CaptionNumbers = Extension.create<CaptionNumbersOptions>({
  name: 'captionNumbers',
  addOptions: () => ({
    stylesheet: () => {
      throw new Error('CaptionNumbers needs a stylesheet.');
    },
  }),
  addProseMirrorPlugins() {
    const { stylesheet } = this.options;
    let drawnWith: Stylesheet | undefined;
    return [
      new Plugin<DecorationSet>({
        key: captionNumbersKey,
        state: {
          init: (_config, state) => {
            drawnWith = stylesheet();
            return decorations(state.doc, drawnWith);
          },
          apply: (tr, old, _before, state) => {
            const sheet = stylesheet();
            if (!tr.docChanged && sheet === drawnWith) return old;
            drawnWith = sheet;
            return decorations(state.doc, sheet);
          },
        },
        props: {
          decorations: (state) => captionNumbersKey.getState(state),
        },
      }),
    ];
  },
});

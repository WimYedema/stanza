import { Extension } from '@tiptap/core';
import type { Node as EditorNode } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { CAPTION_STYLE, captionStyle, type CaptionKind, type Stylesheet } from '@stanza/core';

/**
 * Captions in the editor (ADR 0102). A caption is a paragraph of the style `caption` at the top
 * level, drawn where the stylesheet puts captions of its kind: right before the figure or table
 * it belongs to, or right after it. The file keeps captions after their block; that is only how it
 * is stored. The conversion makes the paragraph the caption of its block. Its number is drawn in
 * front of it and cannot be edited, and it is never stored.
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

const isCaptionParagraph = (node: EditorNode): boolean =>
  node.type.name === 'paragraph' &&
  node.attrs['style'] === CAPTION_STYLE &&
  node.attrs['id'] === null;

/**
 * The block that the top-level node at `index` is the caption of, if it is one: the block before
 * it when that kind's captions are drawn below, else the block after it when they are drawn
 * above. A caption between two such blocks belongs to the one before.
 */
export function captionOwner(
  doc: EditorNode,
  index: number,
  positions: CaptionPositions,
): { readonly kind: CaptionKind; readonly owner: number } | undefined {
  if (index < 0 || index >= doc.childCount || !isCaptionParagraph(doc.child(index))) {
    return undefined;
  }
  const before = index > 0 ? kindOf(doc.child(index - 1)) : undefined;
  if (before !== undefined && positions[before] === 'below') {
    return { kind: before, owner: index - 1 };
  }
  const after = index + 1 < doc.childCount ? kindOf(doc.child(index + 1)) : undefined;
  if (after !== undefined && positions[after] === 'above') {
    return { kind: after, owner: index + 1 };
  }
  return undefined;
}

/** The caption node of the block at `owner`, if it has one. */
export function captionIndex(
  doc: EditorNode,
  owner: number,
  positions: CaptionPositions,
): number | undefined {
  for (const index of [owner - 1, owner + 1]) {
    if (captionOwner(doc, index, positions)?.owner === owner) return index;
  }
  return undefined;
}

/**
 * The top-level node of the editor for a top-level block of the document, which counts a block
 * and its caption as one.
 */
export function editorIndex(
  doc: EditorNode,
  block: number,
  positions: CaptionPositions,
): number | undefined {
  let found = -1;
  for (let index = 0; index < doc.childCount; index += 1) {
    if (captionOwner(doc, index, positions) !== undefined) continue;
    found += 1;
    if (found === block) return index;
  }
  return undefined;
}

function decorations(doc: EditorNode, stylesheet: Stylesheet): DecorationSet {
  const counts: Record<CaptionKind, number> = { figure: 0, table: 0 };
  const found: Decoration[] = [];
  const positions = captionPositions(stylesheet);
  doc.forEach((_node, pos, index) => {
    const kind = captionOwner(doc, index, positions)?.kind;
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

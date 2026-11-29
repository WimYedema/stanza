import { Extension } from '@tiptap/core';
import type { Node as EditorNode } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import type { NodeView } from '@tiptap/pm/view';
import {
  TABLE_OF_FIGURES_STYLE,
  TOC_STANZA_KIND,
  captionStyle,
  type CaptionKind,
  collectTocEntries,
  numberHeadings,
  readTocOptions,
  tocStyleName,
  type Block,
  type HeadingLevel,
  type Stylesheet,
} from '@stanza/core';
import { paragraphClass } from '@stanza/css';
import { styleOf } from './block-styles.js';
import { captionText, editorNumbers, numberedCaptions } from './captions.js';
import { STANZA_BLOCK_CLASS } from './schema.js';

/**
 * How a stanza block looks in the editor: a box with a name. A table of contents shows its entries
 * as they would be written, from the headings of the document and the numbers of the stylesheet,
 * without page numbers (Word adds them, ADR 0018). This is a view of the document and is never
 * stored in it, and the blocks themselves are kept as they are.
 */

export const STANZA_BLOCK_LABEL_CLASS = 'stanza-block-label';
export const STANZA_BLOCK_EMPTY_CLASS = 'stanza-block-empty';

const HEADING_LEVELS: readonly number[] = [1, 2, 3, 4, 5, 6];

/** The blocks of the document as far as the entries need them: the headings, in their places. */
function headingBlocks(doc: EditorNode, stylesheet: Stylesheet): Block[] {
  const blocks: Block[] = [];
  // A reference with computed text in a heading shows its number, as in the DOCX (ADR 0102).
  const numbers = editorNumbers(doc, stylesheet);
  doc.forEach((node) => {
    const level: unknown = node.attrs['level'];
    if (
      node.type.name !== 'heading' ||
      typeof level !== 'number' ||
      !HEADING_LEVELS.includes(level)
    ) {
      blocks.push({ type: 'paragraph', content: [] });
      return;
    }
    const style = styleOf(node);
    blocks.push({
      type: 'heading',
      level: level as HeadingLevel,
      ...(style !== undefined ? { style } : {}),
      content: [{ type: 'text', text: captionText(node, numbers), marks: [] }],
    });
  });
  return blocks;
}

function drawToc(
  root: HTMLElement,
  node: EditorNode,
  doc: EditorNode,
  stylesheet: Stylesheet,
): void {
  const { depth, of } = readTocOptions(String(node.attrs['text'])).options;
  if (of !== undefined) {
    drawCaptionList(root, of, doc, stylesheet);
    return;
  }
  const blocks = headingBlocks(doc, stylesheet);
  const { labels } = numberHeadings({ meta: { fields: {} }, blocks }, stylesheet);
  const entries = collectTocEntries(blocks, labels, depth);
  const owner = root.ownerDocument;

  const label = owner.createElement('div');
  label.className = STANZA_BLOCK_LABEL_CLASS;
  const pages = stylesheet.tableOfContents.pageNumbers ? ', page numbers added by Word' : '';
  label.textContent = `Table of contents (down to level ${String(depth)}${pages})`;
  root.replaceChildren(label);

  if (entries.length === 0) {
    const empty = owner.createElement('div');
    empty.className = STANZA_BLOCK_EMPTY_CLASS;
    empty.textContent = 'No headings yet.';
    root.append(empty);
    return;
  }
  for (const entry of entries) {
    const line = owner.createElement('p');
    line.className = paragraphClass(tocStyleName(entry.level));
    line.textContent = entry.text;
    root.append(line);
  }
}

/**
 * A list of figures or tables (ADR 0103): the captions of the kind as they are drawn, in order,
 * without page numbers, from the document as it is in the editor.
 */
function drawCaptionList(
  root: HTMLElement,
  kind: CaptionKind,
  doc: EditorNode,
  stylesheet: Stylesheet,
): void {
  const owner = root.ownerDocument;
  const label = owner.createElement('div');
  label.className = STANZA_BLOCK_LABEL_CLASS;
  const pages = stylesheet.tableOfContents.pageNumbers ? ', page numbers added by Word' : '';
  label.textContent = `List of ${kind === 'figure' ? 'figures' : 'tables'}${pages}`;
  root.replaceChildren(label);
  const { label: word, separator } = captionStyle(stylesheet, kind);
  let count = 0;
  const numbers = editorNumbers(doc, stylesheet);
  for (const [index, owned] of numberedCaptions(doc)) {
    if (owned.kind !== kind) continue;
    count += 1;
    const line = owner.createElement('p');
    line.className = paragraphClass(TABLE_OF_FIGURES_STYLE);
    line.textContent = `${`${word} ${String(count)}`.trim()}${separator}${captionText(doc.child(index), numbers)}`;
    root.append(line);
  }
  if (count === 0) {
    const empty = owner.createElement('div');
    empty.className = STANZA_BLOCK_EMPTY_CLASS;
    empty.textContent = `No ${kind === 'figure' ? 'figures' : 'tables'} with a caption yet.`;
    root.append(empty);
  }
}

function draw(root: HTMLElement, node: EditorNode, doc: EditorNode, stylesheet: Stylesheet): void {
  const kind = String(node.attrs['kind']);
  if (kind === TOC_STANZA_KIND) drawToc(root, node, doc, stylesheet);
  else root.textContent = `Stanza block "${kind}"`;
}

export interface StanzaBlockViewOptions {
  /** The stylesheet in force, read whenever a block is drawn. */
  readonly stylesheet: () => Stylesheet;
}

export const StanzaBlockView = Extension.create<StanzaBlockViewOptions>({
  name: 'stanzaBlockView',
  addOptions: () => ({
    stylesheet: () => {
      throw new Error('StanzaBlockView needs a stylesheet.');
    },
  }),
  addProseMirrorPlugins() {
    const { stylesheet } = this.options;
    // The blocks that are on the screen, which the headings and the stylesheet can change.
    const drawn = new Map<NodeView, { root: HTMLElement; node: () => EditorNode }>();
    let drawnWith: Stylesheet | undefined;

    return [
      new Plugin({
        key: new PluginKey('stanza-block-view'),
        props: {
          nodeViews: {
            stanzaBlock: (initial, view) => {
              const root = view.dom.ownerDocument.createElement('div');
              root.className = STANZA_BLOCK_CLASS;
              let current = initial;
              draw(root, current, view.state.doc, stylesheet());
              const nodeView: NodeView = {
                dom: root,
                update: (next) => {
                  if (next.type !== current.type) return false;
                  current = next;
                  draw(root, current, view.state.doc, stylesheet());
                  return true;
                },
                ignoreMutation: () => true,
                destroy: () => {
                  drawn.delete(nodeView);
                },
              };
              drawn.set(nodeView, { root, node: () => current });
              return nodeView;
            },
          },
        },
        view: () => ({
          update: (view, previous) => {
            const sheet = stylesheet();
            if (view.state.doc === previous.doc && sheet === drawnWith) return;
            drawnWith = sheet;
            for (const { root, node } of drawn.values()) {
              draw(root, node(), view.state.doc, sheet);
            }
          },
        }),
      }),
    ];
  },
});

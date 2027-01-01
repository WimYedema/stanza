import { Extension } from '@tiptap/core';
import type { Node as EditorNode } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import type { NodeView } from '@tiptap/pm/view';
import { captionStyle, shownNumberText, type Stylesheet } from '@stanza/core';
import { editorNumberNames, editorNumbers } from './captions.js';
import { DRAWN_CLASS } from './drawn.js';
import type { EditorRecords } from './record-sections.js';
import { NUMBER_REF_CLASS } from './schema.js';

/**
 * How a reference whose text Stanza computes looks in the editor (ADRs 0102, 0133): the label and
 * number of its target, "Figure 3", or the number of a heading, "2.3", drawn from the document as it is now, never typed or stored. A target
 * without a number shows the text in brackets, marked, with the reason as its title.
 */

export const NUMBER_REF_MISSING_CLASS = 'stanza-number-ref-missing';

export const NUMBER_REF_CSS = (scope: string): string => `.${scope} .${NUMBER_REF_CLASS} {
  user-select: none;
}

.${scope} .${NUMBER_REF_CLASS}.${NUMBER_REF_MISSING_CLASS} {
  text-decoration: underline wavy #d16969;
}
`;

/** Text as the end of a sentence: a caption may already end in a full stop. */
const sentence = (text: string): string => (/[.!?]$/.test(text) ? text : `${text}.`);

interface Numbers {
  readonly numbers: ReadonlyMap<string, string>;
  /** "2.3 Pumps", by ID: what the tooltip names. */
  readonly names: ReadonlyMap<string, string>;
}

/** The text of the block before `pos`, a reference or other atom as one character. */
function textBefore(doc: EditorNode, pos: number | undefined): string {
  if (pos === undefined) return '';
  const $pos = doc.resolve(pos);
  return $pos.parent.textBetween(0, $pos.parentOffset, undefined, '\ufffc');
}

/** A figure's or table's "Figure 3" in lower case inside a sentence (ADR 0136). */
function inSentence(text: string, before: string, sheet: Stylesheet): string {
  const lowerInSentence = (sheet.referenceCase ?? 'sentence') === 'sentence';
  for (const kind of ['figure', 'table'] as const) {
    const { label } = captionStyle(sheet, kind);
    if (label.trim() !== '' && text.startsWith(`${label} `)) {
      return shownNumberText({ text, label, lowerInSentence }, before);
    }
  }
  return text;
}

function draw(
  root: HTMLElement,
  node: EditorNode,
  { numbers, names }: Numbers,
  before: string,
  sheet: Stylesheet,
): void {
  const target = String(node.attrs['target']);
  const found = numbers.get(target);
  const number = found === undefined ? undefined : inSentence(found, before, sheet);
  // The text of a computed reference is drawn content (ADR 0115).
  root.className = `${NUMBER_REF_CLASS} ${DRAWN_CLASS}`;
  root.classList.toggle(NUMBER_REF_MISSING_CLASS, number === undefined);
  root.textContent = number ?? String(node.attrs['label']);
  root.title =
    number === undefined
      ? 'This refers to nothing with a number in this document: no figure or table with a caption, and no numbered heading.'
      : `Refers to ${sentence(names.get(target) ?? number)} The number changes when that is renumbered.`;
}

export interface NumberRefViewOptions {
  /** The stylesheet in force, read whenever the numbers are drawn. */
  readonly stylesheet: () => Stylesheet;
  /** The records in the sections of the document, whose headings are never numbered. */
  readonly records: () => EditorRecords | undefined;
}

export const NumberRefView = Extension.create<NumberRefViewOptions>({
  name: 'numberRefView',
  addOptions: () => ({
    stylesheet: () => {
      throw new Error('NumberRefView needs a stylesheet.');
    },
    records: () => undefined,
  }),
  addProseMirrorPlugins() {
    const { stylesheet, records } = this.options;
    // The references on the screen, which a change anywhere in the document can renumber.
    const drawn = new Map<
      NodeView,
      { root: HTMLElement; node: () => EditorNode; pos: () => number | undefined }
    >();
    let numbers: Numbers = { numbers: new Map(), names: new Map() };
    let numberedFrom:
      { doc: EditorNode; sheet: Stylesheet; sections: EditorRecords | undefined } | undefined;
    const current = (doc: EditorNode): Numbers => {
      const sheet = stylesheet();
      const sections = records();
      if (
        numberedFrom?.doc !== doc ||
        numberedFrom.sheet !== sheet ||
        numberedFrom.sections !== sections
      ) {
        const found = editorNumbers(doc, sheet, sections);
        numbers = { numbers: found, names: editorNumberNames(doc, found) };
        numberedFrom = { doc, sheet, sections };
      }
      return numbers;
    };
    return [
      new Plugin({
        key: new PluginKey('stanza-number-ref-view'),
        props: {
          nodeViews: {
            numberRef: (initial, view, getPos) => {
              const root = view.dom.ownerDocument.createElement('span');
              let node = initial;
              const pos = (): number | undefined =>
                typeof getPos === 'function' ? getPos() : undefined;
              const redraw = (): void => {
                const { doc } = view.state;
                draw(root, node, current(doc), textBefore(doc, pos()), stylesheet());
              };
              redraw();
              const nodeView: NodeView = {
                dom: root,
                update: (next) => {
                  if (next.type !== node.type) return false;
                  node = next;
                  redraw();
                  return true;
                },
                ignoreMutation: () => true,
                destroy: () => {
                  drawn.delete(nodeView);
                },
              };
              drawn.set(nodeView, { root, node: () => node, pos });
              return nodeView;
            },
          },
        },
        view: () => ({
          update: (view) => {
            const before = numbers;
            const after = current(view.state.doc);
            if (after === before && drawn.size === 0) return;
            const { doc } = view.state;
            for (const { root, node, pos } of drawn.values()) {
              draw(root, node(), after, textBefore(doc, pos()), stylesheet());
            }
          },
        }),
      }),
    ];
  },
});

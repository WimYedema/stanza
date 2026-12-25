/**
 * Lead-ins in the editor (ADR 0189): the strong text at the start of a block whose style declares
 * the variant `lead-in`. It gets a class, by which the page's style sheet draws it in its own look
 * in place of that of strong; the document holds plain bold.
 */
import { Extension } from '@tiptap/core';
import type { Node as EditorNode } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { hasLeadIn, type Stylesheet } from '@stanza/core';
import { LEAD_IN_CLASS } from '@stanza/css';
import { leadInEnd } from './block-styles.js';
import type { EditorRecords } from './records-source.js';

export interface LeadInsOptions {
  readonly stylesheet: () => Stylesheet;
  readonly records: () => EditorRecords | undefined;
}

const KEY = new PluginKey<DecorationSet>('leadIns');

/** Asks the editor to draw the lead-ins again, after the stylesheet changed. */
export const LEAD_INS_META = KEY;

function decorate(
  doc: EditorNode,
  sheet: Stylesheet,
  records: EditorRecords | undefined,
): DecorationSet {
  // Most stylesheets have no lead-ins, and then a change costs nothing here.
  if (![...sheet.paragraphStyles.keys()].some((name) => hasLeadIn(sheet, name))) {
    return DecorationSet.empty;
  }
  const found: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    const end = leadInEnd(doc, pos, node, sheet, records);
    if (end !== undefined && end > pos + 1) {
      found.push(Decoration.inline(pos + 1, end, { class: LEAD_IN_CLASS }));
    }
    return false;
  });
  return DecorationSet.create(doc, found);
}

export const LeadIns = Extension.create<LeadInsOptions>({
  name: 'leadIns',
  addOptions: () => ({
    stylesheet: () => {
      throw new Error('The stylesheet is needed.');
    },
    records: () => undefined,
  }),
  addProseMirrorPlugins() {
    const { stylesheet, records } = this.options;
    return [
      new Plugin<DecorationSet>({
        key: KEY,
        state: {
          init: (_config, state) => decorate(state.doc, stylesheet(), records()),
          apply: (tr, old) =>
            tr.docChanged || tr.getMeta(KEY) === true
              ? decorate(tr.doc, stylesheet(), records())
              : old,
        },
        props: { decorations: (state) => KEY.getState(state) },
      }),
    ];
  },
});

import { Extension } from '@tiptap/core';
import { Plugin, PluginKey, type EditorState } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import type { Node as EditorNode } from '@tiptap/pm/model';
import {
  RECORD_HEADING_STYLE,
  numberHeadings,
  type Block,
  type Diagnostic,
  type HeadingLevel,
  type Stylesheet,
} from '@stanza/core';
import { styleOf } from './block-styles.js';
import { RECORDS_META, recordHeadingPositions, type EditorRecords } from './record-sections.js';
import { captionIndex, editorIndex } from './captions.js';

/**
 * What the editor shows beside the content and does not store in it (ADR 0057): the numbers of the
 * headings, as `numberHeadings` gives them, and a mark on the blocks that the checks of the
 * project have something to say about, with the messages as its tooltip. Both are decorations,
 * computed from the document, so they are never in the text.
 */

export const HEADING_NUMBER_CLASS = 'stanza-heading-number';
export const DIAGNOSTIC_CLASS = 'stanza-diagnostic';

interface State {
  readonly diagnostics: readonly Diagnostic[];
  readonly decorations: DecorationSet;
}

interface Meta {
  /** New diagnostics to show. */
  readonly diagnostics?: readonly Diagnostic[];
}

export const annotationsKey = new PluginKey<State>('stanza-annotations');

/** Recomputes the numbers, for example after the stylesheet has changed. */
export const REFRESH_ANNOTATIONS: Meta = {};

/** The headings of the top level as blocks of the model, which is all that the numbering reads. */
function headingBlocks(doc: EditorNode, records?: EditorRecords): Block[] {
  const blocks: Block[] = [];
  const recordHeadings = recordHeadingPositions(doc, records);
  doc.forEach((node, pos) => {
    if (node.type.name !== 'heading') {
      blocks.push({ type: 'paragraph', content: [] });
      return;
    }
    // A record heading has the style `record-heading`, which is never numbered (ADR 0126).
    const style = styleOf(node) ?? (recordHeadings.has(pos) ? RECORD_HEADING_STYLE : undefined);
    blocks.push({
      type: 'heading',
      level: Number(node.attrs['level']) as HeadingLevel,
      content: [],
      ...(style !== undefined ? { style } : {}),
    });
  });
  return blocks;
}

/** The block that a diagnostic is about: by its ID when it has one, else by its path. */
function blockOf(
  diagnostic: Diagnostic,
  doc: EditorNode,
  ids: ReadonlyMap<string, { node: EditorNode; pos: number }>,
): { node: EditorNode; pos: number } | undefined {
  const caption = /^blocks\[\d+\]\.caption/.test(diagnostic.path ?? '');
  if (diagnostic.nodeId !== undefined && !caption) return ids.get(diagnostic.nodeId);
  const index = /^blocks\[(\d+)\]/.exec(diagnostic.path ?? '')?.[1];
  if (index === undefined) return undefined;
  // A block of the document and its caption are two blocks in the editor (ADR 0102).
  const found = editorIndex(doc, Number(index));
  const node = found === undefined || !caption ? found : captionIndex(doc, found);
  if (node === undefined || node >= doc.childCount) return undefined;
  let pos = 0;
  for (let child = 0; child < node; child += 1) pos += doc.child(child).nodeSize;
  return { node: doc.child(node), pos };
}

function build(
  doc: EditorNode,
  stylesheet: Stylesheet,
  diagnostics: readonly Diagnostic[],
  records?: EditorRecords,
): DecorationSet {
  const found: Decoration[] = [];

  const labels = numberHeadings(
    { meta: { fields: {} }, blocks: headingBlocks(doc, records) },
    stylesheet,
  ).labels;
  let pos = 0;
  doc.forEach((node, _offset, index) => {
    const label = labels[index];
    if (label !== undefined) {
      found.push(
        Decoration.widget(
          pos + 1,
          (view) => {
            const span = view.dom.ownerDocument.createElement('span');
            span.className = HEADING_NUMBER_CLASS;
            span.setAttribute('contenteditable', 'false');
            span.textContent = label;
            return span;
          },
          { side: -1, key: `number:${label}`, ignoreSelection: true },
        ),
      );
    }
    pos += node.nodeSize;
  });

  if (diagnostics.length > 0) {
    const ids = new Map<string, { node: EditorNode; pos: number }>();
    doc.descendants((node, at) => {
      const id: unknown = node.attrs['id'];
      if (typeof id === 'string') ids.set(id, { node, pos: at });
    });
    const byBlock = new Map<number, { node: EditorNode; list: Diagnostic[] }>();
    for (const diagnostic of diagnostics) {
      const block = blockOf(diagnostic, doc, ids);
      if (block === undefined) continue;
      const entry = byBlock.get(block.pos) ?? { node: block.node, list: [] };
      entry.list.push(diagnostic);
      byBlock.set(block.pos, entry);
    }
    for (const [at, { node, list }] of byBlock) {
      const severity = list.some((d) => d.severity === 'error')
        ? 'error'
        : list.some((d) => d.severity === 'warning')
          ? 'warning'
          : 'info';
      found.push(
        Decoration.node(at, at + node.nodeSize, {
          class: `${DIAGNOSTIC_CLASS} ${DIAGNOSTIC_CLASS}-${severity}`,
          title: list.map((d) => d.message).join('\n'),
        }),
      );
    }
  }
  return DecorationSet.create(doc, found);
}

/**
 * The diagnostics of the checks that are about a node or a block it is in or holds: what the
 * inspector lists under Checks (ADR 0105).
 */
export function diagnosticsAt(state: EditorState, pos: number): readonly Diagnostic[] {
  const diagnostics = annotationsKey.getState(state)?.diagnostics ?? [];
  const node = state.doc.nodeAt(pos);
  if (diagnostics.length === 0 || node === null) return [];
  const ids = new Map<string, { node: EditorNode; pos: number }>();
  state.doc.descendants((child, at) => {
    const id: unknown = child.attrs['id'];
    if (typeof id === 'string') ids.set(id, { node: child, pos: at });
  });
  const end = pos + node.nodeSize;
  return diagnostics.filter((diagnostic) => {
    const block = blockOf(diagnostic, state.doc, ids);
    return block !== undefined && block.pos < end && pos < block.pos + block.node.nodeSize;
  });
}

/** A diagnostic and where its block starts, when the document has the block. */
export interface DiagnosticPlace {
  readonly diagnostic: Diagnostic;
  readonly pos?: number;
}

/**
 * Every diagnostic shown, with the block it is about: blocks in the order of the document, then
 * the diagnostics about no block, such as those of the metadata (ADR 0105, item 255).
 */
export function diagnosticPlaces(state: EditorState): readonly DiagnosticPlace[] {
  const diagnostics = annotationsKey.getState(state)?.diagnostics ?? [];
  if (diagnostics.length === 0) return [];
  const ids = new Map<string, { node: EditorNode; pos: number }>();
  state.doc.descendants((child, at) => {
    const id: unknown = child.attrs['id'];
    if (typeof id === 'string') ids.set(id, { node: child, pos: at });
  });
  const places = diagnostics.map((diagnostic): DiagnosticPlace => {
    const pos = blockOf(diagnostic, state.doc, ids)?.pos;
    return pos === undefined ? { diagnostic } : { diagnostic, pos };
  });
  // A stable sort: the order of the checks is kept within a block.
  return places.sort((a, b) => (a.pos ?? Infinity) - (b.pos ?? Infinity));
}

export interface AnnotationsOptions {
  /** The stylesheet in force, read whenever the numbers are computed. */
  readonly stylesheet: () => Stylesheet;
  /** The records in the sections of the document, whose headings are never numbered. */
  readonly records: () => EditorRecords | undefined;
}

export const Annotations = Extension.create<AnnotationsOptions>({
  name: 'annotations',
  addOptions: () => ({
    stylesheet: () => {
      throw new Error('Annotations needs a stylesheet.');
    },
    records: () => undefined,
  }),
  addProseMirrorPlugins() {
    const { stylesheet, records } = this.options;
    return [
      new Plugin<State>({
        key: annotationsKey,
        state: {
          init: (_config, state) => ({
            diagnostics: [],
            decorations: build(state.doc, stylesheet(), [], records()),
          }),
          apply: (tr, previous, _old, state) => {
            const meta = tr.getMeta(annotationsKey) as Meta | undefined;
            const redraw = tr.getMeta(RECORDS_META) === true;
            if (!tr.docChanged && meta === undefined && !redraw) return previous;
            const diagnostics = meta?.diagnostics ?? previous.diagnostics;
            return {
              diagnostics,
              decorations: build(state.doc, stylesheet(), diagnostics, records()),
            };
          },
        },
        props: { decorations: (state) => annotationsKey.getState(state)?.decorations },
      }),
    ];
  },
});

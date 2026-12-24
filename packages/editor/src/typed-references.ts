import type { Node as EditorNode } from '@tiptap/pm/model';
import {
  NOT_TEXT,
  findTypedReferences,
  headingKeyField,
  splitRecordHeading,
  typedTarget,
  type NodeId,
  type Stylesheet,
  type TypedReference,
  type TypedTargets,
} from '@stanza/core';
import { numberedCaptions } from './captions.js';
import { editorHeadingLabels } from './heading-labels.js';
import { recordsOf, type EditorRecords } from './record-sections.js';

/**
 * Typed numbers and keys in the editor (ADR 0135, item 352): "figure 3", "section 2.3" or "TB3"
 * written as text in a top-level block, with the target each names, for the hints. Keys of rows
 * come from the webview, which reads the tables of record types; keys of records in sections are
 * read here from their headings (ADR 0126).
 */

/** A typed number or key in the editor, where it is and what it names. */
export interface EditorTypedReference {
  readonly typed: TypedReference;
  /** Where the typed text starts and ends in the editor's document. */
  readonly from: number;
  readonly to: number;
  /** As typed: "figure 3". */
  readonly text: string;
  /** What a reference to it points at: `<id>`, or `<table id>/<key>` for a row. */
  readonly target: string;
}

/** The text of a block of text as the detector reads it, one character for each position. */
function textOf(block: EditorNode): string {
  let text = '';
  block.forEach((child) => {
    const skipped = child.marks.some(
      (mark) => mark.type.name === 'code' || mark.type.name === 'link',
    );
    if (child.isText && !skipped) text += child.text ?? '';
    else text += NOT_TEXT.repeat(child.nodeSize);
  });
  return text;
}

/** The keys of the records in sections whose headings hold them, with the ID of each heading. */
function recordKeys(doc: EditorNode, records: EditorRecords | undefined): Map<string, string> {
  const keys = new Map<string, string>();
  for (const record of recordsOf(doc, records)) {
    const { heading } = record.of.rule;
    if (heading === undefined || headingKeyField(heading) === undefined) continue;
    const key = splitRecordHeading(record.heading.textContent)?.key;
    const id: unknown = record.heading.attrs['id'];
    if (key !== undefined && typeof id === 'string') keys.set(key, id);
  }
  return keys;
}

/** The targets typed text can name in the editor's document, as `typedTargets` gives them. */
function editorTargets(
  doc: EditorNode,
  stylesheet: Stylesheet,
  records: EditorRecords | undefined,
  keys: ReadonlyMap<string, string>,
): TypedTargets {
  const figure = new Map<string, NodeId>();
  const table = new Map<string, NodeId>();
  const chapter = new Map<string, NodeId>();
  const section = new Map<string, NodeId>();
  const counts = { figure: 0, table: 0 };
  for (const owned of numberedCaptions(doc).values()) {
    counts[owned.kind] += 1;
    const id: unknown = doc.child(owned.owner).attrs['id'];
    if (typeof id === 'string') {
      (owned.kind === 'figure' ? figure : table).set(String(counts[owned.kind]), id as NodeId);
    }
  }
  const labels = editorHeadingLabels(doc, stylesheet, records);
  doc.forEach((node, _pos, index) => {
    const label = labels[index];
    const id: unknown = node.attrs['id'];
    if (label === undefined || typeof id !== 'string') return;
    (Number(node.attrs['level']) === 1 ? chapter : section).set(label, id as NodeId);
  });
  return {
    numbers: new Map([
      ['figure', figure],
      ['table', table],
      ['chapter', chapter],
      ['section', section],
    ]),
    keys,
  };
}

/**
 * The typed numbers and keys in the top-level blocks of `indexes` that name a target, in document
 * order. The targets are only worked out when there is text that could name one.
 */
export function typedReferencesIn(
  doc: EditorNode,
  indexes: Iterable<number>,
  stylesheet: Stylesheet,
  records: EditorRecords | undefined,
  rowKeys: ReadonlyMap<string, string>,
): EditorTypedReference[] {
  const keys = new Map([...rowKeys, ...recordKeys(doc, records)]);
  const keySet = new Set(keys.keys());
  const candidates: { typed: TypedReference; from: number; text: string; self?: string }[] = [];
  const wanted = new Set(indexes);
  doc.forEach((top, topPos, index) => {
    if (!wanted.has(index)) return;
    const tableId: unknown = top.type.name === 'table' ? top.attrs['id'] : undefined;
    const visit = (block: EditorNode, pos: number): void => {
      if (block.isTextblock) {
        if (block.type.spec.code === true) return;
        const text = textOf(block);
        // What the block itself is, which a key in it does not refer to (B-382): a heading by its
        // ID, and the key cell of a row by the row's target.
        const id: unknown = block.attrs['id'];
        const self =
          typeof tableId === 'string' && tableId !== ''
            ? `${tableId}/${text.trim()}`
            : block.type.name === 'heading' && typeof id === 'string' && id !== ''
              ? id
              : undefined;
        for (const typed of findTypedReferences(text, stylesheet, keySet)) {
          candidates.push({ typed, from: pos + 1, text, ...(self !== undefined ? { self } : {}) });
        }
        return;
      }
      block.forEach((child, offset) => {
        visit(child, pos + 1 + offset);
      });
    };
    visit(top, topPos);
  });
  if (candidates.length === 0) return [];
  const targets = editorTargets(doc, stylesheet, records, keys);
  return candidates.flatMap(({ typed, from, text, self }) => {
    const target = typedTarget(typed, targets);
    if (target === undefined || target === self) return [];
    return [
      {
        typed,
        from: from + typed.from,
        to: from + typed.to,
        text: text.slice(typed.from, typed.to),
        target,
      },
    ];
  });
}

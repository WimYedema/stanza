import type {
  Block,
  CellBlock,
  Document,
  DocumentMeta,
  Inline,
  ListItemBlock,
  MetaValue,
  PropertyReference,
} from './document.js';
import { documentSections, splitRecordHeading } from './document-types.js';
import { captionOf, drawnText } from './captions.js';
import { isNodeId } from './ids.js';
import { normalizeInlines } from './normalize.js';
import { parseRowTarget } from './references.js';
import { isRecordName, recordField, type RecordType } from './record-types.js';
import { formatValue, type ReferenceText, type ValueFormats } from './value-formats.js';
import type { PlainDataSet, PlainRecord } from './views.js';

/**
 * References that show a property (ADR 0178): a value of the document's own metadata, or with a
 * target the title of a heading, figure, table or record, or a field of a record, also in another
 * document. The value is computed when it is drawn or built, and never stored.
 */

/** What such a reference shows: a built-in value of a document, or a field by its name. */
export type PropertyName = PropertyReference['property'];

/** What identifies such a reference, without its words and marks. */
export type PropertyTarget = Pick<PropertyReference, 'property' | 'target'>;

const OWN = /^(title|authors|classification)$/;

const isTarget = (text: string): boolean => isNodeId(text) || parseRowTarget(text) !== undefined;

/** A target with its key as it is, since a key can be written in a URL in more than one way. */
function targetKey(target: string): string {
  const row = parseRowTarget(target);
  return row === undefined ? target : `${row.table}/${row.key}`;
}

/** What an atom such as `title:<id>` or `field:owner:<id>` names, after `keimeno:`; else undefined. */
export function parsePropertyAtom(atom: string): PropertyTarget | undefined {
  if (OWN.test(atom)) return { property: atom as PropertyName };
  const [kind, ...rest] = atom.split(':');
  if (kind === 'title') {
    const target = rest.join(':');
    return isTarget(target) ? { property: 'title', target } : undefined;
  }
  const [name = '', ...after] = rest;
  if (kind !== 'field' || !isRecordName(name)) return undefined;
  if (after.length === 0) return { property: `field:${name}` };
  const target = after.join(':');
  return isTarget(target) ? { property: `field:${name}`, target } : undefined;
}

/** The atom of a reference, as the file writes it after `keimeno:`. */
export const propertyAtom = ({ property, target }: PropertyTarget): string =>
  target === undefined ? property : `${property}:${target}`;

/** The words in brackets that name a property: `title`, or the name of the field. */
export const propertyLabel = (property: PropertyName): string => property.replace(/^field:/, '');

/** What a reference shows now, or why it shows nothing. */
export type PropertyText =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'empty'; readonly message: string }
  | { readonly kind: 'unknown'; readonly message: string };

/** Where the values come from, as they are now. */
export interface PropertySources {
  /** The metadata of the document that holds the reference, with the project's defaults. */
  readonly meta: DocumentMeta;
  /** The fields that the project declares for documents: one without a value is empty, not wrong. */
  readonly metaFields?: readonly string[];
  /** The text of each heading and caption of the project's documents, by the ID of its block. */
  readonly titles: ReadonlyMap<string, string>;
  /** The records of the project. */
  readonly sets: readonly PlainDataSet[];
  readonly formats?: ValueFormats;
  readonly reference?: ReferenceText;
}

interface RecordHere {
  readonly type: RecordType;
  readonly record: PlainRecord;
}

/** Gives what each reference shows. The records are indexed once, so make it once per state. */
export function propertyTexts(sources: PropertySources): (of: PropertyTarget) => PropertyText {
  const records = new Map<string, RecordHere>();
  for (const set of sources.sets) {
    for (const record of set.records) {
      const { nodeId, row } = record.source ?? {};
      if (nodeId === undefined) continue;
      const target = row === undefined ? nodeId : `${nodeId}/${row}`;
      if (!records.has(target)) records.set(target, { type: set.type, record });
    }
  }
  return ({ property, target }) => {
    if (target === undefined) return ownValue(property, sources);
    const found = records.get(targetKey(target));
    if (property === 'title') {
      const title = found?.record.values['title'];
      if (typeof title === 'string' && title !== '') return { kind: 'text', text: title };
      const text = sources.titles.get(target);
      if (text === undefined) {
        return {
          kind: 'unknown',
          message:
            found === undefined
              ? 'there is no heading, figure, table or record with a title there'
              : `a ${found.type.label} has no title; show one of its properties`,
        };
      }
      // The heading of a record may start with its ID, which is not its title (ADR 0126).
      const own = found === undefined ? text : (splitRecordHeading(text)?.title ?? text);
      return own === ''
        ? { kind: 'empty', message: 'it has no text' }
        : { kind: 'text', text: own };
    }
    const name = propertyLabel(property);
    if (found === undefined) {
      return { kind: 'unknown', message: 'what it points at has no properties' };
    }
    const field = recordField(found.type, name);
    if (field === undefined) {
      return { kind: 'unknown', message: `a ${found.type.label} has no property ${name}` };
    }
    if (field.type.kind === 'rich-text') {
      return {
        kind: 'unknown',
        message: `${field.label} can have paragraphs, which a line cannot show`,
      };
    }
    const value = found.record.values[name];
    if (value === undefined || value.length === 0) {
      return { kind: 'empty', message: `${field.label} has no value there` };
    }
    return {
      kind: 'text',
      text: formatValue(field.type, value, sources.formats, sources.reference),
    };
  };
}

function ownValue(property: PropertyName, { meta, metaFields }: PropertySources): PropertyText {
  const name = propertyLabel(property);
  const value: MetaValue | undefined = property.startsWith('field:')
    ? meta.fields[name]
    : meta[property as 'title' | 'authors' | 'classification'];
  const text = (typeof value === 'string' ? value : (value ?? []).join(', '))
    .replace(/\s+/g, ' ')
    .trim();
  if (text !== '') return { kind: 'text', text };
  const known = !property.startsWith('field:') || value !== undefined;
  return known || metaFields?.includes(name) === true
    ? { kind: 'empty', message: `this document has no ${name}` }
    : { kind: 'unknown', message: `a document has no property ${name}` };
}

/**
 * The text of the headings and captions of a document by the ID of their block, as they are drawn:
 * what a reference to its title shows.
 */
export function blockTitles(document: Document): ReadonlyMap<string, string> {
  const titles = new Map<string, string>();
  for (const { heading, text } of documentSections(document)) {
    if (heading.id !== undefined && !titles.has(heading.id)) titles.set(heading.id, text);
  }
  for (const block of document.blocks) {
    const caption = captionOf(block);
    if (caption === undefined || block.id === undefined || !isNodeId(block.id)) continue;
    titles.set(block.id, drawnText(caption, new Map()).trim());
  }
  return titles;
}

/**
 * The document with each reference that shows a property as its text, linked to its target: what a
 * build gets, never the file. One that shows nothing keeps its words, which its check reports.
 */
export function drawProperties(
  document: Document,
  read: (of: PropertyTarget) => PropertyText,
): Document {
  const inlines = (content: readonly Inline[]): readonly Inline[] => {
    if (!content.some((run) => run.type === 'property')) return content;
    return normalizeInlines(
      content.map((run): Inline => {
        if (run.type !== 'property') return run;
        const found = read(run);
        const text = found.kind === 'text' ? found.text : found.kind === 'empty' ? '' : run.label;
        const link =
          run.target === undefined ? [] : [{ type: 'link', href: `#${run.target}` } as const];
        return { type: 'text', text, marks: [...run.marks, ...link] };
      }),
    );
  };
  const visit = <B extends Block | ListItemBlock | CellBlock>(block: B): B => {
    switch (block.type) {
      case 'paragraph':
        return { ...block, content: inlines(block.content) };
      case 'list':
        return {
          ...block,
          items: block.items.map((item) => ({ ...item, blocks: item.blocks.map(visit) })),
        };
      case 'table': {
        const row = (cells: typeof block.header) =>
          cells.map((cell) => ({ ...cell, blocks: cell.blocks.map(visit) }));
        return { ...block, header: row(block.header), rows: block.rows.map(row) };
      }
      case 'note':
        return { ...block, blocks: block.blocks.map(visit) };
      default:
        return block;
    }
  };
  return { ...document, blocks: document.blocks.map(visit) };
}

/**
 * Changing the records in a document (ADR 0175): fields of a record in a section (ADR 0118) or in a
 * row of a typed table (ADR 0108), a new one, and one moved among the others (ADR 0185). Each gives
 * the document with the change, and leaves every other block as it is.
 */
import {
  HEADING_KEY,
  HEADING_KEY_SEPARATOR,
  titleField,
  checkRecordSet,
  documentSections,
  fieldLines,
  headingKeyField,
  inlineText,
  isEmptyValue,
  recordField,
  recordSections,
  splitRecordHeading,
  type Block,
  type CellBlock,
  type DataRecord,
  type Document,
  type FieldValue,
  type Heading,
  type HeadingLevel,
  type List,
  type ListItem,
  type ListItemBlock,
  type NodeId,
  type RecordArea,
  type RecordSection,
  type RecordType,
  type Table,
  type TableCell,
  commentsIn,
  withComments,
} from '@stanza/core';
import { parseRichText } from './parse.js';
import { completeRecordTable } from './record-tables.js';
import { sectionRecords } from './record-sections.js';
import { cellText, cellValue, matchColumns, splitList, tableRecords } from './records.js';

/** The records in the sections of a document: of its whole type, or under one heading. */
export interface SectionPlace {
  readonly document: Document;
  readonly area: RecordArea;
  readonly recordType: RecordType;
}

/** The records in the rows of the typed table with an ID, wherever in the document it is. */
export interface TablePlace {
  readonly document: Document;
  readonly table: NodeId;
  readonly recordType: RecordType;
}

/** The new values of some fields by their names; an empty value takes the field away. */
export type NewValues = Readonly<Record<string, FieldValue>>;

/** The document with the change, or why it cannot be made there. */
export type DocumentEdit =
  | { readonly ok: true; readonly document: Document }
  | { readonly ok: false; readonly message: string };

const no = (message: string): { readonly ok: false; readonly message: string } => ({
  ok: false,
  message,
});
const plain = (text: string): Heading['content'] => [{ type: 'text', text, marks: [] }];
const paragraph = (text: string): CellBlock => ({ type: 'paragraph', content: plain(text) });

/** A value as one line of text, or undefined when it cannot be one. */
function lineOf(value: FieldValue): string | undefined {
  const items = typeof value === 'string' ? [value] : value;
  const texts = items.map((item) => item.trim()).filter((item) => item !== '');
  // In a line the values of a list are separated by commas, so a value holds none.
  if (typeof value !== 'string' && texts.some((item) => item.includes(','))) return undefined;
  const text = texts.join(', ');
  return /[\r\n]/.test(text) ? undefined : text;
}

/** The index of the one record with a key, in the records as a set of the type has them. */
function indexOfKey(
  records: readonly DataRecord[],
  type: RecordType,
  key: string,
):
  { readonly ok: true; readonly index: number } | { readonly ok: false; readonly message: string } {
  const { set } = checkRecordSet({ name: type.name, type, records, writesKeys: true });
  const found = set.records.filter((record) => record.key === key);
  const [record] = found;
  if (record === undefined) return no(`There is no record ${key} here.`);
  return found.length > 1
    ? no(`${String(found.length)} records have the key ${key} here.`)
    : { ok: true, index: record.place - 1 };
}

// ---------------------------------------------------------------------------------------------
// Sections

/** What a section holds after a change: its heading, its list of fields and its text. */
interface SectionParts {
  readonly heading: Heading;
  readonly fields: readonly ListItem[];
  readonly body: readonly Block[];
}

/** The heading with its key and title changed; its marks stay when only the key changes. */
function newHeading(
  heading: Heading,
  before: { readonly key?: string; readonly title: string },
  after: { readonly key?: string; readonly title: string },
): Heading {
  if (before.key === after.key && before.title === after.title) return heading;
  const prefixOf = (key?: string): string => (key === undefined ? '' : key + HEADING_KEY_SEPARATOR);
  const [first, ...rest] = heading.content;
  const old = prefixOf(before.key);
  if (before.title === after.title && first?.type === 'text' && first.marks.length === 0) {
    if (first.text.startsWith(old)) {
      const content = [{ ...first, text: prefixOf(after.key) + first.text.slice(old.length) }];
      return { ...heading, content: [...content, ...rest] };
    }
  }
  return { ...heading, content: plain(prefixOf(after.key) + after.title) };
}

/**
 * The parts of a section with the new values, or why it cannot hold them. The field of the group is
 * left alone, since it is the heading above the section.
 */
function withSectionValues(
  place: SectionPlace,
  parts: SectionParts,
  values: NewValues,
):
  | { readonly ok: true; readonly parts: SectionParts }
  | { readonly ok: false; readonly message: string } {
  const { recordType } = place;
  const rule = place.area.records;
  const keyField = rule?.heading === undefined ? undefined : headingKeyField(rule.heading);
  const text = parts.heading.content.map(inlineText).join('');
  const split = keyField === undefined ? undefined : splitRecordHeading(text);
  const before =
    split === undefined ? { title: text.trim() } : { key: split.key, title: split.title };
  let { key, title }: { key?: string; title: string } = before;
  let { body, heading } = parts;
  const fields = parts.fields.map((item) => ({
    item,
    name: nameOf(item),
  }));

  for (const [name, value] of Object.entries(values)) {
    if (name === rule?.body) {
      if (parts.body.some((block) => block.type !== 'paragraph' && block.type !== 'list')) {
        return no(`The text of ${title} holds more than paragraphs and lists, so it stays.`);
      }
      const read = parseRichText(typeof value === 'string' ? value : value.join('\n\n'));
      if (!read.ok) return no(`${name}: ${read.message}`);
      // The author comments on the text stay with the text, or with the heading when it is gone.
      const comments = parts.body.flatMap(commentsIn);
      const [first, ...rest] = read.blocks;
      body = first === undefined ? [] : [withComments(first, comments), ...rest];
      if (first === undefined) heading = withComments(heading, comments);
      continue;
    }
    const line = lineOf(value);
    if (line === undefined) return no(`${name} is one line, and a value of a list has no comma.`);
    if (name === titleField(rule)) {
      if (line === '') return no('The title is the heading of the record, so it is not empty.');
      title = line;
    } else if (name === keyField) {
      if (!HEADING_KEY.test(line)) {
        return no(`"${line}" is no key for a heading: letters, an optional hyphen and digits.`);
      }
      key = line;
    } else if (name !== rule?.group?.field) {
      const at = fields.findIndex((each) => each.name === name);
      const item: ListItem = { blocks: [paragraph(`${name}: ${line}`)] };
      if (line === '') {
        if (at >= 0) fields.splice(at, 1);
      } else if (at >= 0) fields[at] = { item, name };
      else {
        // Before the first field that the type declares later; lines that are no field stay last.
        const rank = (each: string | undefined): number => {
          const index = recordType.fields.findIndex((field) => field.name === each);
          return index < 0 ? Infinity : index;
        };
        const next = fields.findIndex((each) => rank(each.name) > rank(name));
        fields.splice(next < 0 ? fields.length : next, 0, { item, name });
      }
    }
  }
  return {
    ok: true,
    parts: {
      heading: newHeading(heading, before, { ...(key !== undefined ? { key } : {}), title }),
      fields: fields.map((each) => each.item),
      body,
    },
  };
}

/** The field that a line of a list names, if it names one. */
function nameOf(item: ListItem): string | undefined {
  const [line] = fieldLines({ type: 'list', kind: 'bulleted', items: [item] });
  return line?.ok === true ? line.name : undefined;
}

function blocksOf(parts: SectionParts, list?: List): Block[] {
  const fields: Block[] =
    parts.fields.length === 0
      ? []
      : [{ ...(list ?? { type: 'list', kind: 'bulleted' }), items: parts.fields }];
  const heading =
    fields.length === 0 ? withComments(parts.heading, list?.comments ?? []) : parts.heading;
  return [heading, ...fields, ...parts.body];
}

const replaceBlocks = (
  document: Document,
  start: number,
  end: number,
  blocks: readonly Block[],
): DocumentEdit => ({
  ok: true,
  document: {
    ...document,
    blocks: [...document.blocks.slice(0, start), ...blocks, ...document.blocks.slice(end)],
  },
});

/** The index after the last block of a section, with all that is under its heading. */
const endOf = (section: { readonly index: number; readonly blocks: readonly Block[] }): number =>
  section.index + 1 + section.blocks.length;

/** Where a record goes in the group of a name: at its end; or why there is none. */
function endOfGroup(
  { document, area }: SectionPlace,
  name: FieldValue | undefined,
): { readonly ok: true; readonly at: number } | { readonly ok: false; readonly message: string } {
  const rule = area.records?.group;
  if (rule === undefined) return no('The records here have no groups.');
  const all = documentSections(document);
  const top = all.find((each) => area.under !== undefined && each.heading.id === area.under);
  const headings = all.filter(
    (each) =>
      each.heading.level === rule.level &&
      (top === undefined || (each.index > top.index && each.index < endOf(top))),
  );
  const group = lineOf(name ?? '');
  const under = headings.find((each) => each.text === group);
  if (group === undefined || group === '' || under === undefined) {
    return no(
      `${rule.field} says which heading the record goes under, and there is none "${group ?? ''}"; there are ${headings.map((each) => each.text).join(', ')}.`,
    );
  }
  return { ok: true, at: endOf(under) };
}

/** The document with the blocks from `start` to before `end` replaced, and put before `at`. */
function moveBlocks(
  document: Document,
  start: number,
  end: number,
  at: number,
  blocks: readonly Block[],
): DocumentEdit {
  if (at >= start && at <= end) return replaceBlocks(document, start, end, blocks);
  const all = document.blocks;
  const moved =
    at < start
      ? [...all.slice(0, at), ...blocks, ...all.slice(at, start), ...all.slice(end)]
      : [...all.slice(0, start), ...all.slice(end, at), ...blocks, ...all.slice(at)];
  return { ok: true, document: { ...document, blocks: moved } };
}

/**
 * Sets fields of the record with a key: in its heading, its list of fields or its text. A new value
 * of the field of its group moves it, whole, to the end of that group (ADR 0185).
 */
export function setSectionRecord(
  place: SectionPlace,
  key: string,
  values: NewValues,
): DocumentEdit {
  const { document, area, recordType } = place;
  const { records } = sectionRecords(document, area, recordType);
  const found = indexOfKey(records, recordType, key);
  if (!found.ok) return found;
  const section = recordSections(document, area)[found.index];
  if (section === undefined) return no(`There is no record ${key} here.`);
  const edited = withSectionValues(
    place,
    { heading: section.heading, fields: section.fields?.items ?? [], body: section.body },
    values,
  );
  if (!edited.ok) return edited;
  const end = endOf(section);
  const blocks = blocksOf(edited.parts, section.fields);
  const field = area.records?.group?.field;
  const group = field === undefined ? undefined : values[field];
  if (group === undefined || lineOf(group) === (section.group ?? '')) {
    return replaceBlocks(document, section.index, end, blocks);
  }
  const target = endOfGroup(place, group);
  return target.ok ? moveBlocks(document, section.index, end, target.at, blocks) : target;
}

/** The index of the heading that a section is under: the nearest above it of a higher level. */
function headingAbove(document: Document, section: RecordSection): number {
  for (let index = section.index - 1; index >= 0; index -= 1) {
    const block = document.blocks[index];
    if (block?.type === 'heading' && block.level < section.heading.level) return index;
  }
  return -1;
}

/**
 * Moves the record with a key to before another, or to the end of its group: the whole section, with
 * all that is under its heading (ADR 0185). It stays in its group, and under its heading.
 */
export function moveSectionRecord(place: SectionPlace, key: string, before?: string): DocumentEdit {
  const { document, area, recordType } = place;
  const { records } = sectionRecords(document, area, recordType);
  const sections = recordSections(document, area);
  const find = (wanted: string) => {
    const found = indexOfKey(records, recordType, wanted);
    const section = found.ok ? sections[found.index] : undefined;
    return found.ok ? (section ?? no(`There is no record ${wanted} here.`)) : found;
  };
  const section = find(key);
  if ('ok' in section) return section;
  const above = headingAbove(document, section);
  const beside = sections.filter((each) => headingAbove(document, each) === above);
  let at = endOf(beside.at(-1) ?? section);
  if (before !== undefined) {
    const next = find(before);
    if ('ok' in next) return next;
    if (!beside.includes(next)) {
      const field = area.records?.group?.field;
      return no(
        field === undefined || next.group === section.group
          ? `${before} is under another heading, and a record moves only under its own.`
          : `${before} is in another group. Change the ${recordField(recordType, field)?.label ?? field} of ${key} to move it there.`,
      );
    }
    at = next.index;
  }
  const end = endOf(section);
  return moveBlocks(document, section.index, end, at, document.blocks.slice(section.index, end));
}

/**
 * Adds a record as a new section, with `id` for its heading. It comes after the last record of the
 * group that its values name, or after the last record when the type has no groups. Its key, when
 * the type has a key field, is among the values.
 */
export function addSectionRecord(place: SectionPlace, id: NodeId, values: NewValues): DocumentEdit {
  const { document, area } = place;
  const rule = area.records;
  if (rule === undefined) return no(`Documents of the type ${area.name} hold no records.`);
  const sections = recordSections(document, area);
  // After the last record, else at the end of the section that holds them, or of the document.
  const last =
    sections.at(-1) ??
    documentSections(document).find(
      (each) => area.under !== undefined && each.heading.id === area.under,
    );
  if (last === undefined && area.under !== undefined)
    return no('The section is not here any more.');

  let at = last === undefined ? document.blocks.length : endOf(last);
  if (rule.group !== undefined) {
    const target = endOfGroup(place, values[rule.group.field]);
    if (!target.ok) return target;
    at = target.at;
  }
  const heading: Heading = { type: 'heading', level: rule.level as HeadingLevel, id, content: [] };
  if (isEmptyValue(values[titleField(rule)])) {
    return no(`A new record needs a ${titleField(rule)}, which is its heading.`);
  }
  const made = withSectionValues(place, { heading, fields: [], body: [] }, values);
  return made.ok ? replaceBlocks(document, at, at, blocksOf(made.parts)) : made;
}

// ---------------------------------------------------------------------------------------------
// Tables

/** The blocks with the table with an ID changed, also one in a list item. */
function mapTable<T extends Block | ListItemBlock>(
  blocks: readonly T[],
  id: NodeId,
  change: (table: Table) => Table,
): T[] {
  return blocks.map((block): T => {
    if (block.type === 'table') return block.id === id ? (change(block) as T) : block;
    if (block.type !== 'list') return block;
    return {
      ...block,
      items: block.items.map((item) => ({
        ...item,
        blocks: mapTable(item.blocks, id, change),
      })),
    };
  });
}

function findTable(blocks: readonly (Block | ListItemBlock)[], id: NodeId): Table | undefined {
  for (const block of blocks) {
    if (block.type === 'table' && block.id === id) return block;
    if (block.type !== 'list') continue;
    for (const item of block.items) {
      const found = findTable(item.blocks, id);
      if (found !== undefined) return found;
    }
  }
  return undefined;
}

/** A row with the new values in their cells, or why it cannot hold them. */
function withRowValues(
  table: Table,
  type: RecordType,
  row: readonly TableCell[],
  values: NewValues,
):
  | { readonly ok: true; readonly row: readonly TableCell[] }
  | { readonly ok: false; readonly message: string } {
  const columns = matchColumns(table.header.map(cellText), type);
  const cells = [...row];
  for (const [name, value] of Object.entries(values)) {
    const at = columns.findIndex((each) => each.kind === 'field' && each.field.name === name);
    const field = recordField(type, name);
    if (at < 0 || field === undefined) {
      if (isEmptyValue(value)) continue;
      return no(`The table has no column for ${name}.`);
    }
    if (field.type.kind === 'rich-text') {
      const read = parseRichText(typeof value === 'string' ? value : value.join('\n\n'));
      if (!read.ok) return no(`${name}: ${read.message}`);
      cells[at] = { blocks: read.blocks };
      continue;
    }
    const line = lineOf(value);
    if (line === undefined) return no(`${name} is one line, and a value of a list has no comma.`);
    // A list written as bullets in the cell stays so when it holds the same values.
    const held = cellValue(field, cells[at] ?? { blocks: [] });
    const same =
      field.type.kind === 'list'
        ? JSON.stringify(held) === JSON.stringify(splitList(line))
        : held === line;
    if (!same) cells[at] = { blocks: line === '' ? [] : [paragraph(line)] };
  }
  return { ok: true, row: cells };
}

/** Sets fields of the record with a key in the cells of its row. */
export function setTableRecord(place: TablePlace, key: string, values: NewValues): DocumentEdit {
  const { document, recordType } = place;
  const table = findTable(document.blocks, place.table);
  if (table === undefined) return no('The table is not here any more.');
  if (table.form !== undefined) return no('A form is not changed this way yet.');
  const found = indexOfKey(tableRecords(table, recordType), recordType, key);
  if (!found.ok) return found;
  const edited = withRowValues(table, recordType, table.rows[found.index] ?? [], values);
  if (!edited.ok) return edited;
  const change = (each: Table): Table => ({
    ...each,
    rows: each.rows.map((row, index) => (index === found.index ? edited.row : row)),
  });
  return {
    ok: true,
    document: { ...document, blocks: mapTable(document.blocks, place.table, change) },
  };
}

/**
 * Adds a record as the last row, with `id` for its key when the type has no key field. Its key,
 * when the type has one, is among the values.
 */
export function addTableRecord(place: TablePlace, id: NodeId, values: NewValues): DocumentEdit {
  const { document, recordType } = place;
  const table = findTable(document.blocks, place.table);
  if (table === undefined) return no('The table is not here any more.');
  if (table.form !== undefined) return no('A form is not changed this way yet.');
  const edited = withRowValues(
    table,
    recordType,
    table.header.map((): TableCell => ({ blocks: [] })),
    values,
  );
  if (!edited.ok) return edited;
  const rows = tableRecords(table, recordType);
  if (recordType.key === undefined && rows.some((record) => record.key === undefined)) {
    return no('The table has rows without a key; run stanza format --assign-ids first.');
  }
  const change = (each: Table): Table => {
    const longer = { ...each, rows: [...each.rows, edited.row] };
    // Only the new row has no key, so only it gets one.
    return recordType.key === undefined
      ? completeRecordTable(longer, recordType, { generateKey: () => id }).table
      : longer;
  };
  return {
    ok: true,
    document: { ...document, blocks: mapTable(document.blocks, place.table, change) },
  };
}

/** Moves the row of the record with a key to before that of another, or to the end (ADR 0185). */
export function moveTableRecord(place: TablePlace, key: string, before?: string): DocumentEdit {
  const { document, recordType } = place;
  const table = findTable(document.blocks, place.table);
  if (table === undefined) return no('The table is not here any more.');
  if (table.form !== undefined) return no('A form holds one record, so there is none to move.');
  const records = tableRecords(table, recordType);
  const found = indexOfKey(records, recordType, key);
  if (!found.ok) return found;
  const next = before === undefined ? undefined : indexOfKey(records, recordType, before);
  if (next?.ok === false) return next;
  const change = (each: Table): Table => ({
    ...each,
    rows: withMoved(each.rows, found.index, next?.index ?? each.rows.length),
  });
  return {
    ok: true,
    document: { ...document, blocks: mapTable(document.blocks, place.table, change) },
  };
}

/** The items with the one at `from` put before the one at `to`, or last when that is their number. */
export function withMoved<T>(items: readonly T[], from: number, to: number): readonly T[] {
  const moved = items.slice(from, from + 1);
  const rest = [...items.slice(0, from), ...items.slice(from + 1)];
  const at = to > from ? to - 1 : to;
  return [...rest.slice(0, at), ...moved, ...rest.slice(at)];
}

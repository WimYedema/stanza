import {
  HEADING_KEY,
  HEADING_KEY_SEPARATOR,
  KEY_FIELD_NAME,
  RECORD_TITLE_FIELD,
  collectBlockIds,
  documentSections,
  fieldLines,
  inlineText,
  isNodeId,
  plainCell,
  recordAreas,
  recordSections,
  rowTarget,
  splitRecordHeading,
  titleField,
  type Block,
  type CellBlock,
  type Document,
  type DocumentSection,
  type DocumentType,
  type Heading,
  type HeadingLevel,
  type HeadingRecords,
  type Inline,
  type ListItem,
  type NodeId,
  type RawValue,
  type RecordField,
  type RecordSection,
  type RecordType,
  type Table,
  type TableCell,
  commentsIn,
  withComments,
  withoutComments,
} from '@stanza/core';
import { parseDocument } from './parse.js';
import { sectionRecords, withoutHeadingKey } from './record-sections.js';
import { cellText, cellValue, matchColumns, tableRecords, type Column } from './records.js';
import { titleSaid } from './section-data.js';
import { serializeCellMarkdown, serializeDocument } from './serialize.js';

/**
 * A table of data as sections with properties, and back (ADR 0179): the document in the other form,
 * with the new target of each reference to a record, or what is in the way. Nothing is written
 * here. Each plan is read back as the project will read it, so that a value that the other form
 * would change stops it.
 */

/** What both need of the project. */
export interface RecordFormContext {
  readonly recordTypes: readonly RecordType[];
  readonly documentTypes: readonly DocumentType[];
  /** The set of the records afterwards, when it is not the one named after their type. */
  readonly set?: string;
  /** A new ID, for a heading or a table. */
  readonly generate: () => NodeId;
}

export interface Refused {
  readonly refused: string;
}

/** What both plans say. */
interface RecordFormPlan {
  readonly document: Document;
  /** How many records there are. */
  readonly records: number;
  /** The new target of each reference, as a reference writes them. */
  readonly targets: ReadonlyMap<string, string>;
  /** The IDs of blocks that are gone, at which a reference would point in vain. */
  readonly gone: readonly NodeId[];
  /** The field that holds the title of the records. */
  readonly title: string;
}

/** Which column a section's heading and its text come from. */
export interface SectionColumns {
  readonly title: string;
  /** The field of the text under the heading; none when every other column is a property. */
  readonly body?: string;
}

/** The columns that the heading and the text can come from, with those to start with. */
export interface SectionColumnChoices {
  readonly titles: readonly RecordField[];
  readonly bodies: readonly RecordField[];
  /** Whether the text can be left out: not when a column has paragraphs already. */
  readonly bodyOptional: boolean;
  readonly start: SectionColumns;
}

export interface TableAsSections extends RecordFormPlan {
  /** The heading above the sections: its ID, its text, and whether it is new. */
  readonly under: NodeId;
  readonly heading: string;
  readonly added: boolean;
  /** How many blocks after the table now come before the new heading. */
  readonly moved: number;
  /** The field that becomes text with paragraphs in the type. */
  readonly richer?: string;
}

export interface SectionsAsTable extends RecordFormPlan {
  /** The ID of the new table. */
  readonly table: NodeId;
}

/** From this many characters, a column of text is one to be written under a heading. */
const LONG = 60;

const refuse = (refused: string): Refused => ({ refused });
const text = (value: string): Inline => ({ type: 'text', text: value, marks: [] });
const textCell = (value: string): TableCell => plainCell(value === '' ? [] : [text(value)]);
const headingText = (heading: Heading): string => heading.content.map(inlineText).join('').trim();

// ---------------------------------------------------------------------------------------------
// The columns

const fieldsOf = (columns: readonly Column[]): RecordField[] =>
  columns.flatMap((column) => (column.kind === 'field' ? [column.field] : []));

/**
 * The columns of a table of data that can be the heading and the text of its sections. The heading
 * starts as the field `title`, else as the first column of text; the text as the column with
 * paragraphs, else as the one with the longest text, when that is long. Undefined when the table
 * has no column of text that can be a heading.
 */
export function sectionColumns(table: Table, type: RecordType): SectionColumnChoices | undefined {
  const fields = fieldsOf(matchColumns(table.header.map(cellText), type));
  const titles = fields.filter((field) => field.type.kind === 'text' && field.name !== type.key);
  const first = titles.find((field) => field.name === RECORD_TITLE_FIELD) ?? titles[0];
  if (first === undefined) return undefined;
  const rich = fields.filter((field) => field.type.kind === 'rich-text');
  if (rich[0] !== undefined) {
    const start = { title: first.name, body: rich[0].name };
    return { titles, bodies: rich, bodyOptional: false, start };
  }
  const columns = matchColumns(table.header.map(cellText), type);
  const longest = (field: RecordField): number => {
    const at = columns.findIndex((column) => column.kind === 'field' && column.field === field);
    return Math.max(0, ...table.rows.map((row) => cellText(row[at] ?? { blocks: [] }).length));
  };
  const [long] = titles
    .filter((field) => field !== first && longest(field) >= LONG)
    .sort((a, b) => longest(b) - longest(a));
  return {
    titles,
    bodies: titles,
    bodyOptional: true,
    start: { title: first.name, ...(long !== undefined ? { body: long.name } : {}) },
  };
}

// ---------------------------------------------------------------------------------------------
// Reading back

/** A value as it is compared: a list by its items, and nothing for an empty one. */
const comparable = (value: RawValue | undefined): string =>
  value === undefined || value === null
    ? ''
    : Array.isArray(value)
      ? value.join('\n')
      : String(value).trim();

/** The first field whose value the two records do not share. */
function changedField(
  type: RecordType,
  before: ReadonlyMap<string, RawValue>,
  after: ReadonlyMap<string, RawValue> | undefined,
): RecordField | undefined {
  return type.fields.find(
    (field) => comparable(before.get(field.name)) !== comparable(after?.get(field.name)),
  );
}

/** The document as a file gives it: what the project will read. */
const reread = (document: Document): Document =>
  parseDocument(serializeDocument(document)).document;

/** The IDs of the blocks that only the first document has. */
function goneIds(
  before: Document,
  after: Document,
  targets: ReadonlyMap<string, string>,
): NodeId[] {
  const left = new Set(collectBlockIds(after).map(({ id }) => id));
  return collectBlockIds(before)
    .map(({ id }) => id)
    .filter((id) => !left.has(id) && !targets.has(id));
}

// ---------------------------------------------------------------------------------------------
// A table becomes sections

/** Where the sections go: the blocks around them, and the heading above. */
interface SectionsPlace {
  readonly before: readonly Block[];
  readonly heading: Heading & { readonly id: NodeId };
  readonly after: readonly Block[];
  readonly added: boolean;
  readonly moved: number;
}

/**
 * The place of the sections of the table at `at`. The heading above it holds them when the table is
 * all there is under it and has no caption; else the table gets a heading of its own, one level
 * lower, after what follows the table up to the next heading.
 */
function sectionsPlace(
  document: Document,
  at: number,
  table: Table & { readonly id: NodeId },
  label: string,
  generate: () => NodeId,
): SectionsPlace | Refused {
  const { blocks } = document;
  const all = documentSections(document);
  const holding = all.filter((s) => s.index < at && at <= s.index + s.blocks.length);
  const above: DocumentSection | undefined = holding.at(-1);
  const records = holding.find((section) => section.heading.records !== undefined);
  if (records !== undefined) {
    return refuse(
      `The table is in "${records.text}", whose sections have properties already, and a section with properties holds no others.`,
    );
  }
  const caption = table.caption ?? [];
  if (above?.blocks.length === 1 && caption.length === 0) {
    const heading = { ...above.heading, id: above.heading.id ?? generate() };
    if (heading.level === 6) {
      return refuse(`"${above.text}" is a heading of level 6, and there are none below it.`);
    }
    return {
      before: blocks.slice(0, above.index),
      heading,
      after: blocks.slice(at + 1),
      added: false,
      moved: 0,
    };
  }
  const level = (above?.heading.level ?? 0) + 1;
  if (level >= 6) {
    return refuse(
      `The sections would be headings of level ${String(level + 1)}, and the lowest is 6. Move the table under a higher heading first.`,
    );
  }
  const next = blocks.findIndex((block, index) => index > at && block.type === 'heading');
  const end = next < 0 ? blocks.length : next;
  const following = blocks[end];
  if (following?.type === 'heading' && following.level > level) {
    return refuse(
      `"${headingText(following)}" comes after the table, and would be in the last of the sections. Give it a higher level first.`,
    );
  }
  return {
    before: [...blocks.slice(0, at), ...blocks.slice(at + 1, end)],
    heading: {
      type: 'heading',
      level: level as HeadingLevel,
      // The new heading takes the place of the table, so what points at the table points at it.
      id: table.id,
      content: caption.length > 0 ? caption : [text(label)],
    },
    after: blocks.slice(end),
    added: true,
    moved: end - at - 1,
  };
}

/** The cell as one line of content, or undefined when it is more than that. */
function lineOf(cell: TableCell, field: RecordField): readonly Inline[] | undefined {
  if (field.type.kind === 'list') {
    const value = cellValue(field, cell);
    return Array.isArray(value) && value.length > 0 ? [text(value.join(', '))] : [];
  }
  const [only, ...rest] = cell.blocks;
  if (only === undefined) return [];
  if (rest.length > 0 || only.type !== 'paragraph') return undefined;
  if (only.content.some((run) => inlineText(run).includes('\n'))) return undefined;
  // A key is written as text, as `stanza format` does.
  return field.type.kind === 'reference' ? [text(cellText(cell))] : only.content;
}

/**
 * The table of data `id` as sections (ADR 0179): a heading for each row, its other columns as
 * properties, and a column as its text.
 */
export function tableAsSections(
  document: Document,
  id: NodeId,
  columns: SectionColumns,
  context: RecordFormContext,
): TableAsSections | Refused {
  const at = document.blocks.findIndex((block) => block.type === 'table' && block.id === id);
  const table = document.blocks[at];
  if (table?.type !== 'table') {
    return refuse('The table is not in the document any more, or it is in a list.');
  }
  const type = context.recordTypes.find((each) => each.name === table.recordType);
  if (type === undefined) return refuse('The table has no record type.');
  if (table.rows.length === 0) return refuse('The table has no rows.');
  const matched = matchColumns(table.header.map(cellText), type);
  const unknown = matched.find((column) => column.kind === 'unknown');
  if (unknown?.kind === 'unknown') {
    return refuse(`The column "${unknown.name}" is no property of ${type.label}.`);
  }
  const byHand = matched.find((column, index) => table.fill?.[index] === 'by-hand');
  if (byHand?.kind === 'field') {
    return refuse(
      `The column ${byHand.field.label} is filled in by hand, and a section has no space for that.`,
    );
  }
  const place = sectionsPlace(document, at, { ...table, id }, type.label, context.generate);
  if ('refused' in place) return place;

  const title = type.fields.find((field) => field.name === columns.title);
  const body = type.fields.find((field) => field.name === columns.body);
  if (title === undefined || title === body) return refuse('Choose a column for the headings.');
  const richer = body !== undefined && body.type.kind !== 'rich-text' ? body.name : undefined;
  const typed: RecordType =
    richer === undefined
      ? type
      : {
          ...type,
          fields: type.fields.map((field) =>
            field.name === richer ? { ...field, type: { kind: 'rich-text' } } : field,
          ),
        };
  const severalTexts = typed.fields.filter((field) => field.type.kind === 'rich-text').length > 1;
  const records: HeadingRecords = {
    type: type.name,
    ...(context.set !== undefined ? { set: context.set } : {}),
    ...(severalTexts && body !== undefined ? { body: body.name } : {}),
    // The heading of a type with a field `title` is that field, unless another was chosen.
    ...titleSaid(title.name),
  };

  const column = (field: RecordField): number =>
    matched.findIndex((each) => each.kind === 'field' && each.field.name === field.name);
  const own = matched.findIndex((each) => each.kind === 'key');
  const keyed = type.fields.find((field) => field.name === type.key);
  const used = new Set<string>(collectBlockIds(document).map((block) => block.id));
  const fresh = (): NodeId => {
    let made = context.generate();
    while (used.has(made)) made = context.generate();
    used.add(made);
    return made;
  };
  const keys = new Set<string>();
  const targets = new Map<string, string>();
  targets.set(id, place.heading.id);
  const sections: Block[] = [];
  for (const [index, row] of table.rows.entries()) {
    const cell = (field: RecordField): TableCell => row[column(field)] ?? { blocks: [] };
    const shown = cellText(cell(title));
    const name = `Row ${String(index + 1)}${shown === '' ? '' : ` ("${shown}")`}`;
    const key = keyed === undefined ? cellText(row[own] ?? { blocks: [] }) : cellText(cell(keyed));
    if (keyed !== undefined && !HEADING_KEY.test(key)) {
      return refuse(
        key === ''
          ? `${name} has no ${keyed.label}, which its heading starts with.`
          : `${name} has the ${keyed.label} "${key}", which a heading cannot start with: that is letters, an optional hyphen and digits, such as REQ-1.`,
      );
    }
    if (key !== '' && keys.has(key)) return refuse(`${name} has the ID of another row.`);
    keys.add(key);
    const line = lineOf(cell(title), title);
    if (line === undefined || line.some((run) => run.type === 'property')) {
      return refuse(
        `${name} has a ${title.label} that a heading cannot hold: it is one line, without a reference that shows a property.`,
      );
    }
    if (shown === '') return refuse(`${name} has no ${title.label}, which is its heading.`);
    // Stanza's own key, which no one sees, is the bookmark of the heading.
    const ownId = keyed === undefined && isNodeId(key) && !used.has(key) ? key : undefined;
    const headingId = ownId ?? fresh();
    used.add(headingId);
    if (key !== '') targets.set(rowTarget(id, key), headingId);
    sections.push({
      type: 'heading',
      level: (place.heading.level + 1) as HeadingLevel,
      id: headingId,
      content: keyed === undefined ? line : [text(key + HEADING_KEY_SEPARATOR), ...line],
    });
    const items: ListItem[] = [];
    for (const field of type.fields) {
      if (field === title || field === body || field === keyed || column(field) < 0) continue;
      const value = lineOf(cell(field), field);
      if (value === undefined) {
        return refuse(
          `${name} has more than one line in ${field.label}, and a property is one line.`,
        );
      }
      if (value.length === 0) continue;
      items.push({ blocks: [{ type: 'paragraph', content: [text(`${field.name}: `), ...value] }] });
    }
    if (items.length > 0) sections.push({ type: 'list', kind: 'bulleted', items });
    if (body === undefined) continue;
    const under = cell(body).blocks;
    if (under[0]?.type === 'list' && under[0].kind === 'bulleted') {
      return refuse(
        `${name} starts its ${body.label} with a list, which would be read as its properties. Put a sentence before it.`,
      );
    }
    sections.push(...under);
  }
  const after = reread({
    ...document,
    blocks: [
      ...place.before,
      // The heading has the author comments of the table now.
      withComments({ ...place.heading, records }, table.comments ?? []),
      ...sections,
      ...place.after,
    ],
  });

  // Read as the project will: the same records, or the row in the way.
  const { areas, problems } = recordAreas(after, {
    recordTypes: context.recordTypes.map((each) => (each === type ? typed : each)),
    documentTypes: context.documentTypes,
  });
  const area = areas.find((each) => each.under === place.heading.id);
  if (area === undefined) {
    const problem = problems.find((each) => each.nodeId === place.heading.id) ?? problems[0];
    return refuse(problem?.message ?? 'These sections cannot have properties here.');
  }
  const read = sectionRecords(after, area, typed).records;
  for (const [index, record] of tableRecords(table, type).entries()) {
    const values = new Map(record.values);
    if (body !== undefined) {
      const cell = table.rows[index]?.[column(body)] ?? { blocks: [] };
      values.set(body.name, serializeCellMarkdown(cell));
    }
    const changed = changedField(typed, values, read[index]?.values);
    if (changed === undefined) continue;
    const shown = cellText(table.rows[index]?.[column(title)] ?? { blocks: [] });
    return refuse(
      `Row ${String(index + 1)} ("${shown}") has something in ${changed.label} that a section cannot hold.`,
    );
  }
  return {
    document: after,
    records: table.rows.length,
    targets,
    gone: goneIds(document, after, targets),
    title: title.name,
    under: place.heading.id,
    heading: headingText(place.heading),
    added: place.added,
    moved: place.moved,
    ...(richer !== undefined ? { richer } : {}),
  };
}

// ---------------------------------------------------------------------------------------------
// Sections become a table

const isCellBlock = (block: Block): block is CellBlock =>
  block.type === 'paragraph' || block.type === 'list';

/** The content of a line of a list without `name: ` in front. */
function valueOf(item: ListItem, name: string): readonly Inline[] {
  const [only] = item.blocks;
  if (only?.type !== 'paragraph') return [];
  let left = `${name}:`.length;
  const content: Inline[] = [];
  for (const run of only.content) {
    const shown = inlineText(run);
    if (left > 0 && shown.length <= left) left -= shown.length;
    else if (left > 0 && run.type === 'text') {
      content.push({ ...run, text: run.text.slice(left) });
      left = 0;
    } else content.push(run);
  }
  const [first, ...rest] = content;
  return first?.type === 'text' ? [{ ...first, text: first.text.trimStart() }, ...rest] : content;
}

/** What a section holds that a row cannot, said with its name. */
function inTheWay(section: RecordSection, type: RecordType, hasBody: boolean): string | undefined {
  const name = `"${section.text}"`;
  const names = new Set<string>();
  for (const line of section.fields === undefined ? [] : fieldLines(section.fields)) {
    if (!line.ok) return `${name} has the line "${line.text}", which is no property.`;
    if (type.fields.every((field) => field.name !== line.name)) {
      return `${name} has the property ${line.name}, which ${type.label} does not have.`;
    }
    if (names.has(line.name)) return `${name} has the property ${line.name} twice.`;
    names.add(line.name);
  }
  const heading = section.body.find((block) => block.type === 'heading');
  if (heading !== undefined) {
    return `${name} has the heading "${headingText(heading)}" under it, which a row cannot hold.`;
  }
  const other = section.body.find((block) => !isCellBlock(block));
  if (other !== undefined) {
    return `${name} has a ${other.type === 'code' ? 'block of code' : other.type === 'stanza' ? 'view' : other.type} under it, which a cell cannot hold.`;
  }
  if (section.body.length > 1) {
    return `${name} has more text than one paragraph, which is too much for a cell.`;
  }
  return hasBody || section.body.length === 0
    ? undefined
    : `${name} has text, and ${type.label} has no property for it.`;
}

/** The sections under the heading `id` as one table of data in their place (ADR 0179). */
export function sectionsAsTable(
  document: Document,
  id: NodeId,
  context: RecordFormContext,
): SectionsAsTable | Refused {
  const { areas, problems } = recordAreas(document, context);
  const area = areas.find((each) => each.under === id);
  const type = context.recordTypes.find((each) => each.name === area?.name);
  if (area === undefined || type === undefined) {
    return refuse(
      problems.find((each) => each.nodeId === id)?.message ??
        'The sections under this heading have no properties.',
    );
  }
  const sections = recordSections(document, area);
  const [first] = sections;
  if (first === undefined) return refuse('There are no sections under this heading.');
  const title = type.fields.find((field) => field.name === titleField(area.records));
  const body = type.fields.find((field) => field.name === area.records.body);
  if (title === undefined) return refuse('The headings are no property of the type.');
  const keyed = type.fields.find((field) => field.name === type.key);
  const { records } = sectionRecords(document, area, type);

  const used = new Set<string>(collectBlockIds(document).map((block) => block.id));
  const fresh = (): NodeId => {
    let made = context.generate();
    while (used.has(made)) made = context.generate();
    used.add(made);
    return made;
  };
  const table = fresh();
  const given = new Set([title, body, keyed]);
  const properties = type.fields.filter(
    (field) =>
      !given.has(field) &&
      records.some((record) => comparable(record.values.get(field.name)) !== ''),
  );
  const withBody = body !== undefined && sections.some((section) => section.body.length > 0);
  const keys = new Set<string>();
  const targets = new Map<string, string>();
  const rows: TableCell[][] = [];
  for (const section of sections) {
    const problem = inTheWay(section, type, body !== undefined);
    if (problem !== undefined) return refuse(problem);
    const split = keyed === undefined ? undefined : splitRecordHeading(section.text);
    const key = keyed === undefined ? (section.heading.id ?? fresh()) : split?.key;
    if (key === undefined) return refuse(`"${section.text}" has no ID.`);
    if (keys.has(key)) return refuse(`"${section.text}" has the ID of another section.`);
    keys.add(key);
    if (section.heading.id !== undefined) targets.set(section.heading.id, rowTarget(table, key));
    const bare = split === undefined ? undefined : withoutHeadingKey(section.heading, split.key);
    const lines = section.fields === undefined ? [] : fieldLines(section.fields);
    const value = (field: RecordField): TableCell => {
      const at = lines.findIndex((line) => line.ok && line.name === field.name);
      const item = section.fields?.items[at];
      return plainCell(item === undefined ? [] : valueOf(item, field.name));
    };
    rows.push([
      ...(keyed === undefined ? [] : [textCell(key)]),
      plainCell((bare ?? section.heading).content),
      ...properties.map(value),
      ...(withBody ? [{ blocks: section.body.filter(isCellBlock).map(withoutComments) }] : []),
      ...(keyed === undefined ? [textCell(key)] : []),
    ]);
  }
  const made: Table = {
    type: 'table',
    id: table,
    recordType: type.name,
    ...(context.set !== undefined ? { set: context.set } : {}),
    header: [
      ...(keyed === undefined ? [] : [keyed.label]),
      title.label,
      ...properties.map((field) => field.label),
      ...(withBody ? [body.label] : []),
      ...(keyed === undefined ? [KEY_FIELD_NAME] : []),
    ].map(textCell),
    rows,
  };
  // A row has no author comments, so those of the sections are on their table.
  const comments = document.blocks.slice(first.index, area.last).flatMap(commentsIn);
  const plain = (block: Block): Block =>
    block.type === 'heading' && block.id === id
      ? (Object.fromEntries(
          Object.entries(block).filter(([name]) => name !== 'records'),
        ) as unknown as Heading)
      : block;
  const after = reread({
    ...document,
    blocks: [
      ...document.blocks.slice(0, first.index).map(plain),
      withComments(made, comments),
      ...document.blocks.slice(area.last),
    ],
  });
  const written = after.blocks.find((block) => block.id === table);
  const read = written?.type === 'table' ? tableRecords(written, type) : [];
  for (const [index, section] of sections.entries()) {
    const values = records[index]?.values ?? new Map<string, RawValue>();
    const changed = changedField(type, values, read[index]?.values);
    if (changed !== undefined) {
      return refuse(`"${section.text}" has something in ${changed.label} that a cell cannot hold.`);
    }
  }
  return {
    document: after,
    records: sections.length,
    targets,
    gone: goneIds(document, after, targets),
    title: title.name,
    table,
  };
}

import {
  VIEW_STANZA_KIND,
  REVISIONS_SET,
  checkView,
  drawView,
  plainCell,
  plainDataSet,
  referenceTexts,
  relativeReferenceFile,
  rowTarget,
  type Block,
  type CheckedSet,
  type CheckedRecord,
  type Diagnostic,
  type Document,
  type Inline,
  type ListItemBlock,
  type PlainDataSet,
  type RecordSource,
  type ReferenceText,
  type StanzaBlock,
  type Table,
  type TableCell,
  type TableGroups,
  type ValueFormats,
  type ViewCell,
  type ViewDefinition,
  type ViewRow,
  type ViewTable,
  type ViewTableGroup,
} from '@stanza/core';
import { parseCellMarkdown, readViewBlock, serializeDocument } from '@stanza/format';
import { sectionPaths, type LoadedDataSet } from './data.js';

/** What the views of a project draw from: its sets of data, read and checked (ADR 0111). */
export interface ViewData {
  /** The sets of the catalogue by name; a view names one of these. */
  readonly sets: ReadonlyMap<string, CheckedSet>;
  /** The names of the sets that have errors of their own. */
  readonly invalidSets: ReadonlySet<string>;
  /** The text of a reference, from all the sets of the project. */
  readonly reference: ReferenceText;
  /** Where the record of a type with a key is, for the links of written views (ADR 0120). */
  readonly place?: (type: string, key: string) => RecordSource | undefined;
}

/** Where a record of a set is: the table of a record of a table, its document, or its line. */
function sourceOf(loaded: LoadedDataSet, record: CheckedRecord): RecordSource | undefined {
  const { source } = loaded;
  if (source.kind === 'table') {
    // A row of a table is a target of its own; a form is its block (ADR 0121).
    const row = record.record.row !== undefined ? record.key : undefined;
    return { path: source.document, nodeId: source.id, ...(row !== undefined ? { row } : {}) };
  }
  if (source.kind === 'tables') {
    // A row of one of the set's tables (ADR 0151).
    const table = source.tables[source.of[record.place - 1] ?? -1];
    if (table === undefined) return undefined;
    const row = record.record.row !== undefined ? record.key : undefined;
    return { path: table.document, nodeId: table.id, ...(row !== undefined ? { row } : {}) };
  }
  if (source.kind === 'documents') {
    const path = source.paths[record.place - 1];
    return path === undefined ? undefined : { path };
  }
  // A revision is a tag of Git, which no file holds (ADR 0173).
  if (source.kind === 'git') return undefined;
  if (source.kind === 'sections' || source.kind === 'headings') {
    const path = sectionPaths(source)[record.place - 1];
    const nodeId = record.record.nodeId;
    return path === undefined ? undefined : { path, ...(nodeId !== undefined ? { nodeId } : {}) };
  }
  return {
    path: source.path,
    ...(record.record.line !== undefined ? { line: record.record.line } : {}),
  };
}

export function viewData(data: readonly LoadedDataSet[]): ViewData {
  const catalogued = data.filter((loaded) => loaded.catalogued);
  // The first set that has a record of a type and key is where it is.
  const places = new Map<string, RecordSource>();
  for (const loaded of data) {
    for (const record of loaded.set.records) {
      if (record.key === undefined) continue;
      const name = `${loaded.set.type.name}\n${record.key}`;
      const source = places.has(name) ? undefined : sourceOf(loaded, record);
      if (source !== undefined) places.set(name, source);
    }
  }
  return {
    sets: new Map(catalogued.map((loaded) => [loaded.name, loaded.set])),
    invalidSets: new Set(catalogued.filter((l) => l.hasErrors).map((l) => l.name)),
    reference: referenceTexts(data.map((loaded) => loaded.set)),
    place: (type, key) => places.get(`${type}\n${key}`),
  };
}

const isView = (block: Block): block is StanzaBlock =>
  block.type === 'stanza' && block.kind === VIEW_STANZA_KIND;

/** Whether blocks hold a view, at the top level or in a list item. */
export const hasView = (blocks: readonly (Block | ListItemBlock)[]): boolean =>
  blocks.some(
    (block) =>
      isView(block) || (block.type === 'list' && block.items.some((item) => hasView(item.blocks))),
  );

/** The views of a document with their paths, at the top level and in list items. */
function viewsOf(
  blocks: readonly (Block | ListItemBlock)[],
  path: string,
): { readonly block: StanzaBlock; readonly path: string }[] {
  return blocks.flatMap((block, index) => {
    const here = `${path}[${String(index)}]`;
    if (isView(block)) return [{ block, path: here }];
    if (block.type !== 'list') return [];
    return block.items.flatMap((item, itemIndex) =>
      viewsOf(item.blocks, `${here}.items[${String(itemIndex)}].blocks`),
    );
  });
}

/**
 * A diagnostic of a view, at its block. Its line and path are within the view's YAML, so they are
 * replaced by the block's; the message names the property it is about.
 */
function atBlock(diagnostic: Diagnostic, block: StanzaBlock, path: string): Diagnostic {
  const { severity, code, message } = diagnostic;
  return { severity, code, message, path, ...(block.id !== undefined ? { nodeId: block.id } : {}) };
}

/** The view a block defines and the table it draws, with what is wrong with either. */
function drawn(
  block: StanzaBlock,
  data: ViewData,
  formats: ValueFormats | undefined,
): {
  readonly view: ViewDefinition | undefined;
  readonly table: ViewTable | undefined;
  readonly diagnostics: readonly Diagnostic[];
} {
  const read = readViewBlock(block.text);
  if (read.view === undefined)
    return { view: undefined, table: undefined, diagnostics: read.diagnostics };
  const checked = checkView(read.view, data);
  const set = data.sets.get(read.view.data);
  if (set === undefined) {
    return { view: read.view, table: undefined, diagnostics: [...read.diagnostics, ...checked] };
  }
  const result = drawView(read.view, set, {
    ...(formats !== undefined ? { formats } : {}),
    reference: data.reference,
  });
  return {
    view: read.view,
    table: result.table,
    diagnostics: [...read.diagnostics, ...checked, ...result.diagnostics],
  };
}

/**
 * The checks of the views of a document (ADR 0111): what is wrong with a view's YAML, the set and
 * fields it names, its filter, and a key-value view that finds no record or more than one.
 */
export function checkDocumentViews(
  document: Document,
  data: ViewData,
  formats?: ValueFormats,
): readonly Diagnostic[] {
  return viewsOf(document.blocks, 'blocks').flatMap(({ block, path }) =>
    drawn(block, data, formats).diagnostics.map((d) => atBlock(d, block, path)),
  );
}

function cellOf(cell: ViewCell): TableCell {
  if (cell.rich) return { blocks: parseCellMarkdown(cell.text) };
  const drawn = plainCell(
    cell.text === '' ? [] : [{ type: 'text', text: cell.drawn ?? cell.text, marks: [] }],
  );
  return cell.style === undefined ? drawn : { ...drawn, style: cell.style };
}

const textCell = (text: string): TableCell => plainCell([{ type: 'text', text, marks: [] }]);

/** The header row of a grid, with the field it is grouped by as the first column when it has one. */
const headerOf = (table: ViewTable, withGroup: boolean): TableCell[] =>
  [...(withGroup && table.group !== undefined ? [table.group.label] : []), ...table.header].map(
    textCell,
  );

/** The rows of each group of a view, or undefined for one without groups (ADR 0184). */
function rowsByGroup(
  table: ViewTable,
): readonly { readonly group: ViewTableGroup; readonly rows: readonly ViewRow[] }[] | undefined {
  let from = 0;
  return table.group?.groups.map((group) => {
    const rows = table.rows.slice(from, from + group.rows);
    from += group.rows;
    return { group, rows };
  });
}

/** The rows of a view with groups as they are drawn, with where the groups are (ADR 0184). */
function drawnGroups(
  table: ViewTable,
): { readonly rows: Table['rows']; readonly groups: TableGroups } | undefined {
  const byGroup = rowsByGroup(table);
  if (table.group === undefined || byGroup === undefined) return undefined;
  const { as } = table.group;
  const starts: number[] = [];
  const drawn: TableCell[][] = [];
  const empty: TableCell = { blocks: [] };
  for (const { group, rows } of byGroup) {
    starts.push(drawn.length);
    if (as === 'rows')
      drawn.push([textCell(group.heading), ...table.header.slice(1).map(() => empty)]);
    for (const [index, row] of rows.entries()) {
      const beside = as === 'cells' ? [index === 0 ? cellOf(group.cell) : empty] : [];
      drawn.push([...beside, ...row.cells.map(cellOf)]);
    }
  }
  return { rows: drawn, groups: { as, starts } };
}

/** The table a view draws, as a table of the document with the view's ID, style and caption. */
function tableOf(block: StanzaBlock, table: ViewTable): Table {
  const grouped = drawnGroups(table);
  return {
    type: 'table',
    ...(block.id !== undefined ? { id: block.id } : {}),
    ...(block.style !== undefined ? { style: block.style } : {}),
    header: headerOf(table, table.group?.as === 'cells'),
    ...(table.align !== undefined
      ? { align: [...(table.group?.as === 'cells' ? ['default' as const] : []), ...table.align] }
      : {}),
    rows: grouped?.rows ?? table.rows.map((row) => row.cells.map(cellOf)),
    ...(grouped !== undefined ? { groups: grouped.groups } : {}),
    ...(block.caption !== undefined ? { caption: block.caption } : {}),
    ...(table.layout === 'key-value' ? { headerColumn: true as const } : {}),
  };
}

function drawBlocks<T extends Block | ListItemBlock>(
  blocks: readonly T[],
  data: ViewData,
  formats: ValueFormats | undefined,
): T[] {
  return blocks.flatMap((block): T[] => {
    if (isView(block)) {
      const { table } = drawn(block, data, formats);
      // A view that cannot be drawn has an error, which stops the build; it draws nothing.
      return table === undefined ? [] : [tableOf(block, table) as T];
    }
    if (block.type !== 'list') return [block];
    return [
      {
        ...block,
        items: block.items.map((item) => ({ blocks: drawBlocks(item.blocks, data, formats) })),
      },
    ];
  });
}

// ---------------------------------------------------------------------------------------------
// The rows of a view written into the file (ADR 0120)

/**
 * The link from a document to where a record is: `#id` in the same document, the relative path of
 * another document, with `#id` when the record is a block of it. A record of a data file has none.
 */
export function hrefOf(path: string, source: RecordSource | undefined): string | undefined {
  if (source === undefined || source.line !== undefined) return undefined;
  const id =
    source.nodeId === undefined
      ? ''
      : `#${source.row === undefined ? source.nodeId : rowTarget(source.nodeId, source.row)}`;
  if (source.path === path) return id === '' ? undefined : id;
  return `${relativeReferenceFile(path, source.path)}${id}`;
}

/** A cell of a written view: rich text as its blocks, a part that names a record as a link. */
function writtenCell(cell: ViewCell, path: string, data: ViewData): TableCell {
  if (cell.rich) return { blocks: parseCellMarkdown(cell.text) };
  const parts = cell.parts ?? [{ text: cell.text }];
  const inlines = parts.flatMap((part): Inline[] => {
    if (part.text === '') return [];
    const href =
      part.record === undefined
        ? undefined
        : hrefOf(path, data.place?.(part.record.type, part.record.key));
    return [
      { type: 'text', text: part.text, marks: href === undefined ? [] : [{ type: 'link', href }] },
    ];
  });
  return plainCell(inlines);
}

/**
 * The table a view writes under itself in the document at a path. A key-value table has its first
 * row in the header row, as a form does (ADR 0113), since a pipe table has one. A grid with groups
 * has the group as its first column, in each row, so that the rows stay flat data (ADR 0184).
 */
function writtenTable(table: ViewTable, path: string, data: ViewData): Table {
  const cellsOf = (row: ViewRow): TableCell[] =>
    row.cells.map((cell) => writtenCell(cell, path, data));
  const rows =
    rowsByGroup(table)?.flatMap(({ group, rows: own }) =>
      own.map((row) => [writtenCell(group.cell, path, data), ...cellsOf(row)]),
    ) ?? table.rows.map(cellsOf);
  if (table.layout === 'key-value') {
    const [first = [], ...rest] = rows;
    return { type: 'table', header: first, rows: rest, headerColumn: true };
  }
  return {
    type: 'table',
    header: headerOf(table, true),
    rows,
  };
}

/** A view with the rows it gives now written under it; one that cannot be drawn keeps its own. */
function withWritten(
  block: StanzaBlock,
  path: string,
  data: ViewData,
  formats: ValueFormats | undefined,
): StanzaBlock {
  const { view, table, diagnostics } = drawn(block, data, formats);
  // A view that says its rows are not written has none in the file (ADR 0150), nor has a view of
  // the revisions, which come from Git and would change the file at each tag (ADR 0173).
  if (view?.written === false || view?.data === REVISIONS_SET) {
    return Object.fromEntries(
      Object.entries(block).filter(([name]) => name !== 'written'),
    ) as StanzaBlock;
  }
  // A view with an error, or of a set with errors, keeps the rows written last.
  if (
    view === undefined ||
    table === undefined ||
    data.invalidSets.has(view.data) ||
    diagnostics.some((diagnostic) => diagnostic.severity === 'error')
  ) {
    return block;
  }
  return { ...block, written: writtenTable(table, path, data) };
}

function writeBlocks<T extends Block | ListItemBlock>(
  blocks: readonly T[],
  path: string,
  data: ViewData,
  formats: ValueFormats | undefined,
): T[] {
  return blocks.map((block): T => {
    if (isView(block)) return withWritten(block, path, data, formats) as T;
    if (block.type !== 'list') return block;
    return {
      ...block,
      items: block.items.map((item) => ({
        blocks: writeBlocks(item.blocks, path, data, formats),
      })),
    };
  });
}

/**
 * The document at a path with the rows of each view written under it (ADR 0120), as `stanza
 * format` and the editor write them. A view that cannot be drawn keeps the rows written last.
 */
export function writeDocumentViews(
  document: Document,
  path: string,
  data: ViewData,
  formats?: ValueFormats,
): Document {
  if (viewsOf(document.blocks, 'blocks').length === 0) return document;
  return { ...document, blocks: writeBlocks(document.blocks, path, data, formats) };
}

/** The text of a written table, to compare two of them. */
const writtenText = (table: Table | undefined): string =>
  table === undefined ? '' : serializeDocument({ meta: { fields: {} }, blocks: [table] });

/**
 * The views of a document whose written rows are not what they give now, or are missing, as
 * `view-out-of-date` warnings with the fix that writes them (ADR 0120).
 */
export function checkWrittenViews(
  document: Document,
  path: string,
  data: ViewData,
  formats?: ValueFormats,
): readonly Diagnostic[] {
  return viewsOf(document.blocks, 'blocks').flatMap(({ block, path: at }): Diagnostic[] => {
    const now = withWritten(block, path, data, formats).written;
    if (writtenText(now) === writtenText(block.written)) return [];
    return [
      {
        severity: 'warning',
        code: 'view-out-of-date',
        message:
          block.written === undefined
            ? 'The rows of this view are not written under it; stanza format writes them.'
            : 'The rows written under this view are not what it gives from the data now; stanza format writes them again.',
        path: at,
        ...(block.id !== undefined ? { nodeId: block.id } : {}),
        fix: { kind: 'write-views' },
      },
    ];
  });
}

/**
 * The document with each view drawn as the table it gives (ADR 0111), from the data the project
 * read when it was loaded. The result is for the build only; it is never written to the file.
 */
export function drawDocumentViews(
  document: Document,
  data: ViewData,
  formats?: ValueFormats,
): Document {
  if (viewsOf(document.blocks, 'blocks').length === 0) return document;
  return { ...document, blocks: drawBlocks(document.blocks, data, formats) };
}

/** Where the records of a set are when Stanza does not write them. */
function foreignOf({ source, owned }: LoadedDataSet): {
  readonly foreign?: { readonly file?: string };
} {
  if (source.kind === 'git') return { foreign: {} };
  return source.kind === 'file' && owned !== true ? { foreign: { file: source.path } } : {};
}

/**
 * The sets of a project as plain data, for an editor that draws views (ADR 0111), with the set
 * that `terms` names marked as the list of terms (ADR 0158), and with where each
 * record is: the table of a record of a table, the document of a document of a type, the line of
 * a record of a data file.
 */
export function plainDataSets(
  data: readonly LoadedDataSet[],
  terms?: string,
): readonly PlainDataSet[] {
  return data.map((loaded) =>
    plainDataSet(loaded.set, {
      catalogued: loaded.catalogued,
      ...(loaded.source.kind === 'tables' ? { tables: true as const } : {}),
      // The project's list of terms is marked, for the editor (ADR 0158).
      ...(loaded.catalogued && terms !== undefined && loaded.name === terms
        ? { terms: true as const }
        : {}),
      hasErrors: loaded.hasErrors,
      ...foreignOf(loaded),
      source: (record) => sourceOf(loaded, record),
    }),
  );
}

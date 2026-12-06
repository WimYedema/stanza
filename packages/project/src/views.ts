import {
  VIEW_STANZA_KIND,
  checkView,
  drawView,
  plainCell,
  plainDataSet,
  referenceTexts,
  type Block,
  type CheckedSet,
  type Diagnostic,
  type Document,
  type ListItemBlock,
  type PlainDataSet,
  type RecordSource,
  type ReferenceText,
  type StanzaBlock,
  type Table,
  type TableCell,
  type ValueFormats,
  type ViewCell,
  type ViewDefinition,
  type ViewTable,
} from '@stanza/core';
import { parseCellMarkdown, readViewBlock } from '@stanza/format';
import type { LoadedDataSet } from './data.js';

/** What the views of a project draw from: its sets of data, read and checked (ADR 0111). */
export interface ViewData {
  /** The sets of the catalogue by name; a view names one of these. */
  readonly sets: ReadonlyMap<string, CheckedSet>;
  /** The names of the sets that have errors of their own. */
  readonly invalidSets: ReadonlySet<string>;
  /** The text of a reference, from all the sets of the project. */
  readonly reference: ReferenceText;
}

export function viewData(data: readonly LoadedDataSet[]): ViewData {
  const catalogued = data.filter((loaded) => loaded.catalogued);
  return {
    sets: new Map(catalogued.map((loaded) => [loaded.name, loaded.set])),
    invalidSets: new Set(catalogued.filter((l) => l.hasErrors).map((l) => l.name)),
    reference: referenceTexts(data.map((loaded) => loaded.set)),
  };
}

const isView = (block: Block): block is StanzaBlock =>
  block.type === 'stanza' && block.kind === VIEW_STANZA_KIND;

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
  return plainCell(cell.text === '' ? [] : [{ type: 'text', text: cell.text, marks: [] }]);
}

/** The table a view draws, as a table of the document with the view's ID, style and caption. */
function tableOf(block: StanzaBlock, table: ViewTable): Table {
  return {
    type: 'table',
    ...(block.id !== undefined ? { id: block.id } : {}),
    ...(block.style !== undefined ? { style: block.style } : {}),
    header: table.header.map((label) => plainCell([{ type: 'text', text: label, marks: [] }])),
    rows: table.rows.map((row) => row.cells.map(cellOf)),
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

/**
 * The sets of a project as plain data, for an editor that draws views (ADR 0111), with where each
 * record is: the table of a record of a table, the document of a document of a type, the line of
 * a record of a data file.
 */
export function plainDataSets(data: readonly LoadedDataSet[]): readonly PlainDataSet[] {
  return data.map((loaded) =>
    plainDataSet(loaded.set, {
      catalogued: loaded.catalogued,
      hasErrors: loaded.hasErrors,
      source: (record): RecordSource | undefined => {
        const { source } = loaded;
        if (source.kind === 'table') return { path: source.document, nodeId: source.id };
        if (source.kind === 'documents') {
          const path = source.paths[record.place - 1];
          return path === undefined ? undefined : { path };
        }
        if (source.kind === 'sections') {
          const path = source.paths[record.place - 1];
          const nodeId = record.record.nodeId;
          return path === undefined
            ? undefined
            : { path, ...(nodeId !== undefined ? { nodeId } : {}) };
        }
        return {
          path: source.path,
          ...(record.record.line !== undefined ? { line: record.record.line } : {}),
        };
      },
    }),
  );
}

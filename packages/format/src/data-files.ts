import {
  DEFAULT_CSV_READ,
  type CsvReadOptions,
  type DataRecord,
  type Diagnostic,
  type RawValue,
  type RecordField,
  type RecordType,
} from '@stanza/core';
import { LineCounter, isMap, isScalar, isSeq, parseDocument, type Node } from 'yaml';
import { matchColumns, splitList, type RecordsResult } from './records.js';
import { decodeUtf8 } from './utf8.js';

/**
 * Reading a data file of the catalogue into records (ADRs 0108, 0112): CSV, JSON or YAML, UTF-8
 * with or without a byte order mark, at most 10 MB. The records are checked against their type
 * by `core`; here only what the file is and how its values are written.
 */

export type DataFileFormat = 'csv' | 'json' | 'yaml';

export const MAX_DATA_FILE_BYTES = 10 * 1024 * 1024;

/** The format of a file, by its extension, or undefined when it is none of the three. */
export function dataFileFormat(path: string): DataFileFormat | undefined {
  const extension = /\.([a-z]+)$/i.exec(path)?.[1]?.toLowerCase();
  if (extension === 'csv') return 'csv';
  if (extension === 'json') return 'json';
  if (extension === 'yaml' || extension === 'yml') return 'yaml';
  return undefined;
}

export interface DataFileOptions {
  readonly format: DataFileFormat;
  readonly type: RecordType;
  /** How a CSV file is read; the defaults are `,` and `.`. */
  readonly read?: Partial<CsvReadOptions>;
  /** The key of the list of records in a JSON or YAML file that holds more. */
  readonly records?: string;
}

const problem = (code: string, message: string, line?: number): Diagnostic => ({
  severity: 'error',
  code,
  message,
  ...(line !== undefined ? { line } : {}),
});

const failed = (code: string, message: string, line?: number): RecordsResult => ({
  records: [],
  diagnostics: [problem(code, message, line)],
});

/** Reads the bytes of a data file into records, with the problems of reading it. */
export function readDataFile(bytes: Uint8Array, options: DataFileOptions): RecordsResult {
  if (bytes.length > MAX_DATA_FILE_BYTES) {
    return failed(
      'data-file-too-large',
      `The file is larger than 10 MB (${String(bytes.length)} bytes); Stanza reads data files up to 10 MB.`,
    );
  }
  const decoded = decodeUtf8(bytes);
  if (decoded === undefined) return failed('data-file-unreadable', 'The file is not UTF-8.');
  const text = decoded.startsWith('\u{FEFF}') ? decoded.slice(1) : decoded;
  return options.format === 'csv' ? readCsvText(text, options) : readTreeText(text, options);
}

// ---------------------------------------------------------------------------------------------
// CSV

interface CsvRow {
  readonly cells: readonly string[];
  /** The one-based line the row starts on. */
  readonly line: number;
}

/** Parses CSV text (RFC 4180), or gives the line of a quote that is not closed. */
export function parseCsv(
  text: string,
  delimiter: string,
): { readonly rows: readonly CsvRow[] } | { readonly unclosed: number } {
  const rows: CsvRow[] = [];
  let cells: string[] = [];
  let cell = '';
  let line = 1;
  let rowLine = 1;
  let quoted = false;
  let quoteLine = 0;
  let i = 0;
  const endRow = (): void => {
    cells.push(cell);
    // A line with nothing on it is no record.
    if (!(cells.length === 1 && cells[0] === '')) rows.push({ cells, line: rowLine });
    cells = [];
    cell = '';
  };
  while (i < text.length) {
    const char = text.charAt(i);
    if (quoted) {
      if (char === '"') {
        if (text.charAt(i + 1) === '"') {
          cell += '"';
          i += 2;
          continue;
        }
        quoted = false;
      } else {
        if (char === '\n') line += 1;
        cell += char;
      }
      i += 1;
      continue;
    }
    if (char === '"' && cell === '') {
      quoted = true;
      quoteLine = line;
    } else if (char === delimiter) {
      cells.push(cell);
      cell = '';
    } else if (char === '\r' || char === '\n') {
      if (char === '\r' && text.charAt(i + 1) === '\n') i += 1;
      endRow();
      line += 1;
      rowLine = line;
    } else {
      cell += char;
    }
    i += 1;
  }
  if (quoted) return { unclosed: quoteLine };
  if (cell !== '' || cells.length > 0) endRow();
  return { rows };
}

function csvValue(field: RecordField, text: string, decimal: string): RawValue {
  const value = field.type.kind === 'list' ? field.type.of : field.type;
  const number = (item: string): string =>
    value.kind === 'number' && decimal !== '.' ? item.replace(decimal, '.') : item;
  return field.type.kind === 'list' ? splitList(text).map(number) : number(text.trim());
}

function readCsvText(text: string, options: DataFileOptions): RecordsResult {
  const { delimiter, decimal } = { ...DEFAULT_CSV_READ, ...options.read };
  const parsed = parseCsv(text, delimiter);
  if ('unclosed' in parsed) {
    return failed(
      'data-file-unreadable',
      'The file is not valid CSV: a quoted value is not closed.',
      parsed.unclosed,
    );
  }
  const [header, ...body] = parsed.rows;
  if (header === undefined) return { records: [], diagnostics: [] };
  const columns = matchColumns(header.cells, options.type);
  const diagnostics: Diagnostic[] = [];
  const records = body.map((row): DataRecord => {
    const values = new Map<string, RawValue>();
    let key: string | undefined;
    row.cells.forEach((cell, index) => {
      const column = columns[index];
      const text = cell.trim();
      if (text === '') return;
      if (column === undefined) {
        diagnostics.push(
          problem(
            'data-file-shape',
            `The row has ${String(row.cells.length)} values for ${String(columns.length)} columns.`,
            row.line,
          ),
        );
      } else if (column.kind === 'key') key = text;
      else if (column.kind === 'field') {
        values.set(column.field.name, csvValue(column.field, cell, decimal));
      } else values.set(column.name, text);
    });
    return { values, line: row.line, ...(key !== undefined ? { key } : {}) };
  });
  return { records, diagnostics };
}

// ---------------------------------------------------------------------------------------------
// JSON and YAML

/**
 * A value of JSON or YAML 1.2: only plain `true` and `false` are yes and no, and only plain
 * `null`, `~` or nothing is no value. Numbers keep the text they are written in, so that `0108`
 * stays `0108` and `1.50` stays `1.50`; `core` checks their form.
 */
/** Undefined for an object, or a list that holds an object or a list. */
function scalarValue(node: Node | null): RawValue | undefined {
  if (node === null) return null;
  if (isSeq(node)) {
    const items: RawValue[] = [];
    for (const item of node.items) {
      const value = scalarValue(item as Node | null);
      if (value === undefined || Array.isArray(value)) return undefined;
      items.push(value);
    }
    return items;
  }
  if (!isScalar(node)) return undefined;
  const text = String(node.value);
  if (node.type !== 'PLAIN') return text;
  if (text === 'true') return true;
  if (text === 'false') return false;
  if (text === '' || text === 'null' || text === '~') return null;
  return text;
}

function readTreeText(text: string, options: DataFileOptions): RecordsResult {
  const name = options.format === 'json' ? 'JSON' : 'YAML';
  if (options.format === 'json') {
    try {
      JSON.parse(text);
    } catch (error) {
      return failed(
        'data-file-unreadable',
        `The file is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
  const lineCounter = new LineCounter();
  const document = parseDocument(text, { schema: 'failsafe', lineCounter, version: '1.2' });
  const [error] = document.errors;
  if (error !== undefined) {
    return failed(
      'data-file-unreadable',
      `The file is not valid ${name}: ${error.message.split('\n')[0] ?? ''}`,
      lineCounter.linePos(error.pos[0]).line,
    );
  }
  const lineOf = (node: Node): number | undefined =>
    node.range === undefined || node.range === null
      ? undefined
      : lineCounter.linePos(node.range[0]).line;

  let list: Node | null = document.contents;
  if (options.records !== undefined) {
    if (!isMap(list)) {
      return failed(
        'data-file-shape',
        `The file must be a mapping with "${options.records}", the list of records.`,
      );
    }
    list = (list.get(options.records, true) as Node | undefined) ?? null;
  }
  if (!isSeq(list)) {
    return failed(
      'data-file-shape',
      options.records === undefined
        ? `The file must be a list of records; a file that holds more names its list with "records".`
        : `"${options.records}" is not a list of records.`,
    );
  }

  const diagnostics: Diagnostic[] = [];
  const columns = (names: readonly string[]) => matchColumns(names, options.type);
  const records: DataRecord[] = [];
  for (const item of list.items as readonly (Node | null)[]) {
    const line = item === null ? undefined : lineOf(item);
    if (!isMap(item)) {
      diagnostics.push(problem('data-file-shape', 'A record must be a mapping of fields.', line));
      continue;
    }
    const pairs = item.items.map((pair) => ({
      name: isScalar(pair.key) ? String(pair.key.value) : '',
      node: pair.value as Node | null,
    }));
    const matched = columns(pairs.map((pair) => pair.name));
    const values = new Map<string, RawValue>();
    let key: string | undefined;
    pairs.forEach((pair, index) => {
      const column = matched[index];
      const value = scalarValue(pair.node);
      if (value === undefined) {
        diagnostics.push(
          problem(
            'nested-value',
            `"${pair.name}" holds an object, which a field cannot hold; it is left out.`,
            pair.node === null ? line : (lineOf(pair.node) ?? line),
          ),
        );
        return;
      }
      if (column?.kind === 'key') {
        if (typeof value === 'string' && value.trim() !== '') key = value.trim();
      } else if (column?.kind === 'field') values.set(column.field.name, value);
      else if (value !== null && pair.name !== '') values.set(pair.name, value);
    });
    records.push({
      values,
      ...(line !== undefined ? { line } : {}),
      ...(key !== undefined ? { key } : {}),
    });
  }
  return { records, diagnostics };
}

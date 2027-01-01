/**
 * `stanza records list`, `get`, `set` and `new` (B-466): the records of a set of the project on the
 * command line, for scripts and agents. `list` reads its options as a view (ADR 0111) and filters
 * and sorts with the code of the views, so that both give the same records. `set` and `new` change
 * a record by the calls that the data editor uses (ADR 0175), and write only what fits.
 */
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import {
  checkView,
  filterRecords,
  nodeIdFromRandomBytes,
  readView,
  recordField,
  sortRecords,
  viewDataFromPlain,
  type CheckedRecord,
  type CheckedSet,
  type FieldValue,
  type PlainRecord,
  type PlainViewData,
  type RecordType,
} from '@stanza/core';
import {
  addRecord,
  changeRecord,
  loadProject,
  plainDataSets,
  type LoadedProject,
  type ProjectStorage,
  type RecordAnswer,
} from '@stanza/project';
import { nodeStorage } from '../node-storage.js';
import { formatDiagnostic, plural, usageError } from './common.js';
import type { Io } from '../run.js';

const LIST_OPTIONS = ['filter', 'sort', 'fields', 'json'];
const GET_OPTIONS = ['json'];
const SET_OPTIONS = ['text-file'];
const NEW_OPTIONS = ['text-file', 'into'];

/** The name a view gives the key of Stanza's own, where the type has no field of that name. */
const OWN_KEY = 'key';

const isRich = (type: RecordType, name: string): boolean => {
  const field = recordField(type, name)?.type;
  return field?.kind === 'rich-text' || (field?.kind === 'list' && field.of.kind === 'rich-text');
};

const textOf = (value: FieldValue | undefined): string =>
  value === undefined ? '' : typeof value === 'string' ? value : value.join(', ');

/** The value of a field in its canonical form, or the key of Stanza's own. */
const valueOf = (type: RecordType, record: CheckedRecord, name: string): FieldValue | undefined =>
  recordField(type, name) === undefined && name === OWN_KEY ? record.key : record.values.get(name);

/** The fields that a record of the type has of its own, in their order, after a key of Stanza's. */
const ownFields = (type: RecordType): string[] => [
  ...(type.key === undefined ? [OWN_KEY] : []),
  ...type.fields.filter((field) => field.builtIn !== true).map((field) => field.name),
];

/** A record as JSON: the plain record that an editor gets, with the fields that are asked for. */
function plain(
  set: CheckedSet,
  record: CheckedRecord,
  fields: readonly string[],
  data: PlainViewData,
): PlainRecord {
  const source = data.sourceOf(record);
  return {
    ...(record.key !== undefined ? { key: record.key } : {}),
    values: Object.fromEntries(
      fields.flatMap((name) => {
        const value = record.values.get(name);
        return recordField(set.type, name) === undefined || value === undefined
          ? []
          : [[name, value]];
      }),
    ),
    ...(source !== undefined ? { source } : {}),
  };
}

const json = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;

/** Rows in columns as wide as their longest value; the last column has no spaces after it. */
function table(rows: readonly (readonly string[])[]): string {
  const widths = (rows[0] ?? []).map((_, column) =>
    Math.max(...rows.map((row) => row[column]?.length ?? 0)),
  );
  return rows
    .map((row) =>
      row
        .map((cell, column) => cell.padEnd(widths[column] ?? 0))
        .join('  ')
        .trimEnd(),
    )
    .map((line) => `${line}\n`)
    .join('');
}

/** An argument or option that gives the value of a field: its name, `=` and the value. */
const VALUE = /^([a-z][a-z0-9-]*)=([^]*)$/;

/** The project with its storage, or undefined after saying that it cannot be read. */
async function load(
  io: Io,
  folder: string,
): Promise<{ readonly storage: ProjectStorage; readonly loaded: LoadedProject } | undefined> {
  const storage = (io.openStorage ?? nodeStorage)(resolve(io.cwd, folder));
  const loaded = await loadProject(storage);
  if (loaded.settings !== undefined && loaded.stylesheet !== undefined) return { storage, loaded };
  io.stderr('stanza: the project file or its stylesheet cannot be read; run stanza validate.\n');
  return undefined;
}

/** The one rich-text field of the type of a set, for `--text-file` without a name. */
function textField(loaded: LoadedProject, set: string): string | undefined {
  const type = loaded.data.find((each) => each.catalogued && each.name === set)?.set.type;
  const rich = type?.fields.filter((field) => field.type.kind === 'rich-text') ?? [];
  return rich.length === 1 ? rich[0]?.name : undefined;
}

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(Buffer.from(chunk as Uint8Array));
  return Buffer.concat(chunks).toString('utf8');
}

/**
 * `stanza records set <set> <key> [project] field=value …` and `stanza records new <set> [project]
 * field=value …`. An argument with a field name and `=` is a value; the other one is the project.
 */
async function writeCommand(
  io: Io,
  action: 'set' | 'new',
  positionals: readonly string[],
  options: Readonly<Record<string, unknown>>,
): Promise<number> {
  const usage = (message: string): number => usageError(io, message);
  const fields = new Map<string, string>();
  const names: string[] = [];
  const add = (field: string, value: string): boolean => {
    if (fields.has(field)) return false;
    fields.set(field, value);
    return true;
  };
  for (const argument of positionals) {
    const [, field, value] = VALUE.exec(argument) ?? [];
    if (field === undefined || value === undefined) names.push(argument);
    else if (!add(field, value)) return usage(`${field} is given twice.`);
  }
  const [set, ...rest] = names;
  const key = action === 'set' ? rest.shift() : undefined;
  if (set === undefined || (action === 'set' && key === undefined)) {
    return usage(
      action === 'set'
        ? 'records set needs a set and a key, as in: stanza records set <set> <key> field=value.'
        : 'records new needs a set, as in: stanza records new <set> field=value.',
    );
  }
  const [folder = '.', ...more] = rest;
  if (more.length > 0) return usage(`unexpected argument "${more.join(' ')}".`);
  const textFiles = (options['text-file'] ?? []) as readonly string[];
  if (action === 'set' && fields.size + textFiles.length === 0) {
    return usage('records set needs a value to set, as in: size=M.');
  }

  const project = await load(io, folder);
  if (project === undefined) return 1;
  const { loaded, storage } = project;
  for (const each of textFiles) {
    const [, named, path = each] = VALUE.exec(each) ?? [];
    const field = named ?? textField(loaded, set);
    if (field === undefined) {
      return usage('--text-file needs the name of its field, as in: --text-file text=notes.md.');
    }
    let text: string;
    try {
      text =
        path === '-'
          ? await (io.stdin ?? readStdin)()
          : await readFile(resolve(io.cwd, path), 'utf8');
    } catch {
      io.stderr(`stanza: ${path} cannot be read.\n`);
      return 2;
    }
    if (!add(field, text)) return usage(`${field} is given twice.`);
  }

  const values = Object.fromEntries(fields);
  const { into } = options;
  const answer: RecordAnswer =
    key !== undefined
      ? await changeRecord(loaded, storage, { set, record: { key }, values })
      : await addRecord(loaded, storage, {
          set,
          values,
          generate: io.generateId ?? (() => nodeIdFromRandomBytes(randomBytes(10))),
          ...(typeof into === 'string' ? { into: into.replaceAll('\\', '/') } : {}),
        });
  if (answer.outcome === 'refused') {
    io.stderr(`stanza: ${answer.message}\nNothing was written.\n`);
    return 1;
  }
  if (answer.outcome === 'unfit') {
    for (const problem of answer.problems) io.stderr(formatDiagnostic(problem));
    io.stderr('Nothing was written.\n');
    return 1;
  }
  for (const file of answer.files) await storage.writeText(file.path, file.text);
  const name = answer.key ?? `record ${String(answer.place)}`;
  io.stdout(
    answer.files.length === 0
      ? `${answer.path}: ${name} has these values already.\n`
      : `${answer.path}: ${name} ${key === undefined ? 'added' : 'changed'}.\n`,
  );
  const others = answer.files.map((file) => file.path).filter((path) => path !== answer.path);
  if (others.length > 0) io.stdout(`Also changed: ${others.join(', ')}.\n`);
  return 0;
}

/** `stanza records list`, `get`, `set` and `new`, with what comes after `records`. */
export async function recordsCommand(
  io: Io,
  positionals: readonly string[],
  values: Readonly<Record<string, unknown>>,
): Promise<number> {
  const usage = (message: string): number => usageError(io, message);
  const [action, name, ...rest] = positionals;
  if (action !== 'list' && action !== 'get' && action !== 'set' && action !== 'new') {
    return usage(
      'records needs list, get, set or new, as in: stanza records list <set> [project].',
    );
  }
  const options = { list: LIST_OPTIONS, get: GET_OPTIONS, set: SET_OPTIONS, new: NEW_OPTIONS };
  const allowed = options[action];
  if (Object.keys(values).some((option) => !allowed.includes(option))) {
    return usage(`records ${action} takes ${allowed.map((each) => `--${each}`).join(', ')} only.`);
  }
  if (action === 'set' || action === 'new') {
    return writeCommand(io, action, positionals.slice(1), values);
  }
  if (name === undefined) return usage(`records ${action} needs the name of a set.`);
  const key = action === 'get' ? rest.shift() : undefined;
  if (action === 'get' && key === undefined) {
    return usage('records get needs a key, as in: stanza records get <set> <key> [project].');
  }
  const [folder = '.', ...more] = rest;
  if (more.length > 0) return usage(`unexpected argument "${more.join(' ')}".`);

  const names = (option: unknown): string[] | undefined =>
    typeof option === 'string' ? option.split(',').map((each) => each.trim()) : undefined;
  const filter = new Map<string, string[]>();
  for (const each of (values['filter'] ?? []) as readonly string[]) {
    const equals = each.indexOf('=');
    if (equals < 1) return usage(`--filter is field=value; found "${each}".`);
    const field = each.slice(0, equals).trim();
    filter.set(field, [...(filter.get(field) ?? []), each.slice(equals + 1).trim()]);
  }
  const fields = names(values['fields']);
  const sort = names(values['sort']);
  const { view, diagnostics: unread } = readView({
    data: name,
    ...(fields !== undefined ? { fields } : {}),
    ...(sort !== undefined ? { sort } : {}),
    ...(filter.size > 0 ? { filter: Object.fromEntries(filter) } : {}),
  });
  const wrong = unread[0];
  if (view === undefined || wrong !== undefined) {
    return usage(wrong?.message ?? 'the set has no name.');
  }

  const project = await load(io, folder);
  if (project === undefined) return 1;
  const { loaded } = project;
  const data = viewDataFromPlain(plainDataSets(loaded.data));
  const problems = checkView(view, data).filter((each) => each.severity === 'error');
  const set = data.sets.get(name);
  if (set === undefined || problems.length > 0) {
    for (const problem of problems) io.stderr(`stanza: ${problem.message}\n`);
    return 1;
  }
  if (data.invalidSets?.has(name) === true) {
    io.stderr(
      `stanza: the set "${name}" has errors, so a value may be missing here; run stanza validate.\n`,
    );
  }
  const { type } = set;

  if (key !== undefined) {
    const found = set.records.filter((record) => record.key === key);
    const [record] = found;
    if (record === undefined || found.length > 1) {
      io.stderr(
        record === undefined
          ? `stanza: no record of "${name}" has the key "${key}"; it has ${plural(set.records.length, 'record')}, which stanza records list shows.\n`
          : `stanza: ${plural(found.length, 'record')} of "${name}" have the key "${key}".\n`,
      );
      return 1;
    }
    const own = ownFields(type);
    if (values['json'] === true) {
      io.stdout(json(plain(set, record, own, data)));
      return 0;
    }
    const filled = own.filter((field) => textOf(valueOf(type, record, field)) !== '');
    const lines = filled
      .filter((field) => !isRich(type, field))
      .map((field) => `${field}: ${textOf(valueOf(type, record, field))}\n`);
    // Rich text is long, so it stands under the other fields, with its name above it.
    const texts = filled
      .filter((field) => isRich(type, field))
      .map((field) => `\n${field}:\n\n${textOf(valueOf(type, record, field))}\n`);
    io.stdout([...lines, ...texts].join(''));
    return 0;
  }

  const records = sortRecords(view, type, filterRecords(view, set));
  if (values['json'] === true) {
    const shown = fields ?? ownFields(type);
    io.stdout(json(records.map((record) => plain(set, record, shown, data))));
    return 0;
  }
  const shown = fields ?? ownFields(type).filter((field) => !isRich(type, field));
  const cell = (record: CheckedRecord, field: string): string =>
    textOf(valueOf(type, record, field)).replace(/\s+/g, ' ');
  io.stdout(table([shown, ...records.map((record) => shown.map((each) => cell(record, each)))]));
  io.stdout(`\n${plural(records.length, 'record')}.\n`);
  return 0;
}

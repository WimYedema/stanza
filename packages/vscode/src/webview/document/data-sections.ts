import {
  FIELD_GUESSES,
  VIEW_STANZA_KIND,
  guessFieldType,
  type FieldGuess,
  type Block,
  type Diagnostic,
  type ListItemBlock,
  type RecordType,
} from '@stanza/core';
import { readViewBlock } from '@stanza/format';
import type { PathLevel, RecordView } from '@stanza/editor';
import type { DataSetView } from '../../shared/protocol.js';
import { el } from '../shared/dom.js';

/**
 * The data of a document in the inspector (item 310), in place of a Data tab: the record of the
 * row at the cursor in a table of records, in the Object tab, and the tables of records, forms and
 * views of the document in its properties. Both are read only; the data editor changes types.
 */

export type DataTarget = { readonly set: string } | { readonly recordType: string };

/** A field to add to a record type, made from a line of a record (ADR 0127). */
export interface NewField {
  readonly recordType: string;
  readonly name: string;
  readonly guess: FieldGuess;
  readonly at: number;
}

export interface DataSectionsHost {
  readonly recordTypes: readonly RecordType[];
  readonly dataSets: readonly DataSetView[];
  readonly openData: (target: DataTarget) => void;
  /** Adds a field to a record type and saves the project file (ADR 0127). */
  readonly addField?: (field: NewField) => void;
}

const GUESS_LABELS: Readonly<Record<FieldGuess, string>> = {
  text: 'Text',
  number: 'Number',
  date: 'Date',
  month: 'Month',
  'yes-no': 'Yes or no',
  list: 'List of text',
};

/**
 * Add field for each line of a record that names no field of its type (ADR 0127): the line, a
 * choice of type with the one its value suggests, and the button.
 */
function newFieldRows(record: RecordView, host: DataSectionsHost): HTMLElement[] {
  const add = host.addField;
  if (add === undefined || record.unknown.length === 0) return [];
  const parts: HTMLElement[] = [
    el(
      'p',
      'inspector-subheading',
      record.unknown.length === 1 ? 'A line that is no field' : 'Lines that are no field',
    ),
  ];
  for (const line of record.unknown) {
    const wrap = el('div', 'inspector-new-field');
    const choice = el('select');
    choice.setAttribute('aria-label', `Type of ${line.name}`);
    const guessed = guessFieldType(line.value);
    for (const guess of FIELD_GUESSES) {
      const option = el('option', undefined, GUESS_LABELS[guess]);
      option.value = guess;
      option.selected = guess === guessed;
      choice.append(option);
    }
    wrap.append(
      el('span', 'term', `${line.name}:`),
      el('span', 'value', line.value === '' ? '—' : line.value),
      choice,
      button(
        `Add field ${line.name}`,
        `Add the field ${line.name} to ${record.recordType} in stanza.yaml, and save it`,
        () => {
          const guess = FIELD_GUESSES.find((each) => each === choice.value) ?? guessed;
          add({ recordType: record.recordType, name: line.name, guess, at: line.place });
        },
      ),
    );
    parts.push(wrap);
  }
  // Saying it before the click: the project file changes on disk (ADR 0127).
  parts.push(
    el(
      'p',
      'muted',
      `Add field writes the field into ${record.recordType} in stanza.yaml and saves it.`,
    ),
  );
  return parts;
}

function button(text: string, title: string, run: () => void): HTMLButtonElement {
  const made = el('button', undefined, text);
  made.type = 'button';
  made.title = title;
  made.addEventListener('click', run);
  return made;
}

function row(term: string, value: string, note?: string): HTMLElement {
  const line = el('div', 'inspector-row');
  const values = el('span', 'value', value);
  line.append(el('span', 'term', term), values);
  if (note !== undefined) {
    const hint = el('span', 'muted', note);
    hint.classList.add('inspector-note');
    line.append(hint);
  }
  return line;
}

const plural = (count: number, one: string, more = `${one}s`): string =>
  `${String(count)} ${count === 1 ? one : more}`;

/** The catalogued set whose records are those of a table, by the table's ID. */
export function setOfTable(
  sets: readonly DataSetView[],
  id: string | undefined,
): string | undefined {
  if (id === undefined) return undefined;
  return sets.find(
    (set) => set.catalogued && set.records.some((record) => record.source?.nodeId === id),
  )?.name;
}

/** The column of each field of a type, matched by its label or its name, case aside. */
function columnsOf(type: RecordType, header: readonly string[]): ReadonlyMap<string, number> {
  const columns = new Map<string, number>();
  const texts = header.map((text) => text.trim().toLowerCase());
  for (const field of type.fields) {
    const at = texts.findIndex(
      (text) => text === field.label.toLowerCase() || text === field.name.toLowerCase(),
    );
    if (at !== -1) columns.set(field.name, at);
  }
  return columns;
}

/** What a field takes, said shortly: its kind, the values of a choice, what a reference names. */
function takes(type: RecordType['fields'][number]['type']): string {
  const value = type.kind === 'list' ? type.of : type;
  const single =
    value.kind === 'choice'
      ? `one of ${value.values.join(', ')}`
      : value.kind === 'reference'
        ? `a key of ${value.to}`
        : value.kind === 'date' && value.month
          ? 'a date or a month'
          : value.kind;
  return type.kind === 'list' ? `a list of ${single}` : single;
}

/** The problems of the record at a place: those of the table whose path ends at that place. */
function problemsAt(diagnostics: readonly Diagnostic[], place: number): readonly Diagnostic[] {
  const at = new RegExp(`\\.${String(place)}(\\.[^.]+)?$`);
  return diagnostics.filter((diagnostic) => at.test(diagnostic.path ?? ''));
}

/**
 * The Record section of a table of records (item 310): with the cursor in a row below the header,
 * the row's record with its fields in the order of the type, what each takes, and its problems;
 * else the table's record type. Edit record type and Show data set open the data editor.
 */
export function recordSection(
  path: readonly PathLevel[],
  table: PathLevel,
  diagnostics: readonly Diagnostic[],
  host: DataSectionsHost,
): HTMLElement[] {
  const recordType = table.recordType;
  if (table.kind !== 'table' || table.form !== undefined || recordType === undefined) return [];
  const type = host.recordTypes.find((each) => each.name === recordType);
  const set = setOfTable(host.dataSets, table.id);
  const actions = el('div', 'inspector-actions');
  actions.append(
    button('Edit record type', `Open the record type ${recordType} in the data editor`, () => {
      host.openData({ recordType });
    }),
  );
  if (set !== undefined) {
    actions.append(
      button('Show data set', `Open the set ${set} in the data editor`, () => {
        host.openData({ set });
      }),
    );
  }
  if (type === undefined) {
    return [
      row('Record type', recordType),
      el('p', 'error', `${recordType} is no record type of the project.`),
      actions,
    ];
  }
  const current = path.find(
    (level) => level.kind === 'row' && level.index !== undefined && level.cells !== undefined,
  );
  const place = current?.index ?? 0;
  const parts: HTMLElement[] = [row('Record type', type.label)];
  if (set !== undefined) parts.push(row('Data set', set));
  if (current === undefined || place === 0) {
    parts.push(el('p', 'muted', 'Put the cursor in a row to see its record.'), actions);
    return parts;
  }
  parts.push(el('p', 'inspector-subheading', `Record ${String(place)}`));
  const columns = columnsOf(type, table.header ?? []);
  for (const field of type.fields) {
    const column = columns.get(field.name);
    const value = column === undefined ? undefined : current.cells?.[column];
    parts.push(
      row(
        `${field.label}${field.required ? ' *' : ''}`,
        column === undefined ? 'no column' : value === undefined || value === '' ? '—' : value,
        takes(field.type),
      ),
    );
  }
  const problems = problemsAt(diagnostics, place);
  if (problems.length > 0) {
    const list = el('ul', 'inspector-problems');
    for (const problem of problems) {
      list.append(el('li', problem.severity, problem.message));
    }
    parts.push(el('p', 'inspector-subheading', plural(problems.length, 'problem')), list);
  }
  parts.push(actions);
  return parts;
}

/**
 * The Record section of a record in a section (ADR 0118, B-356): with the cursor anywhere in it, its
 * record type, its set, its key and title, its fields in the order of the type as they are written,
 * and its problems. Edit record type and Show data set open the data editor.
 */
export function sectionRecordSection(
  record: RecordView,
  diagnostics: readonly Diagnostic[],
  host: DataSectionsHost,
): HTMLElement[] {
  const { recordType } = record;
  const type = host.recordTypes.find((each) => each.name === recordType);
  const set = setOfTable(host.dataSets, record.headingId);
  const actions = el('div', 'inspector-actions');
  actions.append(
    button('Edit record type', `Open the record type ${recordType} in the data editor`, () => {
      host.openData({ recordType });
    }),
  );
  if (set !== undefined) {
    actions.append(
      button('Show data set', `Open the set ${set} in the data editor`, () => {
        host.openData({ set });
      }),
    );
  }
  if (type === undefined) {
    return [
      row('Record type', recordType),
      el('p', 'error', `${recordType} is no record type of the project.`),
      actions,
    ];
  }
  const parts: HTMLElement[] = [row('Record type', type.label)];
  if (set !== undefined) parts.push(row('Data set', set));
  parts.push(
    el('p', 'inspector-subheading', record.key === undefined ? 'Record' : `Record ${record.key}`),
  );
  const written = new Map(record.fields.map((field) => [field.name, field.value]));
  for (const field of type.fields) {
    if (field.builtIn === true) continue;
    const value =
      field.name === 'title'
        ? record.title
        : field.name === type.key && record.key !== undefined
          ? record.key
          : field.type.kind === 'rich-text'
            ? record.body
              ? 'the text under the list'
              : undefined
            : field.name === record.group?.field
              ? record.group.value
              : written.get(field.name);
    parts.push(
      row(
        `${field.label}${field.required ? ' *' : ''}`,
        value === undefined || value === '' ? '—' : value,
        takes(field.type),
      ),
    );
  }
  parts.push(...newFieldRows(record, host));
  if (diagnostics.length > 0) {
    const list = el('ul', 'inspector-problems');
    for (const problem of diagnostics) list.append(el('li', problem.severity, problem.message));
    parts.push(el('p', 'inspector-subheading', plural(diagnostics.length, 'problem')), list);
  }
  parts.push(actions);
  return parts;
}

interface DataBlock {
  readonly label: string;
  readonly about: string;
  readonly id?: string;
  readonly target?: DataTarget;
  /** The problems of the entry, when they are not counted by its ID. */
  readonly problems?: number;
}

/** The tables of records, forms and views of a document, in its order, with list items. */
function dataBlocks(
  blocks: readonly (Block | ListItemBlock)[],
  sets: readonly DataSetView[],
): DataBlock[] {
  return blocks.flatMap((block): DataBlock[] => {
    if (block.type === 'list') return block.items.flatMap((item) => dataBlocks(item.blocks, sets));
    const id = block.id !== undefined ? { id: block.id } : {};
    if (block.type === 'table' && block.form !== undefined) {
      return [{ label: 'Form', about: block.form, ...id, target: { recordType: block.form } }];
    }
    if (block.type === 'table' && block.recordType !== undefined) {
      const set = setOfTable(sets, block.id);
      return [
        {
          label: `Table of ${block.recordType}`,
          about: [plural(block.rows.length, 'record'), ...(set === undefined ? [] : [set])].join(
            ' · ',
          ),
          ...id,
          target: set === undefined ? { recordType: block.recordType } : { set },
        },
      ];
    }
    if (block.type === 'stanza' && block.kind === VIEW_STANZA_KIND) {
      const view = readViewBlock(block.text).view;
      if (view === undefined) return [{ label: 'View', about: 'not readable', ...id }];
      const set = sets.find((each) => each.name === view.data);
      return [
        {
          label: `View of ${view.data}`,
          about:
            set === undefined
              ? 'no such set'
              : `${view.layout} · ${plural(set.records.length, 'record')} in the set`,
          ...id,
          target: { set: view.data },
        },
      ];
    }
    return [];
  });
}

/** The records in the sections of a document as one entry (B-356), with their problems. */
function sectionRecordBlocks(
  records: readonly RecordView[],
  problems: ReadonlyMap<string, number>,
  host: DataSectionsHost,
): DataBlock[] {
  const [first] = records;
  if (first === undefined) return [];
  const type = host.recordTypes.find((each) => each.name === first.recordType);
  const set = setOfTable(host.dataSets, records.find((r) => r.headingId !== undefined)?.headingId);
  let count = 0;
  for (const record of records) {
    count += record.headingId === undefined ? 0 : (problems.get(record.headingId) ?? 0);
  }
  return [
    {
      label: `Records of ${type?.label ?? first.recordType}`,
      about: [
        `${plural(records.length, 'record')} in sections`,
        ...(set === undefined ? [] : [set]),
      ].join(' · '),
      problems: count,
      target: set === undefined ? { recordType: first.recordType } : { set },
    },
  ];
}

/**
 * "Data in this document", in the document's properties (item 310): its tables of records, forms
 * and views, each with its type or set, its records and its problems, and a way to the data editor.
 * Nothing when the document holds no data.
 */
export function documentDataSection(
  blocks: readonly Block[],
  problems: ReadonlyMap<string, number>,
  host: DataSectionsHost,
  records: readonly RecordView[] = [],
): HTMLElement | undefined {
  const found = [
    ...sectionRecordBlocks(records, problems, host),
    ...dataBlocks(blocks, host.dataSets),
  ];
  if (found.length === 0) return undefined;
  const root = el('section', 'inspector-section document-data');
  root.append(el('h2', undefined, 'Data in this document'));
  const list = el('ul', 'data-blocks');
  for (const block of found) {
    const item = el('li');
    const count = block.problems ?? (block.id === undefined ? 0 : (problems.get(block.id) ?? 0));
    item.append(
      el('b', undefined, block.label),
      ' ',
      el(
        'span',
        'muted',
        [block.about, ...(count > 0 ? [plural(count, 'problem')] : [])].join(' · '),
      ),
    );
    const target = block.target;
    if (target !== undefined) {
      item.append(
        ' ',
        button('Open', 'Open it in the data editor', () => {
          host.openData(target);
        }),
      );
    }
    list.append(item);
  }
  root.append(list);
  return root;
}

import {
  FIELD_GUESSES,
  VIEW_STANZA_KIND,
  guessFieldType,
  isHeadingKeyPrefix,
  isRecordName,
  splitRecordHeading,
  type Document,
  type FieldGuess,
  type Block,
  type Diagnostic,
  type ListItemBlock,
  type RecordType,
  type Table,
} from '@stanza/core';
import {
  cellText,
  isPlanName,
  planRecordSetup,
  readViewBlock,
  type TableDataPlan,
} from '@stanza/format';
import { columnTypeItems } from './column-menu.js';
import type { PathLevel, RecordView } from '@stanza/editor';
import type { DataSetView } from '../../shared/protocol.js';
import { el, option } from '../shared/dom.js';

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
  /** Adds an empty line for a new property to the section at the cursor (ADR 0148). */
  readonly addPropertyLine?: () => void;
  /** Adds a column to a table of data, and its property to the type (ADR 0160). */
  readonly addColumn?: (table: string) => void;
  /** Whether Show keys is on, for this person (ADR 0145, B-447). */
  readonly keysShown?: boolean;
  /** Turns Show keys on or off, for this person (B-447). */
  readonly showKeys?: (shown: boolean) => void;
}

const GUESS_LABELS: Readonly<Record<FieldGuess, string>> = {
  text: 'Text',
  number: 'Number',
  date: 'Date',
  month: 'Month',
  'yes-no': 'Checkbox',
  list: 'Multiple values',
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
      record.unknown.length === 1
        ? 'A property that is not set up'
        : 'Properties that are not set up',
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
        `Add property ${line.name}`,
        `Set up the property ${line.name} for every ${typeLabel(host, record.recordType)} where its type is written, and save it`,
        () => {
          const guess = FIELD_GUESSES.find((each) => each === choice.value) ?? guessed;
          add({ recordType: record.recordType, name: line.name, guess, at: line.place });
        },
      ),
    );
    parts.push(wrap);
  }
  // Saying it before the click: the file of the type changes on disk (ADR 0127, ADR 0151).
  parts.push(
    el(
      'p',
      'muted',
      `Add property sets it up for every ${typeLabel(host, record.recordType)} in the file its type is in, stanza.yaml or types/, and saves the file.`,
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

/**
 * Show keys, for a table of data with Stanza's own key (ADR 0145): draws the ID of each row in the
 * margin beside it. It is kept for the person, not in the document (B-447).
 */
function showKeysRow(host: DataSectionsHost): HTMLElement[] {
  const show = host.showKeys;
  if (show === undefined) return [];
  const box = el('input');
  box.type = 'checkbox';
  box.checked = host.keysShown === true;
  box.addEventListener('change', () => {
    show(box.checked);
  });
  const label = el('label', 'value');
  label.title =
    'Draw the ID that Stanza gave each row in the margin beside it; the document does not show it';
  label.append(box, ' Show keys');
  const line = el('div', 'inspector-row');
  line.append(el('span', 'term', 'IDs'), label);
  return [line];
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

/**
 * A property of a record: its name and its value. What it takes is said only while it has no value
 * (B-522), where the author needs it; beside a value it took the room of the value.
 */
function propertyRow(
  field: RecordType['fields'][number],
  value: string | undefined,
  host: DataSectionsHost,
): HTMLElement {
  const empty = value === undefined || value === '';
  const line = row(`${field.label}${field.required ? ' *' : ''}`, empty ? '—' : value);
  line.classList.add('inspector-property');
  if (empty) {
    line.querySelector('.value')?.append(' ', el('span', 'muted', takes(field.type, host)));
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

/** The set of a record in a section: the one its section names (ADR 0176), or the one it is in. */
function setOfRecord(sets: readonly DataSetView[], record: RecordView): string | undefined {
  const named = sets.find((set) => set.catalogued && set.name === record.set);
  return named?.name ?? setOfTable(sets, record.headingId);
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

/**
 * What a property takes, said shortly in the words of the editor (principle 19 of ux-principles):
 * its type, the values of a choice, what a link goes to.
 */
function takes(type: RecordType['fields'][number]['type'], host: DataSectionsHost): string {
  const value = type.kind === 'list' ? type.of : type;
  const many = type.kind === 'list';
  switch (value.kind) {
    case 'choice':
      return `${many ? 'one or more' : 'one'} of ${value.values.join(', ')}`;
    case 'reference':
      return `${many ? 'links' : 'a link'} to ${typeLabel(host, value.to)}`;
    case 'date':
      return value.month ? 'a date or a month' : 'a date';
    case 'yes-no':
      return 'checkbox';
    case 'rich-text':
      return 'text with paragraphs';
    case 'number':
      return many
        ? 'multiple numbers'
        : value.unit === undefined
          ? 'a number'
          : `a number in ${value.unit}`;
    case 'text':
      return many ? 'multiple values' : 'text';
  }
}

/** The label of a type of the project, or its name when the project does not have it. */
function typeLabel(host: DataSectionsHost, name: string): string {
  return host.recordTypes.find((each) => each.name === name)?.label ?? name;
}

/** A set as an author names it: its name with spaces, "risk-register" as "risk register". */
export const setLabel = (set: string): string => set.replace(/-/g, ' ');

/** The problems of the record at a place: those of the table whose path ends at that place. */
function problemsAt(diagnostics: readonly Diagnostic[], place: number): readonly Diagnostic[] {
  const at = new RegExp(`\\.${String(place)}(\\.[^.]+)?$`);
  return diagnostics.filter((diagnostic) => at.test(diagnostic.path ?? ''));
}

/**
 * The Record section of a table of records (item 310): with the cursor in a row below the header,
 * the row's record with its fields in the order of the type and its problems;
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
  const { addColumn } = host;
  const id = table.id;
  if (type !== undefined && addColumn !== undefined && id !== undefined) {
    actions.append(
      button('+ Column', `Add a column, and its property to ${type.label}`, () => {
        addColumn(id);
      }),
    );
  }
  actions.append(
    button('Edit columns…', `Open the columns of ${recordType} in the data editor`, () => {
      host.openData({ recordType });
    }),
  );
  if (set !== undefined) {
    actions.append(
      button(`Show all ${setLabel(set)}`, `Open ${setLabel(set)} in the data editor`, () => {
        host.openData({ set });
      }),
    );
  }
  if (type === undefined) {
    return [
      row('Each row is a', recordType),
      el(
        'p',
        'error',
        `The project has no type ${recordType}. Check the name in the table's settings, or add it in the data editor.`,
      ),
      actions,
    ];
  }
  const current = path.find(
    (level) => level.kind === 'row' && level.index !== undefined && level.cells !== undefined,
  );
  const place = current?.index ?? 0;
  const parts: HTMLElement[] = [
    row('Each row is a', type.label),
    ...(type.key === undefined ? showKeysRow(host) : []),
  ];
  if (current === undefined || place === 0) {
    parts.push(el('p', 'muted', 'Put the cursor in a row to see its values.'), actions);
    return parts;
  }
  parts.push(el('p', 'inspector-subheading', `Row ${String(place)}`));
  const columns = columnsOf(type, table.header ?? []);
  // Stanza's own key, which the table does not show (ADR 0145).
  if (type.key === undefined) {
    const own = (table.header ?? []).findIndex((header) => header.trim().toLowerCase() === 'key');
    const key = own < 0 ? undefined : current.cells?.[own];
    parts.push(
      row(
        'ID',
        key === undefined || key === '' ? 'none yet' : key,
        "Stanza's own, not shown in the table",
      ),
    );
  }
  for (const field of type.fields) {
    const column = columns.get(field.name);
    const value = column === undefined ? undefined : current.cells?.[column];
    parts.push(propertyRow(field, column === undefined ? 'no column' : value, host));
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
  const set = setOfRecord(host.dataSets, record);
  const actions = el('div', 'inspector-actions');
  actions.append(
    button('Edit properties…', `Open the properties of ${recordType} in the data editor`, () => {
      host.openData({ recordType });
    }),
  );
  if (set !== undefined) {
    actions.append(
      button(`Show all ${setLabel(set)}`, `Open ${setLabel(set)} in the data editor`, () => {
        host.openData({ set });
      }),
    );
  }
  if (type === undefined) {
    return [
      row('Each section is a', recordType),
      el(
        'p',
        'error',
        `The project has no type ${recordType}. Check the document's type, or add it in the data editor.`,
      ),
      actions,
    ];
  }
  const { addPropertyLine } = host;
  if (addPropertyLine !== undefined) {
    actions.prepend(
      button(
        '+ New property',
        'Add a line for a property of your own, written as "name: value"',
        addPropertyLine,
      ),
    );
  }
  const parts: HTMLElement[] = [row('Each section is a', type.label)];
  parts.push(
    el(
      'p',
      'inspector-subheading',
      record.key === undefined ? type.label : `${type.label} ${record.key}`,
    ),
  );
  const written = new Map(record.fields.map((field) => [field.name, field.value]));
  for (const field of type.fields) {
    if (field.builtIn === true) continue;
    const value =
      field.name === record.titleField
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
    parts.push(propertyRow(field, value, host));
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
      if (view === undefined) return [{ label: 'Table', about: 'not readable', ...id }];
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

/**
 * The records in the sections of a document (B-356), an entry for each type and set of them (ADR
 * 0176), with their problems.
 */
function sectionRecordBlocks(
  records: readonly RecordView[],
  problems: ReadonlyMap<string, number>,
  host: DataSectionsHost,
): DataBlock[] {
  const lists = new Map<string, RecordView[]>();
  for (const record of records) {
    const name = `${record.recordType}\n${record.set ?? ''}`;
    lists.set(name, [...(lists.get(name) ?? []), record]);
  }
  return [...lists.values()].flatMap((list) => sectionRecordBlock(list, problems, host));
}

function sectionRecordBlock(
  records: readonly RecordView[],
  problems: ReadonlyMap<string, number>,
  host: DataSectionsHost,
): DataBlock[] {
  const [first] = records;
  if (first === undefined) return [];
  const type = host.recordTypes.find((each) => each.name === first.recordType);
  const set = setOfRecord(host.dataSets, records.find((r) => r.headingId !== undefined) ?? first);
  let count = 0;
  for (const record of records) {
    count += record.headingId === undefined ? 0 : (problems.get(record.headingId) ?? 0);
  }
  return [
    {
      label: `${type?.label ?? first.recordType} sections`,
      about: [
        `${plural(records.length, 'section')} with properties`,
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

/** What Create data set asks the host to make (ADR 0127). */
export interface NewDataSet {
  readonly name: string;
  readonly level: number;
  readonly prefix: string;
}

/** A name for the set, from the document's title: lowercase, words joined by hyphens. */
export function dataSetName(title: string | undefined): string {
  const words = (title ?? '').toLowerCase().match(/[a-z0-9]+/g) ?? [];
  const name = words.join('-').replace(/^[0-9-]+/, '');
  return isRecordName(name) ? name : 'items';
}

/** The prefix of the keys: the heading's own, else the name's first letter and a hyphen. */
export function keyPrefix(heading: string, name: string): string {
  const key = splitRecordHeading(heading)?.key;
  const own = key === undefined ? undefined : /^[A-Za-z]+-?/.exec(key)?.[0];
  return own ?? `${(name.charAt(0) || 'R').toUpperCase()}-`;
}

/**
 * Create data set (ADR 0127), on a heading of a document without a type, as a section or as the
 * block at the cursor: the headings at its
 * level become records, with a key before each title. It asks for the name and the prefix, says
 * what it will do in `stanza.yaml` and in the document, and refuses a name that is taken. Not in a
 * document with a heading whose sections are records (ADR 0176), which a type would refuse.
 */
export function createDataSetSection(
  document: Document,
  heading: PathLevel,
  host: DataSectionsHost,
  create: (setup: NewDataSet) => void,
): HTMLElement[] {
  const level = heading.level;
  // The section of a heading, or the heading itself with the cursor in it (B-379).
  const onHeading = heading.kind === 'section' || heading.kind === 'block';
  if (!onHeading || level === undefined || document.meta.type !== undefined) {
    return [];
  }
  if (document.blocks.some((block) => block.type === 'heading' && block.records !== undefined)) {
    return [];
  }
  const name = el('input');
  name.setAttribute('aria-label', 'Name of the type');
  name.value = dataSetName(document.meta.title);
  const prefix = el('input');
  prefix.setAttribute('aria-label', 'Prefix of the keys');
  prefix.value = keyPrefix(heading.text ?? '', name.value);
  const said = el('p', 'muted');
  const go = button(
    'Add properties to these sections',
    'Set up a type for these sections in a file of its own and in stanza.yaml, and save them',
    () => {
      create({ name: name.value.trim(), level, prefix: prefix.value.trim() });
    },
  );
  const taken = (wanted: string): boolean =>
    host.recordTypes.some((type) => type.name === wanted) ||
    host.dataSets.some((set) => set.name === wanted);
  const update = (): void => {
    const wanted = name.value.trim();
    const keys = prefix.value.trim();
    let problem: string | undefined;
    if (!isRecordName(wanted)) problem = 'The name is lowercase words joined by hyphens.';
    else if (taken(wanted)) problem = `The project already has ${wanted}.`;
    else if (!isHeadingKeyPrefix(keys)) problem = 'The prefix is letters and an optional hyphen.';
    go.disabled = problem !== undefined;
    if (problem !== undefined) {
      said.textContent = problem;
      return;
    }
    const plan = planRecordSetup(document, { name: wanted, level, prefix: keys });
    const count = (n: number, one: string): string => `${String(n)} ${one}${n === 1 ? '' : 's'}`;
    const given =
      plan.keys.length === 0
        ? ''
        : `, and gives ${count(plan.keys.length, 'heading')} an ID, from ${plan.keys[0] ?? ''}`;
    said.textContent =
      `Sets up the type ${wanted} in types/${wanted}.yaml, and its sections and set in stanza.yaml, and saves them. ` +
      `In this document, sets its type to ${wanted}${given}. ` +
      `${count(plan.headings, 'section')} at level ${String(level)} get properties.`;
  };
  name.addEventListener('input', update);
  prefix.addEventListener('input', update);
  update();
  const form = el('div', 'inspector-new-field');
  form.append(el('span', 'term', 'Name'), name, el('span', 'term', 'ID prefix'), prefix);
  const actions = el('div', 'inspector-actions');
  actions.append(go);
  return [
    el('p', 'muted', 'Give the sections at this level properties, and an ID in each heading.'),
    form,
    said,
    actions,
  ];
}

/**
 * Where the Data editor button opens the data editor (B-363): at the set of the document's records
 * in sections, else at their record type; a document without records opens it as it is.
 */
export function ownData(
  records: readonly RecordView[],
  sets: readonly DataSetView[],
): Partial<{ readonly set: string; readonly recordType: string }> {
  for (const record of records) {
    const set = setOfRecord(sets, record);
    if (set !== undefined) return { set };
  }
  const [first] = records;
  return first === undefined ? {} : { recordType: first.recordType };
}

/**
 * Set column types (ADR 0145), for a table without a type: the plan of the table as data, to be
 * changed before anything is written. A type for each column, and whether it is required; the
 * name; and which column is the ID, or Stanza's own, hidden. Says what it writes to `stanza.yaml`.
 * A record type of the project whose fields the headers name is offered first, in place of a new
 * one: then only a set is written.
 */
export function tableSetUpSection(
  table: Table,
  plan: TableDataPlan,
  recordTypes: readonly RecordType[],
  make: (plan: TableDataPlan) => void,
  existing?: {
    readonly type: RecordType;
    /** The sets of tables of the type that the rows can join (ADR 0151). */
    readonly join: readonly string[];
    /** The name offered for a set of their own. */
    readonly own: string;
    /** True when the rows cannot be in the set named after the type, as a catalogue set has it. */
    readonly mustOwn: boolean;
    /** The names of the project's sets. */
    readonly taken: ReadonlySet<string>;
    /** Makes the table data of the type, with the set it names, if any. */
    readonly use: (set?: string) => void;
  },
): HTMLElement[] {
  let name = plan.name;
  const fields = plan.fields.map((field) => ({ ...field }));
  let key = plan.key;
  const intro = el(
    'p',
    'muted',
    'Say what each column holds: each row of the table is then checked, + Row fills it in, and its rows can be linked to.',
  );
  const nameInput = el('input');
  nameInput.value = name;
  nameInput.setAttribute('aria-label', 'Name of the type');
  const said = el('p', 'muted');
  const problem = el('p', 'error');
  const go = button(
    'Set column types',
    'Write the type and its columns to a file of its own, and make each row of the table one',
    () => {
      make({ name, label: plan.label, fields, ...(key !== undefined ? { key } : {}) });
    },
  );
  const refresh = (): void => {
    const bad = !isPlanName(name) ? 'The name is lowercase words joined by hyphens.' : undefined;
    problem.textContent = bad ?? '';
    problem.hidden = bad === undefined;
    go.disabled = bad !== undefined;
    said.textContent = `Writes the type ${name} and its ${String(fields.length)} columns to types/${name}.yaml and saves it. ${key === undefined ? 'Each row gets an ID of Stanza\u2019s own, in a new first column.' : `The column ${fields.find((field) => field.name === key)?.label ?? key} is the ID of each row.`}`;
  };
  nameInput.addEventListener('input', () => {
    name = nameInput.value.trim();
    refresh();
  });
  const columns = fields.map((field, column) => {
    const values = table.rows.map((row) => cellText(row[column] ?? { blocks: [] }));
    const items = [
      ...columnTypeItems(values, recordTypes),
      { label: 'Text with paragraphs', type: { kind: 'rich-text' } as const },
    ];
    const current = JSON.stringify(field.type);
    if (!items.some((item) => JSON.stringify(item.type) === current)) {
      items.unshift({ label: 'As guessed', type: field.type });
    }
    const choice = el('select');
    choice.setAttribute('aria-label', `Type of ${field.label}`);
    items.forEach((item, index) => {
      const made = el('option', undefined, item.label);
      made.value = String(index);
      if (JSON.stringify(item.type) === current) made.selected = true;
      choice.append(made);
    });
    choice.addEventListener('change', () => {
      const item = items[Number(choice.value)];
      if (item !== undefined) fields[column] = { ...(fields[column] ?? field), type: item.type };
    });
    const required = el('input');
    required.type = 'checkbox';
    required.checked = field.required;
    required.setAttribute('aria-label', `${field.label} is required`);
    required.addEventListener('change', () => {
      fields[column] = { ...(fields[column] ?? field), required: required.checked };
    });
    const line = el('div', 'inspector-row');
    line.append(el('span', 'term', field.label), choice, required);
    return line;
  });
  const keyChoice = el('select');
  keyChoice.setAttribute('aria-label', 'ID of each row');
  const own = el('option', undefined, 'Stanza\u2019s own, in a new column');
  own.value = '';
  keyChoice.append(own);
  if (plan.key !== undefined) {
    const first = el('option', undefined, plan.fields[0]?.label ?? plan.key);
    first.value = plan.key;
    first.selected = true;
    keyChoice.append(first);
  }
  keyChoice.addEventListener('change', () => {
    key = keyChoice.value === '' ? undefined : keyChoice.value;
    refresh();
  });
  const nameRow = el('div', 'inspector-row');
  nameRow.append(el('span', 'term', 'Name'), nameInput);
  const keyRow = el('div', 'inspector-row');
  keyRow.append(el('span', 'term', 'ID'), keyChoice);
  const actions = el('div', 'inspector-actions');
  actions.append(go);
  refresh();
  const setUp = [nameRow, ...columns, keyRow, problem, said, actions];
  if (existing === undefined) return [intro, ...setUp];
  const { type } = existing;
  const each = el('select');
  each.setAttribute('aria-label', 'Each row is a');
  const old = el('option', undefined, type.label);
  old.value = type.name;
  const fresh = el('option', undefined, 'New type');
  fresh.value = '';
  each.append(old, fresh);
  // Where the rows go (ADR 0151): the set of other tables of the type, or one of their own.
  const goes = el('select');
  goes.setAttribute('aria-label', 'The rows go to');
  for (const name of existing.join) goes.append(option(name, `the set ${name}`));
  goes.append(option('', 'a set of their own'));
  const ownName = el('input');
  ownName.setAttribute('aria-label', 'Name of their set');
  ownName.value = existing.own;
  const asked = existing.join.length > 0 || existing.mustOwn;
  const goesRow = el('div', 'inspector-row');
  goesRow.append(el('span', 'term', 'The rows go to'), goes);
  const ownRow = el('div', 'inspector-row');
  ownRow.append(el('span', 'term', 'Set'), ownName);
  const useSaid = el('p', 'muted');
  const useProblem = el('p', 'error');
  // The set the rows go to, and whether it is written as set="…".
  const chosen = (): { readonly name: string; readonly written: boolean } =>
    goes.value === '' || !asked
      ? { name: asked ? ownName.value.trim() : type.name, written: asked }
      : { name: goes.value, written: goes.value !== type.name };
  const use = button(
    `Make each row a ${type.label}`,
    `Give the table the type ${type.name}`,
    () => {
      const set = chosen();
      existing.use(set.written ? set.name : undefined);
    },
  );
  const useActions = el('div', 'inspector-actions');
  useActions.append(use);
  const explain = (): void => {
    const set = chosen();
    const bad = !isPlanName(set.name)
      ? 'The name of the set is lowercase words joined by hyphens.'
      : set.written && goes.value === '' && existing.taken.has(set.name)
        ? `The project already has a set ${set.name}.`
        : undefined;
    useProblem.textContent = bad ?? '';
    useProblem.hidden = bad === undefined;
    use.disabled = bad !== undefined;
    ownRow.hidden = !asked || goes.value !== '';
    useSaid.textContent = `The headers are the properties of ${type.label}, which the project has. The rows are in the set ${set.name}${set.written ? `, which the table names with set="${set.name}"` : ''}; nothing is written to stanza.yaml.`;
  };
  goes.addEventListener('change', explain);
  ownName.addEventListener('input', explain);
  const choose = (): void => {
    const old = each.value !== '';
    for (const part of setUp) part.hidden = old;
    // The problem line stays hidden while there is no problem.
    if (!old) refresh();
    goesRow.hidden = !old || existing.join.length === 0;
    useSaid.hidden = !old;
    useActions.hidden = !old;
    if (old) explain();
    else {
      ownRow.hidden = true;
      useProblem.hidden = true;
    }
  };
  each.addEventListener('change', choose);
  if (existing.join.length === 0) goes.value = '';
  choose();
  const eachRow = el('div', 'inspector-row');
  eachRow.append(el('span', 'term', 'Each row is a'), each);
  return [intro, eachRow, goesRow, ownRow, useProblem, useSaid, useActions, ...setUp];
}

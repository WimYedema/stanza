import type {
  DataModel,
  DataSetView,
  NewSet,
  ProblemView,
  RecordRowView,
  SetGroup,
  SourcePlace,
} from '../../shared/data-protocol.js';
import { fillHead } from '../shared/column-heads.js';
import { el, option } from '../shared/dom.js';
import { arranged, arrangementOf, filterText, type Arrangement } from './arrangement.js';

/**
 * The Data sets view of the data editor (ADR 0114): the sets grouped by where they are, the
 * records of the one selected beside them, read only, and in the inspector the set or the record
 * selected. The data editor writes no document: a problem's way out opens where the record is. A
 * record of a data file that Stanza owns (ADR 0112) is the exception: the inspector edits it, and
 * "+ New record" adds one. A record can be moved wherever the order of the set is that of its file
 * (ADR 0185). The records are sorted and filtered by hand from the headings of their columns, which
 * changes only what is shown (B-465).
 */

export const GROUPS: readonly { readonly id: SetGroup; readonly title: string }[] = [
  { id: 'tables', title: 'In documents' },
  { id: 'files', title: 'Data files' },
  { id: 'documents', title: 'Documents of a type' },
];

/** How many rows of a set are shown until "Show all" is chosen. */
export const FIRST_ROWS = 50;

export interface SetsActions {
  readonly selectSet: (name: string) => void;
  readonly selectRow: (set: string, place: number) => void;
  readonly showAll: (set: string) => void;
  readonly open: (source: SourcePlace) => void;
  readonly openRecordType: (name: string) => void;
  readonly addChoiceValue: (recordType: string, field: string, value: string) => void;
  readonly newSet: () => void;
  readonly addSet: (set: NewSet) => void;
  readonly cancelNewSet: () => void;
  /** Adds a record with the next key at the end of an owned data file. */
  readonly addRecord: (set: string) => void;
  /**
   * Proposes to remove a record of an owned data file: shown with what it does, as a change of a
   * type is, until it is kept or cancelled.
   */
  readonly removeRecord: (set: string, place: number) => void;
  /**
   * Moves a record to before the one at a place, or to the end of what it stays in (ADR 0185).
   */
  readonly moveRecord: (set: string, place: number, before: number | undefined) => void;
  /** Why a record does not move: shown, or for a screen reader alone. */
  readonly stays: (text: string, shown: boolean) => void;
  readonly keepRemoval: () => void;
  readonly cancelRemoval: () => void;
  /** Sorts the records shown by a field; `add` keeps the fields they are sorted by already. */
  readonly sortBy: (set: string, field: string, add: boolean) => void;
  /** Opens the filter of a field at its button. */
  readonly openFilter: (set: string, field: string, anchor: HTMLElement) => void;
  readonly clearSorting: (set: string) => void;
  readonly clearFilters: (set: string) => void;
}

/** True when the set's name, its type or one of its fields holds the text of Find. */
export function matchesFind(set: DataSetView, find: string): boolean {
  const text = find.trim().toLowerCase();
  if (text === '') return true;
  return [set.name, set.type, ...set.fields.flatMap((field) => [field.name, field.label])].some(
    (each) => each.toLowerCase().includes(text),
  );
}

/** The count of a set's problems that are shown. */
export const shownProblems = (set: DataSetView): number =>
  set.problems.filter((problem) => problem.state === 'shown').length;

/** The sets the list shows: those Find matches, and only those with problems when asked. */
export function visibleSets(
  model: DataModel,
  find: string,
  onlyProblems: boolean,
): readonly DataSetView[] {
  return model.sets.filter(
    (set) => matchesFind(set, find) && (!onlyProblems || shownProblems(set) > 0),
  );
}

export function link(text: string, title: string, run: () => void): HTMLButtonElement {
  const button = el('button', 'link', text);
  button.type = 'button';
  button.title = title;
  button.addEventListener('click', run);
  return button;
}

export function button(text: string, title: string, run: () => void): HTMLButtonElement {
  const made = el('button', undefined, text);
  made.type = 'button';
  made.title = title;
  made.addEventListener('click', run);
  return made;
}

const plural = (count: number, one: string, more = `${one}s`): string =>
  `${String(count)} ${count === 1 ? one : more}`;

function setItem(set: DataSetView, selected: boolean, actions: SetsActions): HTMLElement {
  const item = el('button', 'set-item');
  item.type = 'button';
  item.setAttribute('role', 'option');
  item.setAttribute('aria-selected', String(selected));
  item.dataset['set'] = set.name;
  item.append(el('span', 'name', set.name));
  const problems = shownProblems(set);
  item.append(
    problems > 0
      ? el('span', 'badge problems', plural(problems, 'problem'))
      : el('span', 'badge', String(set.records.length)),
  );
  const about = [
    set.type === '' ? 'no type' : set.type,
    plural(set.records.length, 'record'),
    ...(set.access === undefined ? [] : [set.access]),
    ...(set.catalogued ? [] : ['not in the catalogue']),
  ];
  item.append(el('span', 'about', `${set.source} · ${about.join(' · ')}`));
  item.addEventListener('click', () => {
    actions.selectSet(set.name);
  });
  return item;
}

/** The list of sets, grouped by where they are, with "+ New data set" under it. */
export function setList(
  sets: readonly DataSetView[],
  selected: string | undefined,
  actions: SetsActions,
): HTMLElement {
  const list = el('div', 'set-list');
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', 'Data sets');
  for (const group of GROUPS) {
    const members = sets.filter((set) => set.group === group.id);
    if (members.length === 0) continue;
    const section = el('section', 'set-group');
    section.append(el('h2', undefined, group.title));
    section.append(...members.map((set) => setItem(set, set.name === selected, actions)));
    list.append(section);
  }
  if (sets.length === 0) list.append(el('p', 'muted', 'No data set matches.'));
  const add = button(
    '+ New data set',
    'Add a set to the catalogue in keimeno.yaml',
    actions.newSet,
  );
  add.classList.add('add-set');
  list.append(add);
  return list;
}

/** Whether two records stay in the same file, table or group, so that one can go beside the other. */
const together = (one: RecordRowView | undefined, other: RecordRowView | undefined): boolean =>
  one?.room !== undefined && one.room === other?.room;

/** Why a record does not go where another is. */
function apart(set: DataSetView, record: RecordRowView, other: RecordRowView): string {
  if (record.source?.path !== other.source?.path) return 'A record stays in its own document.';
  return set.groupLabel === undefined
    ? `A record stays in its own ${set.group === 'tables' ? 'table' : 'section'}.`
    : `Change its ${set.groupLabel} to move it to another group.`;
}

/** Moves the record at an index of the set one up or down, or says why it stays. */
function step(set: DataSetView, index: number, by: -1 | 1, actions: SetsActions): void {
  const { records } = set;
  const [record, other] = [records[index], records[index + by]];
  if (record === undefined) return;
  if (other === undefined) {
    actions.stays(by < 0 ? 'First record' : 'Last record', false);
  } else if (!together(record, other)) actions.stays(apart(set, record, other), true);
  else moveBeside(set, record, index + by, by > 0, actions);
}

/** Moves a record to before or after the one at an index, which stays in the same as it does. */
function moveBeside(
  set: DataSetView,
  record: RecordRowView,
  index: number,
  after: boolean,
  actions: SetsActions,
): void {
  const next = set.records[after ? index + 1 : index];
  if (next === record) return;
  actions.moveRecord(set.name, record.place, together(record, next) ? next?.place : undefined);
}

/**
 * The handle of a record, to drag it to another place: the rows it is over show where it lands.
 * `dragged` holds the record while it is dragged.
 */
function withHandle(
  row: HTMLTableRowElement,
  cell: HTMLTableCellElement,
  set: DataSetView,
  index: number,
  dragged: { record?: RecordRowView | undefined },
  actions: SetsActions,
): void {
  const record = set.records[index];
  if (record === undefined) return;
  const grip = el('span', 'record-grip');
  grip.title = 'Drag to move the record (Alt+Up, Alt+Down)';
  grip.setAttribute('aria-hidden', 'true');
  grip.draggable = true;
  cell.classList.add('with-grip');
  cell.append(grip);
  const clear = (): void => {
    row.classList.remove('land-before', 'land-after');
  };
  const lower = (event: DragEvent): boolean => {
    const box = row.getBoundingClientRect();
    return event.clientY > (box.top + box.bottom) / 2;
  };
  grip.addEventListener('dragstart', (event) => {
    dragged.record = record;
    event.dataTransfer?.setData('text/plain', record.key ?? String(record.place));
    event.dataTransfer?.setDragImage(row, 0, 0);
  });
  grip.addEventListener('dragend', () => {
    dragged.record = undefined;
  });
  row.addEventListener('dragover', (event) => {
    if (dragged.record === undefined) return;
    // Taken everywhere, so that a drop where the record cannot go can say why.
    event.preventDefault();
    clear();
    if (together(dragged.record, record)) {
      row.classList.add(lower(event) ? 'land-after' : 'land-before');
    }
  });
  row.addEventListener('dragleave', clear);
  row.addEventListener('drop', (event) => {
    const moved = dragged.record;
    if (moved === undefined) return;
    event.preventDefault();
    clear();
    if (moved === record) return;
    if (together(moved, record)) moveBeside(set, moved, index, lower(event), actions);
    else actions.stays(apart(set, moved, record), true);
  });
  row.addEventListener('keydown', (event) => {
    if (!event.altKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
    event.preventDefault();
    step(set, index, event.key === 'ArrowUp' ? -1 : 1, actions);
  });
}

/** What to clear before records can be moved, in words, or undefined when nothing is in the way. */
function inTheWay({ sort, filters }: Arrangement): string | undefined {
  const parts = [
    ...(sort.length > 0 ? ['sorting'] : []),
    ...(filters.size > 0 ? [filters.size === 1 ? 'filter' : 'filters'] : []),
  ];
  return parts.length === 0 ? undefined : `Clear the ${parts.join(' and the ')} to move records.`;
}

/** How many records are shown and in what order, when they are sorted or filtered by hand. */
export function arrangementText(set: DataSetView, now: Arrangement, shown: number): string {
  const { sort, filters } = arrangementOf(set, now);
  const count =
    filters.size === 0
      ? plural(set.records.length, 'record')
      : `${String(shown)} of ${plural(set.records.length, 'record')}`;
  const fields = sort.map(({ field, descending }) => {
    const label = set.fields.find((each) => each.name === field)?.label ?? field;
    return descending ? `${label} (descending)` : label;
  });
  return `${count}${fields.length > 0 ? `, sorted by ${fields.join(', then ')}` : ''}.`;
}

/** The line above records that are sorted or filtered by hand, with the way back. */
function arrangementLine(
  set: DataSetView,
  now: Arrangement,
  shown: number,
  actions: SetsActions,
): HTMLElement {
  const line = el('div', 'arranged');
  line.append(el('span', undefined, arrangementText(set, now, shown)));
  const clear = (text: string, title: string, control: string, run: () => void): void => {
    const made = button(text, title, run);
    made.dataset['control'] = control;
    line.append(made);
  };
  if (now.sort.length > 0) {
    clear('Clear sorting', 'Show the records in the order of the set', 'clear-sorting', () => {
      actions.clearSorting(set.name);
    });
  }
  if (now.filters.size > 0) {
    clear(
      now.filters.size === 1 ? 'Clear filter' : 'Clear filters',
      'Show every record of the set',
      'clear-filters',
      () => {
        actions.clearFilters(set.name);
      },
    );
  }
  const stuck = inTheWay(now);
  if (stuck !== undefined && set.records.some((record) => record.room !== undefined)) {
    line.append(el('span', 'muted', stuck));
  }
  return line;
}

/**
 * The records of a set as a read-only table, the rows with problems marked, sorted and filtered as
 * `by` says.
 */
export function recordTable(
  set: DataSetView,
  selectedRow: number | undefined,
  all: boolean,
  actions: SetsActions,
  by?: Arrangement,
): HTMLElement {
  const now = arrangementOf(set, by);
  const stuck = inTheWay(now);
  const root = el('section', 'records');
  root.setAttribute('aria-label', `Records of ${set.name}`);
  root.append(el('h2', undefined, `${set.name} · ${plural(set.records.length, 'record')}`));
  if (set.access === 'owned') {
    const add = button(
      set.nextKey === undefined ? '+ New record' : `+ New record ${set.nextKey}`,
      `Add a record at the end of ${set.source}${set.nextKey === undefined ? '' : ` with the key ${set.nextKey}`}`,
      () => {
        actions.addRecord(set.name);
      },
    );
    add.classList.add('add-record');
    root.append(add);
  }
  if (set.records.length === 0) {
    root.append(el('p', 'muted', 'The set has no records.'));
    return root;
  }
  const records = arranged(set, now);
  if (stuck !== undefined) root.append(arrangementLine(set, now, records.length, actions));
  const table = el('table');
  const head = el('tr');
  head.append(
    el('th', undefined, '#'),
    ...set.fields.map((field) => {
      const cell = el('th');
      const filter = now.filters.get(field.name);
      fillHead(cell, {
        field: field.name,
        label: field.label,
        sort: now.sort,
        sortBy: (add) => {
          actions.sortBy(set.name, field.name, add);
        },
        ...(filter !== undefined ? { filtered: filterText(filter) } : {}),
        openFilter: (anchor) => {
          actions.openFilter(set.name, field.name, anchor);
        },
      });
      return cell;
    }),
  );
  const thead = el('thead');
  thead.append(head);
  const body = el('tbody');
  const rows = all ? records : records.slice(0, FIRST_ROWS);
  const dragged: { record?: RecordRowView } = {};
  for (const [index, record] of rows.entries()) {
    const row = el('tr');
    row.dataset['place'] = String(record.place);
    row.tabIndex = 0;
    row.setAttribute('aria-selected', String(record.place === selectedRow));
    if (record.problems > 0) {
      row.classList.add('has-problems');
      row.title = plural(record.problems, 'problem');
    }
    const number = el('td', undefined, String(record.place));
    if (record.room !== undefined) {
      if (stuck === undefined) withHandle(row, number, set, index, dragged, actions);
      else {
        // The order shown is not that of the file, so a record has no place to go (ADR 0185).
        row.addEventListener('keydown', (event) => {
          if (!event.altKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
          event.preventDefault();
          actions.stays(stuck, true);
        });
      }
    }
    row.append(
      number,
      ...set.fields.map((field) => {
        const value = record.values[field.name] ?? '';
        const source = record.source;
        // The key opens the record where it is written (B-365).
        if (field.name === set.key && value !== '' && source !== undefined) {
          const cell = el('td');
          const open = link(value, `Open ${placeText(source)}`, () => {
            actions.open(source);
          });
          open.addEventListener('click', (event) => {
            event.stopPropagation();
          });
          cell.append(open);
          return cell;
        }
        const cell = el('td', undefined, value);
        // A long value is cut short in the table; the whole of it shows on hover.
        if (value !== '') cell.title = value;
        return cell;
      }),
    );
    const select = (): void => {
      actions.selectRow(set.name, record.place);
    };
    const source = record.source;
    row.addEventListener('click', select);
    // A double click, or Enter on the selected row, opens the record, also one without a key.
    if (source !== undefined) {
      row.addEventListener('dblclick', () => {
        actions.open(source);
      });
    }
    row.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' || event.target !== row) return;
      if (record.place === selectedRow && source !== undefined) actions.open(source);
      else select();
    });
    body.append(row);
  }
  table.append(thead, body);
  // Only the table scrolls to the side: what is said above it stays in view.
  const scroller = el('div', 'record-scroll');
  scroller.dataset['records'] = set.name;
  scroller.append(table);
  root.append(scroller);
  if (records.length === 0) {
    root.append(
      el('p', 'muted', `No record passes the ${now.filters.size === 1 ? 'filter' : 'filters'}.`),
    );
  }
  if (rows.length < records.length) {
    const more = link(
      `Show all ${String(records.length)} records`,
      now.filters.size > 0 ? 'Show every record the filters leave' : 'Show every record of the set',
      () => {
        actions.showAll(set.name);
      },
    );
    more.classList.add('all');
    root.append(more);
  }
  return root;
}

export function definitions(
  pairs: readonly (readonly [string, string | HTMLElement])[],
): HTMLElement {
  const list = el('dl');
  for (const [term, value] of pairs) {
    const dd = el('dd');
    dd.append(value);
    list.append(el('dt', undefined, term), dd);
  }
  return list;
}

const placeText = (source: SourcePlace): string =>
  source.line !== undefined ? `${source.path}, line ${String(source.line)}` : source.path;

function problemItem(set: DataSetView, problem: ProblemView, actions: SetsActions): HTMLElement {
  const item = el('li', `problem ${problem.severity} ${problem.state}`);
  const code = el(
    'span',
    'code',
    problem.state === 'shown' ? problem.code : `${problem.code} (${problem.state})`,
  );
  item.append(code, el('span', 'message', problem.message));
  const exits = el('div', 'exits');
  // Each problem has a way out (UX principle 10): the record in its document, or the type.
  if (problem.source !== undefined) {
    const source = problem.source;
    exits.append(
      button(problem.place === undefined ? 'Open' : 'Open row', `Open ${placeText(source)}`, () => {
        actions.open(source);
      }),
    );
  }
  if (problem.notAllowed !== undefined && set.type !== '') {
    const { field, value } = problem.notAllowed;
    exits.append(
      button(`Allow "${value}"`, `Add "${value}" to the values of ${set.type}.${field}`, () => {
        actions.addChoiceValue(set.type, field, value);
      }),
    );
  }
  if (exits.childElementCount > 0) item.append(exits);
  return item;
}

const TYPE_FROM: Record<DataSetView['typeFrom'], string> = {
  catalogue: 'the catalogue',
  annotation: "the table's annotation",
  'document-type': 'the document type',
};

/** The inspector of a set: what it is, its problems, the views that show it, who refers to it. */
export function setInspector(set: DataSetView, actions: SetsActions): HTMLElement {
  const root = el('div', 'set-inspector');
  root.append(el('p', 'breadcrumb', `Data sets › ${set.name}`));
  const type =
    set.type === ''
      ? el('span', 'muted', 'none')
      : link(set.type, `Open the record type ${set.type}`, () => {
          actions.openRecordType(set.type);
        });
  root.append(
    definitions([
      ['Name', set.name],
      ['Source', set.source],
      ['Record type', type],
      ['Type named in', TYPE_FROM[set.typeFrom]],
      ['Key', set.key ?? 'none'],
      ['Records', String(set.records.length)],
      ...(set.access === undefined
        ? []
        : [['File', set.access === 'owned' ? 'owned by Stanza' : 'read only'] as const]),
    ]),
  );

  root.append(el('h2', undefined, 'Problems'));
  if (set.problems.length === 0) root.append(el('p', 'muted', 'None.'));
  else {
    const list = el('ul');
    list.append(...set.problems.map((problem) => problemItem(set, problem, actions)));
    root.append(list);
  }

  root.append(el('h2', undefined, 'Shown in'));
  if (set.views.length === 0) {
    root.append(
      el(
        'p',
        'muted',
        set.catalogued ? 'No view shows it.' : 'A view shows only a set of the catalogue.',
      ),
    );
  } else {
    // By document, each view named by its caption or its section (B-366).
    const byDocument = new Map<string, (typeof set.views)[number][]>();
    for (const view of set.views) {
      byDocument.set(view.document, [...(byDocument.get(view.document) ?? []), view]);
    }
    const list = el('ul', 'shown-in');
    for (const [document, views] of byDocument) {
      const item = el('li');
      item.append(el('span', 'document', `${document}: `));
      views.forEach((view, index) => {
        const source: SourcePlace = {
          path: document,
          ...(view.nodeId !== undefined ? { nodeId: view.nodeId } : {}),
        };
        const name = view.name ?? (views.length === 1 ? 'the view' : `view ${String(index + 1)}`);
        if (index > 0) item.append(', ');
        item.append(
          link(`${name} (${view.layout})`, `Open the view in ${document}`, () => {
            actions.open(source);
          }),
        );
      });
      list.append(item);
    }
    root.append(list);
  }

  root.append(el('h2', undefined, 'Referred to by'));
  if (set.referredBy.length === 0) root.append(el('p', 'muted', 'No records of other sets.'));
  else {
    const list = el('ul');
    for (const referral of set.referredBy) {
      const item = el('li');
      item.append(
        link(referral.set, `Show the set ${referral.set}`, () => {
          actions.selectSet(referral.set);
        }),
        ` · ${referral.field} · ${plural(referral.records, 'record')}`,
      );
      list.append(item);
    }
    root.append(list);
  }
  return root;
}

/**
 * The inspector of a record: its fields and where it is written. The fields are read only, unless
 * `form` is given, which edits a record of an owned data file; `removing` is true while its removal
 * waits to be kept.
 */
export function recordInspector(
  set: DataSetView,
  record: RecordRowView,
  actions: SetsActions,
  form?: HTMLElement,
  removing = false,
): HTMLElement {
  const root = el('div', 'record-inspector');
  const crumb = el('p', 'breadcrumb');
  crumb.append(
    'Data sets › ',
    link(set.name, `Back to the set ${set.name}`, () => {
      actions.selectSet(set.name);
    }),
    ` › ${record.key ?? `record ${String(record.place)}`}`,
  );
  root.append(crumb);
  const name = record.key ?? `Record ${String(record.place)}`;
  if (form !== undefined && removing) {
    root.append(
      el('p', undefined, `${name} is removed from ${set.source} when the change is kept.`),
    );
  } else if (form !== undefined) {
    root.append(form);
  } else {
    root.append(
      definitions(
        set.fields.map((field) => [field.label, record.values[field.name] ?? '—'] as const),
      ),
    );
  }
  root.append(el('h2', undefined, 'Written in'));
  if (record.source === undefined) root.append(el('p', 'muted', 'Unknown.'));
  else {
    const source = record.source;
    root.append(
      link(placeText(source), 'Open where the record is written', () => {
        actions.open(source);
      }),
    );
  }
  const problems = set.problems.filter((problem) => problem.place === record.place);
  if (problems.length > 0) {
    root.append(el('h2', undefined, 'Problems'));
    const list = el('ul');
    list.append(...problems.map((problem) => problemItem(set, problem, actions)));
    root.append(list);
  }
  if (form !== undefined) root.append(...removal(set, record, removing, actions));
  return root;
}

/** Whether a record has no value but its key and nothing refers to it, as a new one (B-544). */
export function isBlankRecord(record: RecordRowView, key: string | undefined): boolean {
  const empty = ([field, value]: readonly [string, unknown]): boolean =>
    field === key || value === '' || (Array.isArray(value) && value.length === 0);
  return (
    (record.referredBy ?? []).length === 0 &&
    record.written !== undefined &&
    Object.entries(record.written).every(empty) &&
    Object.entries(record.values).every(empty)
  );
}

/**
 * Removing a record, as removing a field or a section is: "Remove record" proposes it, and the
 * inspector shows what it does, the records that would then refer to a key that is not there,
 * with Keep the change and Cancel.
 */
function removal(
  set: DataSetView,
  record: RecordRowView,
  removing: boolean,
  actions: SetsActions,
): HTMLElement[] {
  const name = record.key ?? `record ${String(record.place)}`;
  if (!removing) {
    const row = el('div', 'actions');
    row.append(
      button('Remove record', `Remove ${name}, after showing what it does`, () => {
        actions.removeRecord(set.name, record.place);
      }),
    );
    return [row];
  }
  const parts: HTMLElement[] = [el('h2', undefined, 'What this change does')];
  const referring = record.referredBy ?? [];
  if (referring.length === 0) {
    parts.push(el('p', 'muted', 'No record refers to it.'));
  } else {
    const item = el('li');
    item.append(
      el(
        'b',
        undefined,
        `${plural(referring.length, 'record')} would refer to a key that is not there`,
      ),
    );
    const list = el('ul', 'records-broken');
    for (const each of referring) {
      const line = el('li');
      const text = `${each.set} · ${each.key ?? `record ${String(each.place)}`} · ${each.field}`;
      const source = each.source;
      line.append(
        source === undefined
          ? text
          : link(text, 'Open the record where it is written', () => {
              actions.open(source);
            }),
      );
      list.append(line);
    }
    item.append(list);
    const effect = el('ul', 'effect');
    effect.append(item);
    parts.push(
      effect,
      el(
        'p',
        'muted',
        'Records that no longer fit show as problems once it is kept, until they are changed or the baseline accepts them.',
      ),
    );
  }
  const row = el('div', 'actions');
  row.append(
    button('Keep the change', `Remove ${name} from ${set.source}`, actions.keepRemoval),
    button('Cancel', 'Keep the record', actions.cancelRemoval),
  );
  parts.push(row);
  return parts;
}

/**
 * The form of "+ New data set": a name, then a data file or a table with its record type, or the
 * documents of a type. The entry is added to the catalogue as text (ADR 0108).
 */
export function newSetForm(model: DataModel, actions: SetsActions): HTMLElement {
  const root = el('div', 'new-set');
  root.append(el('p', 'breadcrumb', 'Data sets › New data set'));
  const form = el('form');
  const field = (term: string, control: HTMLElement): HTMLElement => {
    const label = el('label');
    label.append(el('span', undefined, term), control);
    return label;
  };
  const name = el('input');
  name.required = true;
  name.placeholder = 'risks';
  const kind = el('select');
  kind.append(
    option('source', 'A data file or a table'),
    option('documents', 'Documents of a type'),
  );
  const source = el('input');
  source.placeholder = 'data/risks.csv, or a document#table ID';
  const type = el('select');
  type.append(
    option('', '(the table names it)'),
    ...model.recordTypes.map((each) => option(each.name, each.label)),
  );
  const documents = el('select');
  documents.append(...model.documentTypeNames.map((each) => option(each, each)));
  const sourceField = field('Source', source);
  const typeField = field('Record type', type);
  const documentsField = field('Document type', documents);
  const show = (): void => {
    const byDocuments = kind.value === 'documents';
    sourceField.hidden = byDocuments;
    typeField.hidden = byDocuments;
    documentsField.hidden = !byDocuments;
  };
  kind.addEventListener('change', show);
  show();
  const actionsRow = el('div', 'actions');
  const add = el('button', 'primary', 'Add');
  add.type = 'submit';
  actionsRow.append(add, button('Cancel', 'Add no set', actions.cancelNewSet));
  form.append(
    field('Name', name),
    field('Kind', kind),
    sourceField,
    typeField,
    documentsField,
    actionsRow,
  );
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const set: NewSet =
      kind.value === 'documents'
        ? { name: name.value.trim(), documents: documents.value }
        : {
            name: name.value.trim(),
            source: source.value.trim(),
            ...(type.value !== '' ? { type: type.value } : {}),
          };
    if (set.name === '' || (set.source === '' && set.documents === undefined)) return;
    actions.addSet(set);
  });
  root.append(form);
  return root;
}

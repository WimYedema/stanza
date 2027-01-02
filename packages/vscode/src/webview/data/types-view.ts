import type {
  DataModel,
  RecordFieldType,
  SectionContentView,
  SectionView,
  ValueType,
  DocumentTypeView,
  RecordsRuleView,
  FieldView,
  RecordTypeView,
  SourcePlace,
} from '../../shared/data-protocol.js';
import { el } from '../shared/dom.js';
import { button, link } from './sets-view.js';

/**
 * The Record types and Document types views of the data editor (ADR 0114): the types listed, and
 * the selected one as a read-only picture. A field of a record type is selected here and edited in
 * the inspector; it is moved with Alt+↑ and Alt+↓ or by dragging. A section of a document type is
 * selected here too, and its rule is edited in the inspector.
 */

export interface TypesActions {
  readonly selectRecordType: (name: string) => void;
  readonly selectDocumentType: (name: string) => void;
  readonly selectSection: (documentType: string, index: number) => void;
  /** Proposes to move the section at `index` to `to`; shown with what it does before it is kept. */
  readonly moveSection: (documentType: string, index: number, to: number) => void;
  readonly addSection: (documentType: string, heading: string) => void;
  readonly selectSet: (name: string) => void;
  readonly selectField: (recordType: string, field: string) => void;
  readonly moveField: (recordType: string, field: string, to: number) => void;
  readonly addField: (recordType: string, name: string) => void;
  readonly open: (source: SourcePlace) => void;
}

/** The name `metadata-fields` is listed under, as a type of every document. */
export const EVERY_DOCUMENT = 'metadata-fields';

function typeItem(name: string, about: string, selected: boolean, select: () => void): HTMLElement {
  const item = el('button', 'type-item');
  item.type = 'button';
  item.setAttribute('role', 'option');
  item.setAttribute('aria-selected', String(selected));
  item.dataset['type'] = name;
  item.append(el('b', undefined, name), el('span', 'muted', about));
  item.addEventListener('click', select);
  return item;
}

const matches = (find: string, ...texts: string[]): boolean => {
  const text = find.trim().toLowerCase();
  return text === '' || texts.some((each) => each.toLowerCase().includes(text));
};

export function visibleRecordTypes(model: DataModel, find: string): readonly RecordTypeView[] {
  return [
    ...model.recordTypes,
    ...(model.everyDocument === undefined ? [] : [model.everyDocument]),
  ].filter((type) =>
    matches(find, type.name, type.label, ...type.fields.flatMap((f) => [f.name, f.label])),
  );
}

export function visibleDocumentTypes(model: DataModel, find: string): readonly DocumentTypeView[] {
  return model.documentTypes.filter((type) =>
    matches(find, type.name, type.record ?? '', ...type.sections.map((s) => s.heading)),
  );
}

/** A number with its unit and its decimals (ADR 0188): "number (kg, 2 decimals)". */
function numberText({ unit, decimals }: Extract<ValueType, { kind: 'number' }>): string {
  const more = [
    ...(unit !== undefined ? [unit] : []),
    ...(decimals !== undefined
      ? [`${String(decimals)} ${decimals === 1 ? 'decimal' : 'decimals'}`]
      : []),
  ];
  return more.length === 0 ? 'number' : `number (${more.join(', ')})`;
}

const valueText = (type: ValueType): string =>
  type.kind === 'choice'
    ? `choice: ${type.values.join(', ')}`
    : type.kind === 'reference'
      ? `reference to ${type.to}`
      : type.kind === 'date' && type.month
        ? 'date (month)'
        : type.kind === 'number'
          ? numberText(type)
          : type.kind;

/** The type of a field said shortly, with the values of a choice. */
export const typeText = (type: RecordFieldType): string =>
  type.kind === 'list' ? `list of ${valueText(type.of)}` : valueText(type);

/** A name for a new field that the type does not have: `field`, `field-2` and on. */
export function newFieldName(type: RecordTypeView): string {
  const names = new Set(type.fields.map((field) => field.name));
  let name = 'field';
  for (let count = 2; names.has(name); count += 1) name = `field-${String(count)}`;
  return name;
}

function fieldRow(
  type: RecordTypeView,
  field: FieldView,
  index: number,
  selected: boolean,
  editable: boolean,
  actions: TypesActions,
): HTMLTableRowElement {
  const row = el('tr');
  row.dataset['field'] = field.name;
  row.setAttribute('aria-selected', String(selected));
  row.tabIndex = selected ? 0 : -1;
  row.append(
    el('td', undefined, field.name === type.key ? `${field.name} (key)` : field.name),
    el('td', undefined, field.label),
    Object.assign(el('td', undefined, typeText(field.type)), { title: typeText(field.type) }),
    el('td', undefined, field.required ? 'yes' : ''),
    el('td', 'count', `${String(field.filled)} of ${String(type.records)}`),
  );
  if (!editable) return row;
  row.addEventListener('click', () => {
    actions.selectField(type.name, field.name);
  });
  row.addEventListener('keydown', (event) => {
    if (!event.altKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
    event.preventDefault();
    const to = index + (event.key === 'ArrowUp' ? -1 : 1);
    if (to >= 0 && to < type.fields.length) actions.moveField(type.name, field.name, to);
  });
  row.draggable = true;
  row.addEventListener('dragstart', (event) => {
    event.dataTransfer?.setData('text/plain', field.name);
  });
  row.addEventListener('dragover', (event) => {
    event.preventDefault();
  });
  row.addEventListener('drop', (event) => {
    event.preventDefault();
    const moved = event.dataTransfer?.getData('text/plain');
    if (moved !== undefined && moved !== '' && moved !== field.name) {
      actions.moveField(type.name, moved, index);
    }
  });
  return row;
}

/** What uses a record type: its sets, the fields that refer to it, forms, views, document types. */
function usedBy(type: RecordTypeView, actions: TypesActions): HTMLElement[] {
  const items: HTMLElement[] = [];
  const line = (term: string, ...parts: (HTMLElement | string)[]): void => {
    const item = el('li');
    item.append(el('span', 'muted', `${term} `), ...parts);
    items.push(item);
  };
  const place = (document: string, nodeId: string | undefined): SourcePlace => ({
    path: document,
    ...(nodeId !== undefined ? { nodeId } : {}),
  });
  for (const set of type.sets) {
    line(
      'Set',
      link(set, `Show the set ${set}`, () => {
        actions.selectSet(set);
      }),
    );
  }
  for (const { type: other, field } of type.referredBy) {
    line(
      'Referred to by',
      link(`${other}.${field}`, `Open the record type ${other}`, () => {
        actions.selectRecordType(other);
      }),
    );
  }
  for (const form of type.forms) {
    line(
      'Form in',
      link(form.document, `Open the form in ${form.document}`, () => {
        actions.open(place(form.document, form.nodeId));
      }),
    );
  }
  for (const view of type.views) {
    line(
      `View of ${view.data} in`,
      link(`${view.document} (${view.layout})`, `Open the view in ${view.document}`, () => {
        actions.open(place(view.document, view.nodeId));
      }),
    );
  }
  for (const name of type.documentTypes) {
    line(
      'Metadata of',
      link(name, `Open the document type ${name}`, () => {
        actions.selectDocumentType(name);
      }),
    );
  }
  if (items.length === 0) return [el('p', 'muted', 'Nothing uses it.')];
  const list = el('ul', 'used-by');
  list.append(...items);
  return [list];
}

function recordTypeDetail(
  type: RecordTypeView,
  selectedField: string | undefined,
  actions: TypesActions,
): HTMLElement {
  const editable = type.name !== EVERY_DOCUMENT;
  const root = el('section', 'type-detail');
  root.append(el('h2', undefined, `${type.label} (${type.name})`));
  const table = el('table', 'fields');
  table.setAttribute('aria-label', `Fields of ${type.name}`);
  const head = el('tr');
  head.append(
    ...['Name', 'Label', 'Type', 'Required', 'Records'].map((title) => el('th', undefined, title)),
  );
  const thead = el('thead');
  thead.append(head);
  const body = el('tbody');
  type.fields.forEach((field, index) => {
    body.append(fieldRow(type, field, index, field.name === selectedField, editable, actions));
  });
  table.append(thead, body);
  const wrap = el('div', 'records');
  wrap.append(table);
  root.append(wrap);
  if (editable) {
    const add = button('+ New field', 'Add a text field at the end and select it', () => {
      actions.addField(type.name, newFieldName(type));
    });
    add.classList.add('add-field');
    root.append(
      add,
      el('p', 'muted', 'Alt+↑ and Alt+↓, or dragging, move the selected field at once.'),
    );
  } else {
    root.append(
      el(
        'p',
        'muted',
        'The fields of every document, metadata-fields, are edited in keimeno.yaml.',
      ),
    );
  }
  root.append(el('h2', undefined, 'Used by'), ...usedBy(type, actions));
  return root;
}

/** What a section may hold, said shortly; anything without a rule. */
export function contentText(content: readonly SectionContentView[] | undefined): string {
  if (content === undefined) return 'anything';
  return content
    .map((each) =>
      each.kind === 'typed-table'
        ? `tables of ${each.recordType}`
        : each.kind === 'form'
          ? `forms of ${each.recordType}`
          : each.kind === 'text'
            ? 'paragraphs and lists'
            : each.kind === 'code'
              ? 'code blocks'
              : `${each.kind}s`,
    )
    .join(', ');
}

/** The documents that break a section's rule and are shown, as the checks leave them. */
export const shownBreaks = (section: SectionView): number =>
  section.breaks.filter((each) => each.state === 'shown').length;

/** A dashed line where sections the type does not name are allowed (ADR 0109). */
function otherSections(): HTMLElement {
  const line = el('li', 'other-sections');
  line.setAttribute('aria-hidden', 'true');
  line.title = 'Sections the type does not name are allowed here';
  return line;
}

/** A heading for a new section that the type does not have: `New section`, `New section 2` and on. */
export function newSectionHeading(type: DocumentTypeView): string {
  const headings = new Set(type.sections.map((section) => section.heading));
  let heading = 'New section';
  for (let count = 2; headings.has(heading); count += 1) heading = `New section ${String(count)}`;
  return heading;
}

/** A move of a section that is not kept yet: from its place in the type to another. */
export interface PendingMove {
  readonly index: number;
  readonly to: number;
}

/** The places of the sections in the order shown: the type's, with a pending move made. */
export function shownOrder(count: number, move: PendingMove | undefined): readonly number[] {
  const order = Array.from({ length: count }, (_, index) => index);
  if (move === undefined) return order;
  const [moved] = order.splice(move.index, 1);
  if (moved !== undefined) order.splice(move.to, 0, moved);
  return order;
}

function sectionItem(
  type: DocumentTypeView,
  section: SectionView,
  index: number,
  position: number,
  selected: boolean,
  moved: boolean,
  actions: TypesActions,
): HTMLElement {
  const item = el('button', moved ? 'section-item moved' : 'section-item');
  item.type = 'button';
  item.setAttribute('role', 'option');
  item.setAttribute('aria-selected', String(selected));
  item.dataset['section'] = String(index);
  item.style.paddingLeft = `${String(8 + 16 * Math.max(0, section.level - 2))}px`;
  const breaks = shownBreaks(section);
  const about = [
    `level ${String(section.level)}`,
    section.required ? 'required' : 'optional',
    `holds ${contentText(section.content)}`,
  ].join(' · ');
  item.append(el('b', 'heading', section.heading), el('span', 'muted about', about));
  if (breaks > 0) {
    const badge = el(
      'span',
      'badge problems',
      `${String(breaks)} ${breaks === 1 ? 'document breaks' : 'documents break'} it`,
    );
    item.append(badge);
  }
  if (moved) {
    // Not by colour alone: the moved section says so until the move is kept or cancelled.
    item.append(el('span', 'badge moved', 'moved, not kept'));
    item.title = 'Moved here; keep or cancel the move in the inspector';
  }
  item.addEventListener('click', () => {
    actions.selectSection(type.name, index);
  });
  // Alt+↑ and Alt+↓ move the selected section from where it is shown, as a field is moved.
  item.addEventListener('keydown', (event) => {
    if (!event.altKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
    event.preventDefault();
    const to = position + (event.key === 'ArrowUp' ? -1 : 1);
    if (to >= 0 && to < type.sections.length) actions.moveSection(type.name, index, to);
  });
  item.draggable = true;
  item.addEventListener('dragstart', (event) => {
    event.dataTransfer?.setData('text/plain', String(index));
  });
  item.addEventListener('dragover', (event) => {
    event.preventDefault();
  });
  item.addEventListener('drop', (event) => {
    event.preventDefault();
    const from = Number(event.dataTransfer?.getData('text/plain'));
    if (Number.isInteger(from) && from !== index) actions.moveSection(type.name, from, position);
  });
  return item;
}

/**
 * The records in the sections of a document type (ADR 0118): their record type, the level of their
 * headings, the field of the text under a heading, the field the heading one level up gives, and
 * how a heading is written (ADR 0126).
 */
function recordsPart(
  records: RecordsRuleView,
  typeLink: (name: string) => HTMLElement,
): HTMLElement[] {
  const about = el('dl', 'about-type');
  const row = (term: string, ...parts: (HTMLElement | string)[]): void => {
    const value = el('dd');
    value.append(...parts);
    about.append(el('dt', undefined, term), value);
  };
  row('Record type', typeLink(records.type));
  row('Level', `Every heading of level ${String(records.level)} is a record`);
  row('Body', records.body ?? el('span', 'muted', 'none'));
  row(
    'Group',
    records.group === undefined
      ? el('span', 'muted', 'none')
      : `${records.group.field}, from the heading of level ${String(records.group.level)} above`,
  );
  row('Heading', records.heading ?? el('span', 'muted', '{title}'));
  return [el('h2', undefined, 'Records'), about];
}

function documentTypeDetail(
  type: DocumentTypeView,
  selectedSection: number | undefined,
  move: PendingMove | undefined,
  actions: TypesActions,
): HTMLElement {
  const root = el('section', 'type-detail');
  root.append(el('h2', undefined, type.name));
  const about = el('dl', 'about-type');
  const row = (term: string, ...parts: (HTMLElement | string)[]): void => {
    const value = el('dd');
    value.append(...parts);
    about.append(el('dt', undefined, term), value);
  };
  const typeLink = (name: string): HTMLElement =>
    link(name, `Open the record type ${name}`, () => {
      actions.selectRecordType(name);
    });
  if (type.record !== undefined) row('Metadata record type', typeLink(type.record));
  else row('Metadata record type', el('span', 'muted', 'none'));
  if (type.key !== undefined) {
    row(
      'Key',
      type.sequence === undefined
        ? type.key
        : `${type.key}, sequence ${type.sequence}, next ${type.nextKey ?? '–'}`,
    );
  }
  // A type that holds records and names no file name is not one that new documents are made of.
  if (type.fileName !== undefined || type.records === undefined) {
    row(
      'File name',
      type.fileName ?? el('span', 'muted', '{title}'),
      el('span', 'muted example', ` e.g. ${type.example}`),
    );
  }
  row(
    'Documents',
    `${String(type.documents)} ${type.documents === 1 ? 'document has' : 'documents have'} the type`,
  );
  root.append(about);
  if (type.records !== undefined) root.append(...recordsPart(type.records, typeLink));
  root.append(el('h2', undefined, 'Sections'));
  const add = button('+ New section', 'Add an optional section at the end and select it', () => {
    actions.addSection(type.name, newSectionHeading(type));
  });
  add.classList.add('add-field');
  if (type.sections.length === 0) {
    root.append(el('p', 'muted', 'Any: the type names no sections.'), add);
    return root;
  }
  const list = el('ol', 'sections');
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', `Sections of ${type.name}`);
  list.append(otherSections());
  shownOrder(type.sections.length, move).forEach((index, position) => {
    const section = type.sections[index];
    if (section === undefined) return;
    const item = el('li');
    item.setAttribute('role', 'presentation');
    item.append(
      sectionItem(
        type,
        section,
        index,
        position,
        index === selectedSection,
        move?.index === index,
        actions,
      ),
    );
    list.append(item, otherSections());
  });
  root.append(
    list,
    add,
    el(
      'p',
      'muted',
      'Sections the type does not name are allowed at the dashed lines. Alt+↑ and Alt+↓, or dragging, move the selected section; a move can put documents out of order, so it is shown with what it does before it is kept.',
    ),
  );
  return root;
}

export function recordTypesView(
  model: DataModel,
  find: string,
  selected: string | undefined,
  selectedField: string | undefined,
  actions: TypesActions,
): HTMLElement {
  const types = visibleRecordTypes(model, find);
  const root = el('div', 'types-view');
  const list = el('div', 'type-list');
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', 'Record types');
  list.append(el('h2', undefined, 'Record types'));
  for (const type of types) {
    if (type.name === EVERY_DOCUMENT) list.append(el('h2', undefined, 'Every document'));
    list.append(
      typeItem(type.name, `${String(type.fields.length)} fields`, type.name === selected, () => {
        actions.selectRecordType(type.name);
      }),
    );
  }
  if (types.length === 0) list.append(el('p', 'muted', 'No record type matches.'));
  const shown = shownRecordType(model, find, selected);
  root.append(
    list,
    shown === undefined ? el('div') : recordTypeDetail(shown, selectedField, actions),
  );
  return root;
}

/** The record type the view shows: the one selected, or the first that Find leaves. */
export function shownRecordType(
  model: DataModel,
  find: string,
  selected: string | undefined,
): RecordTypeView | undefined {
  const types = visibleRecordTypes(model, find);
  return types.find((type) => type.name === selected) ?? types[0];
}

/** The document type the view shows: the one selected, or the first that Find leaves. */
export function shownDocumentType(
  model: DataModel,
  find: string,
  selected: string | undefined,
): DocumentTypeView | undefined {
  const types = visibleDocumentTypes(model, find);
  return types.find((type) => type.name === selected) ?? types[0];
}

export function documentTypesView(
  model: DataModel,
  find: string,
  selected: string | undefined,
  selectedSection: number | undefined,
  actions: TypesActions,
  move?: PendingMove,
): HTMLElement {
  const types = visibleDocumentTypes(model, find);
  const root = el('div', 'types-view');
  const list = el('div', 'type-list');
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', 'Document types');
  list.append(el('h2', undefined, 'Document types'));
  for (const type of types) {
    list.append(
      typeItem(
        type.name,
        `${String(type.sections.length)} sections`,
        type.name === selected,
        () => {
          actions.selectDocumentType(type.name);
        },
      ),
    );
  }
  if (types.length === 0) list.append(el('p', 'muted', 'No document type matches.'));
  const shown = types.find((type) => type.name === selected) ?? types[0];
  root.append(
    list,
    shown === undefined ? el('div') : documentTypeDetail(shown, selectedSection, move, actions),
  );
  return root;
}

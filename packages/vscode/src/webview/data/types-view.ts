import type {
  DataModel,
  RecordFieldType,
  ValueType,
  DocumentTypeView,
  FieldView,
  RecordTypeView,
  SourcePlace,
} from '../../shared/data-protocol.js';
import { el } from '../shared/dom.js';
import { button, link } from './sets-view.js';

/**
 * The Record types and Document types views of the data editor (ADR 0114): the types listed, and
 * the selected one as a read-only picture. A field of a record type is selected here and edited in
 * the inspector; it is moved with Alt+↑ and Alt+↓ or by dragging. Editing a section is for the
 * view that builds on this one.
 */

export interface TypesActions {
  readonly selectRecordType: (name: string) => void;
  readonly selectDocumentType: (name: string) => void;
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

const valueText = (type: ValueType): string =>
  type.kind === 'choice'
    ? `choice: ${type.values.join(', ')}`
    : type.kind === 'reference'
      ? `reference to ${type.to}`
      : type.kind === 'date' && type.month
        ? 'date (month)'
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
    const add = button('+ Add a field', 'Add a text field at the end and select it', () => {
      actions.addField(type.name, newFieldName(type));
    });
    add.classList.add('add-field');
    root.append(add);
  } else {
    root.append(
      el('p', 'muted', 'The fields of every document, metadata-fields, are edited in stanza.yaml.'),
    );
  }
  root.append(el('h2', undefined, 'Used by'), ...usedBy(type, actions));
  return root;
}

function documentTypeDetail(type: DocumentTypeView, actions: TypesActions): HTMLElement {
  const root = el('section', 'type-detail');
  root.append(el('h2', undefined, type.name));
  const about = el('p');
  if (type.record !== undefined) {
    const record = type.record;
    const link = el('button', 'link', record);
    link.type = 'button';
    link.addEventListener('click', () => {
      actions.selectRecordType(record);
    });
    about.append('Record type: ', link);
  } else about.append('No record type.');
  root.append(about);
  if (type.fileName !== undefined) root.append(el('p', undefined, `File name: ${type.fileName}`));
  const list = el('ol');
  for (const section of type.sections) {
    list.append(
      el(
        'li',
        undefined,
        `${section.heading} · level ${String(section.level)}${section.required ? '' : ' · optional'}`,
      ),
    );
  }
  root.append(el('h2', undefined, 'Sections'));
  root.append(type.sections.length === 0 ? el('p', 'muted', 'Any.') : list);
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

export function documentTypesView(
  model: DataModel,
  find: string,
  selected: string | undefined,
  actions: TypesActions,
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
  root.append(list, shown === undefined ? el('div') : documentTypeDetail(shown, actions));
  return root;
}

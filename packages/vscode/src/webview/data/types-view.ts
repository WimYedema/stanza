import type { DataModel, DocumentTypeView, RecordTypeView } from '../../shared/data-protocol.js';
import { el } from '../shared/dom.js';

/**
 * The Record types and Document types views of the data editor (ADR 0114): the types listed, and
 * the selected one as a read-only summary. Editing a field or a section in the inspector is for
 * the views that build on this one.
 */

export interface TypesActions {
  readonly selectRecordType: (name: string) => void;
  readonly selectDocumentType: (name: string) => void;
  readonly selectSet: (name: string) => void;
}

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
  return model.recordTypes.filter((type) =>
    matches(find, type.name, type.label, ...type.fields.flatMap((f) => [f.name, f.label])),
  );
}

export function visibleDocumentTypes(model: DataModel, find: string): readonly DocumentTypeView[] {
  return model.documentTypes.filter((type) =>
    matches(find, type.name, type.record ?? '', ...type.sections.map((s) => s.heading)),
  );
}

function recordTypeDetail(type: RecordTypeView, actions: TypesActions): HTMLElement {
  const root = el('section', 'type-detail');
  root.append(el('h2', undefined, `${type.label} (${type.name})`));
  const table = el('table');
  const head = el('tr');
  head.append(...['Name', 'Label', 'Type', 'Required'].map((title) => el('th', undefined, title)));
  const thead = el('thead');
  thead.append(head);
  const body = el('tbody');
  for (const field of type.fields) {
    const row = el('tr');
    row.append(
      el('td', undefined, field.name === type.key ? `${field.name} (key)` : field.name),
      el('td', undefined, field.label),
      el('td', undefined, field.kind),
      el('td', undefined, field.required ? 'yes' : ''),
    );
    body.append(row);
  }
  table.append(thead, body);
  const wrap = el('div', 'records');
  wrap.append(table);
  root.append(wrap);
  root.append(el('h2', undefined, 'Sets'));
  if (type.sets.length === 0) root.append(el('p', 'muted', 'No set has this type.'));
  for (const set of type.sets) {
    const link = el('button', 'link', set);
    link.type = 'button';
    link.addEventListener('click', () => {
      actions.selectSet(set);
    });
    const line = el('p');
    line.append(link);
    root.append(line);
  }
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
  actions: TypesActions,
): HTMLElement {
  const types = visibleRecordTypes(model, find);
  const root = el('div', 'types-view');
  const list = el('div', 'type-list');
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', 'Record types');
  list.append(el('h2', undefined, 'Record types'));
  for (const type of types) {
    list.append(
      typeItem(type.name, `${String(type.fields.length)} fields`, type.name === selected, () => {
        actions.selectRecordType(type.name);
      }),
    );
  }
  if (types.length === 0) list.append(el('p', 'muted', 'No record type matches.'));
  const shown = types.find((type) => type.name === selected) ?? types[0];
  root.append(list, shown === undefined ? el('div') : recordTypeDetail(shown, actions));
  return root;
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

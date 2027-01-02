import {
  DATA_VIEWS,
  type DataHostMessage,
  type DataModel,
  type DataViewId,
  type DataWebviewMessage,
  type FieldDraft,
  type FieldEffectView,
  type SectionChange,
  type SectionEffectView,
  type ShownRecord,
} from '../../shared/data-protocol.js';
import { AS_WRITTEN, arranged, filterOptions, type Arrangement } from './arrangement.js';
import { foldList } from './list-fold.js';
import { recordForm } from './record-form.js';
import {
  fieldInspector,
  onlyStylesDiffer,
  sameDraft,
  type FieldActions,
} from './field-inspector.js';
import { sameSectionDraft, sectionInspector, type SectionActions } from './section-inspector.js';
import { createFilterPanel, nextSort } from '../shared/column-heads.js';
import { el } from '../shared/dom.js';
import { createInspector, parseInspectorState, type InspectorState } from '../shared/inspector.js';
import { keepFocus } from '../shared/keep-focus.js';
import { showRefused } from '../shared/views.js';
import { createProjectPage } from './project-page.js';
import { createTopBar } from '../shared/top-bar.js';
import {
  arrangementText,
  newSetForm,
  recordInspector,
  recordTable,
  setInspector,
  setList,
  visibleSets,
  type SetsActions,
  isBlankRecord,
} from './sets-view.js';
import {
  documentTypesView,
  recordTypesView,
  shownDocumentType,
  shownRecordType,
  type TypesActions,
} from './types-view.js';

/**
 * The webview of the data editor (ADR 0114): a top bar with four views, the view in the centre,
 * and the inspector on the right, as in the style editor. The host sends what the project holds;
 * the page sends back what the person asked for, and the host edits `keimeno.yaml` as text.
 */

const api = acquireVsCodeApi();
const send = (message: DataWebviewMessage): void => {
  api.postMessage(message);
};

function element(id: string): HTMLElement {
  const found = document.getElementById(id);
  if (found === null) throw new Error(`The page has no #${id}.`);
  return found;
}

const studio = element('studio');
const refused = element('refused');
const bar = element('problems');
const centre = element('centre');
const side = element('side');
// Taken before the inspector is made, which puts its own parts in its root.
const inspectorBody = element('inspector-body');

/** What the webview keeps between openings, never in the project. */
interface Kept {
  readonly view: DataViewId;
  readonly inspector: InspectorState;
  /** Whether the list of sets or types is shown beside what is selected. */
  readonly list: boolean;
}
const stored = (api.getState() ?? {}) as Partial<Record<keyof Kept, unknown>>;
let kept: Kept = {
  view: DATA_VIEWS.includes(stored.view as DataViewId) ? (stored.view as DataViewId) : 'sets',
  inspector: parseInspectorState(stored.inspector),
  list: stored.list !== false,
};
const keep = (change: Partial<Kept>): void => {
  kept = { ...kept, ...change };
  api.setState(kept);
};

let model: DataModel | undefined;
let find = '';
let onlyProblems = false;
let selectedSet: string | undefined;
let selectedRow: number | undefined;
/** The record whose removal waits to be kept. */
let removingRow: { set: string; place: number } | undefined;
/** A record was moved, so its new place is said once the model has it (ADR 0185). */
let moving = false;
let selectedRecordType: string | undefined;
let selectedDocumentType: string | undefined;
let addingSet = false;
let selectedField: string | undefined;
/** A change of the selected field that is not kept yet: the field as proposed, or null to remove. */
let fieldDraft: { recordType: string; field: string; draft: FieldDraft | null } | undefined;
let fieldEffect: FieldEffectView | undefined;
let previewRequest = 0;
let selectedSection: number | undefined;
/** A change of the selected section's rule that is not kept yet, or null to remove the section. */
let sectionDraft: { documentType: string; index: number; change: SectionChange } | undefined;
let sectionEffect: SectionEffectView | undefined;
let sectionRequest = 0;
const showingAll = new Set<string>();
/** How the records of each set are sorted and filtered by hand, for as long as the page is open. */
const arrangements = new Map<string, Arrangement>();
const filterPanel = createFilterPanel();

// The inspector and the list beside what is selected each fold from their own header, to give
// the records the width of the editor; whether they are folded is kept (ADR 0116).
const inspector = createInspector({
  root: element('inspector'),
  top: element('top'),
  initial: kept.inspector,
  keep: (state) => {
    keep({ inspector: state });
  },
});
inspector.addTab('inspect', 'Inspector', inspectorBody, 'ⓘ');

/** The view with its list folded or not, as kept. */
function withList(view: HTMLElement, name: string): HTMLElement {
  return foldList(view, name, !kept.list, () => {
    keep({ list: !kept.list });
    draw();
    centre.querySelector<HTMLElement>('.list-fold, .list-strip')?.focus();
  });
}

const topBar = createTopBar<DataViewId>(element('toolbar'), {
  view: kept.view,
  views: [
    { id: 'sets', title: 'Data sets' },
    { id: 'record-types', title: 'Record types' },
    { id: 'document-types', title: 'Document types' },
    { id: 'project', title: 'Project' },
  ],
  findLabels: {
    sets: 'Find a set, type or field',
    'record-types': 'Find a type or field',
    'document-types': 'Find a type or section',
  },
  countText: () => {
    const shown = model?.problemCount.shown ?? 0;
    const accepted = model?.problemCount.accepted ?? 0;
    const problems = `${String(shown)} ${shown === 1 ? 'problem' : 'problems'}`;
    return accepted === 0 ? problems : `${problems}, ${String(accepted)} accepted`;
  },
  countTitle: 'Show only the sets that have problems',
  onView: (view) => {
    keep({ view });
    draw();
  },
  onFind: (text) => {
    find = text;
    draw();
  },
  onDiff: () => {
    send({ type: 'diff' });
  },
  onGaps: () => {
    onlyProblems = !onlyProblems;
    topBar.setCountPressed(onlyProblems);
    if (kept.view !== 'sets') {
      keep({ view: 'sets' });
      topBar.setView('sets');
    }
    draw();
  },
  onBack: () => {
    send({ type: 'back-to-document' });
  },
});

const projectPage = createProjectPage(centre, side, send, () => {
  inspector.show('inspect');
});

/** Shows a message over the page for a while. */
function tell(text: string): void {
  bar.hidden = false;
  bar.textContent = text;
  setTimeout(() => {
    bar.hidden = true;
  }, 8000);
}

function showView(view: DataViewId): void {
  keep({ view });
  topBar.setView(view);
}

/** A record as the page shows it, for the host to find it in the file as it is by then (B-467). */
function shownRecord(set: string, place: number): ShownRecord | undefined {
  const records = model?.sets.find((each) => each.name === set)?.records ?? [];
  const record = records.find((each) => each.place === place);
  if (record === undefined) return undefined;
  return { ...(record.key !== undefined ? { key: record.key } : {}), place, of: records.length };
}

/**
 * Where a record of the model before is in the new one, so that the selection and a removal that
 * waits stay with their record when others come or go; undefined when it is gone.
 */
function placeIn(next: DataModel, set: string, place: number): number | undefined {
  const shown = shownRecord(set, place);
  // One that was just added is selected before the model that has it arrives.
  if (shown === undefined) return place;
  const records = next.sets.find((each) => each.name === set)?.records ?? [];
  const same = shown.key === undefined ? [] : records.filter((each) => each.key === shown.key);
  if (same.length === 1) return same[0]?.place;
  return records.length === shown.of && records[place - 1]?.key === shown.key ? place : undefined;
}

/** Sorts or filters the records shown of a set, draws them, and says what is shown (B-465). */
function arrange(name: string, change: Partial<Arrangement>): void {
  const next = { ...(arrangements.get(name) ?? AS_WRITTEN), ...change };
  arrangements.set(name, next);
  draw();
  const set = model?.sets.find((each) => each.name === name);
  if (set === undefined) return;
  element('heard').textContent = arrangementText(set, next, arranged(set, next).length);
}

const setsActions: SetsActions = {
  selectSet: (name) => {
    showView('sets');
    removingRow = undefined;
    selectedSet = name;
    selectedRow = undefined;
    addingSet = false;
    draw();
  },
  selectRow: (set, place) => {
    if (removingRow?.set !== set || removingRow.place !== place) removingRow = undefined;
    selectedSet = set;
    selectedRow = place;
    addingSet = false;
    draw();
  },
  showAll: (set) => {
    showingAll.add(set);
    draw();
  },
  open: (source) => {
    send({ type: 'open-source', source });
  },
  openRecordType: (name) => {
    selectField(name, undefined);
    showView('record-types');
    draw();
  },
  addChoiceValue: (recordType, field, value) => {
    send({ type: 'add-choice-value', recordType, field, value });
  },
  newSet: () => {
    addingSet = true;
    draw();
  },
  addSet: (set) => {
    addingSet = false;
    selectedSet = set.name;
    selectedRow = undefined;
    send({ type: 'add-set', set });
  },
  cancelNewSet: () => {
    addingSet = false;
    draw();
  },
  addRecord: (set) => {
    send({ type: 'add-record', set });
  },
  removeRecord: (set, place) => {
    removingRow = { set, place };
    const shown = model?.sets.find((each) => each.name === set);
    const record = shown?.records.find((each) => each.place === place);
    const type = model?.recordTypes.find((each) => each.name === shown?.type);
    // There is nothing to lose in a record that is still empty, so it is not asked (B-544).
    if (record !== undefined && type !== undefined && isBlankRecord(record, type.key)) {
      setsActions.keepRemoval();
      return;
    }
    draw();
  },
  moveRecord: (set, place, before) => {
    const record = shownRecord(set, place);
    const next = before === undefined ? undefined : shownRecord(set, before);
    if (record === undefined || (before !== undefined && next === undefined)) return;
    selectedSet = set;
    selectedRow = place;
    addingSet = false;
    moving = true;
    send({ type: 'move-record', set, record, ...(next !== undefined ? { before: next } : {}) });
    draw();
  },
  stays: (text, shown) => {
    if (shown) tell(text);
    else element('heard').textContent = text;
  },
  keepRemoval: () => {
    if (removingRow === undefined) return;
    const { set, place } = removingRow;
    const record = shownRecord(set, place);
    if (record !== undefined) send({ type: 'remove-record', set, record });
    removingRow = undefined;
    selectedRow = undefined;
    draw();
  },
  cancelRemoval: () => {
    removingRow = undefined;
    draw();
  },
  sortBy: (set, field, add) => {
    const now = arrangements.get(set) ?? AS_WRITTEN;
    arrange(set, { sort: nextSort(now.sort, field, add) });
  },
  openFilter: (name, field, anchor) => {
    const set = model?.sets.find((each) => each.name === name);
    const column = set?.fields.find((each) => each.name === field);
    if (set === undefined || column === undefined) return;
    const options = filterOptions(set, column);
    filterPanel.open({
      anchor,
      label: column.label,
      ...(options !== undefined ? { options } : {}),
      now: arrangements.get(name)?.filters.get(field),
      change: (choice) => {
        const filters = new Map(arrangements.get(name)?.filters);
        if (choice === undefined) filters.delete(field);
        else filters.set(field, choice);
        arrange(name, { filters });
      },
      back: () => {
        focusControl(centre, `filter:${field}`);
      },
    });
  },
  clearSorting: (set) => {
    arrange(set, { sort: [] });
  },
  clearFilters: (set) => {
    arrange(set, { filters: new Map() });
  },
};

/** Asks the host what the draft of the field does; an answer to an older request is ignored. */
function preview(): void {
  fieldEffect = undefined;
  if (fieldDraft === undefined) return;
  previewRequest += 1;
  send({
    type: 'preview-field',
    request: previewRequest,
    recordType: fieldDraft.recordType,
    field: fieldDraft.field,
    ...(fieldDraft.draft !== null ? { draft: fieldDraft.draft } : {}),
  });
}

function selectField(recordType: string, field: string | undefined): void {
  if (selectedRecordType !== recordType || selectedField !== field) fieldDraft = undefined;
  selectedRecordType = recordType;
  selectedField = field;
}

const typesActions: TypesActions = {
  selectRecordType: (name) => {
    selectField(name, undefined);
    showView('record-types');
    draw();
  },
  selectField: (recordType, field) => {
    selectField(recordType, field);
    // A field is edited in the inspector, so selecting one shows it.
    inspector.show('inspect');
    draw();
  },
  moveField: (recordType, field, to) => {
    selectField(recordType, field);
    send({ type: 'move-field', recordType, field, to });
  },
  addField: (recordType, name) => {
    selectField(recordType, name);
    inspector.show('inspect');
    send({ type: 'add-field', recordType, name });
  },
  open: (source) => {
    send({ type: 'open-source', source });
  },
  selectDocumentType: (name) => {
    selectSection(name, undefined);
    showView('document-types');
    draw();
  },
  selectSection: (documentType, index) => {
    selectSection(documentType, index);
    // A section's rule is edited in the inspector, so selecting one shows it.
    inspector.show('inspect');
    draw();
    // The list is drawn again: the focus stays on the section, so Alt+↑ and Alt+↓ move it (B-384).
    centre.querySelector<HTMLElement>('.section-item[aria-selected="true"]')?.focus();
  },
  moveSection: (documentType, index, to) => {
    // A move is a change like any other: shown in the centre and the inspector until it is kept.
    selectSection(documentType, index);
    inspector.show('inspect');
    sectionDraft = to === index ? undefined : { documentType, index, change: { kind: 'move', to } };
    previewSection();
    draw();
    centre.querySelector<HTMLElement>('.section-item[aria-selected="true"]')?.focus();
  },
  addSection: (documentType, heading) => {
    const type = model?.documentTypes.find((each) => each.name === documentType);
    // The new section is the last; it is selected once the type comes back with it.
    selectSection(documentType, type?.sections.length ?? 0);
    inspector.show('inspect');
    send({ type: 'add-section', documentType, heading });
  },
  selectSet: setsActions.selectSet,
};

function selectSection(documentType: string, index: number | undefined): void {
  if (selectedDocumentType !== documentType || selectedSection !== index) sectionDraft = undefined;
  selectedDocumentType = documentType;
  selectedSection = index;
}

/** Asks the host what the draft of the section does; an answer to an older request is ignored. */
function previewSection(): void {
  sectionEffect = undefined;
  if (sectionDraft === undefined) return;
  sectionRequest += 1;
  send({
    type: 'preview-section',
    request: sectionRequest,
    documentType: sectionDraft.documentType,
    index: sectionDraft.index,
    change: sectionDraft.change,
  });
}

const sectionActions: SectionActions = {
  change: (draft) => {
    const documentType = selectedDocumentType;
    const index = selectedSection;
    if (documentType === undefined || index === undefined || model === undefined) return;
    const section = shownDocumentType(model, find, documentType)?.sections[index];
    sectionDraft =
      section !== undefined && sameSectionDraft(section, draft)
        ? undefined
        : {
            documentType,
            index,
            change: draft === null ? { kind: 'remove' } : { kind: 'set', draft },
          };
    previewSection();
    draw();
  },
  keep: () => {
    if (sectionDraft === undefined) return;
    const { documentType, index, change } = sectionDraft;
    send({ type: 'change-section', documentType, index, change });
    // The section stays selected where it goes; a removed one is no longer there.
    if (change.kind === 'remove') selectedSection = undefined;
    if (change.kind === 'move') selectedSection = change.to;
    sectionDraft = undefined;
    sectionEffect = undefined;
    draw();
  },
  cancel: () => {
    sectionDraft = undefined;
    sectionEffect = undefined;
    draw();
  },
  open: (source) => {
    send({ type: 'open-source', source });
  },
};

function drawDocumentTypes(current: DataModel): void {
  const type = shownDocumentType(current, find, selectedDocumentType);
  const index =
    type !== undefined && type.name === selectedDocumentType && selectedSection !== undefined
      ? selectedSection
      : undefined;
  const section = index === undefined ? undefined : type?.sections[index];
  const pending =
    sectionDraft?.documentType === type?.name && sectionDraft?.index === index
      ? sectionDraft?.change
      : undefined;
  const move =
    pending?.kind === 'move' && index !== undefined ? { index, to: pending.to } : undefined;
  // A section moved with Alt+↑ or Alt+↓ keeps the focus, so it can be moved again (B-384).
  const inList = document.activeElement?.closest('.section-item') != null;
  centre.replaceChildren(
    withList(
      documentTypesView(
        current,
        find,
        type?.name,
        section === undefined ? undefined : index,
        typesActions,
        move,
      ),
      'Document types',
    ),
  );
  if (inList) centre.querySelector<HTMLElement>('.section-item[aria-selected="true"]')?.focus();
  if (type === undefined || index === undefined || section === undefined) {
    side.replaceChildren(el('p', 'inspector-empty', 'Select a section to edit its rule here.'));
    return;
  }
  const focused = (document.activeElement as HTMLElement | null)?.dataset['control'];
  side.replaceChildren(
    sectionInspector(
      type,
      index,
      pending,
      sectionEffect,
      current.recordTypes.map((each) => each.name),
      sectionActions,
    ),
  );
  if (focused !== undefined) {
    side.querySelector<HTMLElement>(`[data-control="${CSS.escape(focused)}"]`)?.focus();
  }
}

/** Puts the focus on the control with this name, or on the first that `otherwise` finds. */
function focusControl(within: HTMLElement, name: string, otherwise?: string): void {
  const found = within.querySelector<HTMLElement>(`[data-control="${CSS.escape(name)}"]`);
  const other = otherwise === undefined ? null : within.querySelector<HTMLElement>(otherwise);
  (found ?? other)?.focus();
}

function drawSets(current: DataModel): void {
  const sets = visibleSets(current, find, onlyProblems);
  const set = sets.find((each) => each.name === selectedSet);
  const view = el('div', 'sets-view');
  view.append(
    setList(sets, set?.name, setsActions),
    set === undefined
      ? el('p', 'muted', 'Select a set to see its records.')
      : recordTable(
          set,
          selectedRow,
          showingAll.has(set.name),
          setsActions,
          arrangements.get(set.name),
        ),
  );
  // A record moved with Alt+↑ or Alt+↓ keeps the focus, so it can be moved again (ADR 0185).
  const inRecords = document.activeElement?.closest('tr[data-place]') != null;
  // So does a heading that sorts; one that cleared the sorting or the filters is gone after it.
  const active = document.activeElement as HTMLElement | null;
  const control = centre.contains(active) ? active?.dataset['control'] : undefined;
  // A wide table stays where it was scrolled to, so that the column just sorted is still in view.
  const before = centre.querySelector<HTMLElement>('.record-scroll');
  const scrolled = before?.dataset['records'] === set?.name ? (before?.scrollLeft ?? 0) : 0;
  centre.replaceChildren(withList(view, 'Sets'));
  const records = centre.querySelector<HTMLElement>('.record-scroll');
  if (records !== null) records.scrollLeft = scrolled;
  if (inRecords) centre.querySelector<HTMLElement>('tr[aria-selected="true"]')?.focus();
  if (control !== undefined) focusControl(centre, control, '.head-sort');
  const record =
    set === undefined || selectedRow === undefined
      ? undefined
      : set.records.find((each) => each.place === selectedRow);
  if (addingSet) side.replaceChildren(newSetForm(current, setsActions));
  else if (set !== undefined && record !== undefined) {
    // A record of an owned file is edited here; the focus stays in the field it was in.
    const type = current.recordTypes.find((each) => each.name === set.type);
    const shown = shownRecord(set.name, record.place);
    const form =
      set.access !== 'owned' || type === undefined || shown === undefined
        ? undefined
        : recordForm(current, type, record, (field, value) => {
            send({ type: 'edit-record', set: set.name, record: shown, field, value });
          });
    const focused = (document.activeElement as HTMLElement | null)?.dataset['control'];
    const removing = removingRow?.set === set.name && removingRow.place === record.place;
    side.replaceChildren(recordInspector(set, record, setsActions, form, removing));
    if (focused !== undefined) {
      side.querySelector<HTMLElement>(`[data-control="${CSS.escape(focused)}"]`)?.focus();
    }
  } else if (set !== undefined) side.replaceChildren(setInspector(set, setsActions));
  else side.replaceChildren(el('p', 'inspector-empty', 'Select a set to see it here.'));
}

const fieldActions: FieldActions = {
  change: (draft) => {
    const recordType = selectedRecordType;
    const field = selectedField;
    if (recordType === undefined || field === undefined || model === undefined) return;
    const shown = shownRecordType(model, find, recordType)?.fields.find((f) => f.name === field);
    if (shown !== undefined && onlyStylesDiffer(shown, draft) && draft !== null) {
      fieldDraft = undefined;
      send({ type: 'change-field', recordType, field, draft });
      draw();
      return;
    }
    fieldDraft =
      shown !== undefined && sameDraft(shown, draft) ? undefined : { recordType, field, draft };
    preview();
    draw();
  },
  keep: () => {
    if (fieldDraft === undefined) return;
    const { recordType, field, draft } = fieldDraft;
    send({ type: 'change-field', recordType, field, ...(draft !== null ? { draft } : {}) });
    selectedField = draft?.name;
    fieldDraft = undefined;
    fieldEffect = undefined;
    draw();
  },
  cancel: () => {
    fieldDraft = undefined;
    fieldEffect = undefined;
    draw();
  },
  open: setsActions.open,
  selectSet: setsActions.selectSet,
};

function drawRecordTypes(current: DataModel): void {
  const type = shownRecordType(current, find, selectedRecordType);
  const field = type?.fields.find((each) => each.name === selectedField);
  // A field moved with Alt+↑ or Alt+↓ keeps the focus, so it can be moved again.
  const inTable = document.activeElement?.closest('tr[data-field]') != null;
  centre.replaceChildren(
    withList(recordTypesView(current, find, type?.name, field?.name, typesActions), 'Record types'),
  );
  if (inTable) centre.querySelector<HTMLElement>('tr[aria-selected="true"]')?.focus();
  if (type === undefined || field === undefined) {
    side.replaceChildren(el('p', 'inspector-empty', 'Select a field to edit it here.'));
    return;
  }
  const draft =
    fieldDraft?.recordType === type.name && fieldDraft.field === field.name
      ? fieldDraft.draft
      : undefined;
  const focused = (document.activeElement as HTMLElement | null)?.dataset['control'];
  side.replaceChildren(
    fieldInspector(
      type,
      field,
      draft,
      fieldEffect,
      current.recordTypes.map((each) => each.name),
      current.cellStyles,
      fieldActions,
    ),
  );
  if (focused !== undefined) {
    side.querySelector<HTMLElement>(`[data-control="${CSS.escape(focused)}"]`)?.focus();
  }
}

function draw(): void {
  if (model === undefined) return;
  if (kept.view === 'sets') drawSets(model);
  else if (kept.view === 'record-types') drawRecordTypes(model);
  else if (kept.view === 'document-types') drawDocumentTypes(model);
  else projectPage.draw(model.project);
}

/** What waits to be kept, in words; undefined when nothing does. */
function waiting(): string | undefined {
  if (kept.view === 'sets') {
    const shown = removingRow?.set === selectedSet && removingRow?.place === selectedRow;
    return removingRow !== undefined && shown ? 'The removal' : undefined;
  }
  if (kept.view === 'document-types')
    return sectionDraft === undefined ? undefined : 'The change of the section';
  if (kept.view === 'project') return projectPage.waiting();
  if (fieldDraft === undefined) return undefined;
  const { recordType, field } = fieldDraft;
  const type = model?.recordTypes.find((each) => each.name === recordType);
  return `The change of ${type?.fields.find((each) => each.name === field)?.label ?? field}`;
}

// A save writes what was kept. A change that still waits says so, or it would seem saved (B-544).
document.addEventListener('keydown', (event) => {
  if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 's') return;
  if (kept.view === 'project') projectPage.commit();
  const what = waiting();
  if (what !== undefined) tell(`${what} is not kept yet. Choose Keep the change or Cancel.`);
});

window.addEventListener('message', (event: MessageEvent<DataHostMessage>) => {
  const message = event.data;
  switch (message.type) {
    case 'model':
      if (selectedSet !== undefined && selectedRow !== undefined) {
        selectedRow = placeIn(message.model, selectedSet, selectedRow);
      }
      if (removingRow !== undefined) {
        const place = placeIn(message.model, removingRow.set, removingRow.place);
        removingRow = place === undefined ? undefined : { ...removingRow, place };
      }
      model = message.model;
      if (moving) {
        moving = false;
        const count = model.sets.find((each) => each.name === selectedSet)?.records.length ?? 0;
        element('heard').textContent = `Record ${String(selectedRow ?? 0)} of ${String(count)}`;
      }
      studio.hidden = false;
      refused.hidden = true;
      topBar.setGaps(model.problemCount.shown + model.problemCount.accepted);
      inspector.layout();
      // The data changed under the draft, so what it does is worked out again.
      if (fieldDraft !== undefined) preview();
      if (sectionDraft !== undefined) {
        const { documentType, index } = sectionDraft;
        const type = model.documentTypes.find((each) => each.name === documentType);
        if (type?.sections[index] === undefined) sectionDraft = undefined;
        previewSection();
      }
      projectPage.changed(model.project);
      draw();
      return;
    case 'refused':
      studio.hidden = true;
      refused.hidden = false;
      showRefused(refused, message.title, message.reasons, false, {
        format: () => undefined,
        openAsText: () => {
          send({ type: 'open-as-text' });
        },
      });
      return;
    case 'select':
      showView(message.selection.view);
      if (message.selection.set !== undefined) {
        selectedSet = message.selection.set;
        selectedRow = undefined;
      }
      if (message.selection.recordType !== undefined) {
        selectField(message.selection.recordType, undefined);
      }
      projectPage.focus(message.selection.setting);
      draw();
      return;
    case 'origin':
      topBar.setOrigin(message.document);
      return;
    case 'changes':
      topBar.setChanges(message.count);
      return;
    case 'field-effect':
      if (message.request === previewRequest && fieldDraft !== undefined) {
        fieldEffect = message.effect;
        draw();
      }
      return;
    case 'record-added':
      showView('sets');
      selectedSet = message.set;
      selectedRow = message.place;
      addingSet = false;
      // A filter would hide the new record, which is still empty.
      if ((arrangements.get(message.set)?.filters.size ?? 0) > 0) {
        setsActions.clearFilters(message.set);
        tell('The filters are cleared, to show the new record.');
      }
      // A new record is filled in the inspector.
      inspector.show('inspect');
      draw();
      return;
    case 'section-effect':
      if (message.request === sectionRequest && sectionDraft !== undefined) {
        sectionEffect = message.effect;
        draw();
      }
      return;
    case 'project-effect':
      projectPage.effect(message);
      return;
    case 'setting-refused':
      projectPage.refused(message);
      return;
    case 'edit-refused':
      moving = false;
      tell(message.message);
      return;
  }
});

keepFocus(window);
send({ type: 'ready' });

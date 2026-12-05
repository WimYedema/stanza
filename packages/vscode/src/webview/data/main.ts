import {
  DATA_VIEWS,
  type DataHostMessage,
  type DataModel,
  type DataViewId,
  type DataWebviewMessage,
  type FieldDraft,
  type FieldEffectView,
} from '../../shared/data-protocol.js';
import { fieldInspector, sameDraft, type FieldActions } from './field-inspector.js';
import { el } from '../shared/dom.js';
import { createInspector, parseInspectorState, type InspectorState } from '../shared/inspector.js';
import { showRefused } from '../shared/views.js';
import { createTopBar } from '../styles/top-bar.js';
import {
  newSetForm,
  recordInspector,
  recordTable,
  setInspector,
  setList,
  visibleSets,
  type SetsActions,
} from './sets-view.js';
import {
  documentTypesView,
  recordTypesView,
  shownRecordType,
  type TypesActions,
} from './types-view.js';

/**
 * The webview of the data editor (ADR 0114): a top bar with three views, the view in the centre,
 * and the inspector on the right, as in the style editor. The host sends what the project holds;
 * the page sends back what the person asked for, and the host edits `stanza.yaml` as text.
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
let selectedRecordType: string | undefined;
let selectedDocumentType: string | undefined;
let addingSet = false;
let selectedField: string | undefined;
/** A change of the selected field that is not kept yet: the field as proposed, or null to remove. */
let fieldDraft: { recordType: string; field: string; draft: FieldDraft | null } | undefined;
let fieldEffect: FieldEffectView | undefined;
let previewRequest = 0;
const showingAll = new Set<string>();

// The inspector and the list beside what is selected can each be hidden, to give the records
// the width of the editor; whether they are shown is kept.
const inspector = createInspector({
  root: element('inspector'),
  top: element('top'),
  initial: kept.inspector,
  keep: (state) => {
    keep({ inspector: state });
  },
});
inspector.addTab('inspect', 'Inspector', inspectorBody, 'ⓘ');

const listToggle = el('button', undefined, 'List');
listToggle.type = 'button';
listToggle.title = 'Show or hide the list of sets or types';
function showList(): void {
  document.body.classList.toggle('list-hidden', !kept.list);
  listToggle.setAttribute('aria-pressed', String(kept.list));
}
listToggle.addEventListener('click', () => {
  keep({ list: !kept.list });
  showList();
});
showList();

const topBar = createTopBar<DataViewId>(element('toolbar'), {
  view: kept.view,
  end: [
    { name: 'list', element: listToggle },
    { name: 'inspector', element: inspector.toggle },
  ],
  views: [
    { id: 'sets', title: 'Data sets' },
    { id: 'record-types', title: 'Record types' },
    { id: 'document-types', title: 'Document types' },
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

function showView(view: DataViewId): void {
  keep({ view });
  topBar.setView(view);
}

const setsActions: SetsActions = {
  selectSet: (name) => {
    showView('sets');
    selectedSet = name;
    selectedRow = undefined;
    addingSet = false;
    draw();
  },
  selectRow: (set, place) => {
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
    selectedDocumentType = name;
    draw();
  },
  selectSet: setsActions.selectSet,
};

function drawSets(current: DataModel): void {
  const sets = visibleSets(current, find, onlyProblems);
  const set = sets.find((each) => each.name === selectedSet);
  const view = el('div', 'sets-view');
  view.append(
    setList(sets, set?.name, setsActions),
    set === undefined
      ? el('p', 'muted', 'Select a set to see its records.')
      : recordTable(set, selectedRow, showingAll.has(set.name), setsActions),
  );
  centre.replaceChildren(view);
  const record =
    set === undefined || selectedRow === undefined
      ? undefined
      : set.records.find((each) => each.place === selectedRow);
  if (addingSet) side.replaceChildren(newSetForm(current, setsActions));
  else if (set !== undefined && record !== undefined) {
    side.replaceChildren(recordInspector(set, record, setsActions));
  } else if (set !== undefined) side.replaceChildren(setInspector(set, setsActions));
  else side.replaceChildren(el('p', 'inspector-empty', 'Select a set to see it here.'));
}

const fieldActions: FieldActions = {
  change: (draft) => {
    const recordType = selectedRecordType;
    const field = selectedField;
    if (recordType === undefined || field === undefined || model === undefined) return;
    const shown = shownRecordType(model, find, recordType)?.fields.find((f) => f.name === field);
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
  centre.replaceChildren(recordTypesView(current, find, type?.name, field?.name, typesActions));
  if (inTable) centre.querySelector<HTMLElement>('tr[aria-selected="true"]')?.focus();
  if (type === undefined || field === undefined || type.name === 'metadata-fields') {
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
  else {
    centre.replaceChildren(documentTypesView(model, find, selectedDocumentType, typesActions));
    side.replaceChildren(el('p', 'inspector-empty', 'A section is edited here.'));
  }
}

window.addEventListener('message', (event: MessageEvent<DataHostMessage>) => {
  const message = event.data;
  switch (message.type) {
    case 'model':
      model = message.model;
      studio.hidden = false;
      refused.hidden = true;
      topBar.setGaps(model.problemCount.shown + model.problemCount.accepted);
      inspector.layout();
      // The data changed under the draft, so what it does is worked out again.
      if (fieldDraft !== undefined) preview();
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
    case 'edit-refused':
      bar.hidden = false;
      bar.textContent = message.message;
      setTimeout(() => {
        bar.hidden = true;
      }, 8000);
      return;
  }
});

send({ type: 'ready' });

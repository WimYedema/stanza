import {
  DATA_VIEWS,
  type DataHostMessage,
  type DataModel,
  type DataViewId,
  type DataWebviewMessage,
} from '../../shared/data-protocol.js';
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
import { documentTypesView, recordTypesView, type TypesActions } from './types-view.js';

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

/** What the webview keeps between openings, never in the project. */
interface Kept {
  readonly view: DataViewId;
  readonly inspector: InspectorState;
}
const stored = (api.getState() ?? {}) as Partial<Record<keyof Kept, unknown>>;
let kept: Kept = {
  view: DATA_VIEWS.includes(stored.view as DataViewId) ? (stored.view as DataViewId) : 'sets',
  inspector: parseInspectorState(stored.inspector),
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
const showingAll = new Set<string>();

const topBar = createTopBar<DataViewId>(element('toolbar'), {
  view: kept.view,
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

const inspector = createInspector({
  root: element('inspector'),
  top: element('top'),
  initial: { ...kept.inspector, open: true },
  keep: (state) => {
    keep({ inspector: state });
  },
});
inspector.addTab('inspect', 'Inspector', element('inspector-body'), 'ⓘ');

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
    selectedRecordType = name;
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

const typesActions: TypesActions = {
  selectRecordType: (name) => {
    selectedRecordType = name;
    showView('record-types');
    draw();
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

function draw(): void {
  if (model === undefined) return;
  if (kept.view === 'sets') drawSets(model);
  else if (kept.view === 'record-types') {
    centre.replaceChildren(recordTypesView(model, find, selectedRecordType, typesActions));
    side.replaceChildren(el('p', 'inspector-empty', 'A field is edited here.'));
  } else {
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
        selectedRecordType = message.selection.recordType;
      }
      draw();
      return;
    case 'origin':
      topBar.setOrigin(message.document);
      return;
    case 'changes':
      topBar.setChanges(message.count);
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

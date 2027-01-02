// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildDataHtml } from '../../host/data-html.js';
import type { DataHostMessage, DataModel, DataWebviewMessage } from '../../shared/data-protocol.js';
import { EMPTY_PROJECT } from './project-view.testing.js';

const MODEL: DataModel = {
  sets: [
    {
      name: 'risks',
      group: 'files',
      catalogued: true,
      source: 'data/risks.yaml',
      type: 'risk',
      typeFrom: 'catalogue',
      access: 'owned',
      fields: [
        {
          name: 'status',
          label: 'Status',
          type: { kind: 'choice', values: ['open', 'closed'] },
        },
      ],
      records: [{ place: 1, values: {}, written: { status: 'open' }, problems: 0 }],
      problems: [],
      views: [],
      referredBy: [],
    },
  ],
  recordTypes: [
    {
      name: 'risk',
      label: 'Risk',
      fields: [
        {
          name: 'status',
          label: 'Status',
          type: { kind: 'choice', values: ['open', 'closed'] },
          required: true,
          filled: 0,
          views: [],
        },
      ],
      records: 0,
      sets: [],
      referredBy: [],
      forms: [],
      views: [],
      documentTypes: [],
    },
  ],
  documentTypes: [
    {
      name: 'note',
      example: 'a-new-document.k.md',
      documents: 0,
      sections: [
        { heading: 'Context', level: 2, required: true, breaks: [] },
        { heading: 'Decision', level: 2, required: true, breaks: [] },
      ],
    },
  ],
  documentTypeNames: ['note'],
  cellStyles: [],
  project: EMPTY_PROJECT,
  problemCount: { shown: 0, accepted: 0 },
};

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

const host = (message: DataHostMessage): void => {
  window.dispatchEvent(new MessageEvent('message', { data: message }));
};
const button = (within: string, text: string): HTMLButtonElement => {
  const found = [...document.querySelectorAll<HTMLButtonElement>(`${within} button`)].find(
    (each) => each.textContent === text,
  );
  if (found === undefined) throw new Error(`No button "${text}".`);
  return found;
};

describe('the page of the data editor', () => {
  it('starts, shows a record type, and keeps a change of a field once its effect is known', async () => {
    const html = buildDataHtml({ nonce: 'test', scriptUri: 'data.js', cspSource: 'test:' });
    document.documentElement.innerHTML = new DOMParser().parseFromString(
      html,
      'text/html',
    ).documentElement.innerHTML;
    const sent: DataWebviewMessage[] = [];
    vi.stubGlobal('acquireVsCodeApi', () => ({
      postMessage: (message: DataWebviewMessage) => {
        sent.push(message);
      },
      getState: () => undefined,
      setState: () => undefined,
    }));
    // The whole script runs here: a page that throws while it starts stays empty.
    await import('./main.js');
    expect(sent).toEqual([{ type: 'ready' }]);

    host({ type: 'model', model: MODEL });
    expect(document.getElementById('studio')?.hidden).toBe(false);
    button('#toolbar', 'Record types').click();
    // The list and the inspector can be hidden, to give the records the width of the editor.
    // The list folds into a strip and opens from it; the inspector folds into its rail (ADR 0116).
    expect(document.querySelector('#toolbar [data-group="inspector"]')).toBeNull();
    button('#centre', '‹').click();
    expect(document.querySelector('.type-list')).toBeNull();
    document.querySelector<HTMLElement>('.list-strip')?.click();
    expect(document.querySelector('.type-list')).not.toBeNull();
    document.querySelector<HTMLElement>('.inspector-fold')?.click();
    expect(document.body.classList.contains('inspector-railed')).toBe(true);
    document.querySelector<HTMLElement>('tr[data-field="status"]')?.click();
    // Selecting a field shows the inspector again, where the field is edited.
    expect(document.body.classList.contains('inspector-docked')).toBe(true);
    const label = document.querySelector<HTMLInputElement>('#side [data-control="Label"]');
    if (label === null) throw new Error('No label.');
    label.value = 'State';
    label.dispatchEvent(new Event('change'));
    // A save does not write a change that waits, and says so (B-544).
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true }));
    expect(document.getElementById('problems')?.textContent).toBe(
      'The change of Status is not kept yet. Choose Keep the change or Cancel.',
    );
    const draft = {
      name: 'status',
      label: 'State',
      type: MODEL.recordTypes[0]?.fields[0]?.type,
      required: true,
    };
    expect(sent.at(-1)).toEqual({
      type: 'preview-field',
      request: 1,
      recordType: 'risk',
      field: 'status',
      draft,
    });
    expect(button('#side', 'Keep the change').disabled).toBe(true);
    host({ type: 'field-effect', request: 1, effect: { sets: [], views: [] } });
    button('#side', 'Keep the change').click();
    expect(sent.at(-1)).toEqual({
      type: 'change-field',
      recordType: 'risk',
      field: 'status',
      draft,
    });

    // A section of a document type is selected in the centre and its rule edited on the right.
    button('#toolbar', 'Document types').click();
    expect(document.querySelector('#side')?.textContent).toBe(
      'Select a section to edit its rule here.',
    );
    document.querySelector<HTMLElement>('.section-item')?.click();
    // The focus stays on the section drawn again, so Alt+↑ and Alt+↓ can move it (B-384).
    expect(document.activeElement?.matches('.section-item[aria-selected="true"]')).toBe(true);
    // And after a move, so that it can be moved again.
    const altDown = new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: true, bubbles: true });
    document.activeElement?.dispatchEvent(altDown);
    expect(document.querySelector('.section-item .badge.moved')).not.toBeNull();
    // The answer of the host with what the move does draws the list again.
    host({ type: 'section-effect', request: 1, effect: { breaks: [], fits: [] } });
    expect(document.activeElement?.matches('.section-item[aria-selected="true"]')).toBe(true);
    button('#side', 'Cancel').click();
    document.querySelector<HTMLElement>('.section-item')?.click();
    document.querySelector<HTMLInputElement>('#side [data-control="Required"]')?.click();
    const section = { heading: 'Context', level: 2, required: false };
    expect(sent.at(-1)).toEqual({
      type: 'preview-section',
      request: 2,
      documentType: 'note',
      index: 0,
      change: { kind: 'set', draft: section },
    });
    // An answer to an older request is ignored.
    host({ type: 'section-effect', request: 1, effect: { breaks: [], fits: [] } });
    expect(button('#side', 'Keep the change').disabled).toBe(true);
    host({ type: 'section-effect', request: 2, effect: { breaks: [], fits: [] } });
    button('#side', 'Keep the change').click();
    expect(sent.at(-1)).toEqual({
      type: 'change-section',
      documentType: 'note',
      index: 0,
      change: { kind: 'set', draft: section },
    });

    // A record of an owned file is added, selected, and edited in the inspector.
    button('#toolbar', 'Data sets').click();
    document.querySelector<HTMLElement>('.set-item')?.click();
    button('#centre', '+ New record').click();
    expect(sent.at(-1)).toEqual({ type: 'add-record', set: 'risks' });
    host({ type: 'record-added', set: 'risks', place: 1 });
    const status = document.querySelector<HTMLSelectElement>('#side [data-control="status"]');
    if (status === null) throw new Error('No status.');
    expect(status.value).toBe('open');
    status.value = 'closed';
    status.dispatchEvent(new Event('change'));
    expect(sent.at(-1)).toEqual({
      type: 'edit-record',
      set: 'risks',
      record: { place: 1, of: 1 },
      field: 'status',
      value: 'closed',
    });

    // The selection and a removal that waits stay with their record when another goes (B-467).
    const risks = (...keys: string[]): DataModel => ({
      ...MODEL,
      sets: MODEL.sets.map((set) => ({
        ...set,
        records: keys.map((key, index) => ({
          place: index + 1,
          key,
          values: {},
          written: { status: 'open' },
          problems: 0,
        })),
      })),
    });
    host({ type: 'model', model: risks('R-001', 'R-002', 'R-003') });
    document.querySelector<HTMLElement>('#centre tr[data-place="2"]')?.click();
    button('#side', 'Remove record').click();
    host({ type: 'model', model: risks('R-002', 'R-003') });
    expect(document.querySelector('#side')?.textContent).toContain('R-002 is removed');
    button('#side', 'Keep the change').click();
    expect(sent.at(-1)).toEqual({
      type: 'remove-record',
      set: 'risks',
      record: { key: 'R-002', place: 1, of: 2 },
    });
    // When the record itself goes, there is nothing left to remove.
    document.querySelector<HTMLElement>('#centre tr[data-place="2"]')?.click();
    button('#side', 'Remove record').click();
    host({ type: 'model', model: risks('R-002') });
    expect(document.querySelector('#side')?.textContent).not.toContain('is removed');

    // A record that is still empty goes without a question (B-544).
    const blank = risks('R-002', 'R-003');
    host({
      type: 'model',
      model: {
        ...blank,
        sets: blank.sets.map((set) => ({
          ...set,
          records: set.records.map((each) => ({ ...each, values: {}, written: {} })),
        })),
      },
    });
    document.querySelector<HTMLElement>('#centre tr[data-place="2"]')?.click();
    button('#side', 'Remove record').click();
    expect(sent.at(-1)).toMatchObject({ type: 'remove-record', record: { key: 'R-003' } });

    // Sorting and filtering by hand changes only what is shown, and keeps the focus (B-465).
    const before = sent.length;
    const statuses: DataModel = {
      ...MODEL,
      sets: MODEL.sets.map((set) => ({
        ...set,
        records: ['closed', 'open', ''].map((status, index) => ({
          place: index + 1,
          values: status === '' ? {} : { status },
          problems: 0,
        })),
      })),
    };
    host({ type: 'model', model: statuses });
    const places = (): (string | undefined)[] =>
      [...document.querySelectorAll<HTMLElement>('#centre tr[data-place]')].map(
        (row) => row.dataset['place'],
      );
    const control = (name: string): HTMLElement | null =>
      document.querySelector<HTMLElement>(`#centre [data-control="${name}"]`);
    control('sort:status')?.focus();
    control('sort:status')?.click();
    expect(places()).toEqual(['2', '1', '3']);
    expect(document.activeElement).toBe(control('sort:status'));
    expect(document.getElementById('heard')?.textContent).toBe('3 records, sorted by Status.');
    control('filter:status')?.click();
    const panel = document.querySelector<HTMLElement>('.filter-panel');
    expect([...(panel?.querySelectorAll('label') ?? [])].map((each) => each.textContent)).toEqual([
      'open (1)',
      'closed (1)',
      'No value (1)',
    ]);
    panel?.querySelectorAll('input')[1]?.click();
    expect(places()).toEqual(['1']);
    expect(panel?.hidden).toBe(false);
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true });
    panel?.querySelector('input')?.dispatchEvent(escape);
    expect(panel?.hidden).toBe(true);
    expect(document.activeElement).toBe(control('filter:status'));
    // The arrangement stays when the data changes, and a new record is not hidden by a filter.
    host({ type: 'model', model: statuses });
    expect(places()).toEqual(['1']);
    host({ type: 'record-added', set: 'risks', place: 3 });
    expect(places()).toEqual(['2', '1', '3']);
    control('clear-sorting')?.focus();
    control('clear-sorting')?.click();
    expect(places()).toEqual(['1', '2', '3']);
    expect(document.activeElement).toBe(control('sort:status'));
    expect(sent).toHaveLength(before);
  });
});

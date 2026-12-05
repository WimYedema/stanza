// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildDataHtml } from '../../host/data-html.js';
import type { DataHostMessage, DataModel, DataWebviewMessage } from '../../shared/data-protocol.js';

const MODEL: DataModel = {
  sets: [],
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
  documentTypes: [],
  documentTypeNames: [],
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
  });
});

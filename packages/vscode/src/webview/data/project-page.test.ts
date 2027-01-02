// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DataWebviewMessage } from '../../shared/data-protocol.js';
import { nameFromLabel } from './project-inspector.js';
import { createProjectPage, type ProjectPage } from './project-page.js';
import { EMPTY_PROJECT, PROJECT } from './project-view.testing.js';

let centre: HTMLElement;
let side: HTMLElement;
let sent: DataWebviewMessage[];
let page: ProjectPage;

beforeEach(() => {
  vi.useFakeTimers();
  centre = document.createElement('div');
  side = document.createElement('div');
  document.body.replaceChildren(centre, side);
  sent = [];
  page = createProjectPage(
    centre,
    side,
    (message) => sent.push(message),
    () => undefined,
  );
  page.draw(PROJECT);
});
afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

function control(name: string): HTMLInputElement {
  const found = document.querySelector<HTMLInputElement>(`[data-control="${name}"]`);
  if (found === null) throw new Error(`No control ${name}.`);
  return found;
}
function button(text: string): HTMLButtonElement {
  const found = [...document.querySelectorAll('button')].find((each) => each.textContent === text);
  if (found === undefined) throw new Error(`No button "${text}".`);
  return found;
}
function type(name: string, text: string): void {
  const field = control(name);
  field.focus();
  field.value = text;
  field.dispatchEvent(new Event('input', { bubbles: true }));
}
function choose(name: string, value: string): void {
  const field = control(name);
  field.value = value;
  field.dispatchEvent(new Event('change', { bubbles: true }));
}
const note = (setting: string): string =>
  document.querySelector(`#note-${setting}:not([hidden])`)?.textContent ?? '';

describe('the single values', () => {
  it('writes a text when its field is left, and nothing when it is the same', () => {
    control('title').focus();
    control('classification').focus();
    expect(sent).toEqual([]);
    type('title', ' Cooling ');
    control('classification').focus();
    type('classification', '');
    control('title').focus();
    type('authors', 'Ann\n\n Ben \n');
    control('title').focus();
    expect(sent).toEqual([
      { type: 'change-project', change: { kind: 'setting', setting: 'title', value: 'Cooling' } },
      { type: 'change-project', change: { kind: 'setting', setting: 'classification' } },
      {
        type: 'change-project',
        change: { kind: 'setting', setting: 'authors', value: ['Ann', 'Ben'] },
      },
    ]);
  });

  it('keeps a text that is refused in the field, with the reason under it', () => {
    type('review-folder', 'http://x');
    control('title').focus();
    page.refused({ type: 'setting-refused', setting: 'review-folder', message: 'Use https.' });
    expect(note('review-folder')).toBe('Use https.');
    page.draw(PROJECT);
    expect(control('review-folder').value).toBe('http://x');
    expect(control('review-folder').getAttribute('aria-invalid')).toBe('true');
    // It is not tried again by only passing the field.
    control('review-folder').focus();
    control('title').focus();
    expect(sent).toHaveLength(1);
    type('review-folder', '');
    expect(note('review-folder')).toBe('');
  });

  it('keeps what is typed when the file changes, and says so', () => {
    type('title', 'Cooling in hall 3');
    const changed = { ...PROJECT, title: 'Heating' };
    page.changed(changed);
    page.draw(changed);
    expect(sent).toEqual([]);
    expect(document.activeElement).toBe(control('title'));
    expect(control('title').value).toBe('Cooling in hall 3');
    expect(note('title')).toContain('"Heating"');
    page.commit();
    expect(sent).toHaveLength(1);
  });

  it('writes a choice at once', () => {
    choose('page-template', 'body');
    const other = control('review-protection-other');
    other.checked = true;
    other.dispatchEvent(new Event('change'));
    expect(sent).toEqual([
      {
        type: 'change-project',
        change: { kind: 'setting', setting: 'page-template', value: 'body' },
      },
      {
        type: 'change-project',
        change: { kind: 'setting', setting: 'review-protection', value: 'comments' },
      },
    ]);
  });

  it('shows what another stylesheet does before it is kept', () => {
    choose('stylesheet', 'styles/plain.yaml');
    const change = { kind: 'setting', setting: 'stylesheet', value: 'styles/plain.yaml' } as const;
    expect(sent).toEqual([{ type: 'preview-project', request: 1, change }]);
    expect(button('Keep the change').disabled).toBe(true);
    page.effect({
      type: 'project-effect',
      request: 1,
      effect: { breaks: [{ path: 'a.k.md', problems: ['No style note.'] }], fits: [] },
    });
    expect(side.textContent).toContain('1 document would no longer fit');
    expect(page.waiting()).toBe('The choice of the stylesheet');
    button('Keep the change').click();
    expect(sent.at(-1)).toEqual({ type: 'change-project', change });
  });

  it('opens at a setting', () => {
    page.focus('classification');
    page.draw(PROJECT);
    expect(document.activeElement).toBe(control('classification'));
  });
});

describe('the rows', () => {
  it('edits a property in the inspector, and keeps the cursor while its effect arrives', () => {
    control('property:department').click();
    expect(document.activeElement).toBe(control('Label'));
    type('Label', 'Unit');
    type('Label', 'Unit 2');
    vi.runAllTimers();
    const draft = { name: 'department', label: 'Unit 2', type: 'string', required: false } as const;
    const change = { kind: 'property', name: 'department', draft } as const;
    // Only the last of what is typed is asked for.
    expect(sent.filter((each) => each.type === 'preview-project')).toMatchObject([{ change }]);
    const { request } = sent[0] as { request: number };
    page.effect({ type: 'project-effect', request, effect: { breaks: [], fits: [] } });
    expect(document.activeElement).toBe(control('Label'));
    expect(side.textContent).toContain('No document gets a problem by it.');
    button('Keep the change').click();
    expect(sent.at(-1)).toEqual({ type: 'change-project', change });
    expect(page.waiting()).toBeUndefined();
  });

  it('makes a property, whose name follows its label', () => {
    button('+ New property').click();
    type('Label', 'Cost centre');
    expect(control('Name in the files').value).toBe('cost-centre');
    type('Name in the files', 'cost');
    type('Label', 'Cost centres');
    expect(control('Name in the files').value).toBe('cost');
    vi.runAllTimers();
    expect(sent).toMatchObject([
      { change: { kind: 'property', draft: { name: 'cost', label: 'Cost centres' } } },
    ]);
    button('Cancel').click();
    expect(side.textContent).toContain('Select a property');
  });

  it('asks nothing for a link shortcut without an address, and removes one after showing it', () => {
    button('+ New link shortcut').click();
    type('Name', 'wiki');
    vi.runAllTimers();
    expect(sent).toEqual([]);
    expect(button('Keep the change').disabled).toBe(true);
    button('Cancel').click();
    control('link:jira').click();
    button('Remove this link shortcut…').click();
    expect(sent).toMatchObject([
      { type: 'preview-project', change: { kind: 'link', name: 'jira' } },
    ]);
    expect(side.textContent).toContain('is removed when the change is kept');
  });

  it('moves between rows with the arrows, and back to the row with Escape', () => {
    const press = (key: string): void => {
      document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    };
    control('property:department').focus();
    press('ArrowDown');
    expect(document.activeElement).toBe(control('property:keywords'));
    press('Enter');
    expect(side.textContent).toContain('Keywords');
    expect(document.activeElement).toBe(control('Label'));
    press('Escape');
    expect(document.activeElement).toBe(control('property:keywords'));
  });
});

it('says what an empty part is for, and what else the file holds', () => {
  expect(centre.textContent).toContain('6 of 18');
  expect(centre.textContent).toContain(
    'Also in keimeno.yaml: the order of the documents (in the Stanza view) and the levels of 4 checks. Open as text',
  );
  page.draw(EMPTY_PROJECT);
  expect(centre.textContent).toContain('such as a department.');
  expect(centre.textContent).not.toContain('Also in');
});

it('makes a name of a label', () => {
  expect(nameFromLabel('  Größe (m²)')).toBe('gro-e-m');
  expect(nameFromLabel('2nd reader')).toBe('nd-reader');
  expect(nameFromLabel('Café')).toBe('cafe');
});

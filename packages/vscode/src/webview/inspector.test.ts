// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_INSPECTOR,
  clampWidth,
  createInspector,
  parseInspectorState,
  type Inspector,
  type InspectorState,
} from './inspector.js';

let root: HTMLElement;
let top: HTMLElement;
let editorWidth: number;
let kept: InspectorState[];
let inspector: Inspector;
let panel: HTMLElement;

function make(initial: InspectorState = DEFAULT_INSPECTOR): void {
  root = document.createElement('aside');
  top = document.createElement('div');
  document.body.append(top, root);
  kept = [];
  inspector = createInspector({
    root,
    top,
    initial,
    keep: (state) => kept.push(state),
    width: () => editorWidth,
  });
  panel = document.createElement('div');
  panel.append(document.createElement('button'));
  inspector.addTab('object', 'Object', panel, 'O');
  document.body.append(inspector.toggle);
  inspector.layout();
}

beforeEach(() => {
  editorWidth = 1400;
  make();
});
afterEach(() => {
  document.body.replaceChildren();
  document.body.className = '';
});

const railButton = (): HTMLButtonElement =>
  root.querySelector('.inspector-rail button') as HTMLButtonElement;
const tabButton = (): HTMLButtonElement =>
  root.querySelector('.inspector-tabs button') as HTMLButtonElement;

describe('the inspector (ADR 0105)', () => {
  it('is docked on the right of a wide editor, with its tab shown', () => {
    expect(document.body.classList.contains('inspector-docked')).toBe(true);
    expect(root.hidden).toBe(false);
    expect(tabButton().getAttribute('aria-selected')).toBe('true');
    expect(panel.hidden).toBe(false);
    expect(panel.getAttribute('role')).toBe('tabpanel');
    expect(inspector.visible('object')).toBe(true);
    expect(document.body.style.getPropertyValue('--inspector-width')).toBe('320px');
  });

  it('is shown and hidden by its button, which says whether it is on, and keeps that', () => {
    expect(inspector.toggle.getAttribute('aria-pressed')).toBe('true');
    inspector.toggle.click();
    expect(root.hidden).toBe(true);
    expect(document.body.classList.contains('inspector-docked')).toBe(false);
    expect(inspector.toggle.getAttribute('aria-pressed')).toBe('false');
    expect(kept.at(-1)?.open).toBe(false);
    inspector.show('object');
    expect(root.hidden).toBe(false);
  });

  it('folds into a rail below 1000 px, and a rail button opens the tab as a drawer', () => {
    editorWidth = 900;
    inspector.layout();
    expect(document.body.classList.contains('inspector-railed')).toBe(true);
    expect(inspector.visible('object')).toBe(false);
    const panelOf = root.querySelector('.inspector-panel') as HTMLElement;
    expect(panelOf.hidden).toBe(true);
    railButton().click();
    expect(panelOf.hidden).toBe(false);
    expect(document.body.classList.contains('inspector-drawer')).toBe(true);
    expect(inspector.visible('object')).toBe(true);
  });

  it('closes the drawer on Escape and gives the focus back to the rail', () => {
    editorWidth = 900;
    inspector.layout();
    railButton().focus();
    railButton().click();
    panel
      .querySelector('button')
      ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect((root.querySelector('.inspector-panel') as HTMLElement).hidden).toBe(true);
    expect(document.activeElement).toBe(railButton());
  });

  it('is resized from the keyboard, within 260 to 440 px', () => {
    const handle = root.querySelector('.inspector-resize') as HTMLElement;
    expect(handle.getAttribute('role')).toBe('separator');
    for (let i = 0; i < 20; i += 1) {
      handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    }
    expect(kept.at(-1)?.width).toBe(440);
    expect(document.body.style.getPropertyValue('--inspector-width')).toBe('440px');
  });
});

describe('the count of a tab (item 255)', () => {
  it('is on the tab and on its rail button, and named for a screen reader', () => {
    inspector.setCount('object', 3);
    expect(tabButton().textContent).toBe('Object 3');
    expect(tabButton().getAttribute('aria-label')).toBe('Object, 3');
    expect(railButton().querySelector('.inspector-count')?.textContent).toBe('3');
    expect(railButton().title).toBe('Object, 3');
    inspector.setCount('object', 0);
    expect(tabButton().textContent).toBe('Object');
    expect(railButton().querySelector('.inspector-count')).toBeNull();
    expect(railButton().getAttribute('aria-label')).toBe('Object');
  });
});

describe('the kept state', () => {
  it('falls back to the default for anything that is not one', () => {
    expect(parseInspectorState(undefined)).toEqual(DEFAULT_INSPECTOR);
    expect(parseInspectorState({ open: false, width: 999, tab: 'object' })).toEqual({
      open: false,
      width: 440,
      tab: 'object',
    });
    expect(clampWidth(100)).toBe(260);
  });
});

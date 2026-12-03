// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_VIEW,
  createZoom,
  fitFactor,
  parseViewState,
  stepFrom,
  type ViewState,
} from './view.js';

describe('parseViewState', () => {
  it('takes what was kept', () => {
    expect(parseViewState({ zoom: 150 })).toEqual({ zoom: 150 });
    expect(parseViewState({ zoom: 'fit' })).toEqual({ zoom: 'fit' });
  });

  it('opens a kept plain page as the sheet, at its zoom (ADR 0106)', () => {
    expect(parseViewState({ mode: 'plain', zoom: 75 })).toEqual({ zoom: 75 });
  });

  it.each([undefined, null, 'x', { mode: 'wide', zoom: 99 }, { zoom: '125' }])(
    'falls back to the default for %j',
    (value) => {
      expect(parseViewState(value)).toEqual(DEFAULT_VIEW);
    },
  );
});

describe('the steps of the zoom', () => {
  it('go to the next step, also from a zoom between steps, and stop at the ends', () => {
    expect(stepFrom(100, 'in')).toBe(125);
    expect(stepFrom(100, 'out')).toBe(75);
    expect(stepFrom(83, 'in')).toBe(100);
    expect(stepFrom(83, 'out')).toBe(75);
    expect(stepFrom(200, 'in')).toBe(200);
    expect(stepFrom(50, 'out')).toBe(50);
  });

  it('fit the sheet to the width, within bounds', () => {
    expect(fitFactor(624, 600)).toBe(1);
    expect(fitFactor(324, 600)).toBe(0.5);
    expect(fitFactor(50, 600)).toBe(0.25);
    expect(fitFactor(5000, 600)).toBe(2);
    expect(fitFactor(0, 600)).toBe(1);
  });
});

describe('the zoom of the desk', () => {
  /** A desk of the given width, with a sheet of 600 px at the zoom the desk has. */
  const desk = (width: number): { desk: HTMLElement; page: HTMLElement } => {
    const element = document.createElement('div');
    const page = document.createElement('div');
    element.append(page);
    element.getBoundingClientRect = () => ({ width }) as DOMRect;
    page.getBoundingClientRect = () =>
      ({ width: 600 * Number(element.style.zoom === '' ? 1 : element.style.zoom) }) as DOMRect;
    return { desk: element, page };
  };

  it('shows the kept zoom, and tells what it shows', () => {
    const shown = vi.fn<(state: ViewState, percent: number) => void>();
    const parts = desk(1000);
    const zoom = createZoom(parts.desk, parts.page, { zoom: 150 }, shown);
    expect(parts.desk.style.zoom).toBe('1.5');
    expect(zoom.factor()).toBe(1.5);
    expect(shown).toHaveBeenLastCalledWith({ zoom: 150 }, 150);
  });

  it('steps in and out, and goes back to 100%', () => {
    const shown = vi.fn<(state: ViewState, percent: number) => void>();
    const parts = desk(1000);
    const zoom = createZoom(parts.desk, parts.page, DEFAULT_VIEW, shown);
    expect(shown).toHaveBeenLastCalledWith({ zoom: 100 }, 100);
    zoom.set('in');
    expect(shown).toHaveBeenLastCalledWith({ zoom: 125 }, 125);
    zoom.set('out');
    zoom.set('out');
    expect(shown).toHaveBeenLastCalledWith({ zoom: 75 }, 75);
    zoom.set(100);
    expect(zoom.factor()).toBe(1);
  });

  it('fits the sheet to the width of the desk, and steps from there', () => {
    const shown = vi.fn<(state: ViewState, percent: number) => void>();
    const parts = desk(474);
    const zoom = createZoom(parts.desk, parts.page, { zoom: 'fit' }, shown);
    expect(zoom.factor()).toBe(0.75);
    expect(shown).toHaveBeenLastCalledWith({ zoom: 'fit' }, 75);
    zoom.set('in');
    expect(shown).toHaveBeenLastCalledWith({ zoom: 100 }, 100);
  });
});

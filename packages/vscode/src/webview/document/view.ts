/**
 * The zoom of the page (ADR 0028, ADR 0106). It changes how the document is shown and nothing else,
 * and is kept by the webview between sessions. It is chosen in VS Code's status bar, which the host
 * owns: the host asks for a zoom, and the webview says what it shows. The page is always the sheet,
 * with its cover, header and footer; there is no plain page any more.
 */

import {
  ZOOM_PERCENTS,
  type ZoomRequestView,
  type ZoomSettingView,
} from '../../shared/protocol.js';

/** A step in percent, or the width of the pane. */
export type ZoomSetting = ZoomSettingView;

export interface ViewState {
  readonly zoom: ZoomSetting;
}

export const ZOOM_STEPS: readonly number[] = ZOOM_PERCENTS;

export const DEFAULT_VIEW: ViewState = { zoom: 100 };

/** How far Fit width goes, so that a very narrow or very wide pane still shows a page. */
const FIT_MIN = 0.25;
const FIT_MAX = 2;
/** The room left beside the sheet when it fits the width, as the desk's own margins. */
const FIT_MARGIN_PX = 24;

/**
 * The state that was kept, or the default for anything that is not one. A kept plain page, from
 * before ADR 0106, opens as the sheet at its zoom.
 */
export function parseViewState(value: unknown): ViewState {
  if (typeof value !== 'object' || value === null) return DEFAULT_VIEW;
  const { zoom } = value as Record<string, unknown>;
  if (zoom === 'fit') return { zoom: 'fit' };
  return { zoom: typeof zoom === 'number' && ZOOM_STEPS.includes(zoom) ? zoom : DEFAULT_VIEW.zoom };
}

/** The collapsed sections kept in the state of the page (ADR 0125): heading IDs, or none. */
export function parseSections(value: unknown): readonly string[] {
  return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [];
}

/** The step after or before a zoom in percent, which can lie between steps when it fits the width. */
export function stepFrom(percent: number, direction: 'in' | 'out'): number {
  if (direction === 'in')
    return ZOOM_STEPS.find((step) => step > percent) ?? ZOOM_STEPS.at(-1) ?? 100;
  return [...ZOOM_STEPS].reverse().find((step) => step < percent) ?? ZOOM_STEPS[0] ?? 100;
}

/** The zoom at which a sheet of the given width fills the available width, within bounds. */
export function fitFactor(available: number, sheetWidth: number): number {
  if (available <= 0 || sheetWidth <= 0) return 1;
  return Math.min(FIT_MAX, Math.max(FIT_MIN, (available - FIT_MARGIN_PX) / sheetWidth));
}

/** What the zoom asks for: a setting, or one step in or out from what is shown. */
export type ZoomRequest = ZoomRequestView;

export interface Zoom {
  /** Changes the zoom as the host asks. */
  set(request: ZoomRequest): void;
  /** The zoom shown now, 1 for 100%. */
  factor(): number;
}

/**
 * Applies the zoom to the desk. `shown` is told the setting and the percentage it comes to, after
 * each change, to keep it and to tell the host.
 */
export function createZoom(
  desk: HTMLElement,
  page: HTMLElement,
  initial: ViewState,
  shown: (state: ViewState, percent: number) => void,
): Zoom {
  let state = initial;
  let factor = 1;

  const fitted = (): number => {
    // The desk is as wide as the pane, whatever its zoom; the sheet is scaled by the zoom shown.
    const available = desk.getBoundingClientRect().width;
    const sheet = page.getBoundingClientRect().width / factor;
    return fitFactor(available, sheet);
  };

  function apply(next: ViewState, tell: boolean): void {
    state = next;
    const wanted = state.zoom === 'fit' ? fitted() : state.zoom / 100;
    const changed = Math.abs(wanted - factor) > 0.005;
    if (changed) {
      factor = wanted;
      desk.style.zoom = String(factor);
    }
    if (tell || changed) shown(state, Math.round(factor * 100));
  }

  apply(initial, true);

  if (typeof ResizeObserver !== 'undefined') {
    // The pane changes width, or the sheet does with another page size.
    const observer = new ResizeObserver(() => {
      if (state.zoom === 'fit') apply(state, false);
    });
    observer.observe(desk);
    observer.observe(page);
  }

  return {
    set(request) {
      const zoom =
        request === 'in' || request === 'out'
          ? stepFrom(Math.round(factor * 100), request)
          : request;
      apply({ zoom }, true);
    },
    factor: () => factor,
  };
}

/**
 * How far the wheel goes, in pixels, before Ctrl and the wheel take a step of the zoom (ADR 0156). A
 * notch of a mouse wheel is about 100, so it takes one step; a pinch on a touchpad sends many small
 * deltas, which add up.
 */
export const WHEEL_STEP_PX = 50;

/** The pixels of a line and of a page, for a wheel that counts in those. */
const LINE_PX = 40;
const PAGE_PX = 800;

/**
 * Adds up the wheel's deltas, and says when they come to a step: `in` when the wheel goes up or the
 * fingers apart, `out` when it goes down. One event takes at most one step.
 */
export function wheelSteps(): (event: {
  readonly deltaY: number;
  readonly deltaMode: number;
}) => 'in' | 'out' | undefined {
  let total = 0;
  return ({ deltaY, deltaMode }) => {
    const pixels = deltaY * (deltaMode === 1 ? LINE_PX : deltaMode === 2 ? PAGE_PX : 1);
    // A turn of the other way starts again, so that it is not eaten by what was left.
    if (Math.sign(pixels) !== Math.sign(total)) total = 0;
    total += pixels;
    if (Math.abs(total) < WHEEL_STEP_PX) return undefined;
    const step = total < 0 ? 'in' : 'out';
    total = 0;
    return step;
  };
}

/**
 * The scroll that keeps the point under the pointer where it is when the zoom changes from one
 * factor to another: `scroll` is the scroll before, `pointer` the pointer's place in the scrolled
 * area's view, and `start` where the zoomed content starts in the scrolled area.
 */
export function anchoredScroll(
  scroll: number,
  pointer: number,
  start: number,
  before: number,
  after: number,
): number {
  if (before <= 0) return scroll;
  const unzoomed = (scroll + pointer - start) / before;
  return Math.max(0, unzoomed * after + start - pointer);
}

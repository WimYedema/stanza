/**
 * The inspector (ADR 0105): a panel on the right of the editor with a tab per kind of question
 * about the document. It is 320 px wide by default and can be made 260 to 440 px wide by its left
 * edge. Below 1000 px of editor width it folds into a rail of tab buttons, and a button opens its
 * tab as a drawer over the page; Escape or the same button closes it. The Inspector button of the
 * top bar shows or hides it. Whether it is shown, its width and its tab are kept in the state of
 * the webview, never in the project.
 */

export interface InspectorState {
  readonly open: boolean;
  readonly width: number;
  readonly tab: string;
}

export const MIN_WIDTH = 260;
export const MAX_WIDTH = 440;
export const DEFAULT_WIDTH = 320;
/** Below this width of the editor the inspector folds into a rail. */
export const FOLD_BELOW = 1000;
const RESIZE_STEP = 16;

export const DEFAULT_INSPECTOR: InspectorState = {
  open: true,
  width: DEFAULT_WIDTH,
  tab: 'object',
};

export const clampWidth = (width: number): number =>
  Math.round(Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, width)));

/** The state that was kept, or the default for anything that is not one. */
export function parseInspectorState(value: unknown): InspectorState {
  if (typeof value !== 'object' || value === null) return DEFAULT_INSPECTOR;
  const { open, width, tab } = value as Record<string, unknown>;
  return {
    open: typeof open === 'boolean' ? open : DEFAULT_INSPECTOR.open,
    width: typeof width === 'number' && Number.isFinite(width) ? clampWidth(width) : DEFAULT_WIDTH,
    tab: typeof tab === 'string' ? tab : DEFAULT_INSPECTOR.tab,
  };
}

export interface InspectorOptions {
  /** The aside that becomes the inspector. */
  readonly root: HTMLElement;
  /** The bar at the top, which the inspector stays under. */
  readonly top: HTMLElement;
  readonly initial: InspectorState;
  /** Keeps the state, for the next time the editor opens. */
  readonly keep: (state: InspectorState) => void;
  /** The width of the editor; the window's by default. */
  readonly width?: () => number;
  /** Called after the inspector was shown, hidden, or changed tab, to draw what is now visible. */
  readonly changed?: () => void;
}

export interface Inspector {
  /** The Inspector button, for the top bar. */
  readonly toggle: HTMLButtonElement;
  /** Adds a tab with its panel; the first one added is shown when no other was kept. */
  addTab(id: string, label: string, panel: HTMLElement, icon?: string): void;
  /** Shows a tab, opening the inspector or its drawer if it is closed. */
  show(id: string): void;
  /** Whether the tab's panel can be seen now. */
  visible(id: string): boolean;
  /** Lays the inspector out again for the width of the editor. */
  layout(): void;
  /** Shows a count on a tab and on its rail button, or none when it is zero (item 255). */
  setCount(id: string, count: number): void;
}

interface Tab {
  readonly id: string;
  readonly label: string;
  readonly button: HTMLButtonElement;
  readonly rail: HTMLButtonElement;
  readonly panel: HTMLElement;
}

export function createInspector(options: InspectorOptions): Inspector {
  const { root, top, keep } = options;
  const width = options.width ?? (() => window.innerWidth);
  let state = options.initial;
  let folded = false;
  let drawer = false;
  /** The rail button that opened the drawer, to give it the focus back. */
  let opener: HTMLElement | undefined;
  const tabs: Tab[] = [];

  root.setAttribute('aria-label', 'Inspector');
  const rail = document.createElement('div');
  rail.className = 'inspector-rail';
  rail.setAttribute('role', 'tablist');
  rail.setAttribute('aria-orientation', 'vertical');
  rail.setAttribute('aria-label', 'Inspector');
  const panel = document.createElement('div');
  panel.className = 'inspector-panel';
  const handle = document.createElement('div');
  handle.className = 'inspector-resize';
  handle.setAttribute('role', 'separator');
  handle.setAttribute('aria-orientation', 'vertical');
  handle.setAttribute('aria-label', 'Width of the inspector');
  handle.setAttribute('aria-valuemin', String(MIN_WIDTH));
  handle.setAttribute('aria-valuemax', String(MAX_WIDTH));
  handle.tabIndex = 0;
  const tablist = document.createElement('div');
  tablist.className = 'inspector-tabs';
  tablist.setAttribute('role', 'tablist');
  const panels = document.createElement('div');
  panels.className = 'inspector-panels';
  panel.append(handle, tablist, panels);
  root.replaceChildren(rail, panel);

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.textContent = 'Inspector';
  toggle.title = 'Show or hide the inspector';

  const save = (next: Partial<InspectorState>): void => {
    state = { ...state, ...next };
    keep(state);
  };

  const current = (): Tab | undefined => tabs.find((tab) => tab.id === state.tab) ?? tabs[0];

  function draw(): void {
    const shown = current();
    const body = document.body.classList;
    const docked = state.open && !folded;
    const railed = state.open && folded;
    body.toggle('inspector-docked', docked);
    body.toggle('inspector-railed', railed);
    body.toggle('inspector-drawer', railed && drawer);
    document.body.style.setProperty('--inspector-width', `${String(state.width)}px`);
    root.hidden = !state.open;
    rail.hidden = !railed;
    panel.hidden = !(docked || (railed && drawer));
    toggle.setAttribute('aria-pressed', String(state.open));
    handle.hidden = !docked;
    handle.setAttribute('aria-valuenow', String(state.width));
    for (const tab of tabs) {
      const selected = tab === shown;
      tab.button.setAttribute('aria-selected', String(selected));
      tab.button.tabIndex = selected ? 0 : -1;
      tab.rail.setAttribute('aria-selected', String(selected && drawer));
      tab.rail.tabIndex = selected ? 0 : -1;
      tab.panel.hidden = !selected;
    }
    options.changed?.();
  }

  function placeUnderTop(): void {
    document.body.style.setProperty('--inspector-top', `${String(top.offsetHeight)}px`);
  }

  function closeDrawer(refocus: boolean): void {
    if (!drawer) return;
    drawer = false;
    draw();
    if (refocus) opener?.focus();
  }

  function layout(): void {
    const fold = width() < FOLD_BELOW;
    if (fold !== folded) {
      folded = fold;
      drawer = false;
    }
    placeUnderTop();
    draw();
  }

  toggle.addEventListener('mousedown', (event) => {
    // A click must not take the selection away from the editor.
    event.preventDefault();
  });
  toggle.addEventListener('click', () => {
    drawer = false;
    save({ open: !state.open });
    draw();
  });

  // Resizing by the left edge, with the pointer or the arrow keys.
  handle.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = state.width;
    const move = (moved: PointerEvent): void => {
      state = { ...state, width: clampWidth(startWidth + startX - moved.clientX) };
      draw();
    };
    const up = (): void => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      save({});
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  });
  handle.addEventListener('keydown', (event) => {
    const step =
      event.key === 'ArrowLeft' ? RESIZE_STEP : event.key === 'ArrowRight' ? -RESIZE_STEP : 0;
    if (step === 0) return;
    event.preventDefault();
    save({ width: clampWidth(state.width + step) });
    draw();
  });

  // The tabs: arrows move between them, as in any tab list.
  const arrows = (list: readonly HTMLButtonElement[], event: KeyboardEvent): void => {
    const at = list.indexOf(event.target as HTMLButtonElement);
    if (at < 0) return;
    const forward = ['ArrowRight', 'ArrowDown'].includes(event.key);
    const back = ['ArrowLeft', 'ArrowUp'].includes(event.key);
    if (!forward && !back) return;
    event.preventDefault();
    const next = list[(at + (forward ? 1 : -1) + list.length) % list.length];
    next?.focus();
    next?.click();
  };
  tablist.addEventListener('keydown', (event) => {
    arrows(
      tabs.map((tab) => tab.button),
      event,
    );
  });
  rail.addEventListener('keydown', (event) => {
    arrows(
      tabs.map((tab) => tab.rail),
      event,
    );
  });
  panel.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && drawer) {
      event.preventDefault();
      closeDrawer(true);
    }
  });

  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(placeUnderTop).observe(top);
  }
  window.addEventListener('resize', layout);

  function show(id: string): void {
    if (!tabs.some((tab) => tab.id === id)) return;
    if (!state.open) save({ open: true, tab: id });
    else save({ tab: id });
    if (folded) drawer = true;
    draw();
  }

  return {
    toggle,
    addTab(id, label, content, icon) {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('role', 'tab');
      button.id = `inspector-tab-${id}`;
      button.textContent = label;
      const railButton = document.createElement('button');
      railButton.type = 'button';
      railButton.setAttribute('role', 'tab');
      railButton.setAttribute('aria-label', label);
      railButton.title = label;
      railButton.textContent = icon ?? label.slice(0, 1);
      content.setAttribute('role', 'tabpanel');
      content.setAttribute('aria-labelledby', button.id);
      content.classList.add('inspector-tab');
      const tab: Tab = { id, label, button, rail: railButton, panel: content };
      button.addEventListener('click', () => {
        save({ tab: id });
        draw();
      });
      railButton.addEventListener('click', () => {
        if (drawer && state.tab === id) {
          closeDrawer(true);
          return;
        }
        opener = railButton;
        save({ tab: id });
        drawer = true;
        draw();
        (
          content.querySelector<HTMLElement>('button, input, select, textarea, a') ?? button
        ).focus();
      });
      tabs.push(tab);
      tablist.append(button);
      rail.append(railButton);
      panels.append(content);
      draw();
    },
    show,
    visible: (id) => state.open && current()?.id === id && (!folded || drawer),
    layout,
    setCount(id, count) {
      const tab = tabs.find((each) => each.id === id);
      if (tab === undefined) return;
      const named = count === 0 ? tab.label : `${tab.label}, ${String(count)}`;
      tab.button.replaceChildren(tab.label);
      tab.rail.querySelector('.inspector-count')?.remove();
      if (count > 0) {
        const badge = document.createElement('span');
        badge.className = 'inspector-count';
        badge.textContent = String(count);
        badge.setAttribute('aria-hidden', 'true');
        tab.button.append(' ', badge);
        tab.rail.append(badge.cloneNode(true));
      }
      tab.button.setAttribute('aria-label', named);
      tab.rail.setAttribute('aria-label', named);
      tab.rail.title = named;
    },
  };
}

/**
 * The inspector (ADR 0105): a panel on the right of the editor with a tab per kind of question
 * about the document. It is 320 px wide by default and can be made 260 to 440 px wide by its left
 * edge. Below 1000 px of editor width it folds into a rail of tab buttons, and a button opens its
 * tab as a drawer over the page; Escape or the same button closes it. The » in its header folds it
 * into the rail at any width, and a rail button opens it again (ADR 0116). Whether it is open, its
 * width and its tab are kept in the state of the webview, never in the project.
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
  /**
   * Hides a tab and its rail button, or shows them again, as the Hints tab is not shown when there
   * are none (ADR 0152). A hidden tab that was shown gives way to the first tab.
   */
  setHidden(id: string, hidden: boolean): void;
  /** Marks a tab, and its rail button, as having news not seen yet (ADR 0152). */
  setMarked(id: string, marked: boolean): void;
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
  // The header: the tabs, and the button that folds the inspector into its rail (ADR 0116).
  const fold = document.createElement('button');
  fold.type = 'button';
  fold.className = 'inspector-fold';
  fold.textContent = '»';
  const head = document.createElement('div');
  head.className = 'inspector-head';
  head.append(tablist, fold);
  panel.append(handle, head, panels);
  root.replaceChildren(rail, panel);

  const save = (next: Partial<InspectorState>): void => {
    state = { ...state, ...next };
    keep(state);
  };

  const current = (): Tab | undefined => tabs.find((tab) => tab.id === state.tab) ?? tabs[0];

  function draw(): void {
    const shown = current();
    const body = document.body.classList;
    // Folded, by the » or by a narrow editor, the inspector is its rail.
    const docked = state.open && !folded;
    const railed = !docked;
    const inDrawer = folded && drawer;
    body.toggle('inspector-docked', docked);
    body.toggle('inspector-railed', railed);
    body.toggle('inspector-drawer', inDrawer);
    document.body.style.setProperty('--inspector-width', `${String(state.width)}px`);
    // A page may start with the inspector hidden, until it is drawn; it is always there now.
    root.hidden = false;
    rail.hidden = !railed;
    panel.hidden = !(docked || inDrawer);
    const closes = inDrawer ? 'Close the inspector' : 'Fold the inspector into its rail';
    fold.title = closes;
    fold.setAttribute('aria-label', closes);
    handle.hidden = !docked;
    handle.setAttribute('aria-valuenow', String(state.width));
    for (const tab of tabs) {
      const selected = tab === shown;
      tab.button.setAttribute('aria-selected', String(selected));
      tab.button.tabIndex = selected ? 0 : -1;
      tab.rail.setAttribute('aria-selected', String(selected && inDrawer));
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

  fold.addEventListener('mousedown', (event) => {
    // A click must not take the selection away from the editor.
    event.preventDefault();
  });
  fold.addEventListener('click', () => {
    if (folded) {
      closeDrawer(true);
      return;
    }
    save({ open: false });
    draw();
    // The focus goes to the rail button that opens it again.
    (tabs.find((tab) => tab.id === current()?.id)?.rail ?? rail).focus();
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
      // A tab that put the focus back in the text itself keeps it there (ADR 0167).
      closeDrawer(panel.contains(document.activeElement));
    }
  });

  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(placeUnderTop).observe(top);
  }
  window.addEventListener('resize', layout);

  function show(id: string): void {
    if (!tabs.some((tab) => tab.id === id)) return;
    save({ open: true, tab: id });
    if (folded) drawer = true;
    draw();
  }

  return {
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
        // A wide editor docks the inspector again; a narrow one opens the tab as a drawer.
        save({ open: true, tab: id });
        drawer = folded;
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
    visible: (id) => current()?.id === id && (folded ? drawer : state.open),
    layout,
    setMarked(id, marked) {
      const tab = tabs.find((each) => each.id === id);
      if (tab === undefined) return;
      for (const button of [tab.button, tab.rail]) button.classList.toggle('inspector-new', marked);
      tab.button.title = marked ? `${tab.label}: new hints since the last version` : tab.label;
    },
    setHidden(id, hidden) {
      const tab = tabs.find((each) => each.id === id);
      if (tab === undefined || tab.button.hidden === hidden) return;
      tab.button.hidden = hidden;
      tab.rail.hidden = hidden;
      const first = tabs.find((each) => !each.button.hidden);
      if (hidden && state.tab === id && first !== undefined) {
        save({ tab: first.id });
        draw();
      }
    },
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

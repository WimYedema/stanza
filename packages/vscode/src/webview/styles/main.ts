import { parseStylesheet } from '@stanza/format';
import { compileStylesheetToCss } from '@stanza/css';
import {
  levelOf,
  withBuiltInStyles,
  type CheckLevel,
  type Diagnostic,
  type StyleName,
  type Stylesheet,
  type VariantMark,
  LEAD_IN,
} from '@stanza/core';
import { droppedImagesText, type Reason } from '../../shared/common-protocol.js';
import {
  isStyleKind,
  parseStylesHostMessage,
  type StylesHostMessage,
  type StylesWebviewMessage,
} from '../../shared/styles-protocol.js';
import { createInspector, parseInspectorState, type InspectorState } from '../shared/inspector.js';
import { keepFocus } from '../shared/keep-focus.js';
import { el } from '../shared/dom.js';
import { showRefused } from '../shared/views.js';
import { createAddForm } from './add.js';
import { createCoverPreview } from './cover-preview.js';
import { PAGE_PARTS, paragraphFamily, type Entry, type PagePart } from './families.js';
import { importButton } from './layout-tools.js';
import { createPagePanel } from './pages.js';
import { createPanel } from './panel.js';
import { createSamples } from './samples.js';
import { SAMPLE_GROUPS, samplesOf, type Sample, type SampleGroup } from './style-groups.js';
import { createThemePanel } from './theme.js';
import { createTokensView } from './tokens-view.js';
import { createGapPanel } from './mark-gap.js';
import { createMarksGrid, gridRows } from './marks-grid.js';
import { createUsesView } from './uses-view.js';

type StylesPart = 'samples' | 'marks';
const STYLES_PARTS: readonly (readonly [StylesPart, string])[] = [
  ['samples', 'Samples'],
  ['marks', 'Marks'],
];
import { VIEWS, createTopBar, type ViewId } from '../shared/top-bar.js';

/**
 * The webview of the style editor (ADR 0107): a top bar with the views, the view in the centre,
 * and the inspector on the right. It gets the text of the stylesheet from the extension host and
 * reads it; the panels in the inspector send changes back as edits of the text.
 */

const api = acquireVsCodeApi();
const send = (message: StylesWebviewMessage): void => {
  api.postMessage(message);
};

function element(id: string): HTMLElement {
  const found = document.getElementById(id);
  if (found === null) throw new Error(`The page has no #${id}.`);
  return found;
}

const studio = element('studio');
const refused = element('refused');
const problems = element('problems');
const nonce =
  document.querySelector('meta[name="stanza-nonce"]')?.getAttribute('content') ?? undefined;

/** What the webview keeps between openings, never in the project. */
interface Kept {
  readonly view: ViewId;
  /** The part of the Styles view: the samples or the marks grid (ADR 0107). */
  readonly part: StylesPart;
  readonly collapsed: readonly SampleGroup[];
  readonly inspector: InspectorState;
}
const stored = (api.getState() ?? {}) as Partial<Record<keyof Kept, unknown>>;
let kept: Kept = {
  view: VIEWS.some(({ id }) => id === stored.view) ? (stored.view as ViewId) : 'styles',
  part: stored.part === 'marks' ? 'marks' : 'samples',
  collapsed: Array.isArray(stored.collapsed)
    ? SAMPLE_GROUPS.map(({ id }) => id).filter((id) => (stored.collapsed as unknown[]).includes(id))
    : [],
  inspector: parseInspectorState(stored.inspector),
};
const keep = (change: Partial<Kept>): void => {
  kept = { ...kept, ...change };
  api.setState(kept);
};

let latest: Stylesheet | undefined;
/** The text last shown, to show it again when the project's levels of the checks come. */
let latestText: string | undefined;
/** The levels the project sets for checks (ADR 0110). */
let checkLevels: ReadonlyMap<string, CheckLevel> = new Map();
/** The warnings of the stylesheet shown, the checks of how it looks among them (ADR 0130). */
let looks: readonly Diagnostic[] = [];
let find = '';

/** The CSS of the stylesheet, for the samples and the preview of the page layout. */
const css = document.createElement('style');
if (nonce !== undefined) css.setAttribute('nonce', nonce);
document.head.append(css);

const views: Record<ViewId, HTMLElement> = {
  styles: element('styles-view'),
  layout: element('layout-view'),
  theme: element('theme-view'),
  uses: element('uses-view'),
};

const usesView = createUsesView({
  root: element('uses'),
  request: (kind, name) => {
    send({ type: 'request-uses', kind, name });
  },
  open: (file, block) => {
    send({ type: 'open-use', file, block });
  },
});

// Taken before the inspector is made: it replaces what #inspector holds, and puts the body back
// in its panel with addTab.
const inspectorBody = element('inspector-body');
const inspector = createInspector({
  root: element('inspector'),
  top: element('top'),
  initial: kept.inspector,
  keep: (state) => {
    keep({ inspector: state });
  },
});
inspector.addTab('inspect', 'Inspector', inspectorBody, 'ⓘ');
const empty = element('inspector-empty');

const panel = createPanel({
  root: element('panel'),
  send,
  openToken: (kind, name) => {
    showView('theme');
    tokens.select(kind, name);
  },
  selectStyle: (kind, name) => {
    showPart('samples');
    samples.select(kind, name, true);
  },
  selectFamily: () => {
    showPart('samples');
    samples.clearSelection();
  },
  selectPart: (name, part) => {
    showPart('samples');
    samples.select('table-style', name, true, part);
  },
  openUses: () => {
    showView('uses');
  },
});

/** Shows a paragraph style in the samples, as a link from the grid or the inspector of a gap does. */
const showStyle = (name: StyleName): void => {
  showPart('samples');
  samples.select('paragraph-style', name, true);
};

/** A mark declared with changes: its properties open once the stylesheet has it (ADR 0107). */
let openAfterApply: { readonly style: StyleName; readonly mark: VariantMark } | undefined;

const grid = createMarksGrid({
  root: element('marks'),
  filtersRoot: element('marks-filters'),
  select: (cell) => {
    inspect();
    if (cell !== undefined) inspector.show('inspect');
  },
  selectStyle: showStyle,
});
const gap = createGapPanel({
  root: element('gap'),
  send,
  selectStyle: showStyle,
  nextGap: () => {
    const next = grid.nextGap();
    if (next === undefined) return false;
    grid.select(next.style, next.mark);
    return true;
  },
  applied: (style, mark, withChanges) => {
    openAfterApply = withChanges ? { style, mark } : undefined;
    // The answer may be written in a base: its cell is the one to show then.
    wantedCell = { style, mark };
  },
});
/** A cell to select once the stylesheet has the answer applied to it. */
let wantedCell: { readonly style: StyleName; readonly mark: VariantMark } | undefined;

const partButtons = STYLES_PARTS.map(([id, title]) => {
  const button = el('button', undefined, title);
  button.type = 'button';
  button.dataset['part'] = id;
  button.addEventListener('click', () => {
    showPart(id);
  });
  return button;
});
element('styles-parts').append(...partButtons);

function showPart(part: StylesPart): void {
  keep({ part });
  for (const button of partButtons) {
    button.setAttribute('aria-pressed', String(button.dataset['part'] === part));
  }
  element('samples').hidden = part !== 'samples';
  element('marks').hidden = part !== 'marks';
  element('marks-filters').hidden = part !== 'marks';
  applyFind();
  inspect();
}
const theme = createThemePanel({
  root: element('theme'),
  send,
  // A place that uses a token (ADR 0107): the style, its mark, the part of a table, the layout.
  openPlace: (place) => {
    switch (place.kind) {
      case 'paragraph-style':
      case 'character-style':
        showView('styles');
        // The grid has the marks; a lead-in is only in the inspector of its style (ADR 0189).
        if (place.mark !== undefined && place.mark !== LEAD_IN) {
          showPart('marks');
          grid.select(place.style, place.mark);
          return;
        }
        showPart('samples');
        samples.select(place.kind, place.style, true);
        return;
      case 'table-style':
        showView('styles');
        showPart('samples');
        samples.select('table-style', place.style, true, place.part);
        return;
      case 'break-style':
      case 'note-style':
      case 'cell-style':
        showView('styles');
        showPart('samples');
        samples.select(place.kind, place.style, true);
        return;
      case 'page-layout':
        part = place.area === 'cover' ? 'title' : 'pages';
        pages.choose(place.template);
        showView('layout');
        if (latest !== undefined) drawParts(latest);
        return;
      case 'diagrams':
        return;
    }
  },
  selectKind: (kind) => {
    tokens.clearSelection(kind);
  },
});
const pages = createPagePanel({
  root: element('pages'),
  send,
  preview: createCoverPreview({
    root: element('cover-preview'),
    cover: element('preview-cover'),
    noCover: element('preview-no-cover'),
    coverColumn: element('preview-cover-column'),
    first: element('preview-first'),
    titleBlock: element('preview-title'),
    header: element('preview-header'),
    footer: element('preview-footer'),
    bar: element('preview-bar'),
  }),
});

const addForm = createAddForm({
  send,
  added: (kind, name) => {
    wanted = { kind, name };
  },
});
/** A style that was just asked for, to select once it is in the stylesheet. */
let wanted: { readonly kind: Sample['kind']; readonly name: string } | undefined;

/** The entry of a style as the panel of ADRs 0037 to 0040 takes it. */
const entryOf = (sample: Sample): Entry => ({
  family:
    sample.kind === 'table-style'
      ? 'tables'
      : sample.kind === 'break-style'
        ? 'breaks'
        : sample.kind === 'note-style'
          ? 'notes'
          : sample.kind === 'cell-style'
            ? 'cells'
            : sample.kind === 'character-style'
              ? 'characters'
              : paragraphFamily(sample.name),
  kind: sample.kind,
  name: sample.name,
  label: sample.label,
  basedOn: sample.basedOn,
});

const samples = createSamples({
  root: element('samples'),
  send,
  addForm,
  select: () => {
    inspect();
    if (samples.selected() !== undefined) inspector.show('inspect');
  },
  collapsed: kept.collapsed,
  keepCollapsed: (collapsed) => {
    keep({ collapsed });
  },
});

const tokens = createTokensView(
  element('tokens'),
  (entry) => {
    inspect();
    if (entry !== undefined) inspector.show('inspect');
  },
  send,
);

/** The part of the page layout shown: where the title is, or the pages (ADR 0207). */
let part: PagePart = 'title';
const parts = element('parts');

function drawParts(sheet: Stylesheet): void {
  if (sheet.pageTemplates.size === 0) {
    parts.replaceChildren(el('p', undefined, 'No page layouts. The built-in A4 page is used.'));
    return;
  }
  parts.replaceChildren(
    ...PAGE_PARTS.map(([name, label]) => {
      const button = el('button', undefined, label);
      button.type = 'button';
      button.setAttribute('aria-pressed', String(name === part));
      button.addEventListener('click', () => {
        part = name;
        drawParts(sheet);
        inspect();
      });
      return button;
    }),
  );
}

/** Shows in the inspector what is selected in the view shown. */
function inspect(): void {
  if (latest === undefined) return;
  const view = kept.view;
  const inGrid = view === 'styles' && kept.part === 'marks';
  const cell = inGrid ? grid.selected() : undefined;
  // A gap has its answers; any other cell shows its style with the mark in focus (ADR 0107).
  const shownGap = gap.show(cell, gridRows(latest), withBuiltInStyles(latest));
  const sample =
    view === 'uses'
      ? samples.selected()
      : view !== 'styles'
        ? undefined
        : inGrid
          ? cell === undefined || shownGap
            ? undefined
            : samplesOf(latest).find(
                (each) => each.kind === 'paragraph-style' && each.name === cell.style,
              )
          : samples.selected();
  const open =
    cell !== undefined &&
    openAfterApply?.style === cell.style &&
    openAfterApply.mark === cell.mark &&
    cell.kind === 'declared';
  if (open) openAfterApply = undefined;
  const shownPanel = panel.show(
    sample === undefined ? undefined : entryOf(sample),
    // A built-in style that the file leaves out is shown as it is (ADR 0107).
    withBuiltInStyles(latest),
    {
      builtIn: sample?.builtIn === true,
      ...(sample?.kind === 'table-style' ? { part: samples.selectedPart() ?? 'table' } : {}),
      ...(cell !== undefined && !shownGap ? { mark: cell.mark, openMark: open } : {}),
      checks: looks,
    },
  );
  // The uses are asked for only while their view is shown, and again each time it is.
  const selectedStyle = samples.selected();
  usesView.setStyle(
    view === 'uses' && selectedStyle !== undefined
      ? {
          kind: selectedStyle.kind,
          name: selectedStyle.name,
          title: selectedStyle.label ?? selectedStyle.name,
        }
      : undefined,
  );
  const token = view === 'theme' ? tokens.selected() : undefined;
  const shownTheme = theme.show(token, view === 'theme' ? 'theme' : 'paragraphs', latest, looks);
  const layoutEntry: Entry | undefined =
    view === 'layout' && latest.pageTemplates.size > 0
      ? {
          family: 'pages',
          kind: 'page-part',
          name: part,
          label: PAGE_PARTS.find(([name]) => name === part)?.[1],
          basedOn: undefined,
        }
      : undefined;
  const shownPages = pages.show(layoutEntry, latest, looks);
  empty.hidden = shownPanel || shownGap || shownTheme || shownPages;
  empty.textContent =
    view === 'layout'
      ? 'This project has no page layout of its own.'
      : view === 'theme'
        ? 'Select a color or a font to see its value and where it is used.'
        : inGrid
          ? 'Select a cell to see the mark in that style.'
          : 'Select a style to see and change it.';
  if (view === 'layout') {
    empty.append(
      el('br'),
      importButton(() => {
        send({ type: 'import-cover' });
      }),
    );
  }
}

function showView(view: ViewId): void {
  keep({ view });
  topBar.setView(view);
  for (const [id, root] of Object.entries(views)) root.hidden = id !== view;
  applyFind();
  inspect();
}

function applyFind(): void {
  if (kept.view === 'styles') {
    samples.setFind(find);
    grid.setFind(find);
  }
  if (kept.view === 'theme') tokens.setFind(find);
}

const topBar = createTopBar(element('toolbar'), {
  view: kept.view,
  onView: showView,
  onFind: (text) => {
    find = text;
    applyFind();
  },
  onDiff: () => {
    send({ type: 'diff' });
  },
  onGaps: () => {
    showView('styles');
    grid.setOnlyGaps(true);
    showPart('marks');
  },
  onBack: () => {
    send({ type: 'back-to-document' });
  },
});

const reasonOf = (diagnostic: Diagnostic): Reason => ({
  message: `${diagnostic.message}${diagnostic.path === undefined ? '' : ` [${diagnostic.path}]`}`,
  ...(diagnostic.line !== undefined ? { line: diagnostic.line } : {}),
});

function refuse(title: string, reasons: readonly Reason[]): void {
  latest = undefined;
  studio.hidden = true;
  refused.hidden = false;
  showRefused(refused, title, reasons, false, {
    format: () => undefined,
    openAsText: () => {
      send({ type: 'open-as-text' });
    },
  });
}

/**
 * The warnings of the stylesheet on the problems line, each a link to its style (B-383) or its
 * page template (B-480) or its font (B-339); the inspector of each shows its own.
 */
function showLooks(): void {
  problems.hidden = looks.length === 0;
  if (looks.length === 0) {
    problems.replaceChildren();
    return;
  }
  const links = looks.map((diagnostic) => {
    const [section, name, token] = (diagnostic.path ?? '').split('.');
    const kind = section?.replace(/s$/, '');
    const link = el(
      'button',
      'problem-link',
      `${token !== undefined && section === 'tokens' ? token : (name ?? '')}: ${diagnostic.message}`,
    );
    link.type = 'button';
    link.title = diagnostic.code;
    if (isStyleKind(kind) && name !== undefined) {
      link.addEventListener('click', () => {
        showView('styles');
        showPart('samples');
        samples.select(kind, name, true);
      });
    } else if (section === 'page-templates' && name !== undefined) {
      link.addEventListener('click', () => {
        // The check of a template is that its title shows nowhere, which the Title part asks.
        part = 'title';
        pages.choose(name);
        showView('layout');
        if (latest !== undefined) drawParts(latest);
      });
    } else if (section === 'tokens' && name === 'fonts' && token !== undefined) {
      link.addEventListener('click', () => {
        showView('theme');
        tokens.select('font', token);
      });
    } else link.disabled = true;
    return link;
  });
  // The level the project sets shows: an error in the colours of errors, and said (T-7, B-406).
  const errors = looks.filter((diagnostic) => diagnostic.severity === 'error').length;
  problems.classList.toggle('error', errors > 0);
  problems.classList.toggle('warning', errors === 0);
  problems.replaceChildren(
    el('span', undefined, `${countOf(looks.length, errors)} of how the stylesheet looks: `),
    ...links,
  );
}

/** "1 check", "2 checks", or "2 checks, 1 an error". */
function countOf(all: number, errors: number): string {
  const count = all === 1 ? '1 check' : `${String(all)} checks`;
  if (errors === 0) return count;
  if (all === 1) return '1 error';
  return `${count}, ${String(errors)} ${errors === 1 ? 'an error' : 'errors'}`;
}

/** Shows a stylesheet. One with errors is not shown as a stylesheet: it replaces nothing that was shown. */
function show(text: string): void {
  latestText = text;
  const parsed = parseStylesheet(text, { looks: true });
  const errors = parsed.diagnostics.filter((diagnostic) => diagnostic.severity === 'error');
  if (errors.length > 0) {
    if (latest === undefined) {
      refuse('The stylesheet has errors', errors.map(reasonOf));
      return;
    }
    problems.hidden = false;
    problems.classList.remove('error');
    problems.classList.add('warning');
    problems.textContent = `The stylesheet has errors, so what is shown is the last one without: ${errors
      .slice(0, 3)
      .map((error) => error.message)
      .join(' ')}`;
    return;
  }
  const first = latest === undefined;
  looks = parsed.diagnostics.flatMap((diagnostic) => {
    const level = levelOf(diagnostic, checkLevels);
    return level === 'off' ? [] : [{ ...diagnostic, severity: level }];
  });
  showLooks();
  refused.hidden = true;
  studio.hidden = false;
  latest = parsed.stylesheet;
  css.textContent = compileStylesheetToCss(withBuiltInStyles(latest)).css ?? '';
  samples.show(latest);
  grid.show(latest);
  topBar.setGaps(grid.gaps());
  tokens.show(latest);
  drawParts(latest);
  if (wanted !== undefined) {
    const { kind, name } = wanted;
    wanted = undefined;
    samples.select(kind, name, true);
  }
  if (wantedCell !== undefined) {
    const { style, mark } = wantedCell;
    wantedCell = undefined;
    grid.select(style, mark);
  }
  if (first) {
    showView(kept.view);
    showPart(kept.part);
  } else inspect();
  inspector.layout();
  topBar.fit();
}

function handle(message: StylesHostMessage): void {
  switch (message.type) {
    case 'init':
    case 'text':
      show(message.text);
      return;
    case 'refused':
      refuse(message.title, message.reasons);
      return;
    case 'select-style':
      showView('styles');
      if (message.mark !== undefined && message.kind === 'paragraph-style') {
        // From the note of the document editor: the cell of the mark in the grid (ADR 0107).
        showPart('marks');
        grid.select(message.name as StyleName, message.mark);
        return;
      }
      showPart('samples');
      // From Edit style: the sample shows the block the person came from (ADR 0107).
      if (message.text !== undefined) samples.setCameFrom(message.name, message.text);
      samples.select(message.kind, message.name, true);
      return;
    case 'origin':
      topBar.setOrigin(message.document);
      return;
    case 'uses':
      usesView.setUses(message.kind, message.name, message.uses);
      return;
    case 'document-layout':
      pages.setDocumentLayout(message.name, message.document);
      if (message.open === true) {
        part = 'title';
        showView('layout');
        if (latest !== undefined) drawParts(latest);
      }
      return;
    case 'properties':
      pages.setProperties(message.properties);
      return;
    case 'layouts':
      pages.setLayouts(message.layouts);
      return;
    case 'images':
      pages.setImages(new Map(Object.entries(message.images)));
      if (message.dropped !== undefined)
        console.warn(`Stanza: ${droppedImagesText(message.dropped)}`);
      return;
    case 'samples':
      samples.setTexts(message);
      return;
    case 'changes':
      topBar.setChanges(message.count);
      return;
    case 'usage':
      panel.setUsage(message.usage, message.cellValues);
      return;
    case 'check-levels':
      checkLevels = new Map(Object.entries(message.levels));
      if (latestText !== undefined) show(latestText);
      return;
    case 'edit-refused':
      panel.refused(message.message);
      theme.refused(message.message);
      tokens.refused(message.message);
      pages.refused(message.message);
      addForm.refused(message.message);
      return;
  }
}

window.addEventListener('message', (event: MessageEvent<unknown>) => {
  const message = parseStylesHostMessage(event.data);
  if (message !== undefined) handle(message);
});
window.addEventListener('resize', () => {
  inspector.layout();
});

keepFocus(window);
send({ type: 'ready' });

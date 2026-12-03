import { parseStylesheet } from '@stanza/format';
import { compileStylesheetToCss } from '@stanza/css';
import { withBuiltInStyles, type Diagnostic, type Stylesheet } from '@stanza/core';
import { droppedImagesText, type Reason } from '../../shared/protocol.js';
import {
  parseStylesHostMessage,
  type StylesHostMessage,
  type StylesWebviewMessage,
} from '../../shared/styles-protocol.js';
import { createInspector, parseInspectorState, type InspectorState } from '../shared/inspector.js';
import { el } from '../shared/dom.js';
import { showRefused } from '../shared/views.js';
import { createAddForm } from './add.js';
import { createCoverPreview } from './cover-preview.js';
import { PAGE_PARTS, paragraphFamily, type Entry } from './families.js';
import { createPagePanel } from './pages.js';
import { createPanel } from './panel.js';
import { createSamples } from './samples.js';
import { SAMPLE_GROUPS, type Sample, type SampleGroup } from './style-groups.js';
import { createThemePanel } from './theme.js';
import { createTokensView } from './tokens-view.js';
import { VIEWS, createTopBar, type ViewId } from './top-bar.js';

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
  readonly collapsed: readonly SampleGroup[];
  readonly inspector: InspectorState;
}
const stored = (api.getState() ?? {}) as Partial<Record<keyof Kept, unknown>>;
let kept: Kept = {
  view: VIEWS.some(({ id }) => id === stored.view) ? (stored.view as ViewId) : 'styles',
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
let find = '';

/** The CSS of the stylesheet, for the samples and the preview of the page layout. */
const css = document.createElement('style');
if (nonce !== undefined) css.setAttribute('nonce', nonce);
document.head.append(css);

const views: Record<ViewId, HTMLElement> = {
  styles: element('styles-view'),
  layout: element('layout-view'),
  theme: element('theme-view'),
};

const inspector = createInspector({
  root: element('inspector'),
  top: element('top'),
  initial: { ...kept.inspector, open: true },
  keep: (state) => {
    keep({ inspector: state });
  },
});
inspector.addTab('inspect', 'Inspector', element('inspector-body'), 'ⓘ');
const empty = element('inspector-empty');

const panel = createPanel({
  root: element('panel'),
  send,
  openToken: (kind, name) => {
    showView('theme');
    tokens.select(kind, name);
  },
  selectStyle: (kind, name) => {
    samples.select(kind, name, true);
  },
  selectFamily: () => {
    samples.clearSelection();
  },
});
const theme = createThemePanel({ root: element('theme'), send });
const pages = createPagePanel({
  root: element('pages'),
  send,
  preview: createCoverPreview({
    root: element('cover-preview'),
    cover: element('preview-cover'),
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

const tokens = createTokensView(element('tokens'), (entry) => {
  inspect();
  if (entry !== undefined) inspector.show('inspect');
});

/** The part of the page layout shown: the cover page or the body pages (ADR 0096). */
let part: 'cover' | 'body' = 'cover';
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
  const sample = view === 'styles' ? samples.selected() : undefined;
  const shownPanel = panel.show(
    sample === undefined ? undefined : entryOf(sample),
    // A built-in style that the file leaves out is shown as it is (ADR 0107).
    withBuiltInStyles(latest),
    { builtIn: sample?.builtIn === true },
  );
  const token = view === 'theme' ? tokens.selected() : undefined;
  const shownTheme = theme.show(token, view === 'theme' ? 'theme' : 'paragraphs', latest);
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
  const shownPages = pages.show(layoutEntry, latest);
  empty.hidden = shownPanel || shownTheme || shownPages;
  empty.textContent =
    view === 'layout'
      ? 'This project has no page layout of its own.'
      : 'Select a style to see and change it.';
}

function showView(view: ViewId): void {
  keep({ view });
  topBar.setView(view);
  for (const [id, root] of Object.entries(views)) root.hidden = id !== view;
  applyFind();
  inspect();
}

function applyFind(): void {
  if (kept.view === 'styles') samples.setFind(find);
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

/** Shows a stylesheet. One with errors is not shown as a stylesheet: it replaces nothing that was shown. */
function show(text: string): void {
  const parsed = parseStylesheet(text);
  const errors = parsed.diagnostics.filter((diagnostic) => diagnostic.severity === 'error');
  if (errors.length > 0) {
    if (latest === undefined) {
      refuse('The stylesheet has errors', errors.map(reasonOf));
      return;
    }
    problems.hidden = false;
    problems.textContent = `The stylesheet has errors, so what is shown is the last one without: ${errors
      .slice(0, 3)
      .map((error) => error.message)
      .join(' ')}`;
    return;
  }
  const first = latest === undefined;
  problems.hidden = true;
  refused.hidden = true;
  studio.hidden = false;
  latest = parsed.stylesheet;
  css.textContent = compileStylesheetToCss(withBuiltInStyles(latest)).css ?? '';
  samples.show(latest);
  tokens.show(latest);
  drawParts(latest);
  if (wanted !== undefined) {
    const { kind, name } = wanted;
    wanted = undefined;
    samples.select(kind, name, true);
  }
  if (first) showView(kept.view);
  else inspect();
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
      samples.select(message.kind, message.name, true);
      return;
    case 'document-layout':
      pages.setDocumentLayout(message.name, message.document);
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
      panel.setUsage(message.usage);
      return;
    case 'edit-refused':
      panel.refused(message.message);
      theme.refused(message.message);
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

send({ type: 'ready' });

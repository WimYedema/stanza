// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RECORD_FIELDS_CLASS } from '@stanza/css';
import { buildHtml } from '../../host/html.js';
import type { WebviewMessage } from '../../shared/protocol.js';

const STYLESHEET = readFileSync(
  join(
    dirname(fileURLToPath(import.meta.url)),
    '../../../../../fixtures/example-project/styles/default.yaml',
  ),
  'utf8',
);
const SOURCE = '---\nkeimeno-format: 1\n---\n\n<!-- keimeno: #aaaaaaaaaa -->\n# Heading\n';

/** Removes what a loaded webview script listens to, so that the next test's page is its own. */
const cleanups: (() => void)[] = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

/** Records the listeners that are added to a target from now on, to remove them after the test. */
function recordListeners(target: Window | Document): void {
  const add = target.addEventListener.bind(target);
  vi.spyOn(target, 'addEventListener').mockImplementation(
    (type: string, listener: EventListenerOrEventListenerObject | null, options?: unknown) => {
      if (listener === null) return;
      add(type, listener, options as AddEventListenerOptions);
      cleanups.push(() => {
        target.removeEventListener(type, listener, options as EventListenerOptions);
      });
    },
  );
}

/**
 * Records the timers that the script starts from now on, to stop them after the test: the tabs draw
 * a moment after a change, and by then the page of the test, or jsdom itself, may be gone.
 */
function recordTimers(): void {
  const start = globalThis.setTimeout;
  const recorded = (...args: Parameters<typeof setTimeout>): ReturnType<typeof setTimeout> => {
    const timer = start(...args);
    cleanups.push(() => {
      clearTimeout(timer);
    });
    return timer;
  };
  vi.stubGlobal('setTimeout', recorded);
}

/** Loads the webview script on a fresh page, with what it sends kept and frames run by hand. */
async function startWebview(): Promise<{
  readonly sent: WebviewMessage[];
  readonly receive: (message: unknown) => void;
  readonly paint: () => void;
}> {
  vi.resetModules();
  recordListeners(window);
  recordListeners(document);
  recordTimers();
  const html = buildHtml({ nonce: 'test', scriptUri: 'webview.js', cspSource: 'test:' });
  document.documentElement.innerHTML = new DOMParser().parseFromString(
    html,
    'text/html',
  ).documentElement.innerHTML;
  const sent: WebviewMessage[] = [];
  vi.stubGlobal('acquireVsCodeApi', () => ({
    postMessage: (message: WebviewMessage) => {
      sent.push(message);
    },
    getState: () => undefined,
    setState: () => undefined,
  }));
  let frames: FrameRequestCallback[] = [];
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frames.push(callback);
    return frames.length;
  });
  const paint = (): void => {
    for (let frame = 0; frame < 2; frame++) {
      const callbacks = frames;
      frames = [];
      for (const callback of callbacks) callback(performance.now());
    }
  };
  await import('./main.js');
  const receive = (message: unknown): void => {
    window.dispatchEvent(new MessageEvent('message', { data: message }));
  };
  return { sent, receive, paint };
}

/** The init message of a document, with the fixture stylesheet and a project that is ready. */
const init = (documentText: string, extra: Record<string, unknown> = {}): unknown => ({
  type: 'init',
  documentText,
  stylesheetText: STYLESHEET,
  defaults: {},
  usedIds: [],
  projectReady: true,
  ...extra,
});

describe('staged webview startup', () => {
  it('paints a read-only preview and only enables editing after project IDs arrive, reporting both painted milestones', async () => {
    const { sent, receive, paint } = await startWebview();
    receive({
      type: 'init',
      documentText: SOURCE,
      stylesheetText: STYLESHEET,
      defaults: {},
      usedIds: [],
      projectReady: false,
    });
    const content = document.querySelector('.ProseMirror');
    expect(content?.textContent).toContain('Heading');
    expect(content?.getAttribute('contenteditable')).toBe('false');
    expect(document.getElementById('startup-status')?.textContent).toContain('read-only');
    // A click on the desk around the sheet shows the properties of the document (item 257).
    const desk = document.getElementById('desk') as HTMLElement;
    desk.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    desk.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(document.getElementById('inspector-tab-object')?.textContent).toBe('Properties');
    expect(document.querySelector('.inspector-heading')?.textContent).toBe('Document');
    expect(
      document.querySelector<HTMLFieldSetElement>('#inspector .metadata fieldset')?.disabled,
    ).toBe(true);
    paint();
    const stages = (): string[] =>
      sent.flatMap((message) => (message.type === 'painted' ? [message.stage] : []));
    expect(stages()).toEqual(['visible']);
    const visible = sent.find((message) => message.type === 'painted');
    if (visible?.type !== 'painted') throw new Error('Nothing was painted.');
    expect(visible.steps?.map((step) => step.name)).toEqual([
      'script',
      'until the document arrived',
      'stylesheet',
      'parse document',
      'properties',
      'editor',
      'pages',
      'toolbar and panels',
      'layout and paint',
    ]);
    expect(visible.at).toBeGreaterThan(performance.timeOrigin);
    receive({ type: 'project-ready', usedIds: ['bbbbbbbbbb'] });
    expect(content?.getAttribute('contenteditable')).toBe('true');
    expect(document.getElementById('startup-status')?.textContent).toBe('');
    paint();
    expect(stages()).toEqual(['visible', 'editable']);
    expect(sent.some((message) => message.type === 'change')).toBe(false);
    const properties = document.querySelector<HTMLElement>('#inspector .metadata');
    if (properties === null) throw new Error('No properties panel.');
    const click = (text: string, root: ParentNode = properties): void => {
      const button = [...root.querySelectorAll('button')].find(
        (item) => (item.getAttribute('aria-label') ?? item.textContent) === text,
      );
      if (button === undefined) throw new Error(`Missing button: ${text}`);
      button.click();
    };
    const missingTitle = properties.querySelector('[data-field="title"]');
    if (missingTitle === null) throw new Error('Title was not offered.');
    click('Add Title', missingTitle);
    const title = properties.querySelector<HTMLTextAreaElement>('[aria-label="Title"]');
    if (title === null) throw new Error('No title input.');
    title.value = 'Document title';
    title.dispatchEvent(new Event('input'));
    const styles = document.querySelector<HTMLSelectElement>('[aria-label="Block style"]');
    if (styles === null) throw new Error('No block-style control.');
    styles.value = 'paragraph';
    styles.dispatchEvent(new Event('change'));
    const bodyEdit = SOURCE.replace('# Heading', 'Heading');
    click('Apply');
    const request = sent.find((message) => message.type === 'metadata-change');
    if (request?.type !== 'metadata-change') throw new Error('No metadata request.');
    expect(request.before).toBe(bodyEdit);
    expect(sent.filter((message) => message.type === 'change')).toEqual([
      { type: 'change', text: bodyEdit },
    ]);
    expect(content?.getAttribute('contenteditable')).toBe('false');
    receive({ type: 'metadata-result', ok: true, message: '', text: request.text });
    expect(document.querySelector('.ProseMirror')).toBe(content);
    expect(content?.getAttribute('contenteditable')).toBe('true');
    expect(content?.textContent).toContain('Heading');
    expect(sent.filter((message) => message.type === 'metadata-change')).toHaveLength(1);
    expect(sent.filter((message) => message.type === 'change')).toHaveLength(1);
    receive({ type: 'external-text', text: bodyEdit, mark: false });
    expect(properties.querySelector('[data-field="title"] textarea')).toBeNull();
    expect(content?.textContent).toContain('Heading');
    receive({
      type: 'init',
      documentText: `${SOURCE}\n[Ticket](jira://PROJ-123)\n`,
      stylesheetText: STYLESHEET,
      defaults: {},
      usedIds: [],
      projectReady: true,
      linkSchemes: { jira: 'https://example.org/{id}' },
    });
    const ticket = document.querySelector<HTMLAnchorElement>('.ProseMirror a');
    expect(ticket?.getAttribute('href')).toBe('https://example.org/PROJ-123');
    receive({ type: 'link-schemes', schemes: { jira: 'https://other.example/{id}' } });
    expect(ticket?.getAttribute('href')).toBe('https://other.example/PROJ-123');
    expect(sent.filter((message) => message.type === 'change')).toHaveLength(1);
    receive({ type: 'refused', title: 'Closed', reasons: [], canFormat: false });
  });
});

describe('the title matter on the page (ADR 0143)', () => {
  const CLASSIC = readFileSync(
    join(
      dirname(fileURLToPath(import.meta.url)),
      '../../../../../examples/classic-cover/styles/classic.yaml',
    ),
    'utf8',
  );
  const COVERED = SOURCE.replace('keimeno-format: 1\n', 'keimeno-format: 1\ntitle: "Old"\n');
  const field = (property: string): HTMLElement => {
    const found = document.querySelector<HTMLElement>(`.title-field[data-property="${property}"]`);
    if (found === null) throw new Error(`No field ${property}.`);
    return found;
  };
  const type = (into: HTMLElement, text: string): void => {
    into.focus();
    into.textContent = text;
    into.dispatchEvent(new Event('input'));
  };

  it('opens the fields when the project is ready, which the sheet was drawn before (B-437)', async () => {
    const { receive } = await startWebview();
    receive(init(COVERED, { stylesheetText: CLASSIC, projectReady: false }));
    expect(field('title').getAttribute('contenteditable')).toBe('false');
    receive({ type: 'project-ready', usedIds: [] });
    expect(field('title').getAttribute('contenteditable')).toBe('plaintext-only');
  });

  it('writes a field left while the last write was on its way, when its answer comes (B-437)', async () => {
    const { sent, receive } = await startWebview();
    receive(init(COVERED, { stylesheetText: CLASSIC }));
    const changes = (): string[] =>
      sent.flatMap((message) => (message.type === 'metadata-change' ? [message.text] : []));
    type(field('title'), 'New');
    type(field('authors'), 'Ann Example, Bob Example');
    expect(changes()).toHaveLength(1);
    expect(field('authors').getAttribute('contenteditable')).toBe('plaintext-only');
    field('authors').blur();
    expect(changes()).toHaveLength(1);
    receive({ type: 'metadata-result', ok: true, message: '', text: changes()[0] });
    expect(changes()).toHaveLength(2);
    expect(changes()[1]).toContain('title: "New"');
    expect(changes()[1]).toContain('authors:\n  - "Ann Example"\n  - "Bob Example"');
  });
});

describe('the Hints tab and text from outside (ADR 0152)', () => {
  // A level 2 heading: a level 1 heading has a hint of its own.
  const HEAD = SOURCE.replace('# Heading', '## Heading');
  const BOLD = `${HEAD}\n**Results by size**\n\nSmall ones.\n`;
  const PLAIN = `${HEAD}\nSmall ones.\n`;

  it('comes back when text from outside, as an Undo, brings hints back (B-445)', async () => {
    const { receive, paint } = await startWebview();
    const tab = (): HTMLElement | null => document.getElementById('inspector-tab-hints');
    receive(init(BOLD));
    paint();
    expect(tab()?.hidden).toBe(false);
    receive({ type: 'external-text', text: PLAIN, mark: false });
    expect(tab()?.hidden).toBe(true);
    // As VS Code's Undo of Apply all puts the text back.
    receive({ type: 'external-text', text: BOLD, mark: false });
    expect(tab()?.hidden).toBe(false);
  });
});

describe('typing that the host does not have yet (B-509)', () => {
  const TEXT = `${SOURCE}\nFirst.\n\nLast.\n`;
  /** Types at the end of the last paragraph, as the editor does with a key. */
  const type = (text: string): void => {
    const page = document.querySelector('.ProseMirror') as unknown as {
      editor: { commands: { insertContentAt: (at: number, text: string) => void }; state: State };
    };
    page.editor.commands.insertContentAt(page.editor.state.doc.content.size - 1, text);
  };
  interface State {
    readonly doc: { readonly content: { readonly size: number } };
  }
  const page = (): string => document.querySelector('.ProseMirror')?.textContent ?? '';

  it('stays when another paragraph changes outside, and is sent with that change', async () => {
    const { sent, receive, paint } = await startWebview();
    receive(init(TEXT));
    paint();
    type(' Typed');
    receive({ type: 'external-text', text: TEXT.replace('First.', 'Changed.') });
    expect(page()).toContain('Changed.');
    expect(page()).toContain('Last. Typed');
    await vi.waitFor(() => {
      expect(sent).toContainEqual({
        type: 'change',
        text: TEXT.replace('First.', 'Changed.').replace('Last.', 'Last. Typed'),
      });
    });
  });

  it('goes to the host before an Undo, which the host does then', async () => {
    const { sent, receive, paint } = await startWebview();
    receive(init(TEXT));
    paint();
    type(' Typed');
    const press = (): boolean =>
      document.querySelector('.ProseMirror')?.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'z',
          ctrlKey: true,
          bubbles: true,
          cancelable: true,
        }),
      ) ?? true;
    press();
    const steps = sent.filter(({ type: kind }) => kind === 'change' || kind === 'history');
    expect(steps).toEqual([
      { type: 'change', text: TEXT.replace('Last.', 'Last. Typed') },
      { type: 'history', step: 'undo' },
    ]);
    // With nothing to send, the key is left to VS Code.
    press();
    expect(sent.filter(({ type: kind }) => kind === 'history')).toHaveLength(1);
  });
});

describe('what the host sends about the project', () => {
  const FIGURE = `${SOURCE}\n<!-- keimeno: #fffffffff1 -->\n![Pump](p.png)\n`;
  const VIEW = `${SOURCE}\n<!-- keimeno: #vvvvvvvvv1 .table-grid -->\n\`\`\`keimeno-view\ndata: risks\n\`\`\`\n`;
  const RISK_TYPE = {
    name: 'risk',
    label: 'Risk',
    fields: [{ name: 'title', label: 'Title', type: { kind: 'text' }, required: true }],
  };
  const risks = (titles: readonly string[]): unknown => ({
    name: 'risks',
    catalogued: true,
    hasErrors: false,
    type: RISK_TYPE,
    records: titles.map((title) => ({ values: { title } })),
  });

  it('counts the diagnostics of the document in the Problems tab, and drops them when they go', async () => {
    const { receive } = await startWebview();
    receive(init(SOURCE));
    const tab = (): string => document.getElementById('inspector-tab-problems')?.textContent ?? '';
    expect(tab()).toBe('Problems');
    receive({
      type: 'diagnostics',
      diagnostics: [
        { severity: 'error', code: 'one', message: 'First.', nodeId: 'aaaaaaaaaa' },
        { severity: 'warning', code: 'two', message: 'Second.' },
      ],
    });
    expect(tab()).toBe('Problems 2');
    receive({ type: 'diagnostics', diagnostics: [] });
    expect(tab()).toBe('Problems');
  });

  it('shows the images of figures as the host sends them, and one picked at once', async () => {
    const { receive } = await startWebview();
    receive(init(FIGURE));
    const src = (): string | null =>
      document.querySelector('.ProseMirror .stanza-figure img')?.getAttribute('src') ?? null;
    const png = (data: string): string => `data:image/png;base64,${data}`;
    receive({ type: 'figure-images', images: { 'p.png': png('AAAA') } });
    expect(src()).toBe(png('AAAA'));
    receive({ type: 'figure-image', purpose: 'replace', src: 'p.png', url: png('BBBB') });
    expect(src()).toBe(png('BBBB'));
  });

  it('draws a view from the sets of data, again when they change', async () => {
    const { receive } = await startWebview();
    receive(init(VIEW, { dataSets: [risks(['Flood'])], recordTypes: [RISK_TYPE] }));
    const view = (): string => document.querySelector('.ProseMirror')?.textContent ?? '';
    expect(view()).toContain('Flood');
    receive({ type: 'data-sets', sets: [risks(['Flood', 'Drought'])] });
    expect(view()).toContain('Drought');
  });

  it('draws records in sections for the type of the document, and not after the type changes', async () => {
    const { receive } = await startWebview();
    const typed = (type: string): string =>
      `---\nkeimeno-format: 1\ntype: "${type}"\n---\n\n<!-- keimeno: #aaaaaaaaaa -->\n## First item\n\n<!-- keimeno: #aaaaaaaab1 -->\n- size: M\n`;
    const ITEM_TYPE = {
      name: 'item',
      label: 'Item',
      fields: [{ name: 'size', label: 'Size', type: { kind: 'text' }, required: false }],
    };
    receive(init(typed('backlog'), { recordTypes: [ITEM_TYPE] }));
    const drawn = (): boolean => document.querySelector(`.${RECORD_FIELDS_CLASS}`) !== null;
    expect(drawn()).toBe(false);
    receive({
      type: 'records',
      records: [{ documentType: 'backlog', recordType: 'item', level: 2, named: [], keys: [] }],
    });
    expect(drawn()).toBe(true);
    receive({ type: 'external-text', text: typed('note') });
    expect(drawn()).toBe(false);
  });

  it('asks for a definition of a new term, and links one that is in the list at once (B-479)', async () => {
    const { sent, receive, paint } = await startWebview();
    const type = {
      name: 'term',
      label: 'Term',
      key: 'term',
      fields: [
        { name: 'term', label: 'Term', type: { kind: 'text' }, required: true },
        { name: 'definition', label: 'Definition', type: { kind: 'rich-text' }, required: false },
      ],
    };
    const terms = {
      name: 'terms',
      catalogued: true,
      hasErrors: false,
      terms: true,
      type,
      records: [
        {
          key: 'weir',
          values: { term: 'weir', definition: 'A low dam.' },
          source: { path: 'documents/terms.k.md', nodeId: 'ttttttttt1', row: 0 },
        },
      ],
    };
    const define = async (word: string, byCommand = false): Promise<void> => {
      const page = document.querySelector<HTMLElement>('.ProseMirror');
      const text = [...(page?.querySelectorAll('p') ?? [])].find(
        (each) => each.textContent === word,
      )?.firstChild;
      if (page === null || text === null || text === undefined) throw new Error('No text.');
      page.focus();
      document.getSelection()?.setBaseAndExtent(text, 0, text, word.length);
      document.dispatchEvent(new Event('selectionchange'));
      // The editor follows the selection a moment later.
      await vi.waitFor(() => {
        paint();
        receive({ type: 'make-reference' });
        const field = document.querySelector<HTMLInputElement>('#references input');
        if (field?.value !== word) throw new Error('The word is not selected yet.');
      });
      const last = document.querySelector<HTMLElement>('#references li.last');
      if (byCommand) receive({ type: 'define-term' });
      else last?.click();
    };
    // jsdom does not scroll, and measures nothing; the prompt opens at the selection.
    Element.prototype.scrollIntoView = () => undefined;
    Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
    receive(init(`${SOURCE}\nweir\n\npump\n`, { dataSets: [terms], recordTypes: [type] }));
    paint();
    const prompt = document.getElementById('term-prompt');
    const added = (): WebviewMessage[] => sent.filter((message) => message.type === 'add-term');
    // A term that is there has no such line, but the command makes it a reference.
    await define('weir', true);
    expect(document.querySelector('#references li.last')).toBeNull();
    expect(added()).toEqual([{ type: 'add-term', term: 'weir' }]);
    expect(prompt?.hidden).toBe(true);
    await define('pump');
    expect(prompt?.hidden).toBe(false);
    expect(added()).toHaveLength(1);
  });
});

describe('+ New property on a heading of prose (ADR 0177)', () => {
  it('asks the host, and puts the cursor in the property once the project has it', async () => {
    const { sent, receive } = await startWebview();
    const note = (records: string): string =>
      `---\nkeimeno-format: ${records === '' ? '1' : '3'}\n---\n\n<!-- keimeno: #tt00000000 -->\n# Note\n\n<!-- keimeno: #rr00000000${records} -->\n## Needs\n\n<!-- keimeno: #ff00000001 -->\n### First\n`;
    receive(init(note(''), { recordTypes: [], dataSets: [], records: [] }));
    receive({ type: 'reveal', block: 2 });
    const button = (words: string): HTMLButtonElement | undefined =>
      [...document.querySelectorAll<HTMLButtonElement>('#inspector button')].find(
        (each) => each.textContent === words,
      );
    document.querySelector<HTMLElement>('#inspector-tab-object')?.click();
    button('+ New property')?.click();
    const name = document.querySelector<HTMLInputElement>('[aria-label="Name of the property"]');
    if (name === null) throw new Error('No form.');
    name.value = 'Owner';
    name.dispatchEvent(new Event('input'));
    button('Add property')?.click();
    expect(sent.at(-1)).toEqual({
      type: 'make-section-data',
      under: 'rr00000000',
      name: 'needs',
      label: 'Needs',
      fields: [{ name: 'owner', label: 'Owner', type: { kind: 'text' }, required: false }],
      property: 'owner',
    });
    receive({ type: 'external-text', text: note(' records="needs"') });
    expect(document.querySelector(`.${RECORD_FIELDS_CLASS}`)).toBeNull();
    const field = (each: string) => ({
      name: each,
      label: each,
      type: { kind: 'text' },
      required: false,
    });
    receive({
      type: 'record-types',
      types: [{ name: 'needs', label: 'Needs', fields: [field('title'), field('owner')] }],
    });
    expect(document.querySelectorAll('li[data-stanza-field="owner"]')).toHaveLength(1);
    expect(document.activeElement?.classList.contains('ProseMirror')).toBe(true);
  });
});

describe('the + at the properties of a section (ADR 0204)', () => {
  const field = (name: string, label: string) => ({
    name,
    label,
    type: { kind: 'text' as const },
    required: false,
  });
  const NOTE = `---\nkeimeno-format: 3\n---\n\n<!-- keimeno: #rr00000000 records="needs" -->\n## Needs\n\n<!-- keimeno: #ff00000001 -->\n### First\n\n<!-- keimeno: #ff00000002 -->\n- owner: Ann\n`;
  const started = async () => {
    const webview = await startWebview();
    const types = [
      {
        name: 'needs',
        label: 'Needs',
        fields: [field('title', 'Title'), field('owner', 'Owner'), field('priority', 'Priority')],
      },
    ];
    webview.receive(init(NOTE, { recordTypes: types, dataSets: [], records: [] }));
    webview.receive({ type: 'reveal', block: 1 });
    document.querySelector<HTMLButtonElement>('.stanza-record-offer button')?.click();
    return webview;
  };
  const items = (): HTMLButtonElement[] => [
    ...document.querySelectorAll<HTMLButtonElement>('#property-menu button'),
  ];

  it('opens a list of what the section does not have, worked with the keys', async () => {
    await started();
    expect(items().map((item) => item.textContent)).toEqual(['Priority', 'New property…']);
    expect(document.activeElement).toBe(items()[0]);
    const press = (key: string): void => {
      document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    };
    press('ArrowDown');
    expect(document.activeElement).toBe(items()[1]);
    press('Home');
    expect(document.activeElement).toBe(items()[0]);
    press('Escape');
    expect(document.getElementById('property-menu')?.hidden).toBe(true);
    expect(document.activeElement?.classList.contains('ProseMirror')).toBe(true);
  });

  it('makes a new property at once, and sends the type before the line', async () => {
    const { sent } = await started();
    items()[1]?.click();
    const name = document.querySelector<HTMLInputElement>('.stanza-property-name');
    expect(document.activeElement).toBe(name);
    if (name === null) throw new Error('No row.');
    name.value = 'Reviewer';
    const before = sent.length;
    name.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(document.querySelectorAll('li[data-stanza-field="reviewer"]')).toHaveLength(1);
    await Promise.resolve();
    expect(sent.slice(before).filter(({ type }) => /^(add|change)/.test(type))).toEqual([
      {
        type: 'add-record-field',
        recordType: 'needs',
        name: 'reviewer',
        label: 'Reviewer',
        guess: 'text',
        at: 2,
      },
      { type: 'change', text: NOTE.replace('- owner: Ann\n', '- owner: Ann\n- reviewer:\n') },
    ]);
  });
});

describe('making a table data from the Properties tab (ADR 0145)', () => {
  it('says that it sets up the table until the document changes (B-506)', async () => {
    Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
    Range.prototype.getBoundingClientRect = () => new DOMRect();
    const { sent, receive } = await startWebview();
    const table = (type: string): string =>
      `---\nkeimeno-format: 1\n---\n\n<!-- keimeno: #tb00000001${type} -->\n| Name | Flow |\n| --- | --- |\n| P1 | 4 |\n`;
    receive(init(table(''), { recordTypes: [], dataSets: [], records: [] }));
    receive({ type: 'reveal', block: 0 });
    document.querySelector<HTMLElement>('#inspector-tab-object')?.click();
    const press = (words: string): void => {
      [...document.querySelectorAll<HTMLButtonElement>('#inspector button')]
        .find((each) => each.textContent === words)
        ?.click();
    };
    press('Set column types');
    expect(sent.at(-1)).toMatchObject({ type: 'make-table-data', table: 'tb00000001' });
    const notices = document.getElementById('notices');
    expect(notices?.textContent).toContain('Setting up');
    receive({ type: 'external-text', text: table(' type="table"'), mark: false });
    expect(notices?.textContent).toBe('');
  });
});

describe('author comments (ADR 0192)', () => {
  const TEXT = `---
keimeno-format: 1
title: "T"
---

First.

Last.
`;
  const field = () => document.querySelector<HTMLTextAreaElement>('#author-comment textarea');

  it('are written in the text above their block, which gets their format number', async () => {
    const { sent, receive, paint } = await startWebview();
    receive(init(TEXT));
    paint();
    // The cursor is in the first block, so the comment is about the document.
    receive({ type: 'add-author-comment' });
    const input = field();
    if (input === null) throw new Error('There is no card.');
    input.value = 'Keep this short.';
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true }),
    );
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('pagehide'));
    expect(sent.filter((message) => message.type === 'change').at(-1)).toEqual({
      type: 'change',
      text: TEXT.replace('format: 1', 'format: 4').replace(
        'First.',
        '<!-- Keep this short. -->\n\nFirst.',
      ),
    });
    expect(document.querySelector('.author-comment')?.textContent).toBe('Keep this short.');
  });

  it('are hidden when this person hid them, until asked for', async () => {
    const { sent, receive, paint } = await startWebview();
    const text = TEXT.replace('format: 1', 'format: 4').replace('Last.', '<!-- Why. -->\nLast.');
    receive(init(text, { hideAuthorComments: true }));
    paint();
    const layer = document.getElementById('author-comments');
    expect(layer?.hidden).toBe(true);
    receive({ type: 'toggle-author-comments' });
    expect(layer?.hidden).toBe(false);
    expect(sent.at(-1)).toEqual({ type: 'show-author-comments', shown: true });
  });
});

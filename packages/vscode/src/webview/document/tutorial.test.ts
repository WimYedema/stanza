// @vitest-environment jsdom
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStanzaEditor, type StanzaEditor } from '@stanza/editor';
import { inlineText } from '@stanza/core';
import { parseDocument, parseStylesheet } from '@stanza/format';
import type { ReviewThreadView } from '../../shared/protocol.js';
import { titleOf } from '../shared/style-properties.js';
import { buildToolbar, type Toolbar } from './toolbar.js';
import { createTutorialBar, type TutorialBar, type TutorialParts } from './tutorial-bar.js';
import { tutorialPart } from './tutorial.js';

const extension = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const read = (path: string): string =>
  readFileSync(join(extension, path), 'utf8').replaceAll('\r\n', '\n');
const LEARN = read('media/tutorial/documents/learn-stanza.k.md');
const COMMENTS = read('media/tutorial/documents/get-comments-from-word.k.md');
const STYLES = read('media/tutorial/styles/tutorial.yaml');

let bar: HTMLElement;
let ticks: HTMLElement;
let editor: StanzaEditor;
let toolbar: Toolbar;
let toolbarElement: HTMLElement;
let tutorial: TutorialBar;
const heard = vi.fn<(text: string) => void>();
const goTo = vi.fn<(block: number) => void>();
const undo = vi.fn<() => void>();
const act = vi.fn<TutorialParts['act']>();
const nothing = (): void => undefined;

function open(text: string): void {
  const element = document.createElement('div');
  toolbarElement = document.createElement('div');
  bar = document.createElement('div');
  ticks = document.createElement('div');
  document.body.replaceChildren(toolbarElement, bar, element, ticks);
  editor = createStanzaEditor({
    element,
    stylesheet: parseStylesheet(STYLES).stylesheet,
    document: parseDocument(text).document,
    onChange: () => {
      tutorial.refresh();
    },
  });
  toolbar = buildToolbar(toolbarElement, {
    editor: () => editor,
    answered: nothing,
    replaceImage: nothing,
    viewAction: () => undefined,
    addColumn: () => false,
    editLink: nothing,
    insertImage: nothing,
    insertDiagram: nothing,
    altText: nothing,
    editDiagram: nothing,
    exportDocx: nothing,
    editStyles: nothing,
    editData: nothing,
  });
  tutorial = createTutorialBar({
    bar,
    page: element,
    ticks,
    heard,
    editor: () => editor,
    zoom: () => 1,
    goTo,
    undo,
    act,
  });
  tutorial.start();
}

/** Another text in the document, as what the reader types or an undo makes of it. */
function type(from: string, to: string, text = LEARN): void {
  expect(text).toContain(from);
  editor.setDocument(parseDocument(text.replace(from, to)).document);
  tutorial.refresh();
}

const blockWith = (words: string): number =>
  editor
    .getDocument()
    .document?.blocks.findIndex(
      (block) =>
        'content' in block &&
        Array.isArray(block.content) &&
        block.content.map(inlineText).join('').startsWith(words),
    ) ?? -1;

const shown = (): string => bar.querySelector('span')?.textContent ?? '';
const buttons = (): string[] => [...bar.querySelectorAll('button')].map((b) => b.textContent);
const press = (label: string): void => {
  const found = [...bar.querySelectorAll('button')].find((b) => b.textContent === label);
  if (found === undefined) throw new Error(`No button ${label}.`);
  found.click();
};
const ticked = (): number => ticks.querySelectorAll('.tutorial-tick').length;

beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) => {
    frame(0);
    return 1;
  });
  for (const mock of [heard, goTo, undo, act]) mock.mockClear();
  open(LEARN);
});
afterEach(() => {
  editor.destroy();
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

/** The first step done, the others not. */
const expectOnly = (step: number): void => {
  expect(shown()).toBe('Tutorial: 1 of 6 steps done');
  expect(ticked()).toBe(1);
  expect(heard).toHaveBeenLastCalledWith(`Step ${String(step)} done. 1 of 6 steps done.`);
  const next = step === 1 ? 'Next: Add a row to a table' : 'Next: Correct a word';
  expect(buttons()).toEqual([next, 'Start again…']);
};
const expectNone = (): void => {
  expect(shown()).toBe('Tutorial: 0 of 6 steps done');
  expect(ticked()).toBe(0);
};

describe('the steps of the tutorial', () => {
  it('starts with none done, and says nothing', () => {
    expectNone();
    expect(heard).not.toHaveBeenCalled();
  });

  it('1: a word is corrected, and undo takes the tick away', () => {
    type('We wirte this', 'We write this');
    expectOnly(1);
    type('', '');
    expectNone();
  });

  it('2: + Row below and a text in the new row', () => {
    const table =
      editor.getDocument().document?.blocks.findIndex((block) => block.type === 'table') ?? -1;
    editor.setPosition({ block: editor.editorBlock(table), offset: 0 });
    toolbar.refresh();
    const add = [...toolbarElement.querySelectorAll('button')].find(
      (button) => button.textContent === '+ Row below',
    );
    add?.click();
    const after = editor.getDocument().document?.blocks[table];
    expect(after?.type === 'table' && after.rows.length).toBe(3);
    // An empty row is not a task yet.
    expectNone();
    type('| Bob |\n', '| Bob |\n| Order the coffee |  |\n');
    expectOnly(2);
  });

  it('3: the table is referred to', () => {
    editor.setPosition({ block: editor.editorBlock(blockWith('Who does what is in')), offset: 19 });
    expect(editor.run({ type: 'insert-number-reference', target: 'bnwwhztd8z' } as never).ok).toBe(
      true,
    );
    expectOnly(3);
  });

  it('4: a line is made a heading with the first list of the top bar', () => {
    editor.setPosition({ block: editor.editorBlock(blockWith('Before the day')), offset: 0 });
    toolbar.refresh();
    const list = toolbarElement.querySelector('select');
    if (list === null) throw new Error('No list.');
    expect(list.selectedOptions[0]?.textContent).toBe('Yours to change');
    const heading = [...list.options].find((option) => option.textContent === 'Heading 2');
    if (heading === undefined) throw new Error('No Heading 2.');
    list.value = heading.value;
    list.dispatchEvent(new Event('change'));
    expectOnly(4);
  });

  it('5: heading 1 has another color than it came with', () => {
    const change = (from: string, to: string): void => {
      expect(STYLES).toContain(from);
      editor.setStylesheet(parseStylesheet(STYLES.replace(from, to)).stylesheet);
      tutorial.refresh();
    };
    change('color: ink-blue\n    numbered', 'color: orange\n    numbered');
    expectOnly(5);
    change('', '');
    expectNone();
    change("ink-blue: '#1E2B50'", "ink-blue: '#004400'");
    expectOnly(5);
  });

  it('6: the Word file was opened, which the host tells', () => {
    tutorial.wordFile(false);
    tutorial.wordFile(true);
    expectOnly(6);
  });

  it('does not read out what was done before the document was opened', () => {
    tutorial.wordFile(true);
    expect(shown()).toBe('Tutorial: 1 of 6 steps done');
    expect(heard).not.toHaveBeenCalled();
  });
});

describe('the bar', () => {
  it('goes to the next step, and asks the host to start again', () => {
    press('Next: Correct a word');
    expect(goTo).toHaveBeenCalledWith(blockWith('Correct a word'));
    press('Start again…');
    expect(act).toHaveBeenCalledWith('start-again');
  });

  it('offers what comes after the last step', () => {
    open(
      LEARN.replace('We wirte', 'We write')
        .replace('| Bob |\n', '| Bob |\n| Order the coffee | Cleo |\n')
        .replace('what is in\n', 'what is in ![Table](keimeno:number:bnwwhztd8z)\n')
        .replace('<!-- keimeno: .practice -->\nBefore', '## Before'),
    );
    editor.setStylesheet(parseStylesheet(STYLES.replace('#1E2B50', '#004400')).stylesheet);
    tutorial.wordFile(true);
    expect(shown()).toBe('Tutorial: all 6 steps done');
    expect(ticked()).toBe(6);
    press('Start a document of your own');
    press('Tell us what was unclear');
    expect(act.mock.calls).toEqual([['new-project'], ['feedback']]);
    expect(buttons()).toContain('Start again…');
  });

  it('says that a step is missing, with a way back', () => {
    type('<!-- keimeno: #ed9s0jhstc -->\n# Refer to the table\n', '');
    expect(shown()).toBe('Tutorial: a step is missing from the document.');
    expect(buttons()).toEqual(['Undo', 'Start again…']);
    press('Undo');
    expect(undo).toHaveBeenCalled();
  });

  it('is there for the tutorial only', () => {
    open('---\nkeimeno-format: 1\n---\n\n# Correct a word\n');
    expect(bar.hidden).toBe(true);
    expect(ticks.hidden).toBe(true);
    open(LEARN);
    expect(bar.hidden).toBe(false);
  });
});

describe('the part about comments from Word', () => {
  const thread: ReviewThreadView = {
    key: 'k',
    review: 'reviews/r.k.md',
    title: 'Which entrance?',
    status: 'open',
    comments: [],
    notes: [],
  };

  it('follows the review', () => {
    open(COMMENTS);
    tutorial.review({ threads: [] });
    tutorial.review({ round: { kind: 'not-pushed' } });
    expect(shown()).toBe('Tutorial: 0 of 4 steps done');
    tutorial.review({ round: { kind: 'current' } });
    expect(heard).toHaveBeenLastCalledWith('Step 1 done. 1 of 4 steps done.');
    // Saved by a reviewer, without a comment.
    tutorial.review({ round: { kind: 'unpulled', comments: 0, savedAt: '' } });
    expect(shown()).toBe('Tutorial: 1 of 4 steps done');
    tutorial.review({ round: { kind: 'unpulled', comments: 1, savedAt: '' } });
    expect(shown()).toBe('Tutorial: 2 of 4 steps done');
    tutorial.review({ threads: [thread] });
    expect(shown()).toBe('Tutorial: 3 of 4 steps done');
    tutorial.review({ threads: [{ ...thread, status: 'resolved' }] });
    expect(shown()).toBe('Tutorial: all 4 steps done');
  });
});

describe('the text of the tutorial', () => {
  it('has the steps under the titles that the bar names', () => {
    for (const text of [LEARN, COMMENTS]) {
      const { document: content } = parseDocument(text);
      open(text);
      const headings = content.blocks.flatMap((block) =>
        block.type === 'heading' ? [block.content.map(inlineText).join('')] : [],
      );
      expect(tutorialPart(content)).toBe(text === LEARN ? 0 : 1);
      expect(buttons()[0]).toBe(`Next: ${headings[0] ?? ''}`);
    }
  });

  it('names only buttons, tabs, lists, commands and keys that are there', () => {
    // The labels in the source of the editors, without the tutorial's own, and the names of styles.
    const source = ['src/webview/document', 'src/webview/styles', 'src/webview/shared']
      .flatMap((folder) => readdirSync(join(extension, folder)).map((name) => `${folder}/${name}`))
      .filter((path) => path.endsWith('.ts') && !/\.test\.ts$|\/tutorial/.test(path))
      .map(read)
      .join('\n');
    const { contributes } = JSON.parse(read('package.json')) as {
      contributes: { commands: { title: string }[] };
    };
    const titles = contributes.commands.map(({ title }) => title);
    const names = [...`${LEARN}${COMMENTS}`.matchAll(/\*\*(.+?)\*\*/g)].map(
      (match) => match[1] ?? '',
    );
    expect(names.length).toBeGreaterThan(10);
    const isThere = (name: string): boolean =>
      name === '@' ||
      /^Ctrl(\+(Shift|[A-Z]))*$/.test(name) ||
      titles.includes(name) ||
      titles.includes(`Stanza: ${name}`) ||
      STYLES.includes(`label: '${name}'`) ||
      /^Heading [1-6]$/.test(name) ||
      // The style editor names a property by its key in the stylesheet.
      name === titleOf('color') ||
      [`'${name}'`, `'← ${name}'`].some((literal) => source.includes(literal));
    expect(names.filter((name) => !isThere(name))).toEqual([]);
  });
});

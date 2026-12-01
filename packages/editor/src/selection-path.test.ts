// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseDocument } from '@stanza/format';
import { createStanzaEditor, type StanzaEditor } from './editor.js';
import { CHOSEN_CLASS, CHOSEN_WITHIN_CLASS, TAG_ATTRIBUTE } from './selection-path.js';
import { COMMANDS_STYLESHEET } from './styles.testing.js';

const SOURCE = [
  '---',
  'stanza-format: 2',
  'title: Harbour Pump Station Refit',
  '---',
  '',
  '# Design',
  '',
  '## Measurements',
  '',
  'The floor sits *higher* than before.',
  '',
  '- First',
  '- Second point',
  '',
  '<!-- stanza: #b2c3d4e5f6 -->',
  '| Pump | After |',
  '| --- | --- |',
  '| North | 520 |',
  '',
  '# Results',
  '',
  '<!-- stanza: #k7m2q9x4zb -->',
  '![A pump](p.png)',
  '',
  '<!-- stanza: .caption -->',
  'The pump house.',
  '',
].join('\n');

let element: HTMLElement;
let editor: StanzaEditor;

beforeEach(() => {
  element = document.createElement('div');
  document.body.append(element);
  editor = createStanzaEditor({
    element,
    stylesheet: COMMANDS_STYLESHEET.stylesheet,
    document: parseDocument(SOURCE).document,
  });
});
afterEach(() => {
  editor.destroy();
  element.remove();
});

const labels = (): string[] => editor.getSelectionPath().map((level) => level.label);
const chosen = (): string | undefined =>
  editor.getSelectionPath().find((level) => level.chosen)?.label;

describe('the selection path', () => {
  it('names the document, the sections, the block and the mark at the cursor', () => {
    editor.setPosition({ block: 2, offset: 17 });
    expect(labels()).toEqual([
      'Harbour Pump Station Refit',
      '§ Design',
      '§ Measurements',
      '¶ body',
      'emphasis',
    ]);
    expect(chosen()).toBe('¶ body');
  });

  it('leaves out the section of a heading when the cursor is on that heading', () => {
    editor.setPosition({ block: 1, offset: 2 });
    expect(labels()).toEqual(['Harbour Pump Station Refit', '§ Design', '¶ heading-2']);
  });

  it('closes a section at the next heading of the same level or above', () => {
    editor.setPosition({ block: 7, offset: 3 });
    expect(labels()).toEqual(['Harbour Pump Station Refit', '§ Results', 'Figure 1', '¶ caption']);
  });

  it('has a level for the list and the item', () => {
    editor.setPosition({ block: 3, offset: 7 });
    expect(labels().slice(3)).toEqual(['List', 'Item 2', '¶ list-bulleted']);
  });

  it('has a level for the table, the row and the cell, and the cell style', () => {
    // The text of the table is "Pump\nAfter\nNorth\n520", so offset 18 is in "520".
    editor.setPosition({ block: 4, offset: 18 });
    expect(labels().slice(3)).toEqual(['Table', 'Row 2', 'Cell 2', '¶ body']);
  });

  it('calls the document "Document" when it has no title', () => {
    editor.setMetadata({ fields: {} });
    editor.setPosition({ block: 0, offset: 0 });
    expect(labels()[0]).toBe('Document');
  });
});

describe('choosing a level', () => {
  it('marks it chosen and outlines it, until the selection moves', () => {
    editor.setPosition({ block: 4, offset: 18 });
    const table = editor.getSelectionPath().find((level) => level.kind === 'table');
    if (table === undefined) throw new Error('no table level');
    editor.choosePathLevel(table);
    expect(chosen()).toBe('Table');
    expect(element.querySelector(`table.${CHOSEN_CLASS}`)).not.toBeNull();
    editor.setPosition({ block: 2, offset: 1 });
    expect(chosen()).toBe('¶ body');
  });

  it('chooses the document, which outlines nothing', () => {
    editor.setPosition({ block: 2, offset: 1 });
    const [root] = editor.getSelectionPath();
    if (root === undefined) throw new Error('no root');
    editor.choosePathLevel(root);
    expect(chosen()).toBe('Harbour Pump Station Refit');
    expect(element.querySelector(`.${CHOSEN_CLASS}`)).toBeNull();
  });
});

describe('the outline and the tag', () => {
  const level = (kind: string) => {
    const found = editor.getSelectionPath().find((each) => each.kind === kind);
    if (found === undefined) throw new Error(`no ${kind} level`);
    return found;
  };

  it('shows nothing while the cursor is only in the text', () => {
    editor.setPosition({ block: 2, offset: 1 });
    expect(element.querySelector(`.${CHOSEN_CLASS}`)).toBeNull();
    expect(element.querySelector(`[${TAG_ATTRIBUTE}]`)).toBeNull();
  });

  it('outlines a level that has the focus in the path bar, and tags it with its style', () => {
    editor.setPosition({ block: 2, offset: 1 });
    editor.previewPathLevel(level('block'));
    const block = element.querySelector(`.${CHOSEN_CLASS}`);
    expect(block?.tagName).toBe('P');
    expect(block?.getAttribute(TAG_ATTRIBUTE)).toBe('¶ body');
    editor.previewPathLevel(undefined);
    expect(element.querySelector(`.${CHOSEN_CLASS}`)).toBeNull();
  });

  it('outlines a cell, and tags the table in the margin', () => {
    editor.setPosition({ block: 4, offset: 18 });
    editor.previewPathLevel(level('cell'));
    expect(element.querySelector(`.${CHOSEN_CLASS}`)?.tagName).toBe('TD');
    const table = element.querySelector(`.${CHOSEN_WITHIN_CLASS}`);
    expect(table?.tagName).toBe('TABLE');
    expect(table?.getAttribute(TAG_ATTRIBUTE)).toBe('▦ table');
  });

  it('keeps the chosen level outlined when the focus leaves the path bar', () => {
    editor.setPosition({ block: 4, offset: 18 });
    editor.choosePathLevel(level('table'));
    editor.previewPathLevel(level('row'));
    expect(element.querySelector(`.${CHOSEN_CLASS}`)?.tagName).toBe('TR');
    editor.previewPathLevel(undefined);
    expect(element.querySelector(`.${CHOSEN_CLASS}`)?.tagName).toBe('TABLE');
    expect(chosen()).toBe('Table');
  });
});

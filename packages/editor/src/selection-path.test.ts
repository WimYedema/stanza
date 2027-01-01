// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseDocument } from '@stanza/format';
import { createStanzaEditor, type StanzaEditor } from './editor.js';
import { CHOSEN_CLASS, CHOSEN_WITHIN_CLASS, TAG_ATTRIBUTE } from './selection-path.js';
import { COMMANDS_STYLESHEET } from './styles.testing.js';

const SOURCE = [
  '---',
  'keimeno-format: 2',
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
  '<!-- keimeno: #b2c3d4e5f6 -->',
  '| Pump | After |',
  '| --- | --- |',
  '| North | 520 |',
  '',
  '# Results',
  '',
  '<!-- keimeno: #k7m2q9x4zb -->',
  '![A pump](p.png)',
  '',
  '<!-- keimeno: .caption -->',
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

  it('ends at the heading that the cursor is on, by its own name (B-476)', () => {
    editor.setPosition({ block: 1, offset: 2 });
    expect(labels()).toEqual(['Harbour Pump Station Refit', '§ Design', '§ Measurements']);
    // The heading's own level, which Create data set needs (B-379).
    expect(editor.getSelectionPath().find((level) => level.chosen)).toMatchObject({
      kind: 'block',
      level: 2,
      text: 'Measurements',
    });
  });

  it('leaves out the sections beside a heading when the cursor is on that heading', () => {
    editor.setDocument(parseDocument('# One\n\n## First\n\nText.\n\n## Second\n').document);
    editor.setPosition({ block: 3, offset: 0 });
    expect(labels().slice(1)).toEqual(['§ One', '§ Second']);
  });

  it('gives the heading of a record no number, as the document does (B-471)', () => {
    const { stylesheet } = COMMANDS_STYLESHEET;
    const styles = new Map(stylesheet.paragraphStyles);
    for (const [name, style] of styles) {
      if (/^heading-[12]$/.test(name)) {
        styles.set(name, { ...style, paragraph: { ...style.paragraph, numbered: true } });
      }
    }
    editor.setStylesheet({ ...stylesheet, paragraphStyles: styles });
    const text = { kind: 'text' } as const;
    const title = { name: 'title', label: 'Title', type: text, required: true };
    editor.setRecords({
      document: {
        rule: { type: 'need', level: 2 },
        recordType: { name: 'need', label: 'Need', fields: [title] },
      },
    });
    editor.setDocument(parseDocument('# One\n\n## First\n\nText.\n').document);
    editor.setPosition({ block: 2, offset: 0 });
    expect(labels().slice(1)).toEqual(['§ 1 One', '§ First', '¶ body']);
  });

  it('gives the sections beside a heading, under the same one above (B-417)', () => {
    editor.setDocument(
      parseDocument('# One\n\n## A\n\n### Deep\n\n## B\n\n# Two\n\n## C\n\n## D\n\n### Deep\n')
        .document,
    );
    const beside = (block: number): unknown[] => {
      editor.setPosition({ block, offset: 0 });
      const level = editor.getSelectionPath().at(-1);
      return editor
        .getSectionsBeside(level?.pos ?? -1)
        .map(({ label, current }) => (current ? `(${label})` : label));
    };
    expect(beside(0)).toEqual(['(One)', 'Two']);
    expect(beside(1)).toEqual(['(A)', 'B']);
    expect(beside(3)).toEqual(['A', '(B)']);
    expect(beside(6)).toEqual(['C', '(D)']);
    expect(beside(2)).toEqual(['(Deep)']);
    const [, other] = editor.getSectionsBeside(0);
    editor.selectAt(other?.pos ?? 0);
    expect(editor.getPosition().block).toBe(4);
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

describe('what the inspector reads', () => {
  it('gives each level its ID, style and family, and a figure its picture', () => {
    editor.setPosition({ block: 4, offset: 18 });
    const table = editor.getSelectionPath().find((level) => level.kind === 'table');
    expect(table).toMatchObject({
      id: 'b2c3d4e5f6',
      style: 'table',
      family: 'table',
      captioned: false,
    });
    editor.setPosition({ block: 7, offset: 3 });
    const figure = editor.getSelectionPath().find((level) => level.kind === 'figure');
    expect(figure).toMatchObject({ id: 'k7m2q9x4zb', family: 'paragraph', captioned: true });
    expect(figure?.figure).toMatchObject({ src: 'p.png', alt: 'A pump', size: 'full' });
    const caption = editor.getSelectionPath().at(-1);
    expect(caption).toMatchObject({ kind: 'block', style: 'caption', text: 'The pump house.' });
  });

  it('finds the links and computed references to an ID, one place for each', () => {
    const parsed = parseDocument(
      [
        '---',
        'keimeno-format: 2',
        '---',
        '',
        '<!-- keimeno: #a1b2c3d4e5 -->',
        '# Aim',
        '',
        'See [the **aim**](#a1b2c3d4e5) and [it](#a1b2c3d4e5).',
        '',
        'Nothing here.',
        '',
      ].join('\n'),
    ).document;
    const other = createStanzaEditor({
      element: document.createElement('div'),
      stylesheet: COMMANDS_STYLESHEET.stylesheet,
      document: parsed,
    });
    try {
      const places = other.referencesTo('a1b2c3d4e5');
      expect(places.map((place) => place.block)).toEqual([1, 1]);
      expect(places[0]?.text).toBe('See the aim and it.');
      other.selectAt(places[1]?.pos ?? 0);
      expect(other.getPosition().block).toBe(1);
    } finally {
      other.destroy();
    }
  });

  it('gives the checks about a node, and those of the blocks it holds', () => {
    editor.setDiagnostics([
      { severity: 'warning', code: 'x', message: 'About the table.', path: 'blocks[4]' },
      { severity: 'error', code: 'y', message: 'About the list.', path: 'blocks[3]' },
    ]);
    editor.setPosition({ block: 4, offset: 18 });
    const at = editor.getSelectionPath().find((level) => level.kind === 'table')?.pos;
    expect(editor.getDiagnosticsAt(at ?? -1).map((d) => d.code)).toEqual(['x']);
  });

  it('selects a figure as a whole', () => {
    editor.setPosition({ block: 7, offset: 3 });
    const figure = editor.getSelectionPath().find((level) => level.kind === 'figure');
    editor.selectAt(figure?.pos ?? 0);
    expect(editor.getContext().figure?.alt).toBe('A pump');
  });
});

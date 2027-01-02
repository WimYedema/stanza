// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStanzaEditor, type PathLevel, type StanzaEditor } from '@stanza/editor';
import type { NodeId, RecordType } from '@stanza/core';
import { offerSectionData, parseDocument, parseStylesheet } from '@stanza/format';
import { describeAppearance } from './appearance.js';
import type { RecordFormView } from '../../shared/protocol.js';
import { createObjectTab, describeLink, referenceTo, type ObjectTab } from './object-tab.js';

const SHEET_TEXT = readFileSync(
  join(
    dirname(fileURLToPath(import.meta.url)),
    '../../../../../fixtures/example-project/styles/default.yaml',
  ),
  'utf8',
).replaceAll('\r\n', '\n');
const stylesheet = parseStylesheet(SHEET_TEXT).stylesheet;

const TEXT = `---
keimeno-format: 2
title: "Harbour"
---

<!-- keimeno: #k7m2q9x4zb -->
# Design

Some text, as [the design](#k7m2q9x4zb) says.

| A | B |
| - | - |
| 1 | 2 |

<!-- keimeno: #p4c8w2m7ra -->
![A pump](p.png)

<!-- keimeno: .caption -->
The pump house.

<!-- keimeno: #b3n9x2k7qd alt="From A to B" -->
\`\`\`mermaid
flowchart LR
  A --> B
\`\`\`
`;

let root: HTMLElement;
let editor: StanzaEditor;
let tab: ObjectTab;
let visible = true;
let types: readonly RecordType[] = [];
const properties = document.createElement('section');
const host = {
  answered: vi.fn(),
  declareVariant: vi.fn(),
  addContentsStyles: vi.fn(),
  editStyle: vi.fn(),
  replaceImage: vi.fn(),
  editDiagram: vi.fn(),
  followLink: vi.fn(),
  openData: vi.fn(),
  addField: vi.fn(),
  addColumn: vi.fn(),
  createDataSet: vi.fn(),
  copy: vi.fn(),
  tablePlan: vi.fn(),
  makeTableData: vi.fn(),
  useTableType: vi.fn(),
};

beforeEach(() => {
  root = document.createElement('div');
  const element = document.createElement('div');
  document.body.append(root, element);
  editor = createStanzaEditor({ element, stylesheet, document: parseDocument(TEXT).document });
  visible = true;
  types = [];
  for (const fn of Object.values(host)) fn.mockClear();
  tab = createObjectTab(root, {
    ...host,
    editor: () => editor,
    stylesheet: () => editor.getStylesheet(),
    visible: () => visible,
    documentPanel: () => properties,
    dataSets: () => [],
    recordTypes: () => types,
  });
});
afterEach(() => {
  editor.destroy();
  document.body.replaceChildren();
});

const at = (block: number, offset = 0): void => {
  editor.setPosition({ block, offset });
  tab.refresh();
};
const headings = (): string[] => [...root.querySelectorAll('h2')].map((h) => h.textContent);
/** The headings of the First band, and those under More (ADR 0167). */
const first = (): string[] =>
  [...root.querySelectorAll('h2')]
    .filter((h) => h.closest('.inspector-more-body') === null)
    .map((h) => h.textContent);
const more = (): string[] =>
  [...root.querySelectorAll('.inspector-more-body h2')].map((h) => h.textContent);
const button = (text: string): HTMLButtonElement => {
  const found = [...root.querySelectorAll('button')].find((b) => b.textContent === text);
  if (found === undefined) throw new Error(`No button "${text}".`);
  return found;
};
const level = (kind: string): PathLevel => {
  const found = editor.getSelectionPath().find((each) => each.kind === kind);
  if (found === undefined) throw new Error(`No ${kind} level.`);
  return found;
};

describe('the Properties tab (ADR 0105)', () => {
  it('shows a paragraph: its style and character styles first, the rest under More (ADR 0167)', () => {
    at(1, 2);
    expect(root.querySelector('.inspector-heading')?.textContent).toBe('¶ body');
    expect(first()).toEqual(['Style', 'Marks']);
    expect(more()).toEqual(['Marks in body', 'Appearance']);
    const toggle = root.querySelector<HTMLButtonElement>('.inspector-more');
    expect(toggle?.textContent).toBe('More (2)');
    expect(toggle?.getAttribute('aria-label')).toBe('More: 2 sections');
    expect(toggle?.getAttribute('aria-expanded')).toBe('false');
    expect(root.querySelector('select')?.getAttribute('aria-label')).toBe('Style');
    // No problem, no section: the Problems tab has the count.
    expect(root.textContent).not.toContain('Nothing to report here.');
    expect(headings().some((heading) => heading.startsWith('Problems'))).toBe(false);
    // Edit style is next to the style.
    const edit = button('Edit style');
    expect(edit.closest('.inspector-style-line')).not.toBeNull();
    edit.click();
    expect(host.editStyle).toHaveBeenCalledWith('paragraph-style', 'body');
  });

  it('shows the problems of the node first, as Problems here (ADR 0167)', () => {
    editor.setDiagnostics([
      {
        severity: 'warning',
        code: 'heading-text',
        message: 'The heading says little.',
        nodeId: 'k7m2q9x4zb' as never,
      },
    ]);
    at(0, 1);
    expect(first()[0]).toBe('Problems here (1)');
    expect(root.textContent).toContain('heading-text: The heading says little.');
  });

  it('opens More, and keeps it open for the session', () => {
    at(1, 2);
    root.querySelector<HTMLButtonElement>('.inspector-more')?.click();
    expect(root.querySelector('.inspector-more-body')?.hasAttribute('hidden')).toBe(false);
    at(0, 1);
    expect(root.querySelector('.inspector-more')?.getAttribute('aria-expanded')).toBe('true');
  });

  it('folds a section of the First band from its heading, kept for this person', () => {
    let folded: readonly string[] = [];
    tab = createObjectTab(root, {
      ...host,
      editor: () => editor,
      stylesheet: () => editor.getStylesheet(),
      visible: () => visible,
      documentPanel: () => properties,
      dataSets: () => [],
      recordTypes: () => types,
      folded: () => folded,
      fold: (next) => {
        folded = next;
      },
    });
    at(1, 2);
    const style = button('Style');
    expect(style.getAttribute('aria-expanded')).toBe('true');
    style.click();
    expect(folded).toEqual(['style']);
    expect(style.getAttribute('aria-expanded')).toBe('false');
    expect(
      style.closest('section')?.querySelector<HTMLElement>('.inspector-section-body')?.hidden,
    ).toBe(true);
    at(0, 1);
    expect(button('Style').getAttribute('aria-expanded')).toBe('false');
    // A control in it that is asked for, as by Alt text… in the top bar, opens it.
    expect(tab.focus('[aria-label="Style"]')).toBe(true);
    expect(folded).toEqual([]);
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Style');
  });

  it('opens More for a refused mark, and focuses a control under it', () => {
    at(1, 2);
    tab.openMore();
    expect(root.querySelector('.inspector-more')?.getAttribute('aria-expanded')).toBe('true');
  });

  it('puts the focus on the first control of the First band, as Show Properties does', () => {
    at(1, 2);
    expect(tab.focusFirst()).toBe(true);
    // The block list of the Style section, the first control in the first section.
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Style');
    expect(document.activeElement?.closest('.inspector-more-body')).toBeNull();
  });

  it('focuses a control under More, opening it', () => {
    at(0, 1);
    expect(root.querySelector('.inspector-more')?.getAttribute('aria-expanded')).toBe('false');
    expect(tab.focus('.inspector-marks .left-off button')).toBe(true);
    expect(root.querySelector('.inspector-more')?.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement?.textContent).toBe('Edit style…');
    expect(tab.focus('.nothing-here')).toBe(false);
  });

  it('applies a style chosen in its list to the block', () => {
    at(1, 2);
    const select = root.querySelector('select') as HTMLSelectElement;
    select.value = 'heading:2';
    select.dispatchEvent(new Event('change'));
    expect(editor.getContext().level).toBe(2);
    expect(host.answered).toHaveBeenCalled();
  });

  it('says that a mark is left off on purpose, and offers Edit style for it (ADR 0107)', () => {
    // heading-1 switches strong off, so it is not offered there.
    at(0, 1);
    expect(headings()).toContain('Marks in heading-1');
    const off = root.querySelector('.inspector-marks .left-off');
    expect(off?.textContent).toContain('Strong: left off on purpose');
    (off?.querySelector('button') as HTMLButtonElement).click();
    expect(host.editStyle).toHaveBeenCalledWith('paragraph-style', 'heading-1', 'strong');
    expect(host.declareVariant).not.toHaveBeenCalled();
  });

  it('offers to declare a mark that no style of the chain mentions', () => {
    // Without its strong in body and its false in heading-1, no style of the chain mentions it.
    const undeclared = parseStylesheet(
      SHEET_TEXT.replace('      strong: { bold: true }\n', '').replace('      strong: false\n', ''),
    ).stylesheet;
    editor.setStylesheet(undeclared);
    at(0, 1);
    const missing = root.querySelector('.inspector-marks .not-offered');
    expect(missing?.textContent).toContain('Strong: not offered');
    (missing?.querySelector('button') as HTMLButtonElement).click();
    expect(host.declareVariant).toHaveBeenCalledWith('heading-1', 'strong');
  });

  it('names bold at the start of a block as the lead-in, in a style that has them (ADR 0189)', () => {
    editor.setStylesheet(
      parseStylesheet(
        SHEET_TEXT.replace(
          '      strong: false\n',
          '      strong: false\n      lead-in: { bold: true }\n',
        ),
      ).stylesheet,
    );
    at(0, 0);
    const marks = [...root.querySelectorAll('.inspector-marks li')].map((li) => li.textContent);
    expect(marks).toContain('Lead-inoffered');
    at(0, 3);
    expect(root.querySelector('.inspector-marks .left-off')?.textContent).toContain(
      'Strong: only at the start, as the lead-in',
    );
  });

  it('shows the reference of a heading on one line, and what refers to it under More', () => {
    at(0, 1);
    expect(first()).toContain('Reference');
    expect(more()).toContain('Bookmark');
    expect(root.querySelector('.inspector-more-body')?.textContent).toContain('k7m2q9x4zb');
    button('Referred to by 1').click();
    expect(root.querySelector('.inspector-more')?.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement?.closest('.inspector-links')).not.toBeNull();
    button('Copy reference').click();
    expect(host.copy).toHaveBeenCalledWith(
      '[Design](#k7m2q9x4zb)',
      '<a href="#k7m2q9x4zb">Design</a>',
    );
    (root.querySelector('.inspector-links button') as HTMLButtonElement).click();
    expect(editor.getPosition().block).toBe(1);
  });

  it('shows the link at the cursor, where it goes with the number of its heading (item 325)', () => {
    at(1, 16);
    expect(headings()).toContain('Link');
    expect(root.textContent).toContain('The heading 1 Design');
    const field = root.querySelector<HTMLInputElement>('.inspector-field input');
    expect(field?.value).toBe('#k7m2q9x4zb');
    button('Follow').click();
    expect(host.followLink).toHaveBeenCalledWith('#k7m2q9x4zb');
  });

  it('changes where the link goes, and says why an address is refused (item 325)', () => {
    at(1, 16);
    const field = root.querySelector<HTMLInputElement>('.inspector-field input');
    if (field === null) throw new Error('No field.');
    field.value = 'ftp://x';
    field.dispatchEvent(new Event('change'));
    expect(root.querySelector('.inspector-hint')?.textContent).not.toBe('');
    expect(editor.getLinkHref()).toBe('#k7m2q9x4zb');
    field.value = 'https://example.com';
    field.dispatchEvent(new Event('change'));
    expect(editor.getLinkHref()).toBe('https://example.com');
    tab.refresh();
    expect(root.textContent).toContain('A web page');
    // A web page is opened from the text, not followed in the editor.
    expect([...root.querySelectorAll('button')].map((b) => b.textContent)).not.toContain('Follow');
  });

  it('removes the link and keeps its text (item 325)', () => {
    at(1, 16);
    button('Remove link').click();
    expect(editor.getLinkHref()).toBeUndefined();
    tab.refresh();
    expect(headings()).not.toContain('Link');
    expect(editor.getDocument().document?.blocks[1]).toMatchObject({ type: 'paragraph' });
    expect(root.ownerDocument.body.textContent).toContain('the design');
  });

  it('has no Link section outside a link (item 325)', () => {
    at(1, 2);
    expect(headings()).not.toContain('Link');
  });

  it('shows a table chosen in the path bar, with its table style and look', () => {
    at(2, 0);
    editor.choosePathLevel(level('table'));
    tab.refresh();
    expect(root.querySelector('.inspector-heading')?.textContent).toBe('Table');
    expect(headings()).toContain('Style');
    expect(root.querySelector('select')?.getAttribute('aria-label')).toBe('Table style');
    button('Edit style').click();
    expect(host.editStyle).toHaveBeenCalledWith('table-style', 'table');
    // Without record types there is no form to turn the table into.
    expect(headings()).not.toContain('Form');
  });

  it('shows a selected break with what its style draws, and Edit style (item 316)', () => {
    editor.destroy();
    const element = document.createElement('div');
    document.body.append(element);
    const text = '---\nkeimeno-format: 1\ntitle: "Parts"\n---\n\nOne.\n\n***\n\nTwo.\n';
    editor = createStanzaEditor({ element, stylesheet, document: parseDocument(text).document });
    at(1);
    expect(headings()).toContain('Appearance');
    expect(root.textContent).toContain("The thin line is the editor's");
    button('Edit style').click();
    expect(host.editStyle).toHaveBeenCalledWith('break-style', 'break');
  });

  it('turns a table into a form, and then shows its record type and key (ADR 0113)', () => {
    types = [
      {
        name: 'pair',
        label: 'Pair',
        fields: [
          { name: 'a', label: 'A', type: { kind: 'text' }, required: true },
          { name: 'one', label: '1', type: { kind: 'text' }, required: false },
        ],
      },
    ];
    at(2, 0);
    editor.choosePathLevel(level('table'));
    tab.refresh();
    expect(headings()).toContain('Form');
    expect(root.querySelector('select[aria-label="Type"]')?.textContent).toBe('Pair');
    button('Turn into a form').click();
    expect(host.answered).toHaveBeenCalledWith(
      { type: 'turn-into-form', recordType: types[0] },
      { ok: true },
    );
    editor.choosePathLevel(level('table'));
    tab.refresh();
    expect(root.querySelector('.inspector-heading')?.textContent).toBe('Form');
    const rows = [...root.querySelectorAll('.inspector-row')].map((row) => row.textContent);
    expect(rows).toContain('Form ofPair');
    // The type has no key field, so the ID is the bookmark of the block.
    expect(rows).toContain(`ID${level('table').id ?? 'none: the form needs a bookmark'}`);
    button('Edit properties…').click();
    expect(host.openData).toHaveBeenCalledWith({ recordType: 'pair' });
  });

  it('chooses the record type the labels fit, and says why another does not (T-10)', () => {
    types = [
      {
        name: 'other',
        label: 'Other',
        fields: [{ name: 'x', label: 'X', type: { kind: 'text' }, required: true }],
      },
      {
        name: 'pair',
        label: 'Pair',
        fields: [
          { name: 'a', label: 'A', type: { kind: 'text' }, required: true },
          { name: 'one', label: '1', type: { kind: 'text' }, required: false },
        ],
      },
    ];
    at(2, 0);
    const select = root.querySelector<HTMLSelectElement>('select[aria-label="Type"]');
    if (select === null) throw new Error('No list of record types.');
    expect(select.value).toBe('pair');
    expect(button('Turn into a form').disabled).toBe(false);
    select.value = 'other';
    select.dispatchEvent(new Event('change'));
    expect(button('Turn into a form').disabled).toBe(true);
    expect(root.textContent).toContain('"A", "1" are not properties of Other.');
    select.value = 'pair';
    select.dispatchEvent(new Event('change'));
    button('Turn into a form').click();
    expect(host.answered).toHaveBeenLastCalledWith(
      { type: 'turn-into-form', recordType: types[1] },
      { ok: true },
    );
  });

  it('offers Turn into a form with the cursor in a cell, not only on the table (B-380)', () => {
    types = [
      {
        name: 'pair',
        label: 'Pair',
        fields: [
          { name: 'a', label: 'A', type: { kind: 'text' }, required: true },
          { name: 'one', label: '1', type: { kind: 'text' }, required: false },
        ],
      },
    ];
    at(2, 0);
    expect(level('table').chosen).toBe(false);
    expect(headings()).toContain('Form');
    expect(button('Turn into a form')).toBeDefined();
  });

  it('shows the record of the row at the cursor in a cell of a typed table (B-380)', () => {
    types = [
      {
        name: 'pair',
        label: 'Pair',
        fields: [
          { name: 'a', label: 'A', type: { kind: 'text' }, required: true },
          { name: 'b', label: 'B', type: { kind: 'text' }, required: false },
        ],
      },
    ];
    editor.setDocument(
      parseDocument(
        TEXT.replace('| A | B |', '<!-- keimeno: #t4b8n2q6wk type="pair" -->\n| A | B |'),
      ).document,
    );
    // The text of the table is "A\nB\n1\n2", so offset 4 is in the cell "1".
    at(2, 4);
    expect(level('table').chosen).toBe(false);
    expect(headings()).toContain('Row');
    expect(root.textContent).toContain('Row 1');
  });

  it('has a way up to each level between the document and the chosen one (B-380)', () => {
    at(2, 0);
    const ups = [...root.querySelectorAll<HTMLButtonElement>('.inspector-level-link')];
    expect(ups.map((up) => up.textContent)).toEqual(['§ 1 Design', 'Table', 'Row 1', 'Cell 1']);
    // One line: ↑ Harbour › § 1 Design › Table › Row 1 › Cell 1 (ADR 0167).
    expect(root.querySelector('.inspector-way-up')?.textContent).toBe(
      '↑Harbour › § 1 Design › Table › Row 1 › Cell 1',
    );
    expect(ups[1]?.title).toBe('Show the properties of Table');
    ups[1]?.click();
    expect(root.querySelector('.inspector-heading')?.textContent).toBe('Table');
    expect(level('table').chosen).toBe(true);
  });

  it('edits the alt text, decorative and size of a figure, and replaces its image', () => {
    at(4, 1);
    editor.choosePathLevel(level('figure'));
    tab.refresh();
    expect(headings()).toContain('Picture');
    const alt = root.querySelector('input[type="text"]') as HTMLInputElement;
    expect(alt.value).toBe('A pump');
    alt.value = 'The pump house from the quay';
    alt.dispatchEvent(new Event('change'));
    expect(editor.getContext().figure?.alt).toBe('The pump house from the quay');
    const size = [...root.querySelectorAll('select')].at(-1) as HTMLSelectElement;
    size.value = 'half';
    size.dispatchEvent(new Event('change'));
    expect(editor.getContext().figure?.size).toBe('half');
    button('Replace image…').click();
    expect(host.replaceImage).toHaveBeenCalled();
  });

  it('edits the source of a diagram, which has no image to replace (item 268)', () => {
    at(6, 0);
    editor.choosePathLevel(level('figure'));
    tab.refresh();
    expect(root.textContent).toContain('A diagram, drawn from its Mermaid source');
    expect([...root.querySelectorAll('button')].map((b) => b.textContent)).not.toContain(
      'Replace image…',
    );
    button('Edit source').click();
    expect(host.editDiagram).toHaveBeenCalled();
    expect(editor.getContext().figure?.mermaid).toBe('flowchart LR\n  A --> B');
  });

  it('says why an empty alt text is refused, and keeps the figure as it was', () => {
    at(4, 1);
    editor.choosePathLevel(level('figure'));
    tab.refresh();
    const alt = root.querySelector('input[type="text"]') as HTMLInputElement;
    alt.value = '';
    alt.dispatchEvent(new Event('change'));
    expect(root.querySelector('.inspector-hint')?.textContent).not.toBe('');
    expect(editor.getContext().figure?.alt).toBe('A pump');
  });

  it('adds a caption to a table without one, where the stylesheet puts it (item 272)', () => {
    at(2, 0);
    editor.choosePathLevel(level('table'));
    tab.refresh();
    expect(headings()).toContain('Caption');
    expect(root.textContent).toContain('The table has no caption, so it has no number');
    button('Add caption').click();
    expect(host.answered).toHaveBeenCalledWith({ type: 'insert-caption' }, { ok: true });
    expect(editor.getContext().textStyle).toBe('caption');
  });

  it('goes to the caption of a figure that has one', () => {
    at(4, 1);
    editor.choosePathLevel(level('figure'));
    tab.refresh();
    expect(level('figure').captioned).toBe(true);
    button('Go to caption').click();
    expect(host.answered).toHaveBeenCalledWith({ type: 'insert-caption' }, { ok: true });
    expect(editor.getContext().textStyle).toBe('caption');
    expect(editor.getContext().figure).toBeUndefined();
  });

  it('applies and removes a character style from the list of marks (item 272)', () => {
    at(1, 2);
    const toggle = root.querySelector<HTMLButtonElement>(
      'button[aria-label="Character style marker"]',
    );
    expect(toggle?.getAttribute('aria-pressed')).toBe('false');
    expect(toggle?.title).toBe('Apply marker to the selection');
    toggle?.click();
    expect(host.answered).toHaveBeenCalledWith(
      { type: 'toggle-character-style', style: 'marker' },
      { ok: true },
    );
    expect(editor.getContext().characterStyles).toContain('marker');
  });

  it('says first where drawn content comes from (ADR 0115)', () => {
    editor.setDocument(
      parseDocument(TEXT.replace('# Design\n', '# Design\n\n```keimeno-toc\ndepth: 1\n```\n'))
        .document,
    );
    // The table of contents is the second block, right after the heading.
    at(1);
    expect(editor.getSelectionPath().at(-1)?.source).toBeDefined();
    expect(headings().slice(0, 2)).toEqual(['Contents', 'Source']);
    expect(root.querySelector('.drawn-value')?.textContent).toMatch(
      /^A table of contents, drawn from the headings down to level 1\./,
    );
  });

  describe('the levels of a table of contents (B-525)', () => {
    const contents = (body: string): void => {
      editor.setDocument(
        parseDocument(
          TEXT.replace('# Design\n', `# Design\n\n\`\`\`keimeno-toc\n${body}\n\`\`\`\n`),
        ).document,
      );
      at(1);
    };
    const choice = (): HTMLSelectElement => {
      const found = root.querySelector('select');
      if (found === null) throw new Error('No choice of levels.');
      return found;
    };
    const choose = (depth: number): void => {
      choice().value = String(depth);
      choice().dispatchEvent(new Event('change'));
      tab.refresh();
    };
    const depthNow = (): number | undefined => editor.getSelectionPath().at(-1)?.contentsDepth;

    it('are chosen from 1 to 6, and written as the depth', () => {
      contents('depth: 2');
      expect([...choice().options].map((each) => each.text)).toEqual([
        'Heading 1',
        'Heading 1 to 2',
        'Heading 1 to 3',
        'Heading 1 to 4',
        'Heading 1 to 5',
        'Heading 1 to 6',
      ]);
      expect(choice().value).toBe('2');
      choose(3);
      const command = { type: 'set-contents-depth', depth: 3 };
      expect(host.answered).toHaveBeenCalledWith(command, { ok: true });
      expect(depthNow()).toBe(3);
      expect(choice().value).toBe('3');
    });

    it('change nothing when the stylesheet has no style for one, and offer to add it', () => {
      contents('depth: 2');
      choose(5);
      expect(depthNow()).toBe(2);
      expect(root.textContent).toContain(
        'The stylesheet has no style for levels 4 and 5 of a table of contents, so nothing was changed.',
      );
      button('Add the styles').click();
      expect(host.addContentsStyles).toHaveBeenCalledWith(5, {
        type: 'set-contents-depth',
        depth: 5,
      });
      // Back to the levels it has.
      choose(2);
      expect(root.textContent).not.toContain('has no style');
    });

    it('offer the style that a depth written by hand lacks', () => {
      contents('depth: 4');
      expect(root.textContent).toContain('no style for level 4 of a table of contents.');
      button('Add the style').click();
      expect(host.addContentsStyles).toHaveBeenCalledWith(4, undefined);
    });

    it('are not offered for a list of figures', () => {
      contents('of: figures');
      expect(headings()).not.toContain('Contents');
    });
  });

  describe('the widths of the columns (ADR 0221)', () => {
    const inputs = (): HTMLInputElement[] => [
      ...root.querySelectorAll<HTMLInputElement>('.inspector-width input'),
    ];
    const written = (): unknown => {
      const pos = level('table').pos;
      return pos === undefined ? undefined : editor.getColumnWidths(pos)?.widths;
    };
    const give = async (column: number, value: string): Promise<void> => {
      const input = inputs()[column];
      if (input === undefined) throw new Error('No such column.');
      input.value = value;
      input.dispatchEvent(new Event('change'));
      await new Promise((resolve) => setTimeout(resolve, 0));
    };
    beforeEach(() => {
      // In the table, then the table itself in the path.
      at(2, 1);
      editor.choosePathLevel(level('table'));
      tab.refresh();
    });

    it('are first for the table, and under More for a cell', () => {
      expect(first()).toContain('Column widths');
      at(2, 1);
      expect(first()).not.toContain('Column widths');
      expect(more()).toContain('Column widths');
    });

    it('are set from automatic, changed by number and taken away again', async () => {
      expect(inputs()).toHaveLength(0);
      button('Set widths').click();
      expect(written()).toEqual([50, 50]);
      // The table is still what the tab shows.
      expect(first()).toContain('Column widths');
      await give(0, '30');
      expect(written()).toEqual([30, 70]);
      expect(inputs().map((each) => each.value)).toEqual(['30', '70']);
      button('Automatic widths').click();
      expect(written()).toBeUndefined();
      expect(button('Set widths')).toBeDefined();
    });

    it('say what a column can be when the number leaves no room', async () => {
      button('Set widths').click();
      await give(0, '100');
      expect(written()).toEqual([50, 50]);
      expect(root.textContent).toContain('A can be 1 to 99 percent.');
      expect(inputs()[0]?.value).toBe('50');
    });
  });

  it('has a way up to the document at the top, which shows its properties (item 257)', () => {
    properties.textContent = 'The properties';
    at(1, 2);
    const up = root.querySelector<HTMLButtonElement>('.inspector-document-link');
    expect(up?.textContent).toBe('Harbour');
    up?.click();
    expect(root.querySelector('.inspector-heading')?.textContent).toBe('Harbour');
    expect(root.lastElementChild).toBe(properties);
    expect(root.querySelector('.inspector-document-link')).toBeNull();
  });

  it('shows the properties of the document when the document is chosen (item 257)', () => {
    properties.textContent = 'The properties';
    at(1, 2);
    editor.choosePathLevel(level('document'));
    tab.refresh();
    expect(root.querySelector('.inspector-heading')?.textContent).toBe('Harbour');
    expect(root.lastElementChild).toBe(properties);
    // The same panel each time, so that a draft in it is kept.
    at(1, 2);
    editor.choosePathLevel(level('document'));
    tab.refresh();
    expect(root.lastElementChild).toBe(properties);
  });

  it('is not drawn while it cannot be seen', () => {
    visible = false;
    at(1, 2);
    expect(root.children).toHaveLength(0);
  });
});

describe('a link to a row of a table (B-484)', () => {
  const field = (name: string, label: string) =>
    ({ name, label, type: { kind: 'text' }, required: false }) as const;
  const { document } = parseDocument(
    `---\nkeimeno-format: 1\n---\n\n<!-- keimeno: #aaaaaaaaa1 type="risk" -->\n| Title | key |\n| --- | --- |\n| Fire | k7m2q9x4zb |\n`,
  );

  it("names it by its title where the key is Stanza's own, and by its key where it is not", () => {
    const own: RecordType = { name: 'risk', label: 'Risk', fields: [field('title', 'Title')] };
    const link = '#aaaaaaaaa1/k7m2q9x4zb';
    expect(describeLink(link, document, undefined, [own])).toBe(
      'Fire, in a table in this document',
    );
    expect(describeLink('#aaaaaaaaa1/R-1', document, undefined, [])).toBe(
      'The row R-1 of a table in this document',
    );
  });
});

describe('a reference to a node', () => {
  it('is a link to a heading by its text, and a computed reference to a figure', () => {
    expect(
      referenceTo({ kind: 'section', label: '', chosen: false, id: 'a1b2c3d4e5', text: 'A [b]' }),
    ).toEqual({ text: '[A \\[b\\]](#a1b2c3d4e5)', html: '<a href="#a1b2c3d4e5">A [b]</a>' });
    expect(referenceTo({ kind: 'figure', label: '', chosen: false, id: 'a1b2c3d4e5' })?.text).toBe(
      '![figure](keimeno:number:a1b2c3d4e5)',
    );
    expect(referenceTo({ kind: 'block', label: '', chosen: false })).toBeUndefined();
  });
});

describe('the appearance of a style', () => {
  it('says what it is based on and each property, inherited ones with their source', () => {
    const text = describeAppearance(stylesheet, 'paragraph', 'heading-1' as never);
    expect(text).toMatch(/^Based on body\. /);
    expect(text).toContain('(from body)');
  });
});

describe('a note (B-435)', () => {
  it('opens the style editor at the frame of its kind', () => {
    editor.setDocument(
      parseDocument('---\nkeimeno-format: 1\n---\n\n> [!WARNING]\n> Hot.\n').document,
    );
    editor.setPosition({ block: 0, offset: 0 });
    tab.refresh();
    const note = [...root.querySelectorAll('section')].find(
      (each) => each.querySelector('[aria-label="Kind of note"]') !== null,
    );
    note?.querySelectorAll('button').forEach((each) => {
      if (each.textContent === 'Edit style') each.click();
    });
    expect(host.editStyle).toHaveBeenCalledWith('note-style', 'warning');
  });
});

describe('records in their other form (ADR 0179)', () => {
  it('opens a form under More, asks the host, and changes what is asked', () => {
    editor.setDocument(
      parseDocument(
        '---\nkeimeno-format: 1\n---\n\n<!-- keimeno: #rr00000000 records="need" -->\n# Needs\n',
      ).document,
    );
    const NONE: readonly never[] = [];
    const ask = vi.fn();
    const change = vi.fn();
    const planned = vi.fn((): RecordFormView | undefined => undefined);
    tab = createObjectTab(root, {
      ...host,
      editor: () => editor,
      stylesheet: () => editor.getStylesheet(),
      visible: () => visible,
      documentPanel: () => properties,
      dataSets: () => NONE,
      recordTypes: () => NONE,
      recordForms: { into: () => 'table', ask, planned, change },
    });
    const press = (words: string): void => {
      const found = [...root.querySelectorAll('button')].find((each) => each.textContent === words);
      if (found === undefined) throw new Error(`No ${words}: ${root.textContent}`);
      found.click();
    };
    editor.setPosition({ block: 0, offset: 0 });
    tab.refresh();
    press('Turn into a table…');
    expect(ask).toHaveBeenCalledWith({ into: 'table', id: 'rr00000000' });
    expect(root.textContent).toContain('Reading the project…');
    planned.mockReturnValue({ into: 'table', id: 'rr00000000', records: 2 });
    tab.refresh();
    expect(root.textContent).toContain('The 2 sections become one table here.');
    press('Turn into a table');
    expect(change).toHaveBeenCalledWith({ into: 'table', id: 'rr00000000' });
    expect(root.textContent).toContain('Turn into a table…');
  });
});

describe('properties on a heading of prose (ADR 0177)', () => {
  const NOTE = `---
keimeno-format: 1
---

<!-- keimeno: #tt00000000 -->
# Note

<!-- keimeno: #rr00000000 -->
## Requirements

<!-- keimeno: #ff00000001 -->
### Single sign-on

- owner: Ann

<!-- keimeno: #ff00000002 -->
### Audit log
`;
  const makeSectionData = vi.fn();
  const useSectionType = vi.fn();
  const need: RecordType = {
    name: 'need',
    label: 'Need',
    fields: ['title', 'owner'].map((name) => ({
      name,
      label: name,
      type: { kind: 'text' },
      required: false,
    })),
  };

  beforeEach(() => {
    editor.setDocument(parseDocument(NOTE).document);
    makeSectionData.mockClear();
    useSectionType.mockClear();
    tab = createObjectTab(root, {
      ...host,
      editor: () => editor,
      stylesheet: () => editor.getStylesheet(),
      visible: () => visible,
      documentPanel: () => properties,
      dataSets: () => [],
      recordTypes: () => types,
      sectionData: (id) => {
        const { document: now } = editor.getDocument();
        return now && offerSectionData(now, id as NodeId, new Set());
      },
      makeSectionData,
      useSectionType,
    });
  });

  const control = (label: string): HTMLElement => {
    const found = root.querySelector<HTMLElement>(`[aria-label="${label}"]`);
    if (found === null) throw new Error(`No ${label}: ${root.textContent}`);
    return found;
  };
  const press = (words: string): void => {
    const found = [...root.querySelectorAll('button')].find((each) => each.textContent === words);
    if (found === undefined) throw new Error(`No ${words}: ${root.textContent}`);
    found.click();
  };
  const type = (label: string, value: string): void => {
    const field = control(label) as HTMLInputElement;
    field.value = value;
    field.dispatchEvent(new Event('input'));
  };
  const choose = (label: string, words: string): void => {
    const list = control(label) as HTMLSelectElement;
    list.value = [...list.options].find((each) => each.text === words)?.value ?? '';
    list.dispatchEvent(new Event('change'));
  };

  it('asks for one property, says what it changes, and keeps what is typed', () => {
    editor.setPosition({ block: 4, offset: 0 });
    tab.refresh();
    press('+ New property');
    expect(document.activeElement).toBe(control('Name of the property'));
    expect(root.textContent).toContain(
      'The 2 sections under "Requirements" get this property. Writes the type requirements to types/requirements.yaml and saves it.',
    );
    expect(root.textContent).toContain('Found in 1 of them, and set up too: Owner (Text).');
    type('Name of the property', 'Priority');
    choose('Type of the property', 'Choice');
    expect(root.textContent).toContain('Write the choices, with a comma between them.');
    type('Choices, with a comma between them', 'high, low, high');
    // Something else changed: the tab is drawn again with the form as it is.
    types = [need];
    tab.refresh();
    expect((control('Name of the property') as HTMLInputElement).value).toBe('Priority');
    press('Add property');
    expect(makeSectionData).toHaveBeenCalledWith(
      expect.objectContaining({ under: 'rr00000000', label: 'Requirements' }),
      {
        name: 'requirements',
        fields: [
          { name: 'owner', label: 'Owner', type: { kind: 'text' }, required: false },
          {
            name: 'priority',
            label: 'Priority',
            type: { kind: 'choice', values: ['high', 'low'] },
            required: false,
          },
        ],
      },
      { heading: 'ff00000002', field: 'priority' },
    );
  });

  it('takes the name of a property found as that one, and refuses the title and no name', () => {
    editor.setPosition({ block: 4, offset: 0 });
    tab.refresh();
    press('+ New property');
    const add = (): HTMLButtonElement | undefined =>
      [...root.querySelectorAll('button')].find((each) => each.textContent === 'Add property');
    expect(add()?.disabled).toBe(true);
    type('Name of the property', 'Title');
    expect(root.textContent).toContain('The heading gives each section its title already.');
    expect(add()?.disabled).toBe(true);
    type('Name of the property', 'owner');
    expect(root.textContent).not.toContain('set up too: Owner');
    control('Name of the property').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
    );
    expect(makeSectionData.mock.calls[0]?.[1]).toMatchObject({
      fields: [{ name: 'owner', label: 'Owner' }],
    });
  });

  it('closes the form with Escape, with the focus on its button', () => {
    editor.setPosition({ block: 4, offset: 0 });
    tab.refresh();
    press('+ New property');
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    control('Name of the property').dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(true);
    expect(document.activeElement?.textContent).toBe('+ New property');
  });

  it('opens the questions under More, with the types and the IDs to change', () => {
    editor.setPosition({ block: 4, offset: 0 });
    tab.refresh();
    press('Set up properties…');
    expect(document.activeElement).toBe(control('Name of the type'));
    type('Name of the type', 'Need');
    expect(root.textContent).toContain('The name is lowercase words joined by hyphens.');
    type('Name of the type', 'needs');
    choose('Type of Owner', 'Multiple values');
    (control('Owner is required') as HTMLInputElement).click();
    (control('Give each section an ID') as HTMLInputElement).click();
    type('What the IDs start with', 'N-');
    press('Set up properties');
    expect(makeSectionData.mock.calls[0]?.[1]).toEqual({
      name: 'needs',
      fields: [
        {
          name: 'owner',
          label: 'Owner',
          type: { kind: 'list', of: { kind: 'text' } },
          required: true,
        },
      ],
      prefix: 'N-',
    });
  });

  it('offers a type of the project that has the properties found', () => {
    types = [need];
    editor.setPosition({ block: 4, offset: 0 });
    tab.refresh();
    press('Set up properties…');
    expect(document.activeElement).toBe(control('Each section is a'));
    press('Use the properties of Need');
    expect(useSectionType).toHaveBeenCalledWith(
      expect.objectContaining({ under: 'rr00000000' }),
      'need',
    );
  });

  it('has only the questions for a whole document directly under the title', () => {
    editor.setPosition({ block: 1, offset: 0 });
    tab.refresh();
    expect(root.textContent).not.toContain('+ New property');
    expect(root.textContent).toContain('Give the sections at this level properties');
  });
});

describe('what a reference shows (ADR 0178)', () => {
  it('is chosen in place, from what its target has', () => {
    const element = document.createElement('div');
    document.body.append(element);
    tab = createObjectTab(root, {
      ...host,
      editor: () => editor,
      stylesheet: () => editor.getStylesheet(),
      visible: () => visible,
      documentPanel: () => properties,
      dataSets: () => [],
      recordTypes: () => types,
      referenceChoices: () => [{ property: 'title', label: 'Title' }],
    });
    editor.setPosition({ block: 1, offset: 16 });
    tab.refresh();
    const choice = root.querySelector<HTMLSelectElement>(
      '[aria-label="What this reference shows"]',
    );
    if (choice === null) throw new Error(`No choice: ${root.textContent}`);
    expect([...choice.options].map((each) => each.text)).toEqual([
      'Text you typed',
      'Number',
      'Title',
    ]);
    choice.value = 'title';
    choice.dispatchEvent(new Event('change'));
    expect(editor.getReferenceAt()).toMatchObject({ shows: 'title', text: 'Design' });
  });
});

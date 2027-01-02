import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { NodeId } from '@stanza/core';
import {
  addSectionRecord,
  addTableRecord,
  moveSectionRecord,
  moveTableRecord,
  parseDocument,
  parseProject,
  serializeDocument,
  setSectionRecord,
  setTableRecord,
  type DocumentEdit,
  type SectionPlace,
  type TablePlace,
} from './index.js';

const ID = 'n3w1d00000' as NodeId;
const file = (path: string): string =>
  readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const textOf = (edit: DocumentEdit): string => {
  if (!edit.ok) throw new Error(edit.message);
  return serializeDocument(edit.document);
};
const messageOf = (edit: DocumentEdit): string => (edit.ok ? 'no refusal' : edit.message);
/** The lines that only one of the texts has, with - and +. */
const changes = (before: string, after: string): string[] => {
  const [a, b] = [before.split('\n'), after.split('\n')];
  return [
    ...a.filter((line) => !b.includes(line)).map((line) => `-${line}`),
    ...b.filter((line) => !a.includes(line)).map((line) => `+${line}`),
  ];
};

const PROJECT = `keimeno-format: 1
title: 'P'
stylesheet: 's.yaml'
record-types:
  item:
    key: number
    fields:
      number: { type: text, sequence: 'B-0', required: true }
      title: { type: text, required: true }
      size: { type: choice, values: [S, M] }
      needs: { type: list, of: reference, to: item }
      theme: { type: text }
      text: { type: rich-text }
  note:
    fields:
      title: { type: text, required: true }
      tags: { type: list, of: text }
      text: { type: rich-text }
document-types:
  backlog:
    records:
      type: item
      level: 3
      body: text
      group: { level: 2, field: theme }
      heading: '{number}: {title}'
  notes:
    records: { type: note, level: 2, body: text }
`;
const { settings } = parseProject(PROJECT);
const typeOf = (name: string) => {
  const type = settings.recordTypes?.find((each) => each.name === name);
  if (type === undefined) throw new Error(name);
  return type;
};
const sections = (text: string, name: string): SectionPlace => {
  const documentType = settings.documentTypes?.find((each) => each.name === name);
  if (documentType?.records === undefined) throw new Error(name);
  return {
    document: parseDocument(text).document,
    area: documentType,
    recordType: typeOf(documentType.records.type),
  };
};

const BACKLOG = `---
keimeno-format: 1
title: "Backlog"
type: "backlog"
---

<!-- keimeno: #aaaaaaaaaa -->
## Now

<!-- keimeno: #bbbbbbbbbb -->
### B-1: First with *stress*

- size: S
- note: no field

The text.

<!-- keimeno: #cccccccccc -->
### B-2: Second

<!-- keimeno: #dddddddddd -->
## Later

Nothing yet.
`;
const backlog = sections(BACKLOG, 'backlog');

describe('setSectionRecord', () => {
  it('sets, adds and takes away fields, each in its place in the list', () => {
    expect(changes(BACKLOG, textOf(setSectionRecord(backlog, 'B-1', { size: 'M' })))).toEqual([
      '-- size: S',
      '+- size: M',
    ]);
    const more = textOf(setSectionRecord(backlog, 'B-1', { needs: ['B-2', 'B-3'] }));
    expect(more).toContain('- size: S\n- needs: B-2, B-3\n- note: no field\n');
    expect(textOf(setSectionRecord(backlog, 'B-2', { size: 'M' }))).toContain(
      '### B-2: Second\n\n- size: M\n',
    );
    const less = textOf(
      setSectionRecord(sections(more, 'backlog'), 'B-1', { needs: [], size: '' }),
    );
    expect(less).toContain('*stress*\n\n- note: no field\n');
  });

  it('sets the title and the key in the heading, and the text under the list', () => {
    expect(textOf(setSectionRecord(backlog, 'B-1', { title: 'New *name*' }))).toContain(
      '<!-- keimeno: #bbbbbbbbbb -->\n### B-1: New \\*name\\*\n',
    );
    expect(textOf(setSectionRecord(backlog, 'B-1', { number: 'B-9' }))).toContain(
      '### B-9: First with *stress*\n',
    );
    expect(
      changes(BACKLOG, textOf(setSectionRecord(backlog, 'B-1', { text: 'One.\n\n- a\n- *b*' }))),
    ).toEqual(['-The text.', '+One.', '+- a', '+- *b*']);
  });

  it('keeps the author comments on a text that changes or goes (ADR 0192)', () => {
    const place = sections(BACKLOG.replace('The text.', '<!-- Why. -->\nThe text.'), 'backlog');
    expect(textOf(setSectionRecord(place, 'B-1', { text: 'Other words.' }))).toContain(
      '- note: no field\n\n<!-- Why. -->\nOther words.\n',
    );
    expect(textOf(setSectionRecord(place, 'B-1', { text: '' }))).toContain(
      '<!-- Why. -->\n<!-- keimeno: #bbbbbbbbbb -->\n### B-1',
    );
  });

  it('finds a record without a key field by the ID of its heading', () => {
    const notes = sections(
      '---\nkeimeno-format: 1\ntype: "notes"\n---\n\n<!-- keimeno: #aaaaaaaaaa -->\n## One\n',
      'notes',
    );
    expect(textOf(setSectionRecord(notes, 'aaaaaaaaaa', { tags: ['x', 'y'] }))).toContain(
      '## One\n\n- tags: x, y\n',
    );
  });

  it('refuses what a section cannot hold', () => {
    const refusal = (key: string, values: Record<string, string | string[]>): string =>
      messageOf(setSectionRecord(backlog, key, values));
    expect(refusal('B-7', {})).toBe('There is no record B-7 here.');
    expect(refusal('B-1', { title: ' ' })).toMatch(/is not empty/);
    expect(refusal('B-1', { number: '12' })).toMatch(/"12" is no key for a heading/);
    expect(refusal('B-1', { theme: 'Never' })).toMatch(/none "Never"; there are Now, Later/);
    expect(refusal('B-1', { theme: '' })).toMatch(/none ""/);
    expect(refusal('B-1', { theme: 'Now' })).toBe('no refusal');
    expect(refusal('B-1', { size: 'S\nM' })).toMatch(/one line/);
    expect(refusal('B-1', { needs: ['B-1, B-2'] })).toMatch(/no comma/);
    expect(refusal('B-1', { text: '# A heading' })).toMatch(/paragraphs and lists, not a heading/);
    expect(refusal('B-1', { text: '| a |\n| --- |\n| b |' })).toMatch(/not a table/);
    const table = sections(BACKLOG.replace('The text.', '| a |\n| --- |\n| b |'), 'backlog');
    expect(messageOf(setSectionRecord(table, 'B-1', { text: 'x' }))).toMatch(/so it stays/);
  });

  it('changes one line of the backlog of this repository, and no other', () => {
    const docs = parseProject(file('docs/keimeno.yaml')).settings;
    const documentType = docs.documentTypes?.find((each) => each.name === 'backlog');
    const recordType = docs.recordTypes?.find((each) => each.name === 'backlog-item');
    if (documentType === undefined || recordType === undefined) throw new Error('No backlog.');
    const text = file('docs/documents/backlog.k.md');
    const place = { document: parseDocument(text).document, area: documentType, recordType };
    // The first item that is there: a release moves the done ones out.
    const [, key = '', size] = /^### (B-\d+): .*\n\n- size: (\w+)$/m.exec(text) ?? [];
    const after = textOf(setSectionRecord(place, key, { size: size === 'XL' ? 'S' : 'XL' }));
    const lines = after.split('\n');
    const differs = text.split('\n').filter((line, index) => line !== lines[index]);
    expect(lines).toHaveLength(text.split('\n').length);
    expect(differs).toHaveLength(1);
    expect(differs[0]).toMatch(/^- size: /);
  });
});

describe('moving records (ADR 0185)', () => {
  /** The headings of a document, in order. */
  const order = (edit: DocumentEdit): string[] =>
    [...textOf(edit).matchAll(/^#+ (.*)$/gm)].map((match) => (match[1] ?? '').split(':')[0] ?? '');
  const more = sections(
    BACKLOG.replace(
      '## Later\n\nNothing yet.\n',
      '## Later\n\n<!-- keimeno: #eeeeeeeeee -->\n### B-3: Third\n\n#### Detail\n\nMore.\n',
    ),
    'backlog',
  );

  it('moves the whole section of a record before another, and to the end of its group', () => {
    expect(order(moveSectionRecord(backlog, 'B-2', 'B-1'))).toEqual(['Now', 'B-2', 'B-1', 'Later']);
    const down = moveSectionRecord(backlog, 'B-1');
    expect(order(down)).toEqual(['Now', 'B-2', 'B-1', 'Later']);
    // Only the order of the lines changes: the ID, the fields and the text go along.
    expect(textOf(down).split('\n').sort()).toEqual(BACKLOG.split('\n').sort());
    expect(textOf(down)).toContain(
      '<!-- keimeno: #bbbbbbbbbb -->\n### B-1: First with *stress*\n\n- size: S\n- note: no field\n\nThe text.\n',
    );
    expect(textOf(moveSectionRecord(backlog, 'B-1', 'B-2'))).toBe(BACKLOG);
    expect(textOf(moveSectionRecord(backlog, 'B-2'))).toBe(BACKLOG);
  });

  it('keeps a record in its group, and says how it goes to another', () => {
    expect(messageOf(moveSectionRecord(more, 'B-1', 'B-3'))).toBe(
      'B-3 is in another group. Change the Theme of B-1 to move it there.',
    );
    expect(messageOf(moveSectionRecord(more, 'B-1', 'B-9'))).toMatch(/no record B-9/);
  });

  it('moves a record to the end of the group that its field is given', () => {
    const later = setSectionRecord(more, 'B-1', { theme: 'Later', size: 'M' });
    expect(order(later)).toEqual(['Now', 'B-2', 'Later', 'B-3', 'Detail', 'B-1']);
    expect(textOf(later)).toContain('### B-1: First with *stress*\n\n- size: M\n');
    const now = setSectionRecord(more, 'B-3', { theme: 'Now' });
    expect(order(now)).toEqual(['Now', 'B-1', 'B-2', 'B-3', 'Detail', 'Later']);
  });
});

describe('addSectionRecord', () => {
  it('adds a record at the end of its group, its fields in order', () => {
    const values = { number: 'B-3', title: 'Third', text: 'Why.', needs: ['B-1'], size: 'S' };
    const now = textOf(addSectionRecord(backlog, ID, { ...values, theme: 'Now' }));
    const section = `<!-- keimeno: #${ID} -->\n### B-3: Third\n\n- size: S\n- needs: B-1\n\nWhy.\n\n`;
    expect(now).toBe(
      BACKLOG.replace('<!-- keimeno: #dddddddddd', `${section}<!-- keimeno: #dddddddddd`),
    );
    const later = textOf(addSectionRecord(backlog, ID, { ...values, theme: 'Later' }));
    expect(later).toBe(`${BACKLOG}\n${section.slice(0, -1)}`);
  });

  it('adds one after the last when the type has no groups, and the first at the end', () => {
    const empty = '---\nkeimeno-format: 1\ntype: "notes"\n---\n\nProse.\n';
    const first = textOf(addSectionRecord(sections(empty, 'notes'), ID, { title: 'One' }));
    expect(first).toBe(`${empty}\n<!-- keimeno: #${ID} -->\n## One\n`);
  });

  it('refuses a group that is not there and a record without a title', () => {
    expect(messageOf(addSectionRecord(backlog, ID, { title: 'A', theme: 'Never' }))).toMatch(
      /none "Never"; there are Now, Later/,
    );
    expect(messageOf(addSectionRecord(backlog, ID, { theme: 'Now' }))).toMatch(/needs a title/);
  });
});

describe('rows of typed tables', () => {
  const table = (
    rows: string,
    type = 'item',
    header = 'Number | Title | Needs | Text',
  ): TablePlace => ({
    document: parseDocument(
      `---\nkeimeno-format: 1\n---\n\n- In a list:\n\n<!-- keimeno: #tttttttttt type="${type}" -->\n| ${header} |\n| ${header
        .split('|')
        .map(() => '---')
        .join(' | ')} |\n${rows}`,
    ).document,
    table: 'tttttttttt' as NodeId,
    recordType: typeOf(type),
  });
  const items = table('| B-1 | One | B-2, B-3 | *a* |\n| B-2 | Two |  |  |\n');

  it('sets cells by the names of their fields', () => {
    const after = textOf(
      setTableRecord(items, 'B-2', { title: 'Zwei | drei', needs: ['B-1'], text: '**x**' }),
    );
    expect(changes(serializeDocument(items.document), after)).toEqual([
      '-| B-2 | Two |  |  |',
      '+| B-2 | Zwei \\| drei | B-1 | **x** |',
    ]);
    expect(textOf(setTableRecord(items, 'B-1', { needs: 'B-2,B-3', text: '' }))).toContain(
      '| B-1 | One | B-2, B-3 |  |\n',
    );
  });

  it("adds a row at the end, with a key of Stanza's own when the type has no key field", () => {
    expect(textOf(addTableRecord(items, ID, { number: 'B-3', title: 'Three' }))).toBe(
      `${serializeDocument(items.document)}| B-3 | Three |  |  |\n`,
    );
    const notes = table('| One | aaaaaaaaaa |\n', 'note', 'Title | key');
    expect(textOf(addTableRecord(notes, ID, { title: 'Two' }))).toContain(`| Two | ${ID} |\n`);
  });

  it('moves a row before another, and to the end (ADR 0185)', () => {
    const three = table('| B-1 | One |  |  |\n| B-2 | Two |  |  |\n| B-3 | Three |  |  |\n');
    const keys = (edit: DocumentEdit): string[] => textOf(edit).match(/B-\d/g) ?? [];
    expect(keys(moveTableRecord(three, 'B-3', 'B-1'))).toEqual(['B-3', 'B-1', 'B-2']);
    expect(keys(moveTableRecord(three, 'B-1', 'B-3'))).toEqual(['B-2', 'B-1', 'B-3']);
    expect(keys(moveTableRecord(three, 'B-1'))).toEqual(['B-2', 'B-3', 'B-1']);
    expect(messageOf(moveTableRecord(three, 'B-1', 'B-9'))).toMatch(/no record B-9/);
  });

  it('refuses a field without a column, a key that is not there, and rows without keys', () => {
    expect(messageOf(setTableRecord(items, 'B-1', { size: 'S' }))).toMatch(/no column for size/);
    expect(messageOf(setTableRecord(items, 'B-9', { title: 'x' }))).toMatch(/no record B-9/);
    const twice = table('| B-1 | One |  |  |\n| B-1 | Two |  |  |\n');
    expect(messageOf(setTableRecord(twice, 'B-1', { title: 'x' }))).toMatch(/2 records have/);
    const bare = table('| One |\n', 'note', 'Title');
    expect(messageOf(addTableRecord(bare, ID, { title: 'x' }))).toMatch(/rows without a key/);
  });
});

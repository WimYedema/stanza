import { describe, expect, it } from 'vitest';
import { retargetReferences, type NodeId, type RecordType } from '@stanza/core';
import {
  headingField,
  parseDocument,
  sectionColumns,
  sectionRecords,
  sectionsAsTable,
  serializeDocument,
  setSectionRecord,
  tableAsSections,
  titleSaid,
  type RecordFormContext,
  type SectionColumns,
} from './index.js';

/** A table of data becomes sections, and back (ADR 0179). */

const field = (name: string, kind: 'text' | 'rich-text' | 'number' = 'text') => ({
  name,
  label: name.charAt(0).toUpperCase() + name.slice(1),
  type: { kind },
  required: false,
});
const RISK: RecordType = {
  name: 'risk',
  label: 'Risk',
  key: 'id',
  fields: [
    { ...field('id'), label: 'ID' },
    field('name'),
    field('owner'),
    { ...field('tags'), type: { kind: 'list', of: { kind: 'text' } } },
    field('measure'),
  ],
};
/** Without a key field, so that its rows have Stanza's own key. */
const IDEA: RecordType = {
  name: 'idea',
  label: 'Idea',
  fields: [field('name'), field('owner'), field('text', 'rich-text')],
};

const document = (blocks: string) => {
  const parsed = parseDocument(`---\nkeimeno-format: 1\n---\n\n${blocks}`);
  expect(parsed.diagnostics).toEqual([]);
  return parsed.document;
};
const context = (more: Partial<RecordFormContext> = {}): RecordFormContext => {
  let count = 0;
  return {
    recordTypes: [RISK, IDEA],
    documentTypes: [],
    generate: () => `gg0000000${String((count += 1))}` as NodeId,
    ...more,
  };
};
const TABLE = 'bb00000000' as NodeId;
const UNDER = 'aa00000000' as NodeId;
const turn = (blocks: string, columns: SectionColumns, more: Partial<RecordFormContext> = {}) =>
  tableAsSections(document(blocks), TABLE, columns, context(more));
const refusal = (result: object): unknown => ('refused' in result ? result.refused : 'done');
const body = (result: object): string =>
  'document' in result
    ? serializeDocument(result.document as never)
        .split('---\n')
        .slice(2)
        .join('')
        .trim()
    : String(refusal(result));

const RISKS = `<!-- keimeno: #aa00000000 -->
# Risks

<!-- keimeno: #bb00000000 type="risk" -->
| ID | Name | Owner | Tags | Measure |
| --- | --- | --- | --- | --- |
| R-1 | Late delivery | **Ann** | plan, cost | Order early. |
| R-2 | Fire |  |  | See [the plan](#bb00000000/R-1). |
`;

const AS_SECTIONS = `<!-- keimeno: #aa00000000 records="risk" title="name" -->
# Risks

<!-- keimeno: #gg00000001 -->
## R-1: Late delivery

- owner: **Ann**
- tags: plan, cost

Order early.

<!-- keimeno: #gg00000002 -->
## R-2: Fire

See [the plan](#bb00000000/R-1).`;

describe('a table as sections', () => {
  it('uses the heading above, with the ID in each heading and a column as the text', () => {
    const made = turn(RISKS, { title: 'name', body: 'measure' });
    expect(body(made)).toBe(AS_SECTIONS);
    if ('refused' in made) return;
    expect(made).toMatchObject({ added: false, moved: 0, richer: 'measure', records: 2, gone: [] });
    expect([...made.targets]).toEqual([
      ['bb00000000', 'aa00000000'],
      ['bb00000000/R-1', 'gg00000001'],
      ['bb00000000/R-2', 'gg00000002'],
    ]);
    const { document: pointed, count } = retargetReferences(made.document, made);
    expect(count).toBe(1);
    expect(serializeDocument(pointed)).toContain('[the plan](#gg00000001)');
  });

  it('writes each other column as a property when none is the text', () => {
    expect(body(turn(RISKS, { title: 'name' }))).toContain('- measure: Order early.');
  });

  it('gives the table a heading of its own beside other text, which stays before it', () => {
    const made = turn(
      `<!-- keimeno: #aa00000000 -->
# Project

Before ![table](keimeno:number:bb00000000).

<!-- keimeno: #bb00000000 type="idea" set="plans" -->
\`\`\`keimeno-table
- - Name
  - Text
  - key
- - Trains
  - First.

    Second.
  - cc00000000
\`\`\`

After.

<!-- keimeno: #dd00000000 -->
## Next
`,
      { title: 'name', body: 'text' },
      { set: 'plans' },
    );
    expect(body(made)).toBe(`<!-- keimeno: #aa00000000 -->
# Project

Before ![table](keimeno:number:bb00000000).

After.

<!-- keimeno: #bb00000000 records="idea" set="plans" title="name" -->
## Idea

<!-- keimeno: #cc00000000 -->
### Trains

First.

Second.

<!-- keimeno: #dd00000000 -->
## Next`);
    expect(made).toMatchObject({ added: true, moved: 1, heading: 'Idea' });
    // The heading has the ID of the table, but no number.
    if ('refused' in made) return;
    const { document: pointed, count } = retargetReferences(made.document, made);
    expect(count).toBe(1);
    expect(serializeDocument(pointed)).toContain('Before [table](#bb00000000).');
  });

  it('says which row is in the way, and what', () => {
    const row = (cells: string) =>
      turn(RISKS.replace('| R-2 | Fire |  |  | See [the plan](#bb00000000/R-1). |', cells), {
        title: 'name',
        body: 'measure',
      });
    expect(refusal(row('| Data store | Fire |  |  |  |'))).toBe(
      'Row 2 ("Fire") has the ID "Data store", which a heading cannot start with: that is letters, an optional hyphen and digits, such as REQ-1.',
    );
    expect(refusal(row('|  | Fire |  |  |  |'))).toBe(
      'Row 2 ("Fire") has no ID, which its heading starts with.',
    );
    expect(refusal(row('| R-1 | Fire |  |  |  |'))).toBe(
      'Row 2 ("Fire") has the ID of another row.',
    );
    expect(refusal(row('| R-2 |  |  |  |  |'))).toBe('Row 2 has no Name, which is its heading.');
    expect(refusal(turn(RISKS.replace('Owner', 'Boss'), { title: 'name' }))).toBe(
      'The column "Boss" is no property of Risk.',
    );
    const list = `<!-- keimeno: #aa00000000 -->
# Ideas

<!-- keimeno: #bb00000000 type="idea" -->
\`\`\`keimeno-table
- - Name
  - Owner
  - Text
- - Trains
  - Ann
  - - one
    - two
\`\`\`
`;
    expect(refusal(turn(list, { title: 'name', body: 'text' }))).toBe(
      'Row 1 ("Trains") starts its Text with a list, which would be read as its properties. Put a sentence before it.',
    );
    expect(refusal(turn(list, { title: 'name' }))).toBe(
      'Row 1 ("Trains") has more than one line in Text, and a property is one line.',
    );
  });

  it('is not under a heading of level 6, nor before a heading that would join the last', () => {
    expect(refusal(turn(RISKS.replace('# Risks', '###### Risks'), { title: 'name' }))).toContain(
      'level 6',
    );
    const deeper = `${RISKS}\n<!-- keimeno: #dd00000000 -->\n### Details\n`;
    expect(refusal(turn(deeper, { title: 'name' }))).toBe(
      '"Details" comes after the table, and would be in the last of the sections. Give it a higher level first.',
    );
  });

  it('says why the document cannot have such sections', () => {
    const documentTypes = [
      { name: 'log', records: { type: 'risk', level: 2, title: 'name' }, sections: [] },
    ];
    const typed = document(RISKS);
    const made = tableAsSections(
      { ...typed, meta: { ...typed.meta, type: 'log' } },
      TABLE,
      { title: 'name' },
      context({ documentTypes }),
    );
    expect(refusal(made)).toContain('are records already');
  });
});

describe('the columns to start with', () => {
  const columns = (text: string, type: RecordType) => {
    const table = document(text).blocks.find((block) => block.type === 'table');
    return table?.type === 'table' ? sectionColumns(table, type) : undefined;
  };

  it('are the first column of text and one with long text, if any', () => {
    expect(columns(RISKS, RISK)).toMatchObject({ start: { title: 'name' }, bodyOptional: true });
    const long = 'Order the parts well before the date on which the work starts.';
    expect(columns(RISKS.replace('Order early.', long), RISK)?.start).toEqual({
      title: 'name',
      body: 'measure',
    });
  });

  it('take a column with paragraphs as the text', () => {
    expect(
      columns(
        '<!-- keimeno: #bb00000000 type="idea" -->\n| Name | Text |\n| --- | --- |\n| A | B |\n',
        IDEA,
      ),
    ).toMatchObject({ start: { title: 'name', body: 'text' }, bodyOptional: false });
  });
});

describe('sections as a table', () => {
  const RICH: RecordType = {
    ...RISK,
    fields: RISK.fields.map((each) =>
      each.name === 'measure' ? field('measure', 'rich-text') : each,
    ),
  };
  const back = (blocks: string, more: Partial<RecordFormContext> = {}) =>
    sectionsAsTable(document(blocks), UNDER, context({ recordTypes: [RICH, IDEA], ...more }));

  it('gives the same records and references as the table they came from', () => {
    const made = back(AS_SECTIONS.replace('#bb00000000/R-1', '#gg00000001'));
    if ('refused' in made) throw new Error(made.refused);
    const pointed = retargetReferences(made.document, made).document;
    expect(serializeDocument(pointed).split('---\n\n')[1]).toBe(
      RISKS.replaceAll('bb00000000', made.table),
    );
  });

  it('keeps the author comments, on the heading and on the table (ADR 0192)', () => {
    const there = turn(RISKS.replace('<!-- keimeno: #bb', '<!-- Ask Ann. -->\n<!-- keimeno: #bb'), {
      title: 'name',
      body: 'measure',
    });
    if ('refused' in there) throw new Error(there.refused);
    // The heading is the first block here, so its comment is about the document.
    expect(there.document.comments).toEqual(['Ask Ann.']);
    const text = body(there).replace(
      '<!-- keimeno: #gg00000002',
      '<!-- Row two. -->\n<!-- keimeno: #gg00000002',
    );
    const made = back(text);
    if ('refused' in made) throw new Error(made.refused);
    expect(made.document.blocks.map((block) => block.comments)).toEqual([undefined, ['Row two.']]);
  });

  it('keeps the bookmark of each heading as the key of its row', () => {
    const made = back(`<!-- keimeno: #aa00000000 records="idea" title="name" -->
# Ideas

What we could do.

<!-- keimeno: #cc00000000 -->
## Trains

- owner: Ann
`);
    expect(body(made)).toBe(`<!-- keimeno: #aa00000000 -->
# Ideas

What we could do.

<!-- keimeno: #gg00000001 type="idea" -->
| Name | Owner | key |
| --- | --- | --- |
| Trains | Ann | cc00000000 |`);
  });

  it('says which section is in the way, and what', () => {
    const under = (more: string) =>
      refusal(
        back(`<!-- keimeno: #aa00000000 records="idea" title="name" -->
# Ideas

<!-- keimeno: #cc00000000 -->
## Trains

${more}
`),
      );
    expect(under('One.\n\nTwo.')).toBe(
      '"Trains" has more text than one paragraph, which is too much for a cell.',
    );
    expect(under('```\ncode\n```')).toBe(
      '"Trains" has a block of code under it, which a cell cannot hold.',
    );
    expect(under('<!-- keimeno: #dd00000000 -->\n### Costs')).toBe(
      '"Trains" has the heading "Costs" under it, which a row cannot hold.',
    );
    expect(under('- price: 3')).toBe('"Trains" has the property price, which Idea does not have.');
    expect(under('- a loose line')).toBe(
      '"Trains" has the line "a loose line", which is no property.',
    );
    expect(refusal(back('<!-- keimeno: #aa00000000 -->\n# Ideas\n'))).toBe(
      'The sections under this heading have no properties.',
    );
  });
});

describe('title="…" on a heading', () => {
  const area = {
    name: 'risk',
    records: { type: 'risk', level: 2, heading: '{id}: {title}', title: 'name', body: 'measure' },
    sections: [],
    under: UNDER,
  };

  it('is read, written and needs records="…"', () => {
    const text = `---\nkeimeno-format: 3\n---\n\n${AS_SECTIONS}\n`;
    expect(serializeDocument(parseDocument(text).document)).toBe(text);
    expect(
      parseDocument(text.replace('records="risk" ', '')).diagnostics.map((each) => each.message),
    ).toEqual([
      'body="…" and title="…" name the fields for the text and the title of records; give the heading records="…" too.',
    ]);
  });

  it('names the field that the headings give, which the list cannot', () => {
    const read = (text: string) => sectionRecords(document(text), area, RISK);
    const { records, problems } = read(AS_SECTIONS);
    expect(problems).toEqual([]);
    expect(records.map((record) => [record.values.get('id'), record.values.get('name')])).toEqual([
      ['R-1', 'Late delivery'],
      ['R-2', 'Fire'],
    ]);
    expect(
      read(AS_SECTIONS.replace('- owner: ', '- name: ')).problems.map((each) => each.message),
    ).toEqual(['The record "R-1: Late delivery": name comes from the heading, not from the list.']);
  });

  it('changes the heading when that field is set', () => {
    const edited = setSectionRecord(
      { document: document(AS_SECTIONS), area, recordType: RISK },
      'R-2',
      { name: 'Flood' },
    );
    expect(edited.ok && serializeDocument(edited.document)).toContain('## R-2: Flood');
  });

  it('is written for sections that get a type without a title', () => {
    expect(headingField(IDEA)).toBe('name');
    expect(titleSaid('name')).toEqual({ title: 'name' });
    expect(titleSaid('title')).toEqual({});
  });
});

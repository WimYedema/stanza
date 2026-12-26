import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  addRecord,
  changeRecord,
  loadProject,
  moveRecord,
  type LoadedProject,
  type ProjectStorage,
  type RecordAnswer,
} from './index.js';
import { memoryStorage } from './memory-storage.testing.js';
import { MINIMAL_STYLESHEET } from './stylesheet.testing.js';

// The risk register of the examples: the risks in a file Stanza owns, the owners in one it reads.
const read = (path: string): string =>
  readFileSync(
    fileURLToPath(new URL(`../../../examples/risk-register/${path}`, import.meta.url)),
    'utf8',
  ).replaceAll('\r\n', '\n');
const RISKS = read('data/risks.yaml');
const files = {
  'stanza.yaml': read('stanza.yaml'),
  'styles/register.yaml': read('styles/register.yaml'),
  'data/risks.yaml': RISKS,
  'data/owners.csv': read('data/owners.csv'),
};
const storage: ProjectStorage = memoryStorage(files);
let project: LoadedProject;
beforeAll(async () => {
  project = await loadProject(storage);
});

const textOf = (answer: RecordAnswer): string => {
  if (answer.outcome === 'refused') throw new Error(answer.message);
  return answer.files[0]?.text ?? '';
};
const generate = (): string => 'k000000001';

describe('changeRecord (ADR 0175)', () => {
  it('changes fields of the record with the key, and no other line', async () => {
    const answer = await changeRecord(project, storage, {
      set: 'risks',
      record: { key: 'R-002' },
      values: { status: 'closed', cost: ' 9000 ', insured: '' },
    });
    expect(answer).toMatchObject({ outcome: 'changed', key: 'R-002', place: 2 });
    const before = RISKS.split('\n');
    const after = textOf(answer).split('\n');
    expect(before.filter((line) => !after.includes(line))).toEqual([
      '  cost: 8000',
      '  insured: false',
    ]);
    expect(after).toHaveLength(before.length - 1);
    expect(textOf(answer).split('- number: ')[2]).toMatch(/cost: 9000\n[^]*status: closed\n/);
  });

  it('gives no file when nothing changes, and writes nothing itself', async () => {
    const memory = memoryStorage(files);
    const answer = await changeRecord(project, memory, {
      set: 'risks',
      record: { key: 'R-001' },
      values: { status: 'open' },
    });
    expect(answer).toEqual({
      outcome: 'changed',
      key: 'R-001',
      path: 'data/risks.yaml',
      place: 1,
      was: { status: 'open' },
      files: [],
    });
    expect(memory.texts.size + memory.written.size).toBe(0);
  });

  it('gives the values there were, and refuses when they are not those that were seen', async () => {
    const change = (seen: string): Promise<RecordAnswer> =>
      changeRecord(project, storage, {
        set: 'risks',
        record: { key: 'R-002' },
        values: { insured: 'yes', review: '' },
        seen: { insured: seen },
      });
    expect(await change('no')).toMatchObject({
      outcome: 'changed',
      was: { insured: 'no', review: '2027-01-15' },
    });
    expect(await change('yes')).toEqual({
      outcome: 'refused',
      message: 'The record was changed in the meantime.',
      stale: true,
    });
  });

  it('says what a value does wrong, with the text that it would give', async () => {
    const unfit = async (values: Record<string, string>): Promise<string> => {
      const answer = await changeRecord(project, storage, {
        set: 'risks',
        record: { key: 'R-002' },
        values,
      });
      if (answer.outcome !== 'unfit') throw new Error(answer.outcome);
      expect(answer.files).toHaveLength(1);
      return answer.problems.map(({ file, code }) => `${file} ${code}`).join(', ');
    };
    expect(await unfit({ status: 'wilted' })).toBe('data/risks.yaml value-not-allowed');
    expect(await unfit({ title: '' })).toBe('data/risks.yaml missing-field');
    expect(await unfit({ number: 'R-001' })).toBe('data/risks.yaml duplicate-key');
    expect(await unfit({ owner: 'Nobody' })).toBe('data/risks.yaml unknown-reference');
  });

  it('does not blame a change for an error that was there', async () => {
    const wrong = { ...files, 'data/risks.yaml': RISKS.replace('status: open', 'status: wilted') };
    const answer = await changeRecord(
      await loadProject(memoryStorage(wrong)),
      memoryStorage(wrong),
      {
        set: 'risks',
        record: { key: 'R-002' },
        values: { status: 'closed' },
      },
    );
    expect(answer.outcome).toBe('changed');
  });

  it('finds the record by its key in the file as it is now, not as it was loaded', async () => {
    const later = memoryStorage({
      ...files,
      'data/risks.yaml': `- number: R-009\n${RISKS.slice(RISKS.indexOf('  title'))}`.replace(
        /^/,
        '- number: R-008\n  title: New\n  likelihood: low\n  impact: low\n  status: open\n',
      ),
    });
    const answer = await changeRecord(project, later, {
      set: 'risks',
      record: { key: 'R-002' },
      values: { status: 'closed' },
    });
    expect(answer).toMatchObject({ outcome: 'changed', key: 'R-002', place: 3 });
  });

  it('refuses what it cannot find or may not write, and says why', async () => {
    const refusal = async (set: string, key: string, field = 'status'): Promise<string> => {
      const answer = await changeRecord(project, storage, {
        set,
        record: { key },
        values: { [field]: 'x' },
      });
      return answer.outcome === 'refused' ? answer.message : answer.outcome;
    };
    expect(await refusal('dangers', 'R-001')).toMatch(
      /^"dangers" is no set.*owners.*risks|risks.*owners/,
    );
    expect(await refusal('risks', 'R-009')).toMatch(/has no record R-009/);
    expect(await refusal('risks', 'R-001', 'colour')).toMatch(/^"colour" is no field of risk;/);
    expect(await refusal('owners', 'Ann Example', 'team')).toMatch(/does not own/);
    const twice = memoryStorage({ ...files, 'data/risks.yaml': RISKS.replace('R-002', 'R-001') });
    const answer = await changeRecord(project, twice, {
      set: 'risks',
      record: { key: 'R-001' },
      values: { status: 'closed' },
    });
    expect(answer).toMatchObject({
      message: expect.stringMatching(/2 records with the key/) as string,
    });
  });
});

describe('a list field', () => {
  it('takes an array, or text with commas, in place of what was there', async () => {
    const people = memoryStorage({
      ...files,
      'stanza.yaml':
        `${files['stanza.yaml']}  people: { source: 'people.yaml', type: person, owned: true }\n`.replace(
          'record-types:\n',
          'record-types:\n  person:\n    key: name\n    fields:\n      name: { type: text, required: true }\n      tags: { type: list, of: text }\n',
        ),
      'people.yaml': '- name: Ann\n  tags:\n    - old\n',
    });
    const loaded = await loadProject(people);
    for (const tags of ['a, b ,', ['a', ' b']]) {
      const answer = await changeRecord(loaded, people, {
        set: 'people',
        record: { key: 'Ann' },
        values: { tags },
      });
      expect(answer.outcome).toBe('changed');
      expect(textOf(answer)).toBe('- name: Ann\n  tags:\n    - a\n    - b\n');
    }
  });
});

describe('addRecord (ADR 0175)', () => {
  it('adds a record at the end with the next key', async () => {
    const answer = await addRecord(project, storage, {
      set: 'risks',
      values: { title: 'Theft', likelihood: 'low', impact: 'high', status: 'open' },
      generate,
    });
    expect(answer).toMatchObject({ outcome: 'changed', key: 'R-005', place: 5 });
    expect(textOf(answer)).toBe(
      `${RISKS}- number: R-005\n  title: Theft\n  likelihood: low\n  impact: high\n  status: open\n`,
    );
  });

  it('names the required fields that a new record leaves empty', async () => {
    const answer = await addRecord(project, storage, { set: 'risks', values: {}, generate });
    if (answer.outcome !== 'unfit') throw new Error(answer.outcome);
    expect(answer).toMatchObject({ key: 'R-005', place: 5 });
    expect(answer.problems.map((each) => each.code)).toEqual(Array(4).fill('missing-field'));
  });

  it('refuses a key that is taken as unfit, and keeps one that is free', async () => {
    const add = (number: string): Promise<RecordAnswer> =>
      addRecord(project, storage, {
        set: 'risks',
        values: { number, title: 'A', likelihood: 'low', impact: 'low', status: 'open' },
        generate,
      });
    expect(await add('R-001')).toMatchObject({ outcome: 'unfit' });
    expect(await add('R-020')).toMatchObject({ outcome: 'changed', key: 'R-020' });
  });
});

describe('moveRecord (ADR 0185)', () => {
  const keys = (answer: RecordAnswer): string[] =>
    [...textOf(answer).matchAll(/^- number: (.*)$/gm)].map((match) => match[1] ?? '');

  it('puts a record of a data file before another, or at the end', async () => {
    const up = await moveRecord(project, storage, {
      set: 'risks',
      record: { key: 'R-004' },
      before: { key: 'R-002' },
    });
    expect(up).toMatchObject({ outcome: 'changed', key: 'R-004', place: 2 });
    expect(keys(up)).toEqual(['R-001', 'R-004', 'R-002', 'R-003']);
    expect(textOf(up).split('\n').sort()).toEqual(RISKS.split('\n').sort());
    const down = await moveRecord(project, storage, { set: 'risks', record: { key: 'R-001' } });
    expect(down).toMatchObject({ outcome: 'changed', key: 'R-001', place: 4 });
    expect(keys(down)).toEqual(['R-002', 'R-003', 'R-004', 'R-001']);
  });

  it('gives no file when the record is there already, and refuses a file that is not ours', async () => {
    expect(
      await moveRecord(project, storage, { set: 'risks', record: { key: 'R-004' } }),
    ).toMatchObject({ outcome: 'changed', files: [] });
    expect(
      await moveRecord(project, storage, { set: 'owners', record: { key: 'Ann Example' } }),
    ).toMatchObject({ message: expect.stringMatching(/does not own/) as string });
  });
});

describe('records in documents', () => {
  const head = (type?: string, more = ''): string =>
    `---\nstanza-format: 1\n${type === undefined ? '' : `type: "${type}"\n`}${more}---\n\n`;
  const PROJECT = `stanza-format: 1
title: 'P'
stylesheet: 's.yaml'
record-types:
  item:
    key: number
    fields:
      number: { type: text, sequence: 'B-0', required: true }
      title: { type: text, required: true }
      size: { type: choice, values: [S, M], required: true }
      needs: { type: list, of: reference, to: item }
      text: { type: rich-text }
  part:
    fields:
      name: { type: text, required: true }
      item: { type: reference, to: item }
  decision:
    key: number
    fields:
      number: { type: text, sequence: '0000', required: true }
      status: { type: choice, values: [open, done], required: true }
document-types:
  open:
    records: { type: item, level: 2, body: text, heading: '{number}: {title}' }
  done:
    records: { type: item, level: 2, body: text, heading: '{number}: {title}' }
  decision:
    record: decision
    file-name: '{number}-{title}'
    sections:
      - { heading: 'Why' }
data:
  items: { sections: [open, done] }
  decisions: { documents: decision }
`;
  const OPEN = `${head('open')}<!-- stanza: #aaaaaaaaaa -->\n## B-1: One\n\n- size: S\n\n<!-- stanza: #bbbbbbbbbb -->\n## B-2: Two\n\n- size: M\n- needs: B-1\n`;
  const DONE = `${head('done')}<!-- stanza: #cccccccccc -->\n## B-7: Old\n\n- size: S\n`;
  const NOTE = `${head()}<!-- stanza: #dddddddddd type="part" -->\n| Name | Item | key |\n| --- | --- | --- |\n| Lid | B-1 | eeeeeeeeee |\n\n\`\`\`stanza-view\ndata: items\nfields: [number, size]\n\`\`\`\n\n<!-- stanza: written -->\n| Number | Size |\n| --- | --- |\n| [B-7](done.stanza.md#cccccccccc) | S |\n| [B-1](open.stanza.md#aaaaaaaaaa) | S |\n| [B-2](open.stanza.md#bbbbbbbbbb) | M |\n`;
  const DECISION = `${head('decision', 'number: "0004"\nstatus: "open"\n')}<!-- stanza: #ffffffffff -->\n# Four\n\n<!-- stanza: #gggggggggg -->\n## Why\n`;
  const all = {
    'stanza.yaml': PROJECT,
    's.yaml': MINIMAL_STYLESHEET,
    'documents/open.stanza.md': OPEN,
    'documents/done.stanza.md': DONE,
    'documents/note.stanza.md': NOTE,
    'documents/0004-four.stanza.md': DECISION,
  };
  const change = async (
    set: string,
    key: string,
    values: Record<string, string>,
    texts: Record<string, string> = all,
  ): Promise<RecordAnswer> => {
    const memory = memoryStorage(texts);
    return changeRecord(await loadProject(memory), memory, { set, record: { key }, values });
  };
  let ids = 0;
  const add = async (
    set: string,
    values: Record<string, string>,
    into?: string,
    texts: Record<string, string> = all,
  ): Promise<RecordAnswer> => {
    const memory = memoryStorage(texts);
    return addRecord(await loadProject(memory), memory, {
      set,
      values,
      generate: () => `n${String((ids += 1)).padStart(9, '0')}`,
      ...(into !== undefined ? { into } : {}),
    });
  };
  const paths = (answer: RecordAnswer): string[] =>
    answer.outcome === 'refused' ? [answer.message] : answer.files.map((file) => file.path);
  const messageOf = (answer: RecordAnswer): string =>
    answer.outcome === 'refused' ? answer.message : answer.outcome;

  it('starts from a project without errors', async () => {
    const loaded = await loadProject(memoryStorage(all));
    expect(loaded.diagnostics.filter((each) => each.severity === 'error')).toEqual([]);
    expect(loaded.diagnostics.filter((each) => each.code === 'view-out-of-date')).toEqual([]);
  });

  it('changes a section in the document it is in, and the written views that show it', async () => {
    const answer = await change('items', 'B-7', { size: 'M' });
    expect(answer).toMatchObject({
      outcome: 'changed',
      key: 'B-7',
      path: 'documents/done.stanza.md',
    });
    expect(paths(answer)).toEqual(['documents/done.stanza.md', 'documents/note.stanza.md']);
    if (answer.outcome !== 'changed') throw new Error();
    expect(answer.files[0]?.text).toBe(DONE.replace('size: S', 'size: M'));
    expect(answer.files[1]?.text).toBe(NOTE.replace('#cccccccccc) | S', '#cccccccccc) | M'));
    // What it says is what the project then holds, with nothing left for `stanza format`.
    const after = memoryStorage({
      ...all,
      ...Object.fromEntries(answer.files.map(({ path, text }) => [path, text])),
    });
    const codes = (await loadProject(after)).diagnostics.map((each) => each.code);
    expect(codes).not.toContain('view-out-of-date');
  });

  it('moves a section within its document, and the rows of the written views follow', async () => {
    const memory = memoryStorage(all);
    const loaded = await loadProject(memory);
    const move = (key: string, before?: string, set = 'items'): Promise<RecordAnswer> =>
      moveRecord(loaded, memory, {
        set,
        record: { key },
        ...(before !== undefined ? { before: { key: before } } : {}),
      });
    const answer = await move('B-2', 'B-1');
    expect(answer).toMatchObject({ outcome: 'changed', key: 'B-2', place: 2 });
    expect(paths(answer)).toEqual(['documents/open.stanza.md', 'documents/note.stanza.md']);
    expect(textOf(answer).match(/^## B-\d/gm)).toEqual(['## B-2', '## B-1']);
    expect(messageOf(await move('B-1', 'B-7'))).toMatch(/B-7 is in another document/);
    expect(messageOf(await move('B-1', 'B-9'))).toMatch(/no record B-9/);
    expect(messageOf(await move('0004', undefined, 'decisions'))).toMatch(/no order of their own/);
  });

  it('finds what a change makes wrong in another record or another set', async () => {
    const answer = await change('items', 'B-1', { number: 'B-3' });
    if (answer.outcome !== 'unfit') throw new Error(answer.outcome);
    expect(answer.key).toBe('B-3');
    expect(answer.problems.map((each) => `${each.file} ${each.code}`).sort()).toEqual([
      'documents/note.stanza.md unknown-reference',
      'documents/open.stanza.md unknown-reference',
    ]);
  });

  it('keeps the line ends of a file', async () => {
    const answer = await change(
      'items',
      'B-7',
      { size: 'M' },
      {
        ...all,
        'documents/done.stanza.md': DONE.replaceAll('\n', '\r\n'),
      },
    );
    expect(textOf(answer)).toBe(DONE.replace('size: S', 'size: M').replaceAll('\n', '\r\n'));
  });

  it('refuses a document that stanza format would change', async () => {
    const answer = await change(
      'items',
      'B-1',
      { size: 'M' },
      {
        ...all,
        'documents/open.stanza.md': OPEN.replace('- needs: B-1', '* needs: B-1'),
      },
    );
    expect(messageOf(answer)).toMatch(/not in its normal form.*run stanza format first/);
  });

  it('adds a section with the next key of the whole set, into the document that is named', async () => {
    const values = { title: 'New', size: 'S', needs: 'B-1, B-2', text: 'Why *so*.' };
    const answer = await add('items', values, 'documents/open.stanza.md');
    expect(answer).toMatchObject({ outcome: 'changed', key: 'B-8', place: 4 });
    expect(textOf(answer)).toMatch(
      /\n\n<!-- stanza: #n\d{9} -->\n## B-8: New\n\n- size: S\n- needs: B-1, B-2\n\nWhy \*so\*\.\n$/,
    );
    expect(messageOf(await add('items', values))).toMatch(
      /in more than one document.*documents\/done.stanza.md, documents\/open.stanza.md/,
    );
    expect(messageOf(await add('items', values, 'documents/note.stanza.md'))).toMatch(/is not in/);
    expect((await add('items', { title: 'A' }, 'documents/open.stanza.md')).outcome).toBe('unfit');
  });

  it('changes and adds rows of a typed table that the catalogue does not name', async () => {
    const answer = await change('part', 'eeeeeeeeee', { item: 'B-2' });
    expect(answer.outcome).toBe('changed');
    expect(textOf(answer)).toBe(NOTE.replace('| Lid | B-1 |', '| Lid | B-2 |'));
    const added = await add('part', { name: 'Box' });
    expect(added).toMatchObject({ outcome: 'changed', place: 2 });
    expect(textOf(added)).toMatch(/\| Lid \| B-1 \| eeeeeeeeee \|\n\| Box \| {2}\| n\d{9} \|\n/);
  });

  it('changes and adds records under a heading, in the set that the heading names', async () => {
    const design = `${head().replace('stanza-format: 1', 'stanza-format: 3')}<!-- stanza: #hhhhhhhhhh -->\n# Design\n\n<!-- stanza: #jjjjjjjjjj records="item" set="needs" -->\n## Needs\n\nProse.\n\n<!-- stanza: #kkkkkkkkkk -->\n### B-1: One\n\n- size: S\n\n<!-- stanza: #mmmmmmmmmm -->\n## Rest\n`;
    const path = 'documents/design.stanza.md';
    const with_ = { ...all, [path]: design };
    const answer = await change('needs', 'B-1', { size: 'M' }, with_);
    expect(answer).toMatchObject({ outcome: 'changed', key: 'B-1', place: 1, path });
    expect(textOf(answer)).toBe(design.replace('size: S', 'size: M'));
    const added = await add('needs', { title: 'Two', size: 'S' }, undefined, with_);
    expect(added).toMatchObject({ outcome: 'changed', key: 'B-2', place: 2, path });
    expect(textOf(added)).toMatch(
      /- size: S\n\n<!-- stanza: #n\d{9} -->\n### B-2: Two\n\n- size: S\n\n<!-- stanza: #mmmm/,
    );
  });

  it('changes the front matter of a document that is a record, and makes a new one', async () => {
    const answer = await change('decisions', '0004', { status: 'done' });
    expect(answer).toMatchObject({ outcome: 'changed', path: 'documents/0004-four.stanza.md' });
    expect(textOf(answer)).toBe(DECISION.replace('status: "open"', 'status: "done"'));
    expect((await change('decisions', '0004', { status: 'never' })).outcome).toBe('unfit');

    const added = await add('decisions', { title: 'Five things', status: 'open' });
    expect(added).toMatchObject({
      outcome: 'changed',
      key: '0005',
      place: 2,
      path: 'documents/0005-five-things.stanza.md',
    });
    expect(textOf(added)).toMatch(
      /number: "0005"\nstatus: "open"\n---\n\n.*\n# Five things\n\n.*\n## Why\n$/,
    );
    expect(messageOf(await add('decisions', { status: 'open' }))).toMatch(/needs a title/);
    expect(messageOf(await add('decisions', { title: 'A' }, 'documents/x.stanza.md'))).toMatch(
      /does not go into a document/,
    );
  });

  it('lists a new document in a project that lists its documents', async () => {
    const listed = PROJECT.replace(
      "stylesheet: 's.yaml'\n",
      "stylesheet: 's.yaml'\ndocuments:\n  - documents/open.stanza.md\n",
    );
    const answer = await add('decisions', { title: 'Five', status: 'open' }, undefined, {
      ...all,
      'stanza.yaml': listed,
    });
    expect(paths(answer)).toEqual(['documents/0005-five.stanza.md', 'stanza.yaml']);
  });
});

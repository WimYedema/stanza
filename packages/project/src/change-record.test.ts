import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  addRecord,
  changeRecord,
  loadProject,
  type LoadedProject,
  type ProjectStorage,
  type RecordAnswer,
} from './index.js';
import { memoryStorage } from './memory-storage.testing.js';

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
      files: [],
    });
    expect(memory.texts.size + memory.written.size).toBe(0);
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

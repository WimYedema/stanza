import { describe, expect, it } from 'vitest';
import { formatDocuments, formatProject } from './format.js';
import { exampleProject, memoryStorage } from './memory-storage.testing.js';

const FRONT = '---\nkeimeno-format: 1\ntitle: "T"\n---\n\n';
const status = (result: Awaited<ReturnType<typeof formatProject>>): string[] =>
  result.files.map((f) => `${f.path}: ${f.status}`);

describe('formatProject', () => {
  it('leaves a canonical project untouched', async () => {
    const storage = memoryStorage(exampleProject());
    const result = await formatProject(storage, { check: false });
    expect(status(result)).toEqual([
      'documents/introduction.k.md: unchanged',
      'documents/reference.k.md: unchanged',
    ]);
    expect(result.diagnostics).toEqual([]);
    expect(storage.texts.size).toBe(0);
    expect(storage.written.size).toBe(0);
  });

  it('rewrites a document that is not canonical, and not the others', async () => {
    const storage = memoryStorage({
      ...exampleProject(),
      'a.k.md': `${FRONT}* one\n* two\n\n1. first\n2. second\n`,
    });
    const result = await formatProject(storage, { check: false });
    expect(status(result)[0]).toBe('a.k.md: changed');
    expect([...storage.texts.keys()]).toEqual(['a.k.md']);
    expect(storage.texts.get('a.k.md')).toBe(`${FRONT}- one\n- two\n\n1. first\n1. second\n`);
  });

  it('turns CRLF line endings and a BOM into the canonical form', async () => {
    const canonical = `${FRONT}Some text.\n`;
    const storage = memoryStorage({
      'a.k.md': `\uFEFF${canonical.replace(/\n/g, '\r\n')}`,
    });
    const result = await formatProject(storage, { check: false });
    expect(status(result)).toEqual(['a.k.md: changed']);
    expect(storage.texts.get('a.k.md')).toBe(canonical);
  });

  it('writes nothing when only checking, but still reports the change', async () => {
    const storage = memoryStorage({ 'a.k.md': `${FRONT}* one\n` });
    const result = await formatProject(storage, { check: true });
    expect(status(result)).toEqual(['a.k.md: changed']);
    expect(storage.texts.size).toBe(0);
  });

  it('formats twice with the same result', async () => {
    const first = memoryStorage({ 'a.k.md': `${FRONT}* one\n  * two\n\n**x**   y\n` });
    await formatProject(first, { check: false });
    const once = first.texts.get('a.k.md') ?? '';
    const second = memoryStorage({ 'a.k.md': once });
    const result = await formatProject(second, { check: false });
    expect(status(result)).toEqual(['a.k.md: unchanged']);
    expect(second.texts.size).toBe(0);
  });

  it('refuses a document with something the model cannot keep, and leaves it alone', async () => {
    const storage = memoryStorage({
      'a.k.md': `${FRONT}Text.\n\n<div>raw</div>\n\n<!-- keimeno: widths="30 70" -->\nNot a table\n`,
    });
    const result = await formatProject(storage, { check: false });
    expect(status(result)).toEqual(['a.k.md: refused']);
    expect(result.diagnostics.map((d) => [d.file, d.code])).toEqual([
      ['a.k.md', 'html-unsupported'],
      ['a.k.md', 'widths-not-table'],
    ]);
    expect(storage.texts.size).toBe(0);
  });

  it('does not need the project file to be in order', async () => {
    const storage = memoryStorage({
      'keimeno.yaml': 'not: [valid',
      'a.k.md': `${FRONT}* one\n`,
    });
    const result = await formatProject(storage, { check: false });
    expect(status(result)).toEqual(['a.k.md: changed']);
  });

  it('reports a document that cannot be read and carries on', async () => {
    const storage = memoryStorage({ 'a.k.md': `${FRONT}* one\n`, 'b.k.md': `${FRONT}* one\n` }, [
      'a.k.md',
    ]);
    const result = await formatProject(storage, { check: false });
    expect(status(result)).toEqual(['b.k.md: changed']);
    expect(result.diagnostics.map((d) => [d.file, d.code])).toEqual([
      ['a.k.md', 'file-unreadable'],
    ]);
  });
});

describe('formatDocuments', () => {
  it.each(['unreadable', 'lossy', 'duplicate'])(
    'refuses reference fixes when the project snapshot is %s',
    async (kind) => {
      const source = `${FRONT}[See](old.k.md#aaaaaaaaaa)\n`;
      const target = `${FRONT}<!-- keimeno: #aaaaaaaaaa -->\n# Target\n`;
      const storage = memoryStorage(
        {
          'source.k.md': source,
          'target.k.md': target,
          'other.k.md':
            kind === 'lossy'
              ? `${FRONT}> unsupported\n`
              : kind === 'duplicate'
                ? target
                : `${FRONT}Other\n`,
        },
        kind === 'unreadable' ? ['other.k.md'] : [],
      );
      const result = await formatProject(storage, {
        check: false,
        fixReferences: true,
        files: ['source.k.md'],
      });
      expect(result.diagnostics.some((d) => d.severity === 'error')).toBe(true);
      expect(result.files).toEqual([]);
      expect(storage.texts.size).toBe(0);
    },
  );
  it('fixes stale paths only on request, respects selection and is deterministic', async () => {
    const original = `${FRONT}[See](old.k.md#aaaaaaaaaa)\n`;
    const storage = memoryStorage({
      'source.k.md': original,
      'unselected.k.md': original,
      'target.k.md': `${FRONT}<!-- keimeno: #aaaaaaaaaa -->\n# Target\n`,
    });
    await formatProject(storage, { check: false, files: ['source.k.md'] });
    expect(storage.texts.size).toBe(0);
    const checked = await formatProject(storage, {
      check: true,
      files: ['source.k.md'],
      fixReferences: true,
    });
    expect(checked.files).toMatchObject([{ path: 'source.k.md', status: 'changed' }]);
    expect(storage.texts.size).toBe(0);
    await formatProject(storage, {
      check: false,
      files: ['source.k.md'],
      fixReferences: true,
    });
    expect([...storage.texts.keys()]).toEqual(['source.k.md']);
    const fixed = storage.texts.get('source.k.md') ?? '';
    expect(fixed).toBe(original.replace('old.k.md', 'target.k.md'));
    const again = memoryStorage({
      'source.k.md': fixed,
      'target.k.md': `${FRONT}<!-- keimeno: #aaaaaaaaaa -->\n# Target\n`,
    });
    expect(
      (await formatProject(again, { check: true, fixReferences: true })).files.every(
        (file) => file.status === 'unchanged',
      ),
    ).toBe(true);
  });
  it('reserves IDs in unselected documents but writes only the selected file', async () => {
    const storage = memoryStorage({
      'a.k.md': `${FRONT}# New\n`,
      'b.k.md': `${FRONT}<!-- keimeno: #aaaaaaaaaa -->\n# Existing\n`,
    });
    const candidates = ['aaaaaaaaaa', 'bbbbbbbbbb'];
    const result = await formatProject(storage, {
      check: false,
      files: ['a.k.md'],
      generateId: () => candidates.shift() ?? 'bbbbbbbbbb',
    });
    expect(result.files).toEqual([{ path: 'a.k.md', status: 'changed', assigned: 1, keys: 0 }]);
    expect([...storage.texts.keys()]).toEqual(['a.k.md']);
    expect(storage.texts.get('a.k.md')).toContain('#bbbbbbbbbb');
  });

  it('does not assign IDs when an unselected document cannot be read', async () => {
    const storage = memoryStorage({ 'a.k.md': `${FRONT}# New\n`, 'b.k.md': `${FRONT}# Other\n` }, [
      'b.k.md',
    ]);
    const result = await formatProject(storage, {
      check: false,
      files: ['a.k.md'],
      generateId: () => 'aaaaaaaaaa',
    });
    expect(result.diagnostics.map((d) => d.code)).toEqual(['file-unreadable', 'ids-not-assigned']);
    expect(storage.texts.size).toBe(0);
  });

  it('refuses a missing selection before writing any file', async () => {
    const storage = memoryStorage({ 'a.k.md': `${FRONT}* one\n` });
    const result = await formatProject(storage, {
      check: false,
      files: ['a.k.md', 'missing.k.md'],
    });
    expect(result.files).toEqual([]);
    expect(result.diagnostics.map((d) => d.code)).toEqual(['invalid-selection']);
    expect(storage.texts.size).toBe(0);
  });

  it('formats only the given documents', async () => {
    const storage = memoryStorage({
      'a.k.md': `${FRONT}* one\n`,
      'b.k.md': `${FRONT}* one\n`,
    });
    const result = await formatDocuments(storage, ['b.k.md'], { check: false });
    expect(status({ ...result })).toEqual(['b.k.md: changed']);
    expect([...storage.texts.keys()]).toEqual(['b.k.md']);
  });
});

describe('formatProject with generateId', () => {
  const A = 'aaaaaaaaaa';
  const B = 'bbbbbbbbbb';
  const C = 'cccccccccc';
  const D = 'dddddddddd';
  const doc = (body: string): string => `${FRONT}${body}`;
  const TABLE = '| A | B |\n| - | - |\n| 1 | 2 |\n';
  /** Gives the IDs in order, and the last one again and again. */
  const generator = (...ids: string[]): { generate: () => string; calls: () => number } => {
    let calls = 0;
    return {
      generate: () => ids[Math.min(calls++, ids.length - 1)] ?? '',
      calls: () => calls,
    };
  };
  const ids = (storage: ReturnType<typeof memoryStorage>, path: string): string[] =>
    [...(storage.texts.get(path) ?? '').matchAll(/<!-- keimeno: #(\w+)/g)].map((m) => m[1] ?? '');

  it('gives headings and tables without an ID a new one, in document order', async () => {
    const storage = memoryStorage({ 'a.k.md': doc(`# One\n\n## Two\n\n${TABLE}`) });
    const { generate } = generator(A, B, C);
    const result = await formatProject(storage, { check: false, generateId: generate });
    expect(result.files).toEqual([{ path: 'a.k.md', status: 'changed', assigned: 3, keys: 0 }]);
    expect(ids(storage, 'a.k.md')).toEqual([A, B, C]);
    expect(storage.texts.get('a.k.md')).toContain(`<!-- keimeno: #${A} -->\n# One`);
    expect(result.diagnostics).toEqual([]);
  });

  it('keeps the IDs that exist, and changes nothing on a second run', async () => {
    const storage = memoryStorage({
      'a.k.md': doc(`<!-- keimeno: #${D} -->\n# One\n\n## Two\n`),
    });
    const first = generator(A);
    await formatProject(storage, { check: false, generateId: first.generate });
    expect(ids(storage, 'a.k.md')).toEqual([D, A]);

    const again = memoryStorage({ 'a.k.md': storage.texts.get('a.k.md') ?? '' });
    const second = generator(B);
    const result = await formatProject(again, { check: false, generateId: second.generate });
    expect(result.files).toEqual([{ path: 'a.k.md', status: 'unchanged', assigned: 0, keys: 0 }]);
    expect(again.texts.size).toBe(0);
    expect(second.calls()).toBe(0);
  });

  it('adds no IDs without a generator', async () => {
    const storage = memoryStorage({ 'a.k.md': doc('# One\n') });
    const result = await formatProject(storage, { check: false });
    expect(result.files).toEqual([{ path: 'a.k.md', status: 'unchanged', assigned: 0, keys: 0 }]);
  });

  it('only counts the missing IDs when checking, and writes nothing', async () => {
    const storage = memoryStorage({ 'a.k.md': doc(`# One\n\n${TABLE}`) });
    const result = await formatProject(storage, {
      check: true,
      generateId: generator(A, B).generate,
    });
    expect(result.files).toEqual([{ path: 'a.k.md', status: 'changed', assigned: 2, keys: 0 }]);
    expect(storage.texts.size).toBe(0);
  });

  it('keeps new IDs unique across documents, including documents that are refused', async () => {
    const storage = memoryStorage({
      'a.k.md': doc('# One\n'),
      'b.k.md': doc('# Two\n'),
      'c.k.md': doc(`<!-- keimeno: #${C} -->\n# Three\n\n<div>raw</div>\n`),
      'd.k.md': doc(`<!-- keimeno: #${D} -->\n# Four\n`),
    });
    // The first candidates are taken by an existing ID, and by the document before.
    const { generate } = generator(C, D, A, A, B);
    const result = await formatProject(storage, { check: false, generateId: generate });
    expect(result.files.map((f) => `${f.path}: ${f.status} ${String(f.assigned)}`)).toEqual([
      'a.k.md: changed 1',
      'b.k.md: changed 1',
      'c.k.md: refused 0',
      'd.k.md: unchanged 0',
    ]);
    expect(ids(storage, 'a.k.md')).toEqual([A]);
    expect(ids(storage, 'b.k.md')).toEqual([B]);
    expect(storage.texts.has('c.k.md')).toBe(false);
  });

  it('assigns nothing when a document cannot be read, and still formats the others', async () => {
    const storage = memoryStorage({ 'a.k.md': doc('# One\n'), 'b.k.md': doc('* one\n') }, [
      'a.k.md',
    ]);
    const { generate, calls } = generator(A);
    const result = await formatProject(storage, { check: false, generateId: generate });
    expect(result.files).toEqual([{ path: 'b.k.md', status: 'changed', assigned: 0, keys: 0 }]);
    expect(result.diagnostics.map((d) => [d.file, d.code])).toEqual([
      ['a.k.md', 'file-unreadable'],
      ['a.k.md', 'ids-not-assigned'],
    ]);
    expect(calls()).toBe(0);
  });

  it('leaves a document alone when no unused ID can be found', async () => {
    const storage = memoryStorage({
      'a.k.md': doc(`<!-- keimeno: #${A} -->\n# One\n\n## Two\n`),
    });
    const result = await formatProject(storage, {
      check: false,
      generateId: generator(A).generate,
    });
    expect(result.files).toEqual([{ path: 'a.k.md', status: 'refused', assigned: 0, keys: 0 }]);
    expect(result.diagnostics.map((d) => d.code)).toEqual(['id-generation-failed']);
    expect(storage.texts.size).toBe(0);
  });

  it('reports an ID that is used twice in a document, and still adds the missing ones', async () => {
    const storage = memoryStorage({
      'a.k.md': doc(
        `<!-- keimeno: #${A} -->\n# One\n\n<!-- keimeno: #${A} -->\n## Two\n\n### Three\n`,
      ),
    });
    const result = await formatProject(storage, {
      check: false,
      generateId: generator(B).generate,
    });
    expect(result.files).toEqual([{ path: 'a.k.md', status: 'changed', assigned: 1, keys: 0 }]);
    expect(result.diagnostics.map((d) => [d.file, d.code])).toEqual([['a.k.md', 'duplicate-id']]);
    expect(ids(storage, 'a.k.md')).toEqual([A, A, B]);
  });
});

describe('formatProject with record types (ADR 0108)', () => {
  const project = `keimeno-format: 1
stylesheet: s.yaml
record-types:
  risk:
    fields:
      title: { label: 'Risk', type: text }
`;
  const table = `${FRONT}<!-- keimeno: #rk7c2m9x4a type="risk" -->\n| title |\n| --- |\n| Flood |\n`;

  it('writes the labels of the fields into the header', async () => {
    const storage = memoryStorage({ 'keimeno.yaml': project, 'a.k.md': table });
    const result = await formatProject(storage, { check: false });
    expect(result.files).toEqual([{ path: 'a.k.md', status: 'changed', assigned: 0, keys: 0 }]);
    expect(storage.texts.get('a.k.md')).toContain('| Risk |\n| --- |\n| Flood |');
  });

  it('gives each row a key with generateId, and counts what is missing with check', async () => {
    const storage = memoryStorage({ 'keimeno.yaml': project, 'a.k.md': table });
    const generateId = (): string => 'k7m2q9x4zb';
    const checked = await formatProject(storage, { check: true, generateId });
    expect(checked.files).toEqual([{ path: 'a.k.md', status: 'changed', assigned: 0, keys: 1 }]);
    expect(storage.texts.size).toBe(0);
    await formatProject(storage, { check: false, generateId });
    expect(storage.texts.get('a.k.md')).toContain(
      '| Risk | key |\n| --- | --- |\n| Flood | k7m2q9x4zb |',
    );
  });

  it('leaves typed tables as they are when keimeno.yaml has errors', async () => {
    const storage = memoryStorage({ 'keimeno.yaml': `${project}bogus: 1\n`, 'a.k.md': table });
    const result = await formatProject(storage, { check: true });
    expect(result.files).toEqual([{ path: 'a.k.md', status: 'unchanged', assigned: 0, keys: 0 }]);
  });
});

describe('formatProject with data files that Stanza owns (ADR 0112)', () => {
  const project = (owned: boolean) => `keimeno-format: 1
stylesheet: s.yaml
record-types:
  risk:
    fields:
      title: { type: text }
      cost: { type: number }
data:
  risks: { source: 'data/risks.yaml', type: risk${owned ? ', owned: true' : ''} }
  costs: { source: 'data/costs.csv', type: risk }
`;
  const RISKS = "- cost: '12'\n  title: Flood\n";
  const COSTS = 'cost;title\n12;Flood\n';
  const files = (owned: boolean) => ({
    'keimeno.yaml': project(owned),
    'data/risks.yaml': RISKS,
    'data/costs.csv': COSTS,
  });

  it('writes an owned file in its normal form, and never a file it does not own', async () => {
    const storage = memoryStorage(files(true));
    const result = await formatProject(storage, { check: false });
    expect(result.diagnostics).toEqual([]);
    expect(result.files).toEqual([
      { path: 'data/risks.yaml', status: 'changed', assigned: 0, keys: 0, dataFile: true },
    ]);
    expect([...storage.texts.keys()]).toEqual(['data/risks.yaml']);
    expect(storage.texts.get('data/risks.yaml')).toBe('- title: Flood\n  cost: 12\n');
  });

  it('gives each record a key with generateId', async () => {
    const storage = memoryStorage(files(true));
    const result = await formatProject(storage, { check: false, generateId: () => 'k7m2q9x4zb' });
    expect(result.files[0]?.keys).toBe(1);
    expect(storage.texts.get('data/risks.yaml')).toBe(
      '- key: k7m2q9x4zb\n  title: Flood\n  cost: 12\n',
    );
  });

  it('reports an owned file that is not in normal form with check, and writes nothing', async () => {
    const storage = memoryStorage(files(true));
    const result = await formatProject(storage, { check: true });
    expect(result.diagnostics.map((d) => [d.file, d.code])).toEqual([
      ['data/risks.yaml', 'data-file-not-canonical'],
    ]);
    expect(storage.texts.size).toBe(0);
    const canonical = memoryStorage({
      ...files(true),
      'data/risks.yaml': '- title: Flood\n  cost: 12\n',
    });
    expect((await formatProject(canonical, { check: true })).files).toEqual([
      { path: 'data/risks.yaml', status: 'unchanged', assigned: 0, keys: 0, dataFile: true },
    ]);
  });

  it('leaves data files alone when they are not owned, or a document is selected', async () => {
    const storage = memoryStorage(files(false));
    expect((await formatProject(storage, { check: true })).files).toEqual([]);
    const selected = memoryStorage({ ...files(true), 'a.k.md': `${FRONT}A.\n` });
    const result = await formatProject(selected, { check: false, files: ['a.k.md'] });
    expect(status(result)).toEqual(['a.k.md: unchanged']);
    expect(selected.texts.size).toBe(0);
  });

  it('refuses an owned file that cannot be read whole, and leaves it as it is', async () => {
    const storage = memoryStorage({
      ...files(true),
      'data/risks.yaml': '- title: Flood\n  cost: { amount: 12 }\n',
    });
    const result = await formatProject(storage, { check: false });
    expect(status(result)).toEqual(['data/risks.yaml: refused']);
    expect(result.diagnostics.map((d) => [d.file, d.code, d.line])).toEqual([
      ['data/risks.yaml', 'nested-value', 2],
    ]);
    expect(storage.texts.size).toBe(0);
  });
});

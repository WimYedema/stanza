import { describe, expect, it } from 'vitest';
import { loadProject } from './load.js';
import { exampleProject, memoryStorage } from './memory-storage.testing.js';
import { addDocument } from './new-document.js';

const SETTINGS = `stanza-format: 1
stylesheet: styles/default.yaml
metadata-fields:
  owner: { type: string }
record-types:
  adr:
    key: number
    fields:
      number: { type: text, sequence: '0000', required: true }
      status: { type: choice, values: [Proposed, Accepted], required: true }
      supersedes: { type: reference, to: adr }
document-types:
  adr:
    record: adr
    file-name: '{number}-{title}'
    sections:
      - { heading: 'Context', content: text }
      - { heading: 'Decision' }
      - { heading: 'Alternatives', required: false }
`;

const adr = (number: string, more = '', body = '## Context\n\nWhy.\n\n## Decision\n\nWhat.\n') =>
  `---\nstanza-format: 1\ntitle: "A"\ntype: "adr"\nnumber: "${number}"\nstatus: "Accepted"\n${more}---\n\n# A\n\n${body}`;

/** The example project's stylesheet with these settings and documents. */
function project(files: Record<string, string>, settings = SETTINGS) {
  const kept = Object.fromEntries(
    Object.entries(exampleProject()).filter(
      ([path]) => !path.endsWith('.stanza.md') && path !== 'stanza.yaml',
    ),
  );
  return memoryStorage({ ...kept, 'stanza.yaml': settings, ...files });
}

const problems = async (files: Record<string, string>, settings?: string) =>
  (await loadProject(project(files, settings))).diagnostics
    .filter((d) => d.code !== 'missing-id')
    .map((d) => `${d.file}: ${d.code}${d.path !== undefined ? ` @${d.path}` : ''}`);

describe('the documents of a type in a project (ADR 0109)', () => {
  it('accepts documents that follow their type, without reporting their fields as undeclared', async () => {
    expect(
      await problems({
        'documents/0001-a.stanza.md': adr('0001'),
        'documents/0002-b.stanza.md': adr('0002', 'supersedes: "0001"\n'),
        'documents/note.stanza.md': '---\nstanza-format: 1\ntitle: "Note"\n---\n\nText.\n',
      }),
    ).toEqual([]);
  });

  it('checks the sections, the type and the file name of each document', async () => {
    expect(
      await problems({
        'documents/0001-a.stanza.md': adr('0001', '', '## Decision\n\nWhat.\n'),
        'documents/0002-b.stanza.md': adr(
          '0002',
          '',
          '## Decision\n\n## Context\n\n```\ncode\n```\n',
        ),
        'documents/c.stanza.md': adr('0003'),
        'documents/d.stanza.md': '---\nstanza-format: 1\ntype: "policy"\n---\n\nText.\n',
      }),
    ).toEqual([
      'documents/0001-a.stanza.md: missing-section',
      'documents/0002-b.stanza.md: section-out-of-order @blocks[2]',
      'documents/0002-b.stanza.md: section-content @blocks[3]',
      'documents/c.stanza.md: file-name-mismatch @number',
      'documents/d.stanza.md: unknown-document-type @type',
    ]);
  });

  it('checks their records as a set, in the document of each', async () => {
    const found = await loadProject(
      project({
        'documents/0001-a.stanza.md': adr('0001'),
        'documents/0001-b.stanza.md': adr('0001', 'supersedes: "0042"\n').replace(
          'Accepted',
          'Maybe',
        ),
      }),
    );
    expect(
      found.diagnostics
        .filter((d) => d.code !== 'missing-id')
        .map((d) => `${d.file}: ${d.code} @${d.path ?? ''}: ${d.message}`),
    ).toEqual([
      'documents/0001-b.stanza.md: value-not-allowed @status: Status "Maybe" is not one of Proposed, Accepted.',
      'documents/0001-b.stanza.md: duplicate-key @number: documents/0001-a.stanza.md has the key "0001" as well.',
      'documents/0001-b.stanza.md: unknown-reference @supersedes: Supersedes "0042" names no record of adr.',
    ]);
    expect(found.data.map((set) => [set.name, set.catalogued, set.set.records.length])).toEqual([
      ['documents:adr', false, 2],
    ]);
  });

  it('is a set of the catalogue with documents: <type>', async () => {
    const settings = `${SETTINGS}data:\n  adrs: { documents: adr }\n  wrong: { documents: policy }\n`;
    const loaded = await loadProject(
      project({ 'documents/0001-a.stanza.md': adr('0001') }, settings),
    );
    expect(loaded.diagnostics.map((d) => `${d.code} @${d.path ?? ''}`)).toEqual([
      'unknown-document-type @data.wrong.documents',
    ]);
  });
});

describe('a new document of a type (ADR 0109)', () => {
  const bytes = (() => {
    let next = 0;
    return (): Uint8Array => Uint8Array.from({ length: 10 }, (_, i) => (i === 9 ? (next += 1) : i));
  })();

  it('gets the next number, the required sections and the file name of the type', async () => {
    const storage = project({ 'documents/0007-a.stanza.md': adr('0007') });
    const result = await addDocument(storage, {
      title: 'Records & keys',
      type: 'adr',
      randomBytes: bytes,
    });
    expect(result).toEqual({
      ok: true,
      document: 'documents/0008-records-keys.stanza.md',
      key: '0008',
    });
    const text = storage.texts.get('documents/0008-records-keys.stanza.md') ?? '';
    expect(text).toMatch(
      /^---\nstanza-format: 1\ntitle: "Records & keys"\ntype: "adr"\nnumber: "0008"\n---\n/,
    );
    expect(text.match(/^#+ .*$/gm)).toEqual(['# Records & keys', '## Context', '## Decision']);
  });

  it('says which types there are when the type is unknown, and writes nothing', async () => {
    const storage = project({});
    const before = new Map(storage.texts);
    expect(await addDocument(storage, { title: 'X', type: 'policy', randomBytes: bytes })).toEqual({
      ok: false,
      reason: 'unknown-type',
      types: ['adr'],
    });
    expect(storage.texts).toEqual(before);
  });
});

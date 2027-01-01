import { describe, expect, it } from 'vitest';
import { parseAnnotation, formatAnnotation } from './annotation.js';
import { parseBaseline, serializeBaseline } from './baseline.js';
import { parseDocument } from './parse.js';
import { parseProject } from './project.js';
import { serializeDocument } from './serialize.js';

const ID = 'k7m2q9x4zb';

describe('suppress in an annotation (ADR 0110)', () => {
  it('reads codes and reasons, and writes them back sorted', () => {
    const parsed = parseAnnotation(
      `<!-- stanza: #${ID} suppress="raw-color: an example; broken-reference: kept; see the note" -->`,
      3,
    );
    expect(parsed?.diagnostics).toEqual([]);
    expect(parsed?.annotation.suppress).toEqual([
      { code: 'raw-color', reason: 'an example' },
      { code: 'broken-reference', reason: 'kept; see the note' },
    ]);
    expect(formatAnnotation(parsed?.annotation ?? {})).toBe(
      `<!-- stanza: #${ID} suppress="broken-reference: kept; see the note; raw-color: an example" -->`,
    );
  });

  it('keeps a code without a reason, for the checks to report', () => {
    const parsed = parseAnnotation(`<!-- stanza: #${ID} suppress="raw-color; missing-id" -->`, 1);
    expect(parsed?.annotation.suppress).toEqual([
      { code: 'raw-color', reason: '' },
      { code: 'missing-id', reason: '' },
    ]);
    expect(formatAnnotation(parsed?.annotation ?? {})).toBe(
      `<!-- stanza: #${ID} suppress="missing-id; raw-color" -->`,
    );
  });

  it('escapes quotes in a reason', () => {
    const annotation = { suppress: [{ code: 'raw-color', reason: 'the "old" colour' }] };
    const line = formatAnnotation(annotation) ?? '';
    expect(line).toBe('<!-- stanza: suppress="raw-color: the &quot;old&quot; colour" -->');
    expect(parseAnnotation(line, 1)?.annotation).toEqual(annotation);
  });

  it('reports a code that is not one, and a code given twice', () => {
    const parsed = parseAnnotation(
      `<!-- stanza: suppress="Raw Color: x; raw-color: a; raw-color: b" -->`,
      2,
    );
    expect(parsed?.diagnostics.map((d) => [d.code, d.severity])).toEqual([
      ['annotation-invalid-suppress', 'error'],
      ['annotation-duplicate', 'warning'],
    ]);
    expect(parsed?.annotation.suppress).toEqual([{ code: 'raw-color', reason: 'a' }]);
  });

  it('is kept in the model and written back', () => {
    const text = [
      '---',
      'stanza-format: 1',
      '---',
      '',
      `<!-- stanza: #${ID} suppress="heading-level-skipped: a quoted outline" -->`,
      '### A heading',
      '',
      '- <!-- stanza: #a1b2c3d4e5 suppress="raw-color: in a list" -->',
      '  An item',
      '',
    ].join('\n');
    const parsed = parseDocument(text);
    expect(parsed.diagnostics).toEqual([]);
    expect(parsed.document.blocks[0]).toMatchObject({
      id: ID,
      suppress: [{ code: 'heading-level-skipped', reason: 'a quoted outline' }],
    });
    expect(serializeDocument(parsed.document)).toBe(text);
  });
});

describe('checks in stanza.yaml (ADR 0110)', () => {
  const base = 'stanza-format: 1\nstylesheet: s.yaml\n';

  it('reads the level of each check', () => {
    const result = parseProject(
      `${base}checks:\n  undeclared-field: error\n  raw-color: off\n  missing-id: info\n`,
    );
    expect(result.diagnostics).toEqual([]);
    expect(result.settings.checks).toEqual(
      new Map([
        ['undeclared-field', 'error'],
        ['raw-color', 'off'],
        ['missing-id', 'info'],
      ]),
    );
  });

  it('reports a code that is no check and a level that is not one of the four', () => {
    const result = parseProject(
      `${base}checks:\n  duplicate-id: off\n  no-such-code: off\n  raw-color: fatal\n`,
    );
    expect(result.diagnostics.map((d) => `${d.code}@${d.path ?? ''}`)).toEqual([
      'invalid-check@checks.duplicate-id',
      'invalid-check@checks.no-such-code',
      'invalid-check@checks.raw-color',
    ]);
    expect(result.diagnostics.map((d) => d.message)).toEqual([
      expect.stringContaining('problem of reading'),
      expect.stringContaining('no code of Stanza'),
      expect.stringContaining('found "fatal"'),
    ]);
    expect(result.settings.checks).toEqual(new Map());
  });
});

describe('the baseline (ADR 0110)', () => {
  const normal = [
    '# Written by "stanza validate --update-baseline". Accepted diagnostics, one per entry.',
    "'0001-a.stanza.md':",
    '  raw-color: 1',
    'documents/b.stanza.md:',
    '  broken-reference: [a1b2c3d4e5, k7m2q9x4zb]',
    "  missing-field: { count: 1, reason: 'A spike, with no decision; it''s open.' }",
    '  undeclared-field: { count: 2, ids: [k7m2q9x4zb] }',
    '',
  ].join('\n');

  it('reads counts, IDs and reasons', () => {
    const result = parseBaseline(normal);
    expect(result.diagnostics).toEqual([]);
    expect(result.baseline).toEqual(
      new Map([
        ['0001-a.stanza.md', new Map([['raw-color', { count: 1 }]])],
        [
          'documents/b.stanza.md',
          new Map<string, object>([
            ['broken-reference', { ids: ['a1b2c3d4e5', 'k7m2q9x4zb'] }],
            ['missing-field', { count: 1, reason: "A spike, with no decision; it's open." }],
            ['undeclared-field', { count: 2, ids: ['k7m2q9x4zb'] }],
          ]),
        ],
      ]),
    );
  });

  it('writes one normal form, sorted, whatever the order it was given in', () => {
    const { baseline } = parseBaseline(normal);
    const shuffled = new Map(
      [...baseline].reverse().map(([file, codes]) => [file, new Map([...codes].reverse())]),
    );
    expect(serializeBaseline(shuffled)).toBe(normal);
    expect(serializeBaseline(new Map())).toBe(`${normal.split('\n')[0] ?? ''}\n`);
  });

  it('accepts nothing when empty', () => {
    expect(parseBaseline('').baseline.size).toBe(0);
    expect(parseBaseline('# Only a comment.\n')).toEqual({ baseline: new Map(), diagnostics: [] });
  });

  it('reports what it cannot read', () => {
    const result = parseBaseline(
      [
        '../outside.md:',
        '  raw-color: 1',
        'a.stanza.md:',
        '  Raw Color: 1',
        '  raw-color: 0',
        '  missing-id: [not an id]',
        '  missing-field: { reason: x }',
        '  broken-reference: { count: 1, when: today }',
      ].join('\n'),
    );
    expect(result.diagnostics.map((d) => `${d.code}@${d.path ?? ''}`)).toEqual([
      'invalid-baseline@../outside.md',
      'invalid-baseline@a.stanza.md.Raw Color',
      'invalid-baseline@a.stanza.md.raw-color',
      'invalid-baseline@a.stanza.md.missing-id',
      'invalid-baseline@a.stanza.md.missing-field',
      'unknown-property@a.stanza.md.broken-reference.when',
    ]);
    expect(result.baseline).toEqual(
      new Map([['a.stanza.md', new Map([['broken-reference', { count: 1 }]])]]),
    );
  });
});

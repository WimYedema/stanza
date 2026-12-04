import { describe, expect, it } from 'vitest';
import { DIAGNOSTIC_CODES, checkCodes, codeKind } from './check-codes.js';
import {
  BASELINE_FILE,
  applyChecks,
  baselineOf,
  isCheckLevel,
  type Baseline,
  type CheckLevel,
  type FileDiagnostic,
} from './checks.js';
import type { NodeId } from './ids.js';

const DOC = 'documents/a.stanza.md';
const id = (text: string): NodeId => text as NodeId;

const diag = (code: string, more: Partial<FileDiagnostic> = {}): FileDiagnostic => ({
  file: DOC,
  severity: DIAGNOSTIC_CODES.get(code)?.level === 'warning' ? 'warning' : 'error',
  code,
  message: code,
  ...more,
});

const baseline = (entries: Record<string, Record<string, object>>): Baseline =>
  new Map(Object.entries(entries).map(([file, codes]) => [file, new Map(Object.entries(codes))]));

describe('the list of codes', () => {
  it('knows checks and problems of reading', () => {
    expect(codeKind('undeclared-field')).toBe('check');
    expect(codeKind('raw-color')).toBe('check');
    expect(codeKind('duplicate-id')).toBe('reading');
    expect(codeKind('file-unreadable')).toBe('reading');
    expect(codeKind('no-such-code')).toBe('reading');
  });

  it('keeps the checks of checks fixed, so they cannot hide', () => {
    for (const code of ['stale-baseline', 'unused-suppression', 'suppression-without-reason']) {
      expect(codeKind(code)).toBe('reading');
    }
  });

  it('lists the checks sorted', () => {
    const codes = checkCodes();
    expect(codes).toEqual([...codes].sort());
    expect(codes).toContain('broken-reference');
    expect(codes).not.toContain('invalid-yaml');
  });

  it('knows the four levels', () => {
    expect(['error', 'warning', 'info', 'off'].every(isCheckLevel)).toBe(true);
    expect(isCheckLevel('fatal')).toBe(false);
  });
});

describe('levels', () => {
  const levels = new Map<string, CheckLevel>([
    ['undeclared-field', 'error'],
    ['raw-color', 'off'],
    ['heading-level-skipped', 'info'],
    ['duplicate-id', 'off'],
  ]);

  it('changes the level of a check, and leaves out one that is off', () => {
    const result = applyChecks(
      [diag('undeclared-field'), diag('raw-color'), diag('heading-level-skipped')],
      { levels },
    );
    expect(result.shown.map((d) => [d.code, d.severity])).toEqual([
      ['undeclared-field', 'error'],
      ['heading-level-skipped', 'info'],
    ]);
  });

  it('never changes a problem of reading', () => {
    const result = applyChecks([diag('duplicate-id')], { levels });
    expect(result.shown.map((d) => [d.code, d.severity])).toEqual([['duplicate-id', 'error']]);
  });

  it('shows everything as raised when the project sets nothing', () => {
    const all = [diag('undeclared-field'), diag('duplicate-id')];
    expect(applyChecks(all).shown).toEqual(all);
  });
});

describe('the baseline', () => {
  it('accepts diagnostics by the IDs of their blocks', () => {
    const result = applyChecks(
      [
        diag('broken-reference', { nodeId: id('k3m9x2p7qa') }),
        diag('broken-reference', { nodeId: id('b2') }),
      ],
      { baseline: baseline({ [DOC]: { 'broken-reference': { ids: ['k3m9x2p7qa'] } } }) },
    );
    expect(result.accepted.map((d) => d.nodeId)).toEqual(['k3m9x2p7qa']);
    expect(result.shown.map((d) => d.nodeId)).toEqual(['b2']);
    expect(result.stale).toBe(0);
  });

  it('accepts diagnostics without a block by a count', () => {
    const result = applyChecks([diag('missing-field'), diag('missing-field')], {
      baseline: baseline({ [DOC]: { 'missing-field': { count: 2 } } }),
    });
    expect(result.accepted).toHaveLength(2);
    expect(result.shown).toEqual([]);
  });

  it('shows them all when there are more than the count accepts', () => {
    const result = applyChecks([diag('missing-field'), diag('missing-field')], {
      baseline: baseline({ [DOC]: { 'missing-field': { count: 1 } } }),
    });
    expect(result.accepted).toEqual([]);
    expect(result.shown.map((d) => d.code)).toEqual(['missing-field', 'missing-field']);
    expect(result.stale).toBe(0);
  });

  it('reports an entry with a count that can be lowered as information', () => {
    const result = applyChecks([diag('missing-field')], {
      baseline: baseline({ [DOC]: { 'missing-field': { count: 3 } } }),
    });
    expect(result.accepted).toHaveLength(1);
    expect(result.stale).toBe(1);
    expect(result.shown).toEqual([
      expect.objectContaining({
        file: BASELINE_FILE,
        severity: 'info',
        code: 'stale-baseline',
        path: `${DOC}.missing-field`,
      }),
    ]);
  });

  it('reports an entry that matches nothing, and an ID that is gone', () => {
    const result = applyChecks([diag('broken-reference', { nodeId: id('a1') })], {
      baseline: baseline({
        [DOC]: { 'broken-reference': { ids: ['a1', 'gone'] }, 'raw-color': { count: 1 } },
      }),
    });
    expect(result.accepted).toHaveLength(1);
    expect(result.stale).toBe(2);
    expect(result.shown.map((d) => d.message)).toEqual([
      expect.stringContaining('more of broken-reference'),
      expect.stringContaining('raw-color'),
    ]);
  });

  it('never accepts a problem of reading', () => {
    const result = applyChecks([diag('duplicate-id', { nodeId: id('a1') })], {
      baseline: baseline({ [DOC]: { 'duplicate-id': { ids: ['a1'] } } }),
    });
    expect(result.accepted).toEqual([]);
    expect(result.shown.map((d) => d.code)).toEqual(['duplicate-id', 'stale-baseline']);
  });

  it('matches after the levels: a check that is off is not accepted', () => {
    const result = applyChecks([diag('raw-color')], {
      levels: new Map([['raw-color', 'off']]),
      baseline: baseline({ [DOC]: { 'raw-color': { count: 1 } } }),
    });
    expect(result.shown.map((d) => d.code)).toEqual(['stale-baseline']);
  });

  it('reports entries of the files that were checked only', () => {
    const result = applyChecks([], {
      baseline: baseline({ 'documents/b.stanza.md': { 'raw-color': { count: 1 } } }),
      files: new Set([DOC]),
    });
    expect(result.shown).toEqual([]);
  });

  it('suppresses with an entry that has a reason, and warns when it suppresses nothing', () => {
    const result = applyChecks([diag('missing-field')], {
      baseline: baseline({
        [DOC]: {
          'missing-field': { count: 1, reason: 'A spike, with no decision yet.' },
          'raw-color': { count: 1, reason: 'Kept for now.' },
        },
      }),
    });
    expect(result.suppressed).toHaveLength(1);
    expect(result.accepted).toEqual([]);
    expect(result.stale).toBe(0);
    expect(result.shown.map((d) => [d.code, d.severity])).toEqual([
      ['unused-suppression', 'warning'],
    ]);
  });

  it('warns about an entry whose reason is empty', () => {
    const result = applyChecks([diag('missing-field')], {
      baseline: baseline({ [DOC]: { 'missing-field': { count: 1, reason: ' ' } } }),
    });
    expect(result.shown.map((d) => d.code)).toEqual(['suppression-without-reason']);
  });
});

describe('suppressions on blocks', () => {
  it('suppress one code on one block', () => {
    const result = applyChecks(
      [
        diag('broken-reference', { nodeId: id('a1') }),
        diag('broken-reference', { nodeId: id('b2') }),
        diag('missing-id', { nodeId: id('a1') }),
      ],
      {
        suppressions: [
          { file: DOC, nodeId: id('a1'), code: 'broken-reference', reason: 'An example.' },
        ],
      },
    );
    expect(result.suppressed.map((d) => [d.code, d.nodeId])).toEqual([['broken-reference', 'a1']]);
    expect(result.shown.map((d) => [d.code, d.nodeId])).toEqual([
      ['broken-reference', 'b2'],
      ['missing-id', 'a1'],
    ]);
  });

  it('warn when there is no reason, and then suppress nothing', () => {
    const result = applyChecks([diag('broken-reference', { nodeId: id('a1') })], {
      suppressions: [
        { file: DOC, nodeId: id('a1'), code: 'broken-reference', reason: '', line: 4 },
      ],
    });
    expect(result.suppressed).toEqual([]);
    expect(result.shown.map((d) => d.code)).toEqual([
      'broken-reference',
      'suppression-without-reason',
    ]);
    expect(result.shown[1]).toMatchObject({
      file: DOC,
      nodeId: 'a1',
      line: 4,
      severity: 'warning',
    });
  });

  it('warn when they suppress nothing, or name a code that is no check', () => {
    const result = applyChecks([diag('duplicate-id', { nodeId: id('a1') })], {
      suppressions: [
        { file: DOC, nodeId: id('a1'), code: 'raw-color', reason: 'Fine.' },
        { file: DOC, nodeId: id('a1'), code: 'duplicate-id', reason: 'Fine.' },
        { file: DOC, nodeId: id('a1'), code: 'no-such-code', reason: 'Fine.' },
      ],
    });
    expect(result.shown.map((d) => d.code)).toEqual([
      'duplicate-id',
      'unused-suppression',
      'unused-suppression',
      'unused-suppression',
    ]);
    expect(result.shown.map((d) => d.message).slice(1)).toEqual([
      expect.stringContaining('suppresses nothing'),
      expect.stringContaining('no check'),
      expect.stringContaining('no code of Stanza'),
    ]);
  });

  it('come before the baseline', () => {
    const result = applyChecks([diag('broken-reference', { nodeId: id('a1') })], {
      suppressions: [
        { file: DOC, nodeId: id('a1'), code: 'broken-reference', reason: 'An example.' },
      ],
      baseline: baseline({ [DOC]: { 'broken-reference': { ids: ['a1'] } } }),
    });
    expect(result.suppressed).toHaveLength(1);
    expect(result.shown.map((d) => d.code)).toEqual(['stale-baseline']);
  });
});

describe('writing the baseline', () => {
  it('holds every diagnostic of a check found now, by ID or by count, sorted', () => {
    const written = baselineOf([
      diag('broken-reference', { nodeId: id('zz') }),
      diag('broken-reference', { nodeId: id('aa') }),
      diag('broken-reference', { nodeId: id('aa') }),
      diag('missing-field'),
      diag('missing-field'),
      diag('duplicate-id', { nodeId: id('aa') }),
    ]);
    expect(written).toEqual(
      baseline({
        [DOC]: { 'broken-reference': { ids: ['aa', 'zz'] }, 'missing-field': { count: 2 } },
      }),
    );
  });

  it('leaves out checks that are off and diagnostics suppressed on a block', () => {
    const written = baselineOf(
      [diag('raw-color'), diag('broken-reference', { nodeId: id('a1') })],
      {
        levels: new Map([['raw-color', 'off']]),
        suppressions: [{ file: DOC, nodeId: id('a1'), code: 'broken-reference', reason: 'Fine.' }],
      },
    );
    expect(written.size).toBe(0);
  });

  it('keeps the reasons of entries that still match, and drops the rest', () => {
    const written = baselineOf([diag('missing-field')], {
      baseline: baseline({
        [DOC]: {
          'missing-field': { count: 4, reason: 'A spike.' },
          'raw-color': { count: 1, reason: 'Kept.' },
        },
      }),
    });
    expect(written).toEqual(
      baseline({ [DOC]: { 'missing-field': { count: 1, reason: 'A spike.' } } }),
    );
  });

  it('keeps the entries of files that were not checked', () => {
    const other = 'documents/b.stanza.md';
    const written = baselineOf([diag('missing-field', { file: other })], {
      baseline: baseline({ [DOC]: { 'raw-color': { count: 1 } } }),
      files: new Set([other]),
    });
    expect(written).toEqual(
      baseline({
        [DOC]: { 'raw-color': { count: 1 } },
        [other]: { 'missing-field': { count: 1 } },
      }),
    );
  });
});

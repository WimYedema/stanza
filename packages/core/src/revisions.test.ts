import { describe, expect, it } from 'vitest';
import { revisionRecords } from './revisions.js';

/** The revisions from the version tags of Git (ADR 0173). */

const values = (tags: Parameters<typeof revisionRecords>[0]) =>
  revisionRecords(tags).map((record) => Object.fromEntries(record.values));

describe('the revisions of a project (ADR 0173)', () => {
  it('keeps the version tags, without a leading v, newest first', () => {
    expect(
      values([
        { name: 'v1.0', date: '2026-01-10', change: 'First release' },
        { name: 'draft-for-ada', date: '2026-02-01', change: 'Not a version' },
        { name: '1.10', date: '2026-03-05', change: 'More' },
        { name: 'v1.2', date: '2026-03-05', change: '' },
      ]),
    ).toEqual([
      { version: '1.10', date: '2026-03-05', change: 'More' },
      { version: '1.2', date: '2026-03-05' },
      { version: '1.0', date: '2026-01-10', change: 'First release' },
    ]);
  });

  it('gives none for no tags', () => {
    expect(revisionRecords([])).toEqual([]);
  });
});

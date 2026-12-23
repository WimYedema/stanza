import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import type { VersionTag } from '@stanza/core';
import { buildProject } from './build.js';
import { loadProject } from './load.js';
import { exampleProject, memoryStorage } from './memory-storage.testing.js';
import { plainDataSets } from './views.js';
import { parseVersionTags, VERSION_TAG_ARGS } from './version-tags.js';

/** The revision history from Git (ADR 0173). */

const SETTINGS = `stanza-format: 1
stylesheet: styles/default.yaml
documents:
  - documents/report.stanza.md
`;

const REPORT = `---
stanza-format: 1
title: "Report"
---

<!-- stanza: #v4k8p2m7qa -->
\`\`\`stanza-view
data: revisions
fields: [version, date, change]
\`\`\`
`;

const TAGS: readonly VersionTag[] = [
  { name: 'v1.0', date: '2026-01-10', change: 'First release' },
  { name: 'v1.1', date: '2026-02-20', change: 'Adds the glossary' },
];

/** A project whose Git has some tags, or none: `outside` is a project outside Git. */
function project(
  report = REPORT,
  tags: readonly VersionTag[] | 'outside' = TAGS,
  settings = SETTINGS,
) {
  const kept = Object.fromEntries(
    Object.entries(exampleProject()).filter(
      ([path]) => !path.endsWith('.stanza.md') && path !== 'stanza.yaml',
    ),
  );
  const storage = memoryStorage({
    ...kept,
    'stanza.yaml': settings,
    'documents/report.stanza.md': report,
  });
  let asked = 0;
  return {
    storage: Object.assign(storage, {
      versionTags: () => {
        asked += 1;
        return Promise.resolve(tags === 'outside' ? undefined : tags);
      },
    }),
    asked: () => asked,
  };
}

describe('reading the tags of Git (ADR 0173)', () => {
  it('lists the tags in the history of HEAD, with their date and message', () => {
    expect(VERSION_TAG_ARGS).toContain('--merged=HEAD');
    expect(
      parseVersionTags(
        'v1.0\u00001768003200\u0000First release\nbroken line\nv1.1\u00001771545600\u0000\n',
      ),
    ).toEqual([
      { name: 'v1.0', date: '2026-01-10', change: 'First release' },
      { name: 'v1.1', date: '2026-02-20', change: '' },
    ]);
  });
});

describe('the set revisions (ADR 0173)', () => {
  it('is there for a view of it, from the tags, newest first', async () => {
    const { storage, asked } = project();
    const loaded = await loadProject(storage);
    const set = plainDataSets(loaded.data).find((each) => each.name === 'revisions');
    expect(set?.records.map((record) => record.values['version'])).toEqual(['1.1', '1.0']);
    expect(asked()).toBe(1);
    expect(loaded.diagnostics.filter((d) => d.severity !== 'info')).toEqual([]);
  });

  it('reads Git only when a document shows the revisions', async () => {
    const { storage, asked } = project('---\nstanza-format: 1\ntitle: "Report"\n---\n\nText.\n');
    const loaded = await loadProject(storage);
    expect(loaded.data.some((each) => each.name === 'revisions')).toBe(false);
    expect(asked()).toBe(0);
  });

  it('is empty with a note outside Git, or with no version tag', async () => {
    for (const tags of ['outside', []] as const) {
      const { storage } = project(REPORT, tags);
      const loaded = await loadProject(storage);
      expect(loaded.diagnostics.filter((d) => d.code === 'no-revisions')).toEqual([
        {
          file: 'documents/report.stanza.md',
          severity: 'info',
          code: 'no-revisions',
          message: 'No revisions: the project has no version tags in Git.',
        },
      ]);
    }
  });

  it('is the set of the project when it has one of that name, and Git is not read', async () => {
    const own = `${REPORT}
<!-- stanza: #rv7c2m9x4a type="release" set="revisions" -->
| Version | Date | Change |
| --- | --- | --- |
| 0.9 | 2025-12-01 | Written by hand |
`;
    const settings = `${SETTINGS}record-types:
  release:
    key: version
    fields:
      version: { type: text, required: true }
      date: { type: date }
      change: { type: text }
`;
    const { storage, asked } = project(own, TAGS, settings);
    const loaded = await loadProject(storage);
    const set = plainDataSets(loaded.data).find((each) => each.name === 'revisions');
    expect(set?.records.map((record) => record.values['version'])).toEqual(['0.9']);
    expect(asked()).toBe(0);
  });

  it('draws the revisions in the build', async () => {
    const { storage } = project();
    const result = await buildProject(storage, {
      outDir: 'build',
      timestamp: new Date('2026-03-04T05:06:07Z'),
    });
    expect(result.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    const docx = storage.written.get('build/documents/report.docx') ?? new Uint8Array();
    const xml = strFromU8(unzipSync(docx)['word/document.xml'] ?? new Uint8Array());
    expect(xml).toContain('Adds the glossary');
    expect(xml.indexOf('Adds the glossary')).toBeLessThan(xml.indexOf('First release'));
  });
});

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadProject } from './load.js';
import { projectHints } from './document-hints.js';
import type { ProjectStorage } from './storage.js';

const STYLESHEET = readFileSync(
  join(
    dirname(fileURLToPath(import.meta.url)),
    '../../../fixtures/example-project/styles/default.yaml',
  ),
  'utf8',
);

const DOCUMENT = `---
stanza-format: 1
title: "Report"
---

<!-- stanza: #k7m2q9x4zb -->
# Findings

**Water damage**

<!-- stanza: #tb00000001 -->
| Name | Status | Owner |
| --- | --- | --- |
| Fire | open | Ann |
| Flood | closed | Bo |
| Theft | open | Cy |
`;

function memory(files: Record<string, string>): ProjectStorage {
  return {
    readText: (path) =>
      files[path] === undefined ? Promise.reject(new Error(path)) : Promise.resolve(files[path]),
    readBytes: (path) => Promise.reject(new Error(path)),
    list: (directory) =>
      Promise.resolve(
        [...Object.keys(files)]
          .filter((path) => (directory === '' ? true : path.startsWith(`${directory}/`)))
          .map((path) => (directory === '' ? path : path.slice(directory.length + 1)))
          .map((path) => path.split('/'))
          .map((parts) => ({ name: parts[0] ?? '', directory: parts.length > 1 }))
          .filter((entry, index, all) => all.findIndex((e) => e.name === entry.name) === index),
      ),
    writeFile: () => Promise.reject(new Error('read only')),
    writeText: () => Promise.reject(new Error('read only')),
  };
}

describe('the hints of a project (ADR 0152)', () => {
  it('lists the hints of each document with the line of its block', async () => {
    const storage = memory({
      'stanza.yaml': "stanza-format: 1\ntitle: 'P'\nstylesheet: 'styles/default.yaml'\n",
      'styles/default.yaml': STYLESHEET,
      'documents/report.stanza.md': DOCUMENT,
    });
    const loaded = await loadProject(storage);
    const hints = await projectHints(storage, loaded);
    expect(hints.map((hint) => [hint.path, hint.line, hint.kind, hint.label])).toEqual([
      // The template shows no title, so the heading may become it (B-454).
      ['documents/report.stanza.md', 6, 'typed-title', "Make this the document's title"],
      ['documents/report.stanza.md', 9, 'bold-line-heading', 'Make heading 1.1'],
      ['documents/report.stanza.md', 11, 'table-data', 'Set column types…'],
    ]);
    expect(await projectHints(storage, loaded, ['documents/other.stanza.md'])).toEqual([]);
  });
});

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildProject } from './build.js';
import { memoryStorage } from './memory-storage.testing.js';

const docs = (path: string) =>
  readFileSync(fileURLToPath(new URL(`../../../docs/${path}`, import.meta.url)));

const PROJECT = `keimeno-format: 1
title: 'House style'
stylesheet: 'styles/stanza.yaml'
metadata-fields:
  subtitle: { type: string, label: 'Subtitle' }
  version: { type: string, label: 'Version' }
  audience: { type: string, label: 'For' }
# The fonts of the house style are free ones that do not come with Word; its stylesheet says so.
checks:
  font-not-with-word: off
`;

const DOCUMENT = `---
keimeno-format: 1
title: "Using Stanza"
subtitle: "Write on the page, keep the text"
version: "0.9.0"
audience: "authors who work in Git"
---

<!-- keimeno: #hs7k2m9qxa -->
# Getting started

Run \`stanza build\` to get the Word file.

> [!WARNING]
> Keep your documents in Git.
`;

/** The stylesheet of the house style (B-551) is not yet the one of `docs/`, so no build checks it. */
describe('the house style', () => {
  it('builds a document with its cover and header, without findings', async () => {
    const storage = memoryStorage(
      {
        'keimeno.yaml': PROJECT,
        'styles/stanza.yaml': docs('styles/stanza.yaml').toString('utf8').replace(/\r\n/g, '\n'),
        'documents/using-stanza.k.md': DOCUMENT,
      },
      [],
      {
        'assets/mark-cover.png': new Uint8Array(docs('assets/mark-cover.png')),
        'assets/mark-header.png': new Uint8Array(docs('assets/mark-header.png')),
      },
    );
    const result = await buildProject(storage, {
      outDir: 'build',
      timestamp: new Date('2026-03-04T05:06:07Z'),
    });
    expect(result.diagnostics).toEqual([]);
    expect(result.written).toEqual(['build/documents/using-stanza.docx']);
  });
});

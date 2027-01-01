import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { buildProject } from './build.js';
import { loadProject } from './load.js';
import { exampleProject, memoryStorage } from './memory-storage.testing.js';

const settings = (terms = 'terms: terms\n', fields = TERM_FIELDS) => `stanza-format: 1
stylesheet: styles/default.yaml
documents:
  - documents/terms.stanza.md
  - documents/report.stanza.md
record-types:
  term:
    key: term
    fields:
${fields}
${terms}`;

const TERM_FIELDS = `      term: { type: text, required: true }
      definition: { type: rich-text }
      forms: { type: list, of: text }
`;

const TERMS = `---
stanza-format: 1
title: "Terms"
---

<!-- stanza: #tm1a2b3c4d type="term" set="terms" -->
| Term | Definition | Forms |
| --- | --- | --- |
| Pump | A machine that moves water, see [valve](#tm1a2b3c4d/Valve). | pumps |
| Valve | A part that stops the *flow*. | |
| Weir | A low dam. | |
`;

const report = (text: string) =>
  `---\nstanza-format: 1\ntitle: "Report"\n---\n\n<!-- stanza: #r2e3p4q5r6 -->\n${text}\n`;

const GLOSSARY = '<!-- stanza: #g1v2s3s4a5 -->\n```stanza-toc\nof: terms\n```\n';

function project(document: string, projectFile = settings(), terms = TERMS) {
  const kept = Object.fromEntries(
    Object.entries(exampleProject()).filter(
      ([path]) => !path.endsWith('.stanza.md') && path !== 'stanza.yaml',
    ),
  );
  return memoryStorage({
    ...kept,
    'stanza.yaml': projectFile,
    'documents/terms.stanza.md': terms,
    'documents/report.stanza.md': document,
  });
}

const codes = async (storage: ReturnType<typeof project>) =>
  (await loadProject(storage)).diagnostics.map((d) => `${d.file}: ${d.code}: ${d.message}`);

async function built(storage: ReturnType<typeof project>, path: string): Promise<string> {
  const result = await buildProject(storage, {
    outDir: 'build',
    timestamp: new Date('2026-03-04T05:06:07Z'),
  });
  expect(result.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  return strFromU8(
    unzipSync(storage.written.get(path) ?? new Uint8Array())['word/document.xml'] ??
      new Uint8Array(),
  );
}

const cells = (xml: string): string[] =>
  [...xml.matchAll(/<w:tc>(.*?)<\/w:tc>/gs)].map(([, cell]) =>
    [...(cell ?? '').matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map(([, t]) => t).join(''),
  );

describe('the list of terms (ADR 0158)', () => {
  it('is a set of the catalogue with a term and a rich-text definition', async () => {
    expect(await codes(project(report('Text.')))).toEqual([]);
    expect(await codes(project(report('Text.'), settings('terms: words\n')))).toContain(
      'stanza.yaml: invalid-terms: "terms" names the set "words", which is neither in "data" nor named by a table.',
    );
    const plain = '      term: { type: text, required: true }\n      definition: { type: text }\n';
    expect(await codes(project(report('Text.'), settings(undefined, plain)))).toContain(
      'stanza.yaml: invalid-terms: The terms of terms need a rich-text field "definition" in its record type term.',
    );
  });

  it('is named for a glossary to draw from', async () => {
    expect(await codes(project(report(`Text.\n\n${GLOSSARY}`), settings('')))).toContain(
      'documents/report.stanza.md: toc-empty: The project names no list of terms ("terms" in stanza.yaml), so this glossary lists nothing. Define term makes one.',
    );
  });
});

describe('the glossary of a document in DOCX (ADR 0158)', () => {
  it('lists the terms the document uses, in the order of the alphabet, with definitions', async () => {
    const text = `A [weir](terms.stanza.md#tm1a2b3c4d/Weir) and a [pump](terms.stanza.md#tm1a2b3c4d/Pump), and the [weir](terms.stanza.md#tm1a2b3c4d/Weir) again.\n\n${GLOSSARY}`;
    const xml = await built(project(report(text)), 'build/documents/report.docx');
    expect(cells(xml)).toEqual([
      'Term',
      'Definition',
      'Pump',
      'A machine that moves water, see valve.',
      'Weir',
      'A low dam.',
    ]);
    // The uses go to the bookmarks of their rows in the glossary, in this file.
    const anchors = [...xml.matchAll(/w:anchor="(_stanza_g1v2s3s4a5_[0-9a-f]{8})"/g)].map(
      ([, name]) => name ?? '',
    );
    expect(anchors).toHaveLength(3);
    for (const anchor of anchors) expect(xml).toContain(`w:name="${anchor}"`);
    expect(xml).not.toContain('terms.docx');
  });

  it('links the uses to a glossary without an ID, as Contents ▸ Glossary inserts it (B-438)', async () => {
    const unnamed = GLOSSARY.replace('<!-- stanza: #g1v2s3s4a5 -->\n', '');
    const text = `A [pump](terms.stanza.md#tm1a2b3c4d/Pump).\n\n${unnamed}`;
    const held = TERMS.replace('title: "Terms"\n', 'title: "Terms"\nholds: "terms"\n');
    const xml = await built(project(report(text), settings(), held), 'build/documents/report.docx');
    expect(cells(xml)).toContain('Pump');
    const anchor = /w:anchor="(_stanza_gzzzzzzz01_[0-9a-f]{8})"/.exec(xml)?.[1];
    expect(anchor).toBeDefined();
    expect(xml).toContain(`w:name="${anchor ?? ''}"`);
  });

  it('is in the table style glossary, with no lines, and its terms in bold (ADR 0162)', async () => {
    const text = `A [weir](terms.stanza.md#tm1a2b3c4d/Weir).\n\n${GLOSSARY}`;
    const storage = project(report(text));
    const xml = await built(storage, 'build/documents/report.docx');
    const table = /<w:tbl>.*?<\/w:tbl>/s.exec(xml)?.[0] ?? '';
    expect(table).toContain('<w:tblStyle w:val="Glossary"/>');
    const row = [...table.matchAll(/<w:tr>.*?<\/w:tr>/gs)][1]?.[0] ?? '';
    expect(/<w:tc>.*?<\/w:tc>/s.exec(row)?.[0]).toContain('<w:rStyle w:val="TableCellStrong"/>');
    const styles = strFromU8(
      unzipSync(storage.written.get('build/documents/report.docx') ?? new Uint8Array())[
        'word/styles.xml'
      ] ?? new Uint8Array(),
    );
    const style = /<w:style [^>]*w:styleId="Glossary".*?<\/w:style>/s.exec(styles)?.[0] ?? '';
    expect(style).not.toBe('');
    expect(style).not.toContain('w:tblBorders');
  });

  it('is left out when the document uses no term, and a use links to the list elsewhere', async () => {
    const xml = await built(
      project(report(`Nothing here.\n\n${GLOSSARY}`)),
      'build/documents/report.docx',
    );
    expect(cells(xml)).toEqual([]);
    const other = await built(
      project(report('A [pump](terms.stanza.md#tm1a2b3c4d/Pump).')),
      'build/documents/report.docx',
    );
    // The link goes to the row of the list of terms, a bookmark of the other file.
    expect(/<w:hyperlink [^>]*>/.exec(other)?.[0]).toContain('w:anchor="_stanza_tm1a2b3c4d_');
    expect(other).not.toContain('w:name="_stanza_tm1a2b3c4d_');
  });
});

describe('the terms document (ADR 0159)', () => {
  const held = (text: string) =>
    text.replace('title: "Terms"\n', 'title: "Terms"\nholds: "terms"\n');

  const withTermsDocument = (document: string, holds = 'terms') =>
    project(document, settings(), held(TERMS).replace('holds: "terms"', `holds: "${holds}"`));

  it('is checked and never built, also when the list of documents names it', async () => {
    const storage = withTermsDocument(report('Text.'));
    const loaded = await loadProject(storage);
    expect(loaded.documents.find((d) => d.path === 'documents/terms.stanza.md')?.listed).toBe(
      false,
    );
    expect(loaded.diagnostics.map((d) => d.code)).not.toContain('unlisted-document');
    await built(storage, 'build/documents/report.docx');
    expect(storage.written.has('build/documents/terms.docx')).toBe(false);
  });

  it('holds only terms', async () => {
    const storage = withTermsDocument(report('Text.'), 'words');
    expect(await codes(storage)).toContain(
      'documents/terms.stanza.md: field-type-mismatch: The field "holds" can only be "terms".',
    );
  });

  it('makes a use of a term plain text where no glossary lists it', async () => {
    const xml = await built(
      withTermsDocument(report('A [pump](terms.stanza.md#tm1a2b3c4d/Pump).')),
      'build/documents/report.docx',
    );
    expect(xml).not.toContain('<w:hyperlink');
    expect(xml).toContain('pump');
    const listed = await built(
      withTermsDocument(report(`A [pump](terms.stanza.md#tm1a2b3c4d/Pump).\n\n${GLOSSARY}`)),
      'build/documents/report.docx',
    );
    expect(listed).toContain('w:anchor="_stanza_g1v2s3s4a5_');
  });
});

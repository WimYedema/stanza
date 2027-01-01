import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { buildProject } from './build.js';
import { loadProject } from './load.js';
import { exampleProject, memoryStorage } from './memory-storage.testing.js';

const SETTINGS = `stanza-format: 1
stylesheet: styles/default.yaml
documents:
  - documents/risks.stanza.md
  - documents/report.stanza.md
record-types:
  risk:
    key: name
    fields:
      name: { label: 'Risk', type: text, required: true }
      status: { type: choice, values: [open, mitigated], required: true }
`;

const RISKS = `---
stanza-format: 1
title: "Risks"
---

<!-- stanza: #h1d2k3m4n5 -->
# Risks

<!-- stanza: #rk7c2m9x4a type="risk" -->
| Risk | Status |
| --- | --- |
| Flood | open |
| Fire | mitigated |
| Data store | open |

<!-- stanza: #t2a3b4c5d6 -->
| Plain | Table |
| --- | --- |
| a | b |

<!-- stanza: #s1e2e3f4r5 -->
See [Fire](#rk7c2m9x4a/Fire).
`;

const report = (text: string) =>
  `---\nstanza-format: 1\ntitle: "Report"\n---\n\n<!-- stanza: #r2e3p4q5r6 -->\n${text}\n`;

function project(document: string) {
  const kept = Object.fromEntries(
    Object.entries(exampleProject()).filter(
      ([path]) => !path.endsWith('.stanza.md') && path !== 'stanza.yaml',
    ),
  );
  return memoryStorage({
    ...kept,
    'stanza.yaml': SETTINGS,
    'documents/risks.stanza.md': RISKS,
    'documents/report.stanza.md': document,
  });
}

const problems = async (text: string) =>
  (await loadProject(project(report(text)))).diagnostics
    .filter((d) => d.severity === 'error')
    .map((d) => `${d.file}: ${d.code}: ${d.message}`);

describe('references to rows of tables (ADR 0121)', () => {
  it('name a key of a table of a record type, in the same document or another', async () => {
    expect(
      await problems(
        'The [flood](risks.stanza.md#rk7c2m9x4a/Flood) and the [store](risks.stanza.md#rk7c2m9x4a/Data%20store).',
      ),
    ).toEqual([]);
  });

  it('are broken when the table has no row with the key', async () => {
    expect(await problems('The [hail](risks.stanza.md#rk7c2m9x4a/Hail).')).toEqual([
      'documents/report.stanza.md: broken-reference: The reference "hail" points at the row "Hail" of the table rk7c2m9x4a, which has no row with that key.',
    ]);
  });

  it('are broken when the table has no record type, or the block is no table', async () => {
    expect(await problems('The [a](risks.stanza.md#t2a3b4c5d6/a).')).toEqual([
      'documents/report.stanza.md: broken-reference: The reference "a" points at a row of the table t2a3b4c5d6, which is not a table of a record type, so its rows have no keys.',
    ]);
    expect(await problems('The [risks](risks.stanza.md#h1d2k3m4n5/Fire).')).toEqual([
      'documents/report.stanza.md: broken-reference: The reference "risks" points at a row of h1d2k3m4n5, which is not a table.',
    ]);
    expect(await problems('The [x](#z9z9z9z9z9/Fire).')).toEqual([
      'documents/report.stanza.md: broken-reference: The reference "x" points at a row of z9z9z9z9z9, which is not a table in this project.',
    ]);
  });

  it('are links to a bookmark on the first cell of the row in DOCX, on rows referred to only', async () => {
    const storage = project(report('The [flood](risks.stanza.md#rk7c2m9x4a/Flood).'));
    const result = await buildProject(storage, {
      outDir: 'build',
      timestamp: new Date('2026-03-04T05:06:07Z'),
    });
    expect(result.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    const xml = (path: string) =>
      strFromU8(
        unzipSync(storage.written.get(path) ?? new Uint8Array())['word/document.xml'] ??
          new Uint8Array(),
      );
    const risks = xml('build/documents/risks.docx');
    const names = [...risks.matchAll(/w:name="(_stanza_rk7c2m9x4a_[0-9a-f]{8})"/g)].map(
      ([, name]) => name,
    );
    // Flood, from the report, and Fire, from the risks themselves; not the store.
    expect(names).toHaveLength(2);
    const fire = names[1] ?? '';
    expect(risks).toContain(`w:anchor="${fire}"`);
    expect(/<w:tr>(?:(?!<\/w:tr>).)*Fire/s.exec(risks)?.[0]).toContain(fire);
    const flood = names[0] ?? '';
    // A link to the risks' file, at the bookmark of the row.
    const link = /<w:hyperlink [^>]*>/.exec(xml('build/documents/report.docx'))?.[0];
    expect(link).toContain(`w:anchor="${flood}"`);
  });
});

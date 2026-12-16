import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { buildProject } from './build.js';
import { formatProject } from './format.js';
import { loadProject } from './load.js';
import { exampleProject, memoryStorage } from './memory-storage.testing.js';

/** Reference fields of records in sections hold keys, drawn as links (ADR 0142, issue #70). */

const SETTINGS = `stanza-format: 1
stylesheet: styles/default.yaml
documents:
  - documents/model.stanza.md
record-types:
  boundary:
    key: id
    fields:
      id: { label: ID, type: text, required: true }
      name: { label: Name, type: text, required: true }
  scenario:
    key: id
    fields:
      id: { type: text, required: true }
      title: { type: text, required: true }
      boundaries: { type: list, of: reference, to: boundary }
document-types:
  model:
    records: { type: scenario, level: 2, heading: '{id}: {title}' }
data:
  boundaries: { source: 'documents/model.stanza.md#tb00000001' }
  scenarios: { sections: [model] }
`;

const MODEL = `---
stanza-format: 1
title: "Reference repro"
type: "model"
---

<!-- stanza: #hd00000001 -->
# Boundaries

<!-- stanza: #tb00000001 type="boundary" -->
| ID | Name |
| --- | --- |
| TB1 | Public interface |
| TB2 | Data store |
| TB3 | Admin console |

<!-- stanza: #hd00000002 -->
# Scenarios

<!-- stanza: #sc00000001 -->
## S1: Written as a link

- boundaries: [TB1](#tb00000001/TB1)

<!-- stanza: #sc00000002 -->
## S2: Written as keys

- boundaries: TB2, TB1
`;

function project() {
  const kept = Object.fromEntries(
    Object.entries(exampleProject()).filter(
      ([path]) => !path.endsWith('.stanza.md') && path !== 'stanza.yaml',
    ),
  );
  return memoryStorage({ ...kept, 'stanza.yaml': SETTINGS, 'documents/model.stanza.md': MODEL });
}

describe('reference fields of records in sections (ADR 0142)', () => {
  it('read a written link and a key alike', async () => {
    const loaded = await loadProject(project());
    expect(loaded.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  });

  it('are hyperlinks to the bookmarks of their rows in DOCX, also when written as keys', async () => {
    const storage = project();
    const result = await buildProject(storage, {
      outDir: 'build',
      timestamp: new Date('2026-03-04T05:06:07Z'),
    });
    expect(result.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    const xml = strFromU8(
      unzipSync(storage.written.get('build/documents/model.docx') ?? new Uint8Array())[
        'word/document.xml'
      ] ?? new Uint8Array(),
    );
    // The row bookmarks, named with or without the leading underscore of ADR 0140.
    const bookmarks = [...xml.matchAll(/w:name="(_?stanza_tb00000001_[0-9a-f]{8})"/g)].map(
      ([, name]) => name ?? '',
    );
    // TB1 and TB2 are named by a field; TB3 by none.
    expect(bookmarks).toHaveLength(2);
    const anchors = [...xml.matchAll(/<w:hyperlink [^>]*w:anchor="([^"]+)"/g)].map(([, a]) => a);
    for (const name of bookmarks) expect(anchors).toContain(name);
    // S1 links TB1, S2 links TB2 and TB1.
    expect(anchors.filter((anchor) => bookmarks.includes(anchor ?? ''))).toHaveLength(3);
    // The rows the links go to are the right ones.
    for (const key of ['TB1', 'TB2']) {
      const row = new RegExp(`<w:tr>(?:(?!</w:tr>).)*>${key}<`, 's').exec(xml)?.[0] ?? '';
      expect(bookmarks.some((name) => row.includes(name))).toBe(true);
    }
  });

  it('are written as keys by stanza format', async () => {
    const storage = project();
    await formatProject(storage, { check: false, files: ['documents/model.stanza.md'] });
    const text = storage.texts.get('documents/model.stanza.md') ?? '';
    expect(text).toContain('- boundaries: TB1\n');
    expect(text).not.toContain('](#tb00000001/TB1)');
    expect(text).toContain('- boundaries: TB2, TB1\n');
  });
});

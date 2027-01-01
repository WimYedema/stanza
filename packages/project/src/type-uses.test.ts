import { describe, expect, it } from 'vitest';
import { loadProject } from './load.js';
import { exampleProject, memoryStorage } from './memory-storage.testing.js';
import { recordTypeUses } from './type-uses.js';

const PROJECT = `keimeno-format: 1
stylesheet: styles/default.yaml
documents:
  - documents/a.k.md
record-types:
  pump:
    fields:
      name: { type: text }
  spare:
    fields:
      for: { type: reference, to: pump }
  unused:
    fields:
      name: { type: text }
`;

const A = `---
keimeno-format: 1
title: "A"
---

<!-- keimeno: #aaaaaaaaa1 type="pump" -->
| Name | key |
| --- | --- |
| P1 | k1 |
`;

describe('recordTypeUses (B-441)', () => {
  it('finds the tables and the fields that use a type, and none for a type nothing uses', async () => {
    const kept = Object.fromEntries(
      Object.entries(exampleProject()).filter(
        ([path]) => !path.endsWith('.k.md') && path !== 'keimeno.yaml',
      ),
    );
    const loaded = await loadProject(
      memoryStorage({ ...kept, 'keimeno.yaml': PROJECT, 'documents/a.k.md': A }),
    );
    expect(recordTypeUses(loaded, 'pump')).toEqual([
      { path: 'documents/a.k.md', what: 'table' },
      { path: 'keimeno.yaml', what: 'reference' },
    ]);
    expect(recordTypeUses(loaded, 'unused')).toEqual([]);
  });
});

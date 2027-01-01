import { describe, expect, it } from 'vitest';
import { loadProject } from './load.js';
import { exampleProject, memoryStorage } from './memory-storage.testing.js';
import { readTypeFiles } from './type-files.js';

const settings = `stanza-format: 1
stylesheet: styles/default.yaml
record-types:
  risk:
    fields:
      title: { type: text, required: true }
`;

const document = `---
stanza-format: 1
title: Plan
---

<!-- stanza: #ac7k2m9x4b type="action" -->
| Action | Risk | key |
| --- | --- | --- |
| Raise the wall | r7k2 | a1 |
`;

/** The example project's stylesheet, with these settings and files. */
function project(files: Record<string, string>) {
  const kept = Object.fromEntries(
    Object.entries(exampleProject()).filter(
      ([path]) => !path.endsWith('.stanza.md') && path !== 'stanza.yaml',
    ),
  );
  return memoryStorage({ ...kept, 'stanza.yaml': settings, ...files });
}

const ACTION = 'fields:\n  action: { type: text }\n  risk: { type: text }\n';

const problems = async (files: Record<string, string>) =>
  (await loadProject(project(files))).diagnostics
    .filter((d) => !['unlisted-document', 'no-documents'].includes(d.code))
    .map((d) => `${d.file}: ${d.code}${d.path === undefined ? '' : ` ${d.path}`}`);

describe('record types in files of their own (ADR 0151)', () => {
  it('reads types/ in the order of the names, and leaves out what is no type file', async () => {
    const read = await readTypeFiles(
      memoryStorage({
        'types/owner.yaml': 'fields:\n  name: { type: text }\n',
        'types/action.yaml': ACTION,
        'types/notes.txt': 'not a type',
        'types/old/risk.yaml': ACTION,
      }),
    );
    expect(read.types.map((type) => type.name)).toEqual(['action', 'owner']);
    expect([...read.files]).toEqual([
      ['action', 'types/action.yaml'],
      ['owner', 'types/owner.yaml'],
    ]);
    expect((await readTypeFiles(memoryStorage({}))).types).toEqual([]);
  });

  it('loads a project whose tables are of a type in its own file', async () => {
    const loaded = await loadProject(
      project({ 'types/action.yaml': ACTION, 'plan.stanza.md': document }),
    );
    expect(loaded.settings?.recordTypes?.map((type) => type.name)).toEqual(['risk', 'action']);
    expect(loaded.data.find((set) => set.name === 'action')?.set.records).toHaveLength(1);
    expect(await problems({ 'types/action.yaml': ACTION, 'plan.stanza.md': document })).toEqual([]);
  });

  it('reports the problems of a type in its file, and a type in both places at both', async () => {
    expect(
      await problems({ 'types/action.yaml': 'fields:\n  risk: { type: reference, to: x }\n' }),
    ).toEqual(['types/action.yaml: invalid-record-type fields.risk']);
    expect(await problems({ 'types/Action.yaml': ACTION })).toEqual([
      'types/Action.yaml: invalid-record-type',
    ]);
    expect(await problems({ 'types/risk.yaml': ACTION })).toEqual([
      'types/risk.yaml: duplicate-record-type',
      'stanza.yaml: duplicate-record-type record-types.risk',
    ]);
  });
});

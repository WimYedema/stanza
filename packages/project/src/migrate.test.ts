import { describe, expect, it } from 'vitest';
import { loadProject } from './load.js';
import { exampleProject, memoryStorage } from './memory-storage.testing.js';
import { applyMigration, planMigration } from './migrate.js';

/** The example project as Stanza or Phrase wrote it: the old names in markup and paths. */
function legacyExample(name: 'stanza' | 'phrase' = 'stanza'): Record<string, string> {
  const files: Record<string, string> = {};
  for (const [path, text] of Object.entries(exampleProject())) {
    const yaml = path.endsWith('.yaml');
    files[path.replace(/^keimeno(?=\.yaml$)/, name).replace(/\.k\.md$/, `.${name}.md`)] = text
      .replace(/^keimeno-format:/gm, `${name}-format:`)
      .replace(/^<!-- keimeno:/gm, `<!-- ${name}:`)
      .replace(/^```keimeno-/gm, `\`\`\`${name}-`)
      .replace(/\]\(([^()\s]*?)\.k\.md/g, (_link, target: string) => `](${target}.${name}.md`)
      .replace(/\(keimeno:/g, `(${name}:`)
      .replace(yaml ? /\.k\.md/g : /(?!)/, `.${name}.md`);
  }
  return files;
}

/** Applies a plan to a copy of `files` and returns the files afterwards. */
async function migrated(files: Record<string, string>): Promise<Record<string, string>> {
  const storage = memoryStorage(files);
  const plan = await planMigration(storage);
  expect(plan.diagnostics).toEqual([]);
  const result = new Map(Object.entries(files));
  await applyMigration(storage, plan, (path) => {
    result.delete(path);
    return Promise.resolve();
  });
  for (const [path, text] of storage.texts) result.set(path, text);
  return Object.fromEntries(result);
}

describe('planMigration', () => {
  it.each(['stanza', 'phrase'] as const)(
    'turns the example project of %s into the Keimeno example project',
    async (name) => {
      expect(await migrated(legacyExample(name))).toEqual(exampleProject());
    },
  );

  it('renames the baseline and the documents in it', async () => {
    const baseline = 'documents/introduction.stanza.md:\n  missing-field: 1\n';
    const files = await migrated({ ...legacyExample(), 'stanza-baseline.yaml': baseline });
    expect(files['stanza-baseline.yaml']).toBeUndefined();
    expect(files['keimeno-baseline.yaml']).toBe(
      'documents/introduction.k.md:\n  missing-field: 1\n',
    );
  });

  it('leaves a project in a folder below, and a YAML file of another tool, alone', async () => {
    const others = {
      'sub/stanza.yaml': 'stanza-format: 1\nstylesheet: styles/default.yaml\n',
      'sub/styles/default.yaml': 'stanza-format: 1\n',
      'sub/documents/a.stanza.md': '---\nstanza-format: 1\n---\n',
      'ci.yaml': 'run: stanza.yaml\n',
    };
    expect(await migrated({ ...legacyExample(), ...others })).toEqual({
      ...exampleProject(),
      ...others,
    });
  });

  it('takes a stylesheet that no project names, also with the name of a project file', async () => {
    const files = await migrated({
      ...legacyExample(),
      'styles/stanza.yaml': 'stanza-format: 1\n',
    });
    expect(files).toEqual({ ...exampleProject(), 'styles/stanza.yaml': 'keimeno-format: 1\n' });
  });

  it('takes an old document that came into a migrated project later', async () => {
    const old = '---\nstanza-format: 1\n---\n\nText.\n';
    const files = await migrated({ ...exampleProject(), 'documents/late.stanza.md': old });
    expect(files).toEqual({
      ...exampleProject(),
      'documents/late.k.md': '---\nkeimeno-format: 1\n---\n\nText.\n',
    });
  });

  it('lists the project file, the stylesheet and the documents with their new names', async () => {
    const plan = await planMigration(memoryStorage(legacyExample()));
    expect(plan.steps.map((step) => `${step.from} -> ${step.to}`)).toEqual([
      'stanza.yaml -> keimeno.yaml',
      'styles/default.yaml -> styles/default.yaml',
      'documents/introduction.stanza.md -> documents/introduction.k.md',
      'documents/reference.stanza.md -> documents/reference.k.md',
    ]);
    expect(plan.steps.every((step) => step.changes > 0)).toBe(true);
  });

  it('gives a project that loads without errors', async () => {
    const loaded = await loadProject(memoryStorage(await migrated(legacyExample())));
    expect(loaded.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    expect(loaded.documents.map((d) => d.path)).toEqual([
      'documents/introduction.k.md',
      'documents/reference.k.md',
    ]);
  });

  it('does nothing in a migrated project', async () => {
    const plan = await planMigration(memoryStorage(exampleProject()));
    expect(plan).toMatchObject({ steps: [], diagnostics: [], alreadyMigrated: true });
  });

  it('refuses when a new name is taken, and plans no step', async () => {
    const files = legacyExample();
    files['documents/introduction.k.md'] = files['documents/introduction.stanza.md'] ?? '';
    const plan = await planMigration(memoryStorage(files));
    expect(plan.steps).toEqual([]);
    expect(plan.diagnostics).toMatchObject([
      { file: 'documents/introduction.k.md', code: 'migrate-target-exists' },
    ]);
  });

  it('refuses when both project files exist', async () => {
    const plan = await planMigration(memoryStorage({ ...legacyExample(), 'keimeno.yaml': '' }));
    expect(plan.diagnostics.map((d) => d.code)).toEqual(['migrate-target-exists']);
  });

  it('notes an AGENTS.md that still has the old names, and leaves it alone', async () => {
    const files = { ...legacyExample(), 'AGENTS.md': 'The project file is `stanza.yaml`.\n' };
    const plan = await planMigration(memoryStorage(files));
    expect(plan.notes).toEqual([expect.stringContaining('AGENTS.md still has the old names')]);
    expect(plan.steps.some((step) => step.from === 'AGENTS.md')).toBe(false);
  });
});

describe('loadProject on an old project', () => {
  it('reports legacy-format on the old project file in place of a missing keimeno.yaml', async () => {
    for (const name of ['stanza', 'phrase'] as const) {
      const loaded = await loadProject(memoryStorage(legacyExample(name)));
      expect(loaded.diagnostics).toMatchObject([
        { file: `${name}.yaml`, severity: 'error', code: 'legacy-format' },
      ]);
    }
  });
});

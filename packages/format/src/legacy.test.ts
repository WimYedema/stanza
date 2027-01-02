import { describe, expect, it } from 'vitest';
import { isLegacyYaml, migrateLegacyDocument, migrateLegacyYaml } from './legacy.js';
import { parseDocument } from './parse.js';
import { parseProject } from './project.js';
import { serializeDocument } from './serialize.js';
import { parseStylesheet } from './stylesheet.js';

const LEGACY_DOCUMENT = `---
phrase-format: 1
title: "Old"
---

<!-- phrase: #k7m2q9x4zb -->
# Heading

See [the other](other.phrase.md#a1b2c3d4e5) and [this](#k7m2q9x4zb).

<!-- phrase: .table -->
\`\`\`phrase-table
- - Cell with [a link](../x.phrase.md#a1b2c3d4e5 "title")
\`\`\`

\`\`\`phrase-toc
depth: 2
\`\`\`

An example: \`<!-- phrase: #k7m2q9x4zb -->\` and \`[x](y.phrase.md)\`.

\`\`\`text
<!-- phrase: #k7m2q9x4zb -->
phrase-format: 1
[x](y.phrase.md)
\`\`\`
`;

describe('migrateLegacyDocument', () => {
  it('rewrites the format key, annotations, semantic fences and document links', () => {
    const { text, changes } = migrateLegacyDocument(LEGACY_DOCUMENT);
    expect(text).toContain('keimeno-format: 1\n');
    expect(text).toContain('<!-- keimeno: #k7m2q9x4zb -->\n# Heading');
    expect(text).toContain('[the other](other.k.md#a1b2c3d4e5)');
    expect(text).toContain('[this](#k7m2q9x4zb)');
    expect(text).toContain('<!-- keimeno: .table -->\n```keimeno-table');
    expect(text).toContain('[a link](../x.k.md#a1b2c3d4e5 "title")');
    expect(text).toContain('```keimeno-toc\ndepth: 2');
    expect(changes).toBe(7);
  });

  it('leaves inline code and ordinary code fences as they are', () => {
    const { text } = migrateLegacyDocument(LEGACY_DOCUMENT);
    expect(text).toContain('`<!-- phrase: #k7m2q9x4zb -->` and `[x](y.phrase.md)`');
    expect(text).toContain(
      '```text\n<!-- phrase: #k7m2q9x4zb -->\nphrase-format: 1\n[x](y.phrase.md)\n```',
    );
  });

  it('gives a canonical Keimeno document that keeps its IDs', () => {
    const source =
      '---\nphrase-format: 1\ntitle: "Old"\n---\n\n<!-- phrase: #k7m2q9x4zb -->\n# Heading\n\nText.\n';
    const { text } = migrateLegacyDocument(source);
    const parsed = parseDocument(text);
    expect(parsed.diagnostics).toEqual([]);
    expect(parsed.document.blocks[0]).toMatchObject({ type: 'heading', id: 'k7m2q9x4zb' });
    expect(serializeDocument(parsed.document)).toBe(text);
  });

  it('changes nothing in a Keimeno document, so a second run is a no-op', () => {
    const once = migrateLegacyDocument(LEGACY_DOCUMENT).text;
    expect(migrateLegacyDocument(once)).toEqual({ text: once, changes: 0 });
  });
});

describe('migrateLegacyYaml', () => {
  it('rewrites the format key, token links and document paths, keeping comments', () => {
    const source = `# The project
phrase-format: 1
title: 'Old'
documents:
  - documents/a.phrase.md # first
footer:
  left: '[](phrase:title)'
  right: 'Page [1](phrase:page) of [1](phrase:pages)'
`;
    const { text, changes } = migrateLegacyYaml(source);
    expect(text).toBe(`# The project
keimeno-format: 1
title: 'Old'
documents:
  - documents/a.k.md # first
footer:
  left: '[](keimeno:title)'
  right: 'Page [1](keimeno:page) of [1](keimeno:pages)'
`);
    expect(changes).toBe(5);
  });
});

describe('files of Stanza (ADR 0208)', () => {
  const stanza = (text: string): string => text.replaceAll('phrase', 'stanza');

  it('get the same names as those of Phrase', () => {
    const old = stanza(LEGACY_DOCUMENT);
    const { text, changes } = migrateLegacyDocument(old);
    expect(changes).toBe(7);
    // The examples in code keep the name that they show.
    expect(text.replaceAll('stanza', 'phrase')).toBe(migrateLegacyDocument(LEGACY_DOCUMENT).text);
  });

  it('get new names for computed references, a path with spaces and a reviewed document', () => {
    const source =
      '---\nstanza-format: 2\nreviews: "documents/a.stanza.md"\n---\n\n![1](stanza:number:k7m2q9x4zb) and [b](<a b.stanza.md#k7m2q9x4zb>).\n\n[c]: c.stanza.md\n';
    expect(migrateLegacyDocument(source).text).toBe(
      '---\nkeimeno-format: 2\nreviews: "documents/a.k.md"\n---\n\n![1](keimeno:number:k7m2q9x4zb) and [b](<a b.k.md#k7m2q9x4zb>).\n\n[c]: c.k.md\n',
    );
  });

  it('are told from other YAML files by their format key', () => {
    expect(isLegacyYaml('# A style\nstanza-format: 1\n')).toBe(true);
    expect(isLegacyYaml('keimeno-format: 1\n')).toBe(false);
    expect(isLegacyYaml("text: 'stanza-format: 1'\n")).toBe(false);
  });

  it('are reported with one error that names both ways to migrate', () => {
    for (const parsed of [
      parseDocument('---\nstanza-format: 3\ntitle: "Old"\n---\n\nText.\n'),
      parseProject('stanza-format: 1\ntitle: Old\n'),
      parseStylesheet('stanza-format: 1\n'),
    ]) {
      expect(parsed.diagnostics.map((d) => d.code)).toEqual(['legacy-format']);
      expect(parsed.diagnostics[0]?.message).toContain('Stanza: Migrate Project');
    }
  });
});

describe('legacy files', () => {
  it('reports a Phrase document with one actionable error', () => {
    const parsed = parseDocument('---\nphrase-format: 1\ntitle: "Old"\n---\n\nText.\n');
    expect(parsed.diagnostics.map((d) => `${d.severity} ${d.code}`)).toEqual([
      'error legacy-format',
    ]);
    expect(parsed.diagnostics[0]?.message).toContain('stanza migrate');
  });

  it('reports a Phrase project file and stylesheet without other diagnostics', () => {
    const project = parseProject(
      "phrase-format: 1\ntitle: 'Old'\nstylesheet: 'styles/default.yaml'\n",
    );
    expect(project.diagnostics.map((d) => d.code)).toEqual(['legacy-format']);
    const stylesheet = parseStylesheet('phrase-format: 1\nparagraph-styles: {}\n');
    expect(stylesheet.diagnostics.map((d) => d.code)).toEqual(['legacy-format']);
  });
});

import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  DIAGRAM_COLOR_ROLES,
  MARK_TYPES,
  NOTE_KINDS,
  RECORD_FIELD_KINDS,
  SLOT_TOKENS,
  STYLE_PROPERTIES,
  VARIANT_NAMES,
  inlineText,
  plainCellInlines,
  propertyKeys,
  type PropertyPlace,
  type Table,
  type TableCell,
} from '@stanza/core';
import {
  DOCUMENT_FORMAT_VERSION,
  PROJECT_FORMAT_VERSION,
  STYLESHEET_FORMAT_VERSION,
  parseDocument,
} from '@stanza/format';
import { formatProject } from './format.js';
import { loadProject } from './load.js';
import { diskProject, exampleDirectory, memoryStorage } from './memory-storage.testing.js';

/**
 * The description of the Keimeno format, `docs/documents/keimeno-format.k.md` (B-562, ADR 0208): its
 * examples are checked as one project, and its tables of keys are compared with what is read.
 */

const root = new URL('../../../', import.meta.url);
const description = readFileSync(new URL('docs/documents/keimeno-format.k.md', root), 'utf8');
const { document } = parseDocument(description);

interface Example {
  /** What the test is called: the heading above it and its place in the document. */
  readonly name: string;
  readonly text: string;
  /** The file it is, or is a part of; a document has a file of its own. */
  readonly file: string;
  /** The codes that a wrong example is reported with, one or two. */
  readonly codes?: readonly string[];
}

const examples: readonly Example[] = (() => {
  const found: Example[] = [];
  let heading = '';
  document.blocks.forEach((block, index) => {
    if (block.type === 'heading') heading = block.content.map(inlineText).join('');
    if (block.type !== 'code') return;
    const before = document.blocks[index - 1];
    const line = before?.type === 'paragraph' ? before.content.map(inlineText).join('') : '';
    const codes = /^Wrong.*? reported as ([a-z -]+)[,:]/.exec(line)?.[1]?.split(' and ');
    const file = /^(?:In|Wrong in) ([^\s,]+)(?:, reported as .*)?:$/.exec(line)?.[1];
    if (block.language !== 'markdown' && file === undefined) {
      throw new Error(`The example under "${heading}" follows no line with its file.`);
    }
    found.push({
      name: `${String(found.length + 1)}, under "${heading}"${codes === undefined ? '' : `: ${codes[0] ?? ''}`}`,
      text: `${block.text}\n`,
      file: file ?? `documents/example-${String(found.length + 1)}.k.md`,
      ...(codes !== undefined ? { codes } : {}),
    });
  });
  return found;
})();

const HEADER = '---\nkeimeno-format: 3\ntitle: "Example"\n---\n\n';
const isDocument = (example: Example): boolean => example.file.endsWith('.k.md');
const wholeDocument = ({ text }: Example): string =>
  text.startsWith('---\n') ? text : HEADER + text;

/** The parts of one YAML file as one text: what is under a key in more than one part is joined. */
function joined(parts: readonly string[]): string {
  const sections = new Map<string, string>();
  for (const part of parts) {
    for (const section of part.split(/^(?=\S)/m)) {
      const [key = '', ...rest] = section.split('\n');
      sections.set(key, (sections.get(key) ?? '') + rest.join('\n'));
    }
  }
  return [...sections].map(([key, rest]) => `${key}\n${rest}`).join('');
}

const diagram = diskProject(exampleDirectory('technical-note')).binary;
const image = Object.entries(diagram).find(([path]) => path.endsWith('.png'))?.[1];

/** The project of the right examples, with one wrong example when it is given. */
function projectOf(wrong?: Example) {
  const used = examples.filter((each) => each.codes === undefined || each === wrong);
  const parts = new Map<string, string[]>();
  for (const example of used) {
    const text = isDocument(example) ? wholeDocument(example) : example.text;
    parts.set(example.file, [...(parts.get(example.file) ?? []), text]);
  }
  const files = Object.fromEntries(
    [...parts].map(([file, texts]) => [
      file,
      texts.length === 1 ? (texts[0] ?? '') : joined(texts),
    ]),
  );
  return memoryStorage(files, [], { 'assets/pump.png': image ?? new Uint8Array() });
}

describe('the examples of the description of the format', () => {
  it('are a project without a finding, those that are right', async () => {
    const { diagnostics, documents } = await loadProject(projectOf());
    expect(diagnostics).toEqual([]);
    expect(documents.length).toBeGreaterThan(10);
  });

  it('are in canonical form', async () => {
    const storage = projectOf();
    await formatProject(storage, { check: false });
    const body = (text: string): string => text.replace(/^---\n.*?\n---\n/s, '');
    for (const example of examples) {
      if (!isDocument(example) || example.codes !== undefined) continue;
      const before = wholeDocument(example);
      const after = storage.texts.get(example.file) ?? before;
      if (example.text.startsWith('---\n')) expect(after).toBe(before);
      else expect(body(after)).toBe(body(before));
    }
  });

  it.each(examples.filter((each) => each.codes !== undefined).map((each) => [each.name, each]))(
    'report what is wrong in example %s',
    async (_name, example) => {
      const { diagnostics } = await loadProject(projectOf(example));
      const codes = new Set(diagnostics.map((each) => each.code));
      expect([...codes]).toEqual(example.codes);
      expect(diagnostics[0]?.file).toBe(example.file);
    },
  );
});

const textOf = (cell: TableCell | undefined): string =>
  (cell === undefined ? [] : (plainCellInlines(cell) ?? [])).map(inlineText).join('');
/** The words in code of a cell. */
const codesOf = (cell: TableCell | undefined): readonly string[] =>
  (cell === undefined ? [] : (plainCellInlines(cell) ?? [])).flatMap((run) =>
    run.marks.some((mark) => mark.type === 'code') ? [inlineText(run)] : [],
  );

/** The tables that describe keys, each with the keys it has, in order, by the heading above it. */
const tables: readonly { readonly heading: string; readonly table: Table }[] = (() => {
  let heading = '';
  return document.blocks.flatMap((block) => {
    if (block.type === 'heading') heading = block.content.map(inlineText).join('');
    return block.type === 'table' ? [{ heading, table: block }] : [];
  });
})();

function column(heading: string, first: string): readonly string[] {
  const found = tables.find(
    (each) => each.heading === heading && textOf(each.table.header[0]) === first,
  );
  if (found === undefined) throw new Error(`There is no table "${first}" under "${heading}".`);
  return found.table.rows.map((row) => codesOf(row[0])[0] ?? '');
}

/** All words in code of the description, outside its examples. */
const described: ReadonlySet<string> = new Set(
  [...description.replace(/^(`{3,}).*?^\1$/gms, '').matchAll(/`([^`\n]+)`/g)].map(
    (match) => match[1] ?? '',
  ),
);

const sources = (folder: string): readonly string[] =>
  readdirSync(new URL(folder, root))
    .filter((name) => name.endsWith('.ts') && !name.endsWith('.test.ts'))
    .map((name) => readFileSync(new URL(`${folder}${name}`, root), 'utf8'));

const words = (source: string): string[] =>
  [...source.matchAll(/'([a-z][a-z0-9-]*)'/g)].map((match) => match[1] ?? '');

/** The lists of keys that the readers of the YAML files allow, from their calls of `checkKeys`. */
const allowed: readonly (readonly string[])[] = sources('packages/format/src/').flatMap((source) =>
  [...source.matchAll(/checkKeys\(\s*\w+,\s*(\[[^\]]*\])/g)].map((match) => words(match[1] ?? '')),
);
const listWith = (...keys: readonly string[]): readonly string[] => {
  const found = allowed.filter((list) => keys.every((key) => list.includes(key)));
  if (found.length !== 1)
    throw new Error(`Found ${String(found.length)} lists with ${keys.join()}.`);
  return found[0] ?? [];
};

const sorted = (keys: Iterable<string>): readonly string[] => [...new Set(keys)].sort();

describe('the keys of the description of the format', () => {
  it('are those of the project file and its parts', () => {
    expect(column('The project file', 'Key')).toEqual(listWith('stylesheet'));
    expect(column('Record types', 'Key')).toEqual(listWith('shows'));
    expect(column('Sets of data', 'Key')).toEqual(listWith('owned'));
    expect(column('Document types', 'Key')).toEqual(listWith('file-name'));
  });

  it('are those of the stylesheet and a page template', () => {
    expect(column('The stylesheet', 'Key')).toEqual(listWith('tokens'));
    expect(column('Pages', 'Key')).toEqual(listWith('title-block', 'size'));
  });

  it('are those of each kind of style', () => {
    const inner: readonly PropertyPlace[] = ['borders', 'border', 'banded-rows'];
    const keys = STYLE_PROPERTIES.filter((property) =>
      property.places.some((place) => !inner.includes(place)),
    ).map((property) => property.key);
    // `repeat` is only in a header row, whose line in the table names it.
    expect(sorted([...column('Styles', 'Key'), 'repeat'])).toEqual(sorted(keys));
  });

  it('are those of an annotation', () => {
    const source = readFileSync(new URL('packages/format/src/annotation.ts', root), 'utf8');
    const read = [...source.matchAll(/(?:pair\?\.\[1\]|token) === '([a-z-]+)'/g)];
    expect(read.length).toBeGreaterThan(10);
    expect(sorted(column('Annotations', 'Key'))).toEqual(sorted(read.map((m) => m[1] ?? '')));
  });

  it('are those of the front matter and of a view', () => {
    const front = readFileSync(new URL('packages/format/src/front-matter.ts', root), 'utf8');
    const view = readFileSync(new URL('packages/core/src/views.ts', root), 'utf8');
    const list = (source: string, name: string): readonly string[] =>
      words(new RegExp(`${name} = .*?\\]`, 's').exec(source)?.[0] ?? '');
    expect(column('Front matter', 'Key')).toEqual(list(front, 'HARDCODED_KEYS'));
    expect(column('Views', 'Key')).toEqual(list(view, 'VIEW_KEYS'));
  });

  it('leave out no key that a YAML file can have', () => {
    // The entries of the baseline are not written by hand, but are described too.
    const inStyles = STYLE_PROPERTIES.flatMap((property) => property.places).flatMap(propertyKeys);
    const missing = [...allowed.flat(), ...inStyles].filter((key) => !described.has(key));
    expect(sorted(missing)).toEqual([]);
  });

  it('have the words that a key can be, and the fences and kinds', () => {
    const fences = sources('packages/core/src/').flatMap((source) =>
      [...source.matchAll(/_STANZA_KIND = '([a-z-]+)'/g)].map((m) => `keimeno-${m[1] ?? ''}`),
    );
    expect(fences.length).toBe(2);
    const all = [
      ...fences,
      'keimeno-table',
      ...NOTE_KINDS.map((kind) => kind.toUpperCase()),
      ...NOTE_KINDS,
      ...VARIANT_NAMES,
      ...DIAGRAM_COLOR_ROLES,
      ...SLOT_TOKENS,
    ];
    expect(all.filter((word) => !described.has(word))).toEqual([]);
    expect(column('Records in a table', 'Type')).toEqual(RECORD_FIELD_KINDS);
    // Each mark has a row; the character style is the mark `style`.
    const marks = tables.find((each) => each.heading === 'Text')?.table.rows ?? [];
    expect(marks).toHaveLength(MARK_TYPES.length);
  });

  it('have the format numbers that are written', () => {
    const rows = tables.find((each) => each.heading === 'Format numbers')?.table.rows ?? [];
    const highest = (file: string): number =>
      Math.max(
        ...rows.filter((row) => textOf(row[0]) === file).map((row) => Number(textOf(row[1]))),
      );
    expect(highest('A document')).toBe(DOCUMENT_FORMAT_VERSION);
    expect(highest('keimeno.yaml')).toBe(PROJECT_FORMAT_VERSION);
    expect(highest('The stylesheet')).toBe(STYLESHEET_FORMAT_VERSION);
  });
});

/**
 * The glossary of a document in the build (ADR 0158): the `stanza-toc` with `of: terms` drawn as a
 * table of the terms the document uses, the uses linked to it, and the checks of the list of terms.
 */
import {
  DEFINITION_FIELD,
  TERM_FIELD,
  TOC_STANZA_KIND,
  mapDocumentLinks,
  parseReferenceLink,
  plainCell,
  projectTerms,
  readTocOptions,
  recordField,
  rowTarget,
  termsProblem,
  usedTerms,
  type Block,
  type Diagnostic,
  type Document,
  type ListItemBlock,
  type PlainDataSet,
  type ProjectSettings,
  type StanzaBlock,
  type Table,
  type Term,
} from '@stanza/core';
import { parseCellMarkdown } from '@stanza/format';
import type { LoadedDataSet } from './data.js';
import { PROJECT_FILE } from './files.js';
import type { ProjectDiagnostic } from './diagnostics.js';

/** Whether a block is a glossary: a `stanza-toc` with `of: terms`. */
export const isGlossary = (block: Block | ListItemBlock): block is StanzaBlock =>
  block.type === 'stanza' &&
  block.kind === TOC_STANZA_KIND &&
  readTocOptions(block.text).options.terms === true;

/** The terms of the project, from its sets as plain data. */
export function termsOfProject(
  settings: Pick<ProjectSettings, 'terms'>,
  sets: readonly PlainDataSet[],
): readonly Term[] {
  return projectTerms(settings.terms, sets);
}

/**
 * The checks of the list of terms that need the sets read (ADR 0158): the set is there, and one
 * whose type comes from its table has what a term needs.
 */
export function checkTermsSet(
  settings: Pick<ProjectSettings, 'terms' | 'data'>,
  data: readonly LoadedDataSet[],
): readonly ProjectDiagnostic[] {
  const { terms } = settings;
  if (terms === undefined) return [];
  const loaded = data.find((each) => each.catalogued && each.name === terms);
  if (loaded === undefined) {
    return [
      {
        file: PROJECT_FILE,
        severity: 'error',
        code: 'invalid-terms',
        path: 'terms',
        message: `"terms" names the set "${terms}", which is neither in "data" nor named by a table.`,
      },
    ];
  }
  // A type the catalogue names is checked with the project file.
  if (settings.data?.some((entry) => entry.name === terms && entry.type !== undefined)) return [];
  return termsProblem(terms, loaded.set.type).map((d) => ({ ...d, file: PROJECT_FILE }));
}

/** A glossary in a project that names no list of terms, which can list nothing. */
export function checkGlossaries(
  document: Document,
  settings: Pick<ProjectSettings, 'terms'>,
): readonly Diagnostic[] {
  if (settings.terms !== undefined) return [];
  return document.blocks.flatMap((block, index): Diagnostic[] =>
    isGlossary(block)
      ? [
          {
            severity: 'warning',
            code: 'toc-empty',
            message:
              'The project names no list of terms ("terms" in stanza.yaml), so this glossary lists nothing. Define term makes one.',
            path: `blocks[${String(index)}]`,
            ...(block.id !== undefined ? { nodeId: block.id } : {}),
          },
        ]
      : [],
  );
}

/** The labels of the term and its definition, from the fields of the list of terms. */
function labels(set: PlainDataSet | undefined): readonly [string, string] {
  const label = (name: string, fallback: string): string =>
    (set === undefined ? undefined : recordField(set.type, name)?.label) ?? fallback;
  return [label(TERM_FIELD, 'Term'), label(DEFINITION_FIELD, 'Definition')];
}

/** The table of a glossary: its ID, style and caption, a row for each term with its definition. */
function glossaryTable(
  block: StanzaBlock,
  terms: readonly Term[],
  header: readonly [string, string],
): Table {
  return {
    type: 'table',
    ...(block.id !== undefined ? { id: block.id } : {}),
    ...(block.style !== undefined ? { style: block.style } : {}),
    header: header.map((text) => plainCell([{ type: 'text', text, marks: [] }])),
    rows: terms.map((term) => [
      plainCell([{ type: 'text', text: term.term, marks: [] }]),
      { blocks: parseCellMarkdown(term.definition) },
    ]),
    ...(block.caption !== undefined ? { caption: block.caption } : {}),
  };
}

/** A document with its glossaries drawn, and the rows of each that get a bookmark, by its ID. */
export interface DrawnGlossary {
  readonly document: Document;
  readonly rows: ReadonlyMap<string, ReadonlyMap<number, string>>;
}

/**
 * The document with each glossary drawn as the table of the terms it uses (ADR 0158), and with
 * each use of one of those terms linked to its row of the first glossary, which has a bookmark. A
 * glossary with no terms is left out. The result is for the build only.
 */
export function drawDocumentGlossary(
  document: Document,
  settings: Pick<ProjectSettings, 'terms'>,
  sets: readonly PlainDataSet[],
): DrawnGlossary {
  if (!document.blocks.some(isGlossary)) return { document, rows: new Map() };
  const terms = usedTerms(document, termsOfProject(settings, sets));
  const header = labels(sets.find((set) => set.name === settings.terms && set.catalogued));
  const rows = new Map<string, ReadonlyMap<number, string>>();
  const blocks = document.blocks.flatMap((block): Block[] => {
    if (!isGlossary(block)) return [block];
    if (terms.length === 0) return [];
    if (block.id !== undefined) {
      rows.set(block.id, new Map(terms.map((term, index) => [index, term.key])));
    }
    return [glossaryTable(block, terms, header)];
  });
  const first = [...rows.keys()][0];
  const drawn = { ...document, blocks };
  if (first === undefined) return { document: drawn, rows };
  const byTarget = new Map(terms.flatMap((term) => (term.target ? [[term.target, term]] : [])));
  return {
    document: mapDocumentLinks(drawn, (href) => {
      const target = parseReferenceLink(href)?.target;
      const term = target === undefined ? undefined : byTarget.get(target);
      return term === undefined ? href : `#${rowTarget(first, term.key)}`;
    }),
    rows,
  };
}

/** The rows that get a bookmark, with those of the glossaries of the document added. */
export function withGlossaryRows(
  rows: ReadonlyMap<string, ReadonlyMap<number, string>>,
  glossary: DrawnGlossary,
): ReadonlyMap<string, ReadonlyMap<number, string>> {
  return glossary.rows.size === 0 ? rows : new Map([...rows, ...glossary.rows]);
}

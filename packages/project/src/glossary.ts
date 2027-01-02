/**
 * The glossary of a document in the build (ADR 0158): the `keimeno-toc` with `of: terms` drawn as a
 * table of the terms the document uses, the uses linked to it, and the checks of the list of terms.
 */
import {
  DEFINITION_FIELD,
  collectBlockIds,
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
  glossaryTableStyle,
  type Block,
  type Diagnostic,
  type Document,
  type NodeId,
  type ListItemBlock,
  type PlainDataSet,
  type ProjectSettings,
  type StanzaBlock,
  type Stylesheet,
  type Table,
  type Term,
} from '@stanza/core';
import { parseCellMarkdown } from '@stanza/format';
import type { LoadedDataSet } from './data.js';
import { PROJECT_FILE } from './files.js';
import type { ProjectDiagnostic } from './diagnostics.js';

/** Whether a block is a glossary: a `keimeno-toc` with `of: terms`. */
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
              'The project names no list of terms ("terms" in keimeno.yaml), so this glossary lists nothing. Define term makes one.',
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

/**
 * The table of a glossary: its ID, table style (ADR 0162) and caption, a row for each term, in
 * bold, with its definition.
 */
function glossaryTable(
  block: StanzaBlock,
  id: NodeId,
  terms: readonly Term[],
  header: readonly [string, string],
  stylesheet: Pick<Stylesheet, 'tableStyles'>,
): Table {
  return {
    type: 'table',
    id,
    style: glossaryTableStyle(stylesheet, block.style),
    header: header.map((text) => plainCell([{ type: 'text', text, marks: [] }])),
    rows: terms.map((term) => [
      plainCell([{ type: 'text', text: term.term, marks: [{ type: 'strong' }] }]),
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
 * glossary with no terms is left out. A use of a term whose list is in a document that is not built,
 * such as the terms document (ADR 0159), and that no glossary lists, is plain text. The result is
 * for the build only. A glossary without an ID, as Contents ▸ Glossary inserts it, gets one for the
 * build that no block of the document has, so its rows get bookmarks (B-438).
 */
export function drawDocumentGlossary(
  document: Document,
  settings: Pick<ProjectSettings, 'terms'>,
  sets: readonly PlainDataSet[],
  /** The documents that are not built, by path. */
  unbuilt: ReadonlySet<string>,
  /** The stylesheet, for the table style of a glossary that has none of its own. */
  stylesheet: Pick<Stylesheet, 'tableStyles'>,
): DrawnGlossary {
  const all = termsOfProject(settings, sets);
  const unlinked = all.filter((term) => term.source !== undefined && unbuilt.has(term.source.path));
  const hasGlossary = document.blocks.some(isGlossary);
  if (!hasGlossary && unlinked.length === 0) return { document, rows: new Map() };
  const terms = hasGlossary ? usedTerms(document, all) : [];
  const header = labels(sets.find((set) => set.name === settings.terms && set.catalogued));
  const rows = new Map<string, ReadonlyMap<number, string>>();
  const taken = new Set<string>(collectBlockIds(document).map((each) => each.id));
  let unnamed = 0;
  const buildId = (): NodeId => {
    let id;
    do id = `gzzzzzzz${String((unnamed += 1)).padStart(2, '0')}` as NodeId;
    while (taken.has(id));
    return id;
  };
  const blocks = document.blocks.flatMap((block): Block[] => {
    if (!isGlossary(block)) return [block];
    if (terms.length === 0) return [];
    const id = block.id ?? buildId();
    rows.set(id, new Map(terms.map((term, index) => [index, term.key])));
    return [glossaryTable(block, id, terms, header, stylesheet)];
  });
  const first = [...rows.keys()][0];
  const drawn = { ...document, blocks };
  const listed = new Map(
    first === undefined
      ? []
      : terms.flatMap((term) => (term.target ? [[term.target, term] as const] : [])),
  );
  const dropped = new Set(unlinked.flatMap((term) => term.target ?? []));
  if (listed.size === 0 && dropped.size === 0) return { document: drawn, rows };
  return {
    document: mapDocumentLinks(drawn, (href) => {
      const target = parseReferenceLink(href)?.target;
      if (target === undefined) return href;
      const term = listed.get(target);
      if (term !== undefined && first !== undefined) return `#${rowTarget(first, term.key)}`;
      return dropped.has(target) ? undefined : href;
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

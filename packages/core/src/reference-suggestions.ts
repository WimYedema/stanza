import { captionOf, drawnText, numberCaptions, numberTargets } from './captions.js';
import type { Document, HeadingLevel } from './document.js';
import { numberHeadings } from './heading-numbering.js';
import type { NodeId } from './ids.js';
import { rowTarget } from './references.js';
import type { Stylesheet } from './stylesheet.js';

/** How a heading matched what was looked for, from the strongest to the weakest. */
export type SuggestionMatch = 'title' | 'prefix' | 'contains' | 'words';

const MATCH_ORDER: readonly SuggestionMatch[] = ['title', 'prefix', 'contains', 'words'];

/**
 * A block that a reference can point at (ADR 0069, ADR 0070): a heading, or a figure or table with
 * a caption, which a reference with computed text points at (ADR 0102).
 */
export interface ReferenceSuggestion {
  readonly id: NodeId;
  readonly kind: 'heading' | 'figure' | 'table';
  /** The level of the heading, or of the heading the figure or table is under, plus one. */
  readonly level: HeadingLevel;
  /**
   * The text of the heading as it is drawn, with the number that a reference in it shows, which is also what a reference to it says when nothing was
   * selected; for a figure or table, its number and caption: "Figure 2: The pump house".
   */
  readonly text: string;
  /**
   * The number of a figure or table, "Figure 2", which a reference to it shows; or of a heading
   * whose style numbers it, "2.3", as the editor shows it before the heading (item 326).
   */
  readonly number?: string;
  /** Absent when nothing was looked for, or when nothing matched and all headings are given. */
  readonly match?: SuggestionMatch;
}

/** Lower case, one space between words, and no punctuation around the whole. */
const normalized = (text: string): string =>
  text
    .replace(/^[\s(["'\u201c]+|[\s.,;:)\]"'\u201d]+$/g, '')
    .replace(/\s+/g, ' ')
    .toLowerCase();

const isWordChar = (char: string | undefined): boolean =>
  char !== undefined && /[\p{L}\p{N}_]/u.test(char);

function matchOf(text: string, query: string): SuggestionMatch | undefined {
  const whole = normalized(text);
  if (whole === query) return 'title';
  // A start counts only at the end of a word, so that "I5" does not start "I50".
  if (whole.startsWith(query) && !isWordChar(whole[query.length])) return 'prefix';
  if (whole.includes(query)) return 'contains';
  return query.split(' ').every((word) => whole.includes(word)) ? 'words' : undefined;
}

/** The better of two matches, or the one there is. */
function better(
  a: SuggestionMatch | undefined,
  b: SuggestionMatch | undefined,
): SuggestionMatch | undefined {
  if (a === undefined) return b;
  if (b === undefined) return a;
  return MATCH_ORDER.indexOf(a) <= MATCH_ORDER.indexOf(b) ? a : b;
}

/** A whole stylesheet, which can number headings, and not only its captions. */
const numbersHeadings = (stylesheet: Pick<Stylesheet, 'captions'>): stylesheet is Stylesheet =>
  'paragraphStyles' in stylesheet;

/**
 * The top-level headings that have an ID, as targets for a reference. With something to look for,
 * only the headings that match it are given, the best match first and in document order within
 * the same kind of match; when none matches, all headings are, in document order, so that a person
 * can still choose one. It goes by the text of the headings, and by the number of a numbered
 * heading when it is given the whole stylesheet ("2.3" finds "2.3 Design", item 326), and knows
 * nothing else of how a document names them. Pure and deterministic, with no network and no model.
 */
export function suggestReferences(
  document: Document,
  query: string,
  stylesheet: Pick<Stylesheet, 'captions'> = {},
): readonly ReferenceSuggestion[] {
  const wanted = normalized(query);
  const all: ReferenceSuggestion[] = [];
  const captions = numberCaptions(document, stylesheet);
  const numbers = captions.byIndex;
  const targets = numbersHeadings(stylesheet) ? numberTargets(document, stylesheet) : captions.byId;
  const headingNumbers = numbersHeadings(stylesheet)
    ? numberHeadings(document, stylesheet).labels
    : [];
  let under = 0;
  for (const [index, block] of document.blocks.entries()) {
    if (block.type === 'heading') under = block.level;
    const number = numbers[index];
    const headingNumber = headingNumbers[index];
    const captioned = captionOf(block);
    const caption = captioned === undefined ? undefined : drawnText(captioned, targets).trim();
    if (block.id === undefined || (block.type !== 'heading' && number === undefined)) continue;
    const text =
      block.type === 'heading'
        ? drawnText(block.content, targets).trim()
        : `${number?.text ?? ''}: ${caption ?? ''}`;
    const match =
      wanted === ''
        ? undefined
        : better(
            matchOf(text, wanted),
            headingNumber === undefined ? undefined : matchOf(`${headingNumber} ${text}`, wanted),
          );
    const shownNumber = number?.text ?? headingNumber;
    all.push({
      id: block.id,
      kind: block.type === 'heading' ? 'heading' : block.type === 'figure' ? 'figure' : 'table',
      level: block.type === 'heading' ? block.level : (Math.min(6, under + 1) as HeadingLevel),
      text,
      ...(shownNumber !== undefined ? { number: shownNumber } : {}),
      ...(match !== undefined ? { match } : {}),
    });
  }
  const matched = all.filter((suggestion) => suggestion.match !== undefined);
  if (matched.length === 0) return all;
  const rank = (suggestion: ReferenceSuggestion): number =>
    suggestion.match === undefined ? MATCH_ORDER.length : MATCH_ORDER.indexOf(suggestion.match);
  // `sort` is stable, so headings with the same kind of match stay in document order.
  return matched.sort((a, b) => rank(a) - rank(b));
}

// ---------------------------------------------------------------------------------------------
// Rows of tables, and the list in groups (ADR 0121, item 322)

/** A row of a table of a record type that a reference can point at (ADR 0121). */
export interface RowCandidate {
  readonly table: NodeId;
  readonly key: string;
  /**
   * The first text field of its type that is not the key; empty when it has none. A row with
   * Stanza's own key has the value of the first column shown instead (ADR 0145).
   */
  readonly title: string;
  /** Set when the key is Stanza's own, which the table does not show: the row goes by its title. */
  readonly ownKey?: true;
  /** The name of its record type, and its label, which names its group. */
  readonly type: string;
  readonly label: string;
}

/** How a row matched: its whole key, the start of its key, its title as a heading does, or part of its key. */
export type RowMatch = 'key' | 'key-prefix' | 'key-contains' | SuggestionMatch;

export interface RowSuggestion extends RowCandidate {
  /** What the reference goes to: `<table ID>/<key>`. */
  readonly target: string;
  readonly match?: RowMatch;
}

export type ReferenceGroup =
  | {
      readonly kind: 'blocks';
      readonly label: string;
      readonly suggestions: readonly ReferenceSuggestion[];
      readonly more: 0;
      /** The path of the other document of the project that the headings are in (B-125). */
      readonly document?: string;
    }
  | {
      readonly kind: 'rows';
      /** The number and caption of the table, "Table 2: Actions", or the label of its record type. */
      readonly label: string;
      readonly type: string;
      /** The table the rows are in (B-449). */
      readonly table: NodeId;
      readonly suggestions: readonly RowSuggestion[];
      /** How many more rows match than are shown. */
      readonly more: number;
    };

/** The rows a group shows, when there are more: the rest is reached by typing. */
export const ROWS_PER_GROUP = 5;

const RANK: Readonly<Record<RowMatch, number>> = {
  key: 0,
  title: 1,
  'key-prefix': 2,
  prefix: 3,
  contains: 4,
  'key-contains': 5,
  words: 6,
};
const UNMATCHED = 7;

function rowMatch(row: RowCandidate, query: string): RowMatch | undefined {
  const key = normalized(row.key);
  if (key === query) return 'key';
  if (key.startsWith(query)) return 'key-prefix';
  const title = row.title === '' ? undefined : matchOf(row.title, query);
  if (title !== undefined && title !== 'words') return title;
  return key.includes(query) ? 'key-contains' : title;
}

/**
 * The text before a colon narrows the list to the rows of one record type, named by its label or
 * its name, with an "s" or not: "action: 02". Undefined when it names none.
 */
function narrowing(
  rows: readonly RowCandidate[],
  query: string,
): { readonly type: string; readonly query: string } | undefined {
  const colon = query.indexOf(':');
  if (colon < 0) return undefined;
  const name = normalized(query.slice(0, colon));
  const named = (text: string): boolean => {
    const own = normalized(text);
    return name === own || name === `${own}s`;
  };
  const row = rows.find((candidate) => named(candidate.label) || named(candidate.type));
  return row === undefined ? undefined : { type: row.type, query: query.slice(colon + 1) };
}

/**
 * The headings of another document of the project, which a reference can point at as it points at
 * the headings of its own document (ADR 0073, B-125), and the title that names their group.
 */
export interface OtherDocumentHeadings {
  readonly path: string;
  readonly title: string;
  readonly headings: readonly ReferenceSuggestion[];
}

/** The headings of a document with their numbers, for the lists of the other documents (B-125). */
export function documentHeadings(
  document: Document,
  stylesheet: Pick<Stylesheet, 'captions'> = {},
): readonly ReferenceSuggestion[] {
  return suggestReferences(document, '', stylesheet).filter(
    (suggestion) => suggestion.kind === 'heading',
  );
}

/** The headings of another document that match what was looked for, best first, as for this one. */
function matchedHeadings(
  headings: readonly ReferenceSuggestion[],
  wanted: string,
): readonly ReferenceSuggestion[] {
  if (wanted === '') return headings;
  const rank = (suggestion: ReferenceSuggestion): number =>
    suggestion.match === undefined ? MATCH_ORDER.length : MATCH_ORDER.indexOf(suggestion.match);
  return headings
    .flatMap((heading) => {
      const match = better(
        matchOf(heading.text, wanted),
        heading.number === undefined
          ? undefined
          : matchOf(`${heading.number} ${heading.text}`, wanted),
      );
      return match === undefined ? [] : [{ ...heading, match }];
    })
    .sort((a, b) => rank(a) - rank(b));
}

/**
 * The list of Link and of `@` (item 322, ADR 0201): the headings, figures and tables of the document as
 * one group, as `suggestReferences` gives them, then a group per table of a record type with its
 * rows, named by the table's number and caption, or by the label of its type (B-449). Search first: what is looked for, often the selected text, puts an exact key first, then
 * the start of keys, then matches in titles; groups without a match go, and the group with the
 * best match comes first. A row group shows `perGroup` rows and counts the rest. When nothing
 * matches, everything is given, so that a person can still choose. "action: 02" looks only among
 * the rows of the type Action. Pure and deterministic.
 */
export function referenceGroups(
  document: Document,
  rows: readonly RowCandidate[],
  query: string,
  stylesheet: Pick<Stylesheet, 'captions'> = {},
  perGroup = ROWS_PER_GROUP,
  others: readonly OtherDocumentHeadings[] = [],
): readonly ReferenceGroup[] {
  const narrowed = narrowing(rows, query);
  const wanted = normalized(narrowed?.query ?? query);
  const candidates =
    narrowed === undefined ? rows : rows.filter((row) => row.type === narrowed.type);

  const byTable = new Map<NodeId, RowSuggestion[]>();
  for (const row of candidates) {
    const match = wanted === '' ? undefined : rowMatch(row, wanted);
    const list = byTable.get(row.table) ?? [];
    list.push({
      ...row,
      target: rowTarget(row.table, row.key),
      ...(match !== undefined ? { match } : {}),
    });
    byTable.set(row.table, list);
  }
  // A numbered table names its group by its number and caption.
  const captions = new Map(
    byTable.size === 0
      ? []
      : suggestReferences(document, '', stylesheet)
          .filter((suggestion) => suggestion.kind === 'table')
          .map((suggestion) => [suggestion.id, suggestion.text]),
  );
  const blocks = narrowed === undefined ? suggestReferences(document, query, stylesheet) : [];
  const blocksMatch = blocks.some((suggestion) => suggestion.match !== undefined);
  const rowsMatch = [...byTable.values()].some((list) =>
    list.some((row) => row.match !== undefined),
  );
  // The headings of the other documents, which a narrowing to a record type leaves out (B-125).
  const elsewhere =
    narrowed === undefined
      ? others.map((other) => ({ other, matched: matchedHeadings(other.headings, wanted) }))
      : [];
  const elsewhereMatch = wanted !== '' && elsewhere.some(({ matched }) => matched.length > 0);
  const looking = wanted !== '' && (blocksMatch || rowsMatch || elsewhereMatch);

  const groups: { readonly group: ReferenceGroup; readonly best: number }[] = [];
  if (blocks.length > 0 && (!looking || blocksMatch)) {
    const best = Math.min(
      ...blocks.map((suggestion) =>
        suggestion.match === undefined ? UNMATCHED : RANK[suggestion.match],
      ),
    );
    groups.push({
      group: {
        kind: 'blocks',
        label: 'Headings, figures and tables',
        suggestions: blocks,
        more: 0,
      },
      best,
    });
  }
  for (const [table, list] of byTable) {
    const rank = (row: RowSuggestion): number =>
      row.match === undefined ? UNMATCHED : RANK[row.match];
    // `sort` is stable, so rows with the same kind of match stay in document order.
    const found = looking
      ? list.filter((row) => row.match !== undefined).sort((a, b) => rank(a) - rank(b))
      : list;
    const first = found[0];
    if (first === undefined) continue;
    groups.push({
      group: {
        kind: 'rows',
        label: captions.get(table) ?? first.label,
        type: first.type,
        table,
        suggestions: found.slice(0, perGroup),
        more: Math.max(0, found.length - perGroup),
      },
      best: Math.min(...found.map(rank)),
    });
  }
  // The other documents come after this one's blocks and its rows, in the order of the project,
  // and only with a match when something matched; with nothing looked for, all of their headings.
  for (const [index, { other, matched }] of elsewhere.entries()) {
    // When nothing matched anywhere, everything is listed, as for this document.
    const headings = looking ? matched : other.headings;
    if (headings.length === 0) continue;
    groups.push({
      group: {
        kind: 'blocks',
        label: other.title,
        suggestions: headings,
        more: 0,
        document: other.path,
      },
      best: UNMATCHED + 1 + index,
    });
  }
  // Also stable: with nothing looked for, the document's blocks come first, then the types.
  return groups.sort((a, b) => a.best - b.best).map(({ group }) => group);
}

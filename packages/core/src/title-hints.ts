import { inlineText, type Block, type DocumentMeta } from './document.js';
import type { Hint } from './hints.js';
import type { Stylesheet } from './stylesheet.js';
import { styleLineage } from './style-resolution.js';

/**
 * The hints of title matter written by hand (ADR 0143, B-424 and B-428; ADR 0164, B-454): a title
 * typed as the first block, `Label: value` lines at the top that name properties of the document, and, where the page
 * template shows no title at all, where the title and the other properties are. The first two move
 * what was typed into the properties; the last opens the Properties tab.
 */

/** A property of the document that a typed label can name. */
export interface TitleProperty {
  /** `title`, `authors`, `classification` or `field:<name>`. */
  readonly key: string;
  /** Whether it holds a list, written as values separated by commas. */
  readonly list: boolean;
}

/** What the hints of title matter know of the document and its page template. */
export interface TitleHintContext {
  /** The document's title, if it has one. */
  readonly title?: string;
  /** Whether its page template has title matter, a title block or a cover (ADR 0144). */
  readonly showsTitle: boolean;
  /** Whether its page template suppresses `no-title-matter`, having no title matter on purpose. */
  readonly quiet: boolean;
  /** The properties by their label and name, in lowercase, that a typed line can name. */
  readonly properties: ReadonlyMap<string, TitleProperty>;
}

/** The properties a hint sets: what a typed line or title holds, as the metadata takes it. */
export interface MetaPatch {
  readonly title?: string;
  readonly authors?: readonly string[];
  readonly classification?: string;
  readonly fields?: Readonly<Record<string, string | readonly string[]>>;
}

/**
 * The labels of the built-in properties, and the words authors type for them. A typed version is the
 * document's own, which a build shows in place of the one from Git (ADR 0153, B-485).
 */
export const BUILT_IN_TITLE_PROPERTIES: ReadonlyMap<string, TitleProperty> = new Map([
  ['title', { key: 'title', list: false }],
  ['author', { key: 'authors', list: true }],
  ['authors', { key: 'authors', list: true }],
  ['by', { key: 'authors', list: true }],
  ['classification', { key: 'classification', list: false }],
  ['version', { key: 'field:version', list: false }],
]);

/** A typed title is a line, not a paragraph. */
const TITLE_MAX = 150;
/** A line `Label: value`, with a short label. */
const LINE = /^([^:\n]{1,40}):\s*(\S.*)$/;

/** The metadata with the properties of a patch set. */
export function applyMetaPatch(meta: DocumentMeta, patch: MetaPatch): DocumentMeta {
  return {
    ...meta,
    ...(patch.title !== undefined ? { title: patch.title } : {}),
    ...(patch.authors !== undefined ? { authors: patch.authors } : {}),
    ...(patch.classification !== undefined ? { classification: patch.classification } : {}),
    fields: { ...meta.fields, ...patch.fields },
  };
}

const textOf = (block: Block): string =>
  block.type === 'heading' || block.type === 'paragraph'
    ? block.content.map(inlineText).join('').trim()
    : '';

/** Whether a block reads as a title: a level 1 heading, or a paragraph in a style of a title. */
function isTitle(block: Block, stylesheet: Stylesheet): boolean {
  if (block.type === 'heading') return block.level === 1;
  if (block.type !== 'paragraph' || block.style === undefined) return false;
  return styleLineage(stylesheet.paragraphStyles, block.style).some(
    (style) => style.name === 'title',
  );
}

/** The patch of a typed line, or undefined when its label names no property. */
function lineOf(
  text: string,
  properties: ReadonlyMap<string, TitleProperty>,
): { readonly key: string; readonly value: string | readonly string[] } | undefined {
  const match = LINE.exec(text);
  const label = match?.[1]?.trim().toLowerCase();
  const value = match?.[2]?.trim();
  if (label === undefined || value === undefined) return undefined;
  const property = properties.get(label) ?? BUILT_IN_TITLE_PROPERTIES.get(label);
  if (property === undefined) return undefined;
  const list = value
    .split(/[,;]/)
    .map((part) => part.trim())
    .filter((part) => part !== '');
  return { key: property.key, value: property.list ? list : value };
}

/** The patch of typed lines, all of which must name a property, or undefined. */
function patchOf(
  lines: readonly string[],
  properties: ReadonlyMap<string, TitleProperty>,
): MetaPatch | undefined {
  let patch: MetaPatch = {};
  for (const text of lines) {
    const line = lineOf(text, properties);
    if (line === undefined) return undefined;
    const { key, value } = line;
    if (key === 'title' && typeof value === 'string') patch = { ...patch, title: value };
    else if (key === 'authors' && typeof value !== 'string') patch = { ...patch, authors: value };
    else if (key === 'classification' && typeof value === 'string') {
      patch = { ...patch, classification: value };
    } else if (key.startsWith('field:')) {
      patch = { ...patch, fields: { ...patch.fields, [key.slice('field:'.length)]: value } };
    }
  }
  return patch;
}

/**
 * The hints of title matter among the blocks that `only` accepts. Blocks that are not looked at may
 * be stand-ins, as for the other hints.
 */
export function findTitleHints(
  blocks: readonly Block[],
  stylesheet: Stylesheet,
  context: TitleHintContext,
  only: (index: number) => boolean = () => true,
): Hint[] {
  const hints: Hint[] = [];
  const first = blocks[0];
  if (first === undefined) return hints;

  // A typed title: the first block, when the document has no title or the same one, or, where the
  // template shows no title, another one.
  const typed = isTitle(first, stylesheet) ? textOf(first) : '';
  const titled = typed !== '' && typed.length <= TITLE_MAX;
  const title = context.title?.trim() ?? '';
  const same = title === typed;
  // Where the template shows no title, the same title set again changes nothing, and another one
  // gives way to the heading, which is the only title the page shows (B-454).
  const offerTitle = titled && (title === '' || same === context.showsTitle);
  if (offerTitle && only(0)) {
    hints.push({
      kind: 'typed-title',
      first: 0,
      last: 0,
      label: "Make this the document's title",
      why: context.showsTitle
        ? 'The title is a property of the document. The page template shows it at the top of the first page, so this line would print it twice.'
        : title === ''
          ? 'The title is a property of the document: the cover, the header and the properties of the Word file show it from there.'
          : `The document's title is "${title}", which its page template does not show. This heading is the title readers see; as the document's title, the header and the properties of the Word file show it too.`,
      conversion: {
        type: 'properties',
        patch: { title: typed },
        remove: context.showsTitle,
      },
    });
  }

  // `Label: value` lines at the top, after a typed title and before the first heading.
  const start = titled ? 1 : 0;
  let end = start;
  const lines: string[] = [];
  for (let index = start; index < blocks.length; index += 1) {
    const block = blocks[index];
    if (block?.type !== 'paragraph') break;
    const split = textOf(block)
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line !== '');
    if (split.length === 0 || patchOf(split, context.properties) === undefined) break;
    lines.push(...split);
    end = index + 1;
  }
  const patch = lines.length === 0 ? undefined : patchOf(lines, context.properties);
  const looked = Array.from({ length: end - start }, (_, at) => start + at).some(only);
  if (patch !== undefined && looked) {
    hints.push({
      kind: 'typed-properties',
      first: start,
      last: end - 1,
      label: "Move to the document's properties",
      why: 'These lines name properties of the document. As properties, the title block, the cover, the header and the Word file show them, and they are checked.',
      conversion: { type: 'properties', patch, remove: true },
    });
  }

  // No title matter at all, and no typed title to move: where the title is.
  if (!context.showsTitle && !context.quiet && !offerTitle && only(0)) {
    hints.push({
      kind: 'no-title-matter',
      first: 0,
      last: 0,
      label: 'Title and properties…',
      why: "This document's page template shows no title. The title and the other properties of the document are in the Properties tab.",
      conversion: { type: 'open', action: 'document-properties' },
    });
  }
  return hints;
}

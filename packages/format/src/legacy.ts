/**
 * Files from before the format was named Keimeno: those of Phrase (ADR 0083) and those of Stanza
 * (ADR 0208). They are not read as documents, project files or stylesheets: they get the
 * `legacy-format` diagnostic, and `stanza migrate` rewrites them with the functions here. Nothing
 * else may use the old names.
 */

/** The names the format had, the latest first. */
const OLD = '(?:stanza|phrase)';

/** The front matter and YAML keys of the old files. */
export const LEGACY_FORMAT_KEYS: readonly string[] = ['stanza-format', 'phrase-format'];

export const LEGACY_FORMAT_CODE = 'legacy-format';

export const LEGACY_FORMAT_MESSAGE =
  'The file is from before the file format was renamed to Keimeno. Run "stanza migrate" on its project, or "Stanza: Migrate Project" in VS Code (ADR 0208).';

/** The result of rewriting one file: the new text and how many places changed. */
export interface LegacyRewrite {
  readonly text: string;
  readonly changes: number;
}

const FORMAT_LINE = new RegExp(`^${OLD}-format(\\s*:)`);
const ANNOTATION = new RegExp(`^(\\s*<!--\\s*)${OLD}:(.*-->\\s*)$`);
/** A comment that is an annotation of an old file, and not an author comment (ADR 0192). */
export const isLegacyAnnotation = (text: string): boolean => new RegExp(`^${OLD}:`).test(text);

const OLD_FENCE = new RegExp(`^${OLD}-`);
const FENCE = /^(\s{0,3})(`{3,}|~{3,})(.*)$/;
/** A link destination that names a document file, with an optional fragment and title. */
const DOCUMENT_LINK = new RegExp(
  `\\]\\(([^()\\s]*?)\\.${OLD}\\.md((?:#[^()\\s]*)?(?:\\s+"[^"]*")?)\\)`,
  'g',
);
/** The same in angle brackets, which a path with spaces needs. */
const BRACKETED_LINK = new RegExp(`\\]\\(<([^<>]*?)\\.${OLD}\\.md(#[^<>]*)?>`, 'g');
/** A slot or metadata link, `[label](stanza:token)`. */
const TOKEN_LINK = new RegExp(`\\]\\(${OLD}:`, 'g');
const LINK_DEFINITION = new RegExp(
  `^(\\s{0,3}\\[[^\\]]+\\]:\\s*)(\\S*?)\\.${OLD}\\.md(#\\S*)?(\\s|$)`,
);
/** The document that a review document is of, in its front matter. */
const REVIEWS_LINE = new RegExp(`^(reviews\\s*:.*)\\.${OLD}\\.md\\b`);

/** Applies `rewrite` to the parts of a line outside inline code spans. */
function outsideCode(line: string, rewrite: (part: string) => string): string {
  let out = '';
  let rest = line;
  for (;;) {
    const open = /`+/.exec(rest);
    if (open === null) return out + rewrite(rest);
    const ticks = open[0];
    const after = rest.slice(open.index + ticks.length);
    const close = new RegExp(`(?<!\`)${ticks}(?!\`)`).exec(after);
    if (close === null) return out + rewrite(rest);
    out += rewrite(rest.slice(0, open.index)) + ticks + after.slice(0, close.index + ticks.length);
    rest = after.slice(close.index + ticks.length);
  }
}

/** Rewrites the links of one line of text, counting each change. */
function rewriteLinks(line: string, count: () => void): string {
  const definition = LINK_DEFINITION.exec(line);
  if (definition !== null) {
    count();
    const [whole, lead = '', path = '', fragment = '', end = ''] = definition;
    return `${lead}${path}.k.md${fragment}${end}${line.slice(whole.length)}`;
  }
  return outsideCode(line, (part) =>
    part
      .replace(DOCUMENT_LINK, (_whole, path: string, rest: string) => {
        count();
        return `](${path}.k.md${rest})`;
      })
      .replace(BRACKETED_LINK, (_whole, path: string, fragment = '') => {
        count();
        return `](<${path}.k.md${String(fragment)}>`;
      })
      .replace(TOKEN_LINK, () => {
        count();
        return '](keimeno:';
      }),
  );
}

/**
 * Rewrites a document of Stanza or Phrase as a Keimeno document: the format key in the front matter,
 * block annotations, the names of semantic fences, and links to old document files or tokens. Ordinary code fences and inline code are left as they are, so examples of the old
 * syntax stay intact. IDs and everything else are unchanged.
 */
export function migrateLegacyDocument(source: string): LegacyRewrite {
  const lines = source.split('\n');
  let changes = 0;
  const count = (): void => {
    changes += 1;
  };
  let index = 0;
  if (lines[0]?.replace(/\r$/, '') === '---') {
    for (index = 1; index < lines.length; index++) {
      const line = lines[index] ?? '';
      if (line.replace(/\r$/, '') === '---') {
        index += 1;
        break;
      }
      if (FORMAT_LINE.test(line)) {
        lines[index] = line.replace(FORMAT_LINE, 'keimeno-format$1');
        count();
      } else if (REVIEWS_LINE.test(line)) {
        lines[index] = line.replace(REVIEWS_LINE, '$1.k.md');
        count();
      }
    }
  }
  let fence: { marker: string; semantic: boolean } | undefined;
  for (; index < lines.length; index++) {
    const line = lines[index] ?? '';
    const opening = FENCE.exec(line);
    if (fence !== undefined) {
      const closing =
        opening !== null &&
        opening[2]?.[0] === fence.marker[0] &&
        (opening[2]?.length ?? 0) >= fence.marker.length &&
        (opening[3] ?? '').trim() === '';
      if (closing) fence = undefined;
      else if (fence.semantic) lines[index] = rewriteBodyLine(line, count);
      continue;
    }
    if (opening !== null) {
      const [, indent = '', marker = '', info = ''] = opening;
      const semantic = OLD_FENCE.test(info);
      if (semantic) {
        lines[index] = `${indent}${marker}keimeno-${info.replace(OLD_FENCE, '')}`;
        count();
      }
      fence = { marker, semantic };
      continue;
    }
    lines[index] = rewriteBodyLine(line, count);
  }
  return { text: lines.join('\n'), changes };
}

/** A line of content: an annotation, or text whose links may need rewriting. */
function rewriteBodyLine(line: string, count: () => void): string {
  const annotation = ANNOTATION.exec(line);
  if (annotation === null) return rewriteLinks(line, count);
  count();
  return `${annotation[1] ?? ''}keimeno:${annotation[2] ?? ''}`;
}

/** Whether a YAML file has the format key of an old file. */
export function isLegacyYaml(source: string): boolean {
  return source.split('\n').some((line) => FORMAT_LINE.test(line));
}

const YAML_TOKEN = new RegExp(`\\(${OLD}:`, 'g');
const YAML_PATH = new RegExp(`\\.${OLD}\\.md\\b`, 'g');

/**
 * Rewrites an old project file, stylesheet, type or baseline: the top-level format key, token links
 * in slots, and paths of documents, such as those of the document list. Comments and layout stay.
 */
export function migrateLegacyYaml(source: string): LegacyRewrite {
  let changes = 0;
  const lines = source.split('\n').map((line) => {
    let next = line;
    if (FORMAT_LINE.test(next)) {
      next = next.replace(FORMAT_LINE, 'keimeno-format$1');
      changes += 1;
    }
    return next
      .replace(YAML_TOKEN, () => {
        changes += 1;
        return '(keimeno:';
      })
      .replace(YAML_PATH, () => {
        changes += 1;
        return '.k.md';
      });
  });
  return { text: lines.join('\n'), changes };
}

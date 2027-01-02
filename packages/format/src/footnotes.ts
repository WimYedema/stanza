/**
 * The footnotes of an ordinary Markdown file (B-539), which the dialect does not have: `[^1]` in a
 * text and `[^1]: The note.` somewhere else. Each is read as text in brackets at its place,
 * `[Footnote: The note.]`, as the Word import writes one (ADR 0043).
 */
import type MarkdownIt from 'markdown-it';
import type { StateBlock, StateCore, StateInline, Token } from 'markdown-it';

/** How the text in brackets starts. */
export const FOOTNOTE_START = '[Footnote: ';

/** The note of a label: its blocks, whose text is not read yet. */
interface Note {
  readonly blocks: Token[];
  /** Whether a text refers to it; a note that none refers to stays where it is written. */
  used: boolean;
  /** Whether it is being written, so that a note cannot hold itself. */
  open: boolean;
}

/** What the reading of a file shares between its blocks and its text. */
export interface FootnoteEnv extends Record<string, unknown> {
  notes?: Map<string, Note>;
  /** The line of each footnote in the text, counted from 0. */
  footnoteLines?: number[];
}

/** A label, as `[^note]`: no spaces and no brackets, as on GitHub. */
const REFERENCE = /^\[\^([^\]\s[]+)\]/;
const DEFINITION = /^\[\^([^\]\s[]+)\]:[ \t]*/;
/** A line that starts a note or a link definition, which ends the text of the note before it. */
const NEXT_DEFINITION = /^\[[^\]]+\]:/;

const DEFINITION_TOKEN = 'footnote_definition';

const keyOf = (label: string): string => label.toLowerCase();

const lineText = (state: StateBlock, line: number): string =>
  state.src.slice((state.bMarks[line] ?? 0) + (state.tShift[line] ?? 0), state.eMarks[line]);

const indentOf = (state: StateBlock, line: number): number =>
  (state.sCount[line] ?? 0) - state.blkIndent;

/** The line after a note: its text runs on to a blank line, and indented blocks belong to it. */
function endOfNote(state: StateBlock, start: number, end: number): number {
  const interrupts = state.md.block.ruler.getRules('paragraph');
  let last = start;
  for (let line = start + 1; line < end; line += 1) {
    if (state.isEmpty(line)) continue;
    const indent = indentOf(state, line);
    if (indent < 4) {
      const runsOn = line === last + 1 && indent >= 0;
      if (!runsOn || NEXT_DEFINITION.test(lineText(state, line))) break;
      if (interrupts.some((rule) => rule(state, line, end, true))) break;
    }
    last = line;
  }
  return last + 1;
}

function readDefinition(state: StateBlock, start: number, end: number, silent: boolean): boolean {
  if (indentOf(state, start) >= 4) return false;
  const text = lineText(state, start);
  const match = DEFINITION.exec(text);
  if (match === null) return false;
  if (silent) return true;

  const next = endOfNote(state, start, end);
  const more = next > start + 1 ? state.getLines(start + 1, next, state.blkIndent + 4, false) : '';
  const env = state.env as FootnoteEnv;
  const notes = (env.notes ??= new Map<string, Note>());
  const note: Note = { blocks: [], used: false, open: false };
  state.md.block.parse(`${text.slice(match[0].length)}\n${more}`, state.md, state.env, note.blocks);
  // The first note of a label counts, as with link definitions.
  const key = keyOf(match[1] ?? '');
  if (!notes.has(key)) notes.set(key, note);

  const token = state.push(DEFINITION_TOKEN, '', 0);
  token.meta = { note };
  token.map = [start, next];
  state.line = next;
  return true;
}

/** A note as text in brackets, its blocks joined by spaces. */
function written(state: StateInline | StateCore, note: Note, inLink: boolean): Token[] {
  const text = (content: string, mark?: 'start' | 'end'): Token => {
    const token = new state.Token(mark === undefined ? 'text' : 'text_special', '', 0);
    token.content = content;
    // The parser joins tokens of plain text that stand together, and would lose what this one is.
    token.meta = mark === undefined ? null : { footnote: mark };
    return token;
  };
  note.used = true;
  note.open = true;
  const parts = note.blocks.flatMap((block): Token[][] => {
    if (block.type === 'inline') {
      const children: Token[] = [];
      state.md.inline.parse(block.content, state.md, state.env, children);
      return [children];
    }
    // Code and raw HTML: their text.
    const source = block.content.trim().replace(/\s+/g, ' ');
    return source === '' ? [] : [[text(source)]];
  });
  note.open = false;
  const content = parts.flatMap((part, index) => (index === 0 ? part : [text(' '), ...part]));
  return [
    text(FOOTNOTE_START, 'start'),
    // A link cannot hold another link.
    ...content.filter(({ type }) => !inLink || (type !== 'link_open' && type !== 'link_close')),
    text(']', 'end'),
  ];
}

function readReference(state: StateInline, silent: boolean): boolean {
  // Looking for the end of the text of a link, the brackets count as brackets.
  if (silent || state.src.charAt(state.pos) !== '[') return false;
  const match = REFERENCE.exec(state.src.slice(state.pos, state.posMax));
  const note = (state.env as FootnoteEnv).notes?.get(keyOf(match?.[1] ?? ''));
  // Without a note, or inside the note itself, it is text.
  if (match === null || note === undefined || note.open) return false;
  if (state.pending !== '') state.pushPending();
  for (const token of written(state, note, state.linkLevel > 0)) {
    state.tokens.push(token);
    state.tokens_meta.push(undefined);
  }
  state.pos += match[0].length;
  return true;
}

/** Takes out the notes that the text holds, keeps the others as paragraphs, and lists the lines. */
function placeNotes(state: StateCore): void {
  const env = state.env as FootnoteEnv;
  const lines: number[] = [];
  const addLines = (inline: Token, line: number): void => {
    let [here, depth] = [line, 0];
    for (const child of inline.children ?? []) {
      const mark = (child.meta as { footnote?: string } | null)?.footnote;
      if (mark === 'start') {
        lines.push(here);
        depth += 1;
      } else if (mark === 'end') depth -= 1;
      else if (depth === 0 && /^(?:soft|hard)break$/.test(child.type)) here += 1;
    }
  };
  let line = 0;
  state.tokens = state.tokens.flatMap((token) => {
    line = token.map?.[0] ?? line;
    if (token.type === 'inline') addLines(token, line);
    if (token.type !== DEFINITION_TOKEN) return [token];
    const note = (token.meta as unknown as { note: Note }).note;
    if (note.used) return [];
    const [open, inline, close] = [
      new state.Token('paragraph_open', 'p', 1),
      new state.Token('inline', '', 0),
      new state.Token('paragraph_close', 'p', -1),
    ];
    open.map = inline.map = token.map;
    inline.children = written(state, note, false);
    addLines(inline, line);
    return [open, inline, close];
  });
  if (lines.length > 0) env.footnoteLines = lines;
}

/** Makes a Markdown parser read footnotes; `env.footnoteLines` then says where they are. */
export function footnotes(markdown: InstanceType<typeof MarkdownIt>): void {
  markdown.block.ruler.before('reference', 'footnote', readDefinition, {
    alt: ['paragraph', 'reference'],
  });
  markdown.inline.ruler.before('link', 'footnote', readReference);
  markdown.core.ruler.after('inline', 'footnotes', placeNotes);
}

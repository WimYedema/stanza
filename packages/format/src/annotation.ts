import {
  isNodeId,
  isRecordName,
  isStyleName,
  type BlockSuppression,
  type ColumnAlign,
  type ColumnFill,
  type Diagnostic,
  type NodeId,
  type StyleName,
} from '@stanza/core';

export interface Annotation {
  readonly id?: NodeId;
  readonly style?: StyleName;
  /** Relative column weights of a table. */
  readonly widths?: readonly number[];
  readonly align?: readonly ColumnAlign[];
  /** Which columns of a table are space to fill in by hand (ADR 0172). */
  readonly fill?: readonly ColumnFill[];
  /** Rows of a table with text only in their first cell are group rows (ADR 0184). */
  readonly groupRows?: true;
  /** The last row of a table is its footer (ADR 0184). */
  readonly footerRow?: true;
  /** The record type of a table's rows (ADR 0108). */
  readonly recordType?: string;
  /** The record type of the headings below a heading (ADR 0176). */
  readonly records?: string;
  /** The set of a typed table's rows (ADR 0151), or of the headings below a heading (ADR 0176). */
  readonly set?: string;
  /** The field that holds the text of the records below a heading (ADR 0176). */
  readonly body?: string;
  /** The field that the headings below hold, for a type without a field `title` (ADR 0179). */
  readonly title?: string;
  /** The record type of a form (ADR 0113). */
  readonly form?: string;
  /** The size of a figure; `full` is not recorded (ADR 0102). */
  readonly size?: 'half';
  /** A figure that only decorates. */
  readonly decorative?: true;
  /** The alt text of a diagram, which has no brackets for it (ADR 0104). */
  readonly alt?: string;
  /** Checks suppressed on the block, with their reasons (ADR 0110). */
  readonly suppress?: readonly BlockSuppression[];
  /** The table is the written rows of the view before it (ADR 0120). */
  readonly written?: true;
}

export interface ParsedAnnotation {
  readonly annotation: Annotation;
  readonly diagnostics: readonly Diagnostic[];
}

const COMMENT = /^<!--\s*keimeno:\s*(.*?)\s*-->$/;
const TOKEN = /#\S+|\.\S+|[A-Za-z][\w-]*="[^"]*"|\S+/g;
const KEY_VALUE = /^([A-Za-z][\w-]*)="([^"]*)"$/;

/**
 * Parses a block annotation such as `<!-- keimeno: #k7m2q9x4zb .cover-title widths="30 70" -->`.
 * Returns undefined when the line is not an annotation.
 */
export function parseAnnotation(line: string, lineNumber: number): ParsedAnnotation | undefined {
  const content = COMMENT.exec(line.trim())?.[1];
  if (content === undefined) return undefined;

  const diagnostics: Diagnostic[] = [];
  const report = (severity: Diagnostic['severity'], code: string, message: string): void => {
    diagnostics.push({ severity, code, message, line: lineNumber });
  };
  let id: NodeId | undefined;
  let style: StyleName | undefined;
  let widths: readonly number[] | undefined;
  let align: readonly ColumnAlign[] | undefined;
  let fill: readonly ColumnFill[] | undefined;
  let recordType: string | undefined;
  let records: string | undefined;
  let body: string | undefined;
  let title: string | undefined;
  let set: string | undefined;
  let form: string | undefined;
  let size: 'half' | undefined;
  let decorative: true | undefined;
  let alt: string | undefined;
  let suppress: readonly BlockSuppression[] | undefined;
  let written: true | undefined;
  let groupRows: true | undefined;
  let footerRow: true | undefined;

  for (const [token] of content.matchAll(TOKEN)) {
    if (token.startsWith('#')) {
      const value = token.slice(1);
      if (!isNodeId(value)) report('error', 'annotation-invalid-id', `Invalid ID "${value}".`);
      else if (id !== undefined) report('warning', 'annotation-duplicate', 'More than one ID.');
      else id = value;
    } else if (token.startsWith('.')) {
      const value = token.slice(1);
      if (!isStyleName(value)) {
        report('error', 'annotation-invalid-style', `Invalid style name "${value}".`);
      } else if (style !== undefined) {
        report('warning', 'annotation-duplicate', 'More than one style.');
      } else style = value;
    } else {
      const pair = KEY_VALUE.exec(token);
      if (pair?.[1] === 'widths') {
        const numbers = (pair[2] ?? '').split(/\s+/).map(Number);
        if (numbers.every((n) => Number.isFinite(n) && n > 0)) widths = numbers;
        else report('error', 'annotation-invalid-widths', 'Widths must be positive numbers.');
      } else if (pair?.[1] === 'align') {
        const words = (pair[2] ?? '').trim().split(/\s+/);
        const read = words.map((word) => (word === '-' ? 'default' : word));
        if (words[0] !== '' && read.every(isColumnAlign)) align = read;
        else {
          report(
            'error',
            'annotation-invalid-align',
            'Align is a word per column: left, center, right, or - for the paragraph style.',
          );
        }
      } else if (pair?.[1] === 'fill') {
        const words = (pair[2] ?? '').trim().split(/\s+/);
        const read = words.map((word) => (word === '-' ? 'none' : word));
        if (words[0] !== '' && read.every(isColumnFill)) fill = read;
        else {
          report(
            'error',
            'annotation-invalid-fill',
            'Fill is a word per column: by-hand for a column filled in by hand, or - for one that is not.',
          );
        }
      } else if (pair?.[1] === 'type') {
        const value = pair[2] ?? '';
        if (isRecordName(value)) recordType = value;
        else report('error', 'annotation-invalid-type', `Invalid record type name "${value}".`);
      } else if (pair?.[1] === 'records') {
        const value = pair[2] ?? '';
        if (isRecordName(value)) records = value;
        else report('error', 'annotation-invalid-type', `Invalid record type name "${value}".`);
      } else if (pair?.[1] === 'body') {
        const value = pair[2] ?? '';
        if (isRecordName(value)) body = value;
        else report('error', 'annotation-invalid-field', `Invalid field name "${value}".`);
      } else if (pair?.[1] === 'title') {
        const value = pair[2] ?? '';
        if (isRecordName(value)) title = value;
        else report('error', 'annotation-invalid-field', `Invalid field name "${value}".`);
      } else if (pair?.[1] === 'set') {
        const value = pair[2] ?? '';
        if (isRecordName(value)) set = value;
        else report('error', 'annotation-invalid-set', `Invalid set name "${value}".`);
      } else if (pair?.[1] === 'form') {
        const value = pair[2] ?? '';
        if (isRecordName(value)) form = value;
        else report('error', 'annotation-invalid-type', `Invalid record type name "${value}".`);
      } else if (pair?.[1] === 'size') {
        if (pair[2] === 'half') size = 'half';
        else if (pair[2] !== 'full') {
          report('error', 'annotation-invalid-size', 'The size must be "full" or "half".');
        }
      } else if (pair?.[1] === 'decorative') {
        if (pair[2] === 'true') decorative = true;
        else report('error', 'annotation-invalid-decorative', 'Decorative must be "true".');
      } else if (pair?.[1] === 'alt') {
        alt = unescapeValue(pair[2] ?? '');
      } else if (pair?.[1] === 'suppress') {
        const read = parseSuppress(unescapeValue(pair[2] ?? ''));
        for (const code of read.invalid) {
          report(
            'error',
            'annotation-invalid-suppress',
            `Invalid check code "${code}" in suppress.`,
          );
        }
        for (const code of read.duplicates) {
          report('warning', 'annotation-duplicate', `"${code}" is suppressed more than once.`);
        }
        if (read.suppress.length > 0) suppress = read.suppress;
      } else if (pair?.[1] !== undefined) {
        report('warning', 'annotation-unknown-key', `Unknown annotation key "${pair[1]}".`);
      } else if (token === 'written') {
        written = true;
      } else if (token === 'group-rows') {
        groupRows = true;
      } else if (token === 'footer-row') {
        footerRow = true;
      } else {
        report('warning', 'annotation-unexpected-token', `Unexpected token "${token}".`);
      }
    }
  }

  const annotation: Annotation = {
    ...(id !== undefined ? { id } : {}),
    ...(style !== undefined ? { style } : {}),
    ...(widths !== undefined ? { widths } : {}),
    ...(align !== undefined ? { align } : {}),
    ...(fill !== undefined ? { fill } : {}),
    ...(groupRows !== undefined ? { groupRows } : {}),
    ...(footerRow !== undefined ? { footerRow } : {}),
    ...(recordType !== undefined ? { recordType } : {}),
    ...(records !== undefined ? { records } : {}),
    ...(set !== undefined ? { set } : {}),
    ...(body !== undefined ? { body } : {}),
    ...(title !== undefined ? { title } : {}),
    ...(form !== undefined ? { form } : {}),
    ...(size !== undefined ? { size } : {}),
    ...(decorative !== undefined ? { decorative } : {}),
    ...(alt !== undefined ? { alt } : {}),
    ...(suppress !== undefined ? { suppress } : {}),
    ...(written !== undefined ? { written } : {}),
  };
  return { annotation, diagnostics };
}

/** The annotation comment for a block, or undefined when there is nothing to record. */
export function formatAnnotation(annotation: Annotation): string | undefined {
  const parts: string[] = [];
  if (annotation.written !== undefined) parts.push('written');
  if (annotation.id !== undefined) parts.push(`#${annotation.id}`);
  if (annotation.style !== undefined) parts.push(`.${annotation.style}`);
  if (annotation.recordType !== undefined) parts.push(`type="${annotation.recordType}"`);
  if (annotation.records !== undefined) parts.push(`records="${annotation.records}"`);
  if (annotation.set !== undefined) parts.push(`set="${annotation.set}"`);
  if (annotation.title !== undefined) parts.push(`title="${annotation.title}"`);
  if (annotation.body !== undefined) parts.push(`body="${annotation.body}"`);
  if (annotation.form !== undefined) parts.push(`form="${annotation.form}"`);
  if (annotation.widths !== undefined) parts.push(`widths="${annotation.widths.join(' ')}"`);
  if (annotation.align !== undefined && annotation.align.some((each) => each !== 'default')) {
    const words = annotation.align.map((each) => (each === 'default' ? '-' : each));
    parts.push(`align="${words.join(' ')}"`);
  }
  if (annotation.fill !== undefined && annotation.fill.some((each) => each !== 'none')) {
    const words = annotation.fill.map((each) => (each === 'none' ? '-' : each));
    parts.push(`fill="${words.join(' ')}"`);
  }
  if (annotation.groupRows !== undefined) parts.push('group-rows');
  if (annotation.footerRow !== undefined) parts.push('footer-row');
  if (annotation.size !== undefined) parts.push(`size="${annotation.size}"`);
  if (annotation.decorative !== undefined) parts.push('decorative="true"');
  if (annotation.alt !== undefined) parts.push(`alt="${escapeValue(annotation.alt)}"`);
  if (annotation.suppress !== undefined && annotation.suppress.length > 0) {
    parts.push(`suppress="${escapeValue(formatSuppress(annotation.suppress))}"`);
  }
  return parts.length === 0 ? undefined : `<!-- keimeno: ${parts.join(' ')} -->`;
}

const CODE = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const ENTRY = /^\s*([^\s:;]+)\s*(?::(.*))?$/s;
const NEXT_ENTRY = /^\s*[a-z][a-z0-9-]*\s*:/;

/**
 * The suppressions of `suppress="code: reason; code: reason"`. After a reason, a part that does
 * not start with a code and a colon belongs to that reason, so a reason can hold `;`. A code without a
 * reason is kept with an empty one, which the checks report.
 */
function parseSuppress(value: string): {
  readonly suppress: readonly BlockSuppression[];
  readonly invalid: readonly string[];
  readonly duplicates: readonly string[];
} {
  const parts: string[] = [];
  for (const part of value.split(';')) {
    if (part.trim() === '') continue;
    const last = parts.length - 1;
    const previous = parts[last];
    if (previous?.includes(':') === true && !NEXT_ENTRY.test(part)) {
      parts[last] = `${previous};${part}`;
    } else parts.push(part);
  }
  const suppress: BlockSuppression[] = [];
  const invalid: string[] = [];
  const duplicates: string[] = [];
  for (const part of parts) {
    const match = ENTRY.exec(part);
    const code = match?.[1] ?? (part.split(':')[0] ?? '').trim();
    if (match === null || !CODE.test(code)) invalid.push(code);
    else if (suppress.some((s) => s.code === code)) duplicates.push(code);
    else suppress.push({ code, reason: (match[2] ?? '').trim() });
  }
  return { suppress, invalid, duplicates };
}

/** The normal form: sorted by code, `code: reason`, separated by `; `. */
function formatSuppress(suppress: readonly BlockSuppression[]): string {
  return [...suppress]
    .sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0))
    .map((s) => (s.reason === '' ? s.code : `${s.code}: ${s.reason}`))
    .join('; ');
}

/**
 * A value in quotes, as HTML writes an attribute: `&`, `"`, `<` and `>` as references, so that the
 * value can hold quotes and can never end the comment. A line break becomes a space.
 */
function escapeValue(value: string): string {
  return value
    .replace(/\s*\n\s*/g, ' ')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function unescapeValue(value: string): string {
  const named: Record<string, string> = { amp: '&', quot: '"', lt: '<', gt: '>' };
  return value.replace(/&(amp|quot|lt|gt);/g, (_, name: string) => named[name] ?? '');
}

const COLUMN_ALIGNS: readonly string[] = ['left', 'center', 'right', 'default'];

/** Whether a word is the alignment of a column (ADR 0154). */
const isColumnAlign = (word: string): word is ColumnAlign => COLUMN_ALIGNS.includes(word);

/** Whether a word says if a column is space to fill in (ADR 0172); other words are for later. */
const isColumnFill = (word: string): word is ColumnFill => word === 'by-hand' || word === 'none';

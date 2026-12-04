import {
  isNodeId,
  isRecordName,
  isStyleName,
  type Diagnostic,
  type NodeId,
  type StyleName,
} from '@stanza/core';

export interface Annotation {
  readonly id?: NodeId;
  readonly style?: StyleName;
  /** Relative column weights of a table. */
  readonly widths?: readonly number[];
  /** The record type of a table's rows (ADR 0108). */
  readonly recordType?: string;
  /** The size of a figure; `full` is not recorded (ADR 0102). */
  readonly size?: 'half';
  /** A figure that only decorates. */
  readonly decorative?: true;
  /** The alt text of a diagram, which has no brackets for it (ADR 0104). */
  readonly alt?: string;
}

export interface ParsedAnnotation {
  readonly annotation: Annotation;
  readonly diagnostics: readonly Diagnostic[];
}

const COMMENT = /^<!--\s*stanza:\s*(.*?)\s*-->$/;
const TOKEN = /#\S+|\.\S+|[A-Za-z][\w-]*="[^"]*"|\S+/g;
const KEY_VALUE = /^([A-Za-z][\w-]*)="([^"]*)"$/;

/**
 * Parses a block annotation such as `<!-- stanza: #k7m2q9x4zb .cover-title widths="30 70" -->`.
 * Returns undefined when the line is not an annotation.
 */
export function parseAnnotation(line: string, lineNumber: number): ParsedAnnotation | undefined {
  const body = COMMENT.exec(line.trim())?.[1];
  if (body === undefined) return undefined;

  const diagnostics: Diagnostic[] = [];
  const report = (severity: Diagnostic['severity'], code: string, message: string): void => {
    diagnostics.push({ severity, code, message, line: lineNumber });
  };
  let id: NodeId | undefined;
  let style: StyleName | undefined;
  let widths: readonly number[] | undefined;
  let recordType: string | undefined;
  let size: 'half' | undefined;
  let decorative: true | undefined;
  let alt: string | undefined;

  for (const [token] of body.matchAll(TOKEN)) {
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
      } else if (pair?.[1] === 'type') {
        const value = pair[2] ?? '';
        if (isRecordName(value)) recordType = value;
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
      } else if (pair?.[1] !== undefined) {
        report('warning', 'annotation-unknown-key', `Unknown annotation key "${pair[1]}".`);
      } else {
        report('warning', 'annotation-unexpected-token', `Unexpected token "${token}".`);
      }
    }
  }

  const annotation: Annotation = {
    ...(id !== undefined ? { id } : {}),
    ...(style !== undefined ? { style } : {}),
    ...(widths !== undefined ? { widths } : {}),
    ...(recordType !== undefined ? { recordType } : {}),
    ...(size !== undefined ? { size } : {}),
    ...(decorative !== undefined ? { decorative } : {}),
    ...(alt !== undefined ? { alt } : {}),
  };
  return { annotation, diagnostics };
}

/** The annotation comment for a block, or undefined when there is nothing to record. */
export function formatAnnotation(annotation: Annotation): string | undefined {
  const parts: string[] = [];
  if (annotation.id !== undefined) parts.push(`#${annotation.id}`);
  if (annotation.style !== undefined) parts.push(`.${annotation.style}`);
  if (annotation.recordType !== undefined) parts.push(`type="${annotation.recordType}"`);
  if (annotation.widths !== undefined) parts.push(`widths="${annotation.widths.join(' ')}"`);
  if (annotation.size !== undefined) parts.push(`size="${annotation.size}"`);
  if (annotation.decorative !== undefined) parts.push('decorative="true"');
  if (annotation.alt !== undefined) parts.push(`alt="${escapeValue(annotation.alt)}"`);
  return parts.length === 0 ? undefined : `<!-- stanza: ${parts.join(' ')} -->`;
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

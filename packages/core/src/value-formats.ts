import { unitAfter, zerosAfter, type UnitPlace } from './number-columns.js';
import type { RecordFieldType, ValueType } from './record-types.js';
import type { FieldValue } from './record-values.js';

/**
 * How a view writes the values of records (ADR 0111): the stylesheet's `values`, with these
 * defaults. The data stays in its canonical form (ADR 0108); only a view formats it.
 */
export interface ValueFormats {
  readonly number: {
    /** The decimal mark. */
    readonly decimal: string;
    /** The mark between groups of three digits; empty for none. */
    readonly group: string;
  };
  /** A pattern of `D`, `DD`, `M`, `MM` and `YYYY` with any other characters between. */
  readonly date: string;
  /** The words for yes and for no. */
  readonly yesNo: readonly [string, string];
  /** The word over the records without a value, in a view with groups (ADR 0184). */
  readonly none: string;
  /** Where a column shows the unit of its numbers (ADR 0188). */
  readonly unit: UnitPlace;
}

export const DEFAULT_VALUE_FORMATS: ValueFormats = {
  number: { decimal: '.', group: '' },
  date: 'YYYY-MM-DD',
  yesNo: ['yes', 'no'],
  none: 'None',
  unit: 'header',
};

export type DatePart =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'D' | 'DD' | 'M' | 'MM' | 'YYYY' };

/**
 * The parts of a date pattern, or undefined when a run of `D`, `M` or `Y` is none of `D`, `DD`,
 * `M`, `MM` and `YYYY`. Every other character is text.
 */
export function parseDatePattern(pattern: string): readonly DatePart[] | undefined {
  const parts: DatePart[] = [];
  for (const match of pattern.matchAll(/D+|M+|Y+|[^DMY]+/g)) {
    const run = match[0];
    if (!/^[DMY]/.test(run)) {
      parts.push({ kind: 'text', text: run });
    } else if (run === 'D' || run === 'DD' || run === 'M' || run === 'MM' || run === 'YYYY') {
      parts.push({ kind: run });
    } else {
      return undefined;
    }
  }
  return parts;
}

/**
 * A canonical date, `YYYY-MM-DD` or the month `YYYY-MM`, in a pattern. A month leaves out the day
 * and the text between it and the next part, or, when the day is last, the text before it.
 */
export function formatDate(value: string, pattern: string): string {
  const match = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(value);
  const parsed = parseDatePattern(pattern);
  if (match === null || parsed === undefined) return value;
  const [year, month, day] = [match[1] ?? '', match[2] ?? '', match[3]];
  let parts = [...parsed];
  if (day === undefined) {
    const at = parts.findIndex((part) => part.kind === 'D' || part.kind === 'DD');
    if (at !== -1) {
      const last = !parts.slice(at + 1).some((part) => part.kind !== 'text');
      const from = last && parts[at - 1]?.kind === 'text' ? at - 1 : at;
      const to = !last && parts[at + 1]?.kind === 'text' ? at + 2 : at + 1;
      parts = [...parts.slice(0, from), ...parts.slice(to)];
    }
  }
  return parts
    .map((part) => {
      switch (part.kind) {
        case 'text':
          return part.text;
        case 'YYYY':
          return year;
        case 'MM':
          return month;
        case 'M':
          return String(Number(month));
        case 'DD':
          return day ?? '';
        case 'D':
          return day === undefined ? '' : String(Number(day));
      }
    })
    .join('');
}

/** A canonical number, such as `-1234.5`, with the decimal mark and the group mark given. */
export function formatNumber(value: string, format: ValueFormats['number']): string {
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(value);
  if (match === null) return value;
  const [sign, whole, fraction] = [match[1] ?? '', match[2] ?? '', match[3]];
  const grouped =
    format.group === '' ? whole : whole.replace(/\B(?=(\d{3})+(?!\d))/g, format.group);
  return sign + grouped + (fraction === undefined ? '' : format.decimal + fraction);
}

/** The text of a reference: the title or key of the record it names, by its record type. */
export type ReferenceText = (type: string, key: string) => string | undefined;

function formatSingle(
  type: ValueType,
  value: string,
  formats: ValueFormats,
  reference: ReferenceText | undefined,
): string {
  switch (type.kind) {
    case 'number':
      return formatNumber(value + zerosAfter(value, type), formats.number) + unitAfter(type.unit);
    case 'date':
      return formatDate(value, formats.date);
    case 'yes-no':
      return value === 'yes' ? formats.yesNo[0] : value === 'no' ? formats.yesNo[1] : value;
    case 'reference':
      return reference?.(type.to, value) ?? value;
    case 'text':
    case 'rich-text':
    case 'choice':
      return value;
  }
}

/**
 * A value of a field as a view writes it (ADR 0111): a number with the marks of the stylesheet and
 * its unit (ADR 0188), a date in its pattern, yes and no in its words, a reference as the title or key of its record,
 * and a list as its values joined by `, `. Rich text stays Markdown, for the caller to read.
 */
export function formatValue(
  type: RecordFieldType,
  value: FieldValue,
  formats: ValueFormats = DEFAULT_VALUE_FORMATS,
  reference?: ReferenceText,
): string {
  if (type.kind === 'list') {
    const values = typeof value === 'string' ? [value] : value;
    return values.map((item) => formatSingle(type.of, item, formats, reference)).join(', ');
  }
  return typeof value === 'string'
    ? formatSingle(type, value, formats, reference)
    : value.map((item) => formatSingle(type, item, formats, reference)).join(', ');
}

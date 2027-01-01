import { DEFAULT_VALUE_FORMATS, parseDatePattern, type ValueFormats } from '@stanza/core';
import {
  asMap,
  checkKeys,
  describe,
  join,
  readString,
  type Data,
  type Report,
} from './yaml-decode.js';

/** A mark that could be read as part of a number: a digit, or a minus sign. */
const NUMERIC = /[0-9-]/;

function readNumberFormat(map: Data, path: string, report: Report): ValueFormats['number'] {
  const fallback = DEFAULT_VALUE_FORMATS.number;
  const here = join(path, 'number');
  if (map['number'] === undefined || map['number'] === null) return fallback;
  const entry = asMap(map['number'], here, report);
  if (entry === undefined) return fallback;
  checkKeys(entry, ['decimal', 'group'], here, report);
  let decimal = readString(entry, 'decimal', here, report);
  // `group:` left empty, or `''`, means no mark between groups.
  let group = entry['group'] === null ? '' : readString(entry, 'group', here, report);
  if (decimal !== undefined && (decimal === '' || NUMERIC.test(decimal))) {
    report(
      'invalid-value',
      'The decimal mark is one or more characters that are not digits or a minus sign.',
      join(here, 'decimal'),
    );
    decimal = undefined;
  }
  if (group !== undefined && NUMERIC.test(group)) {
    report(
      'invalid-value',
      'The group mark has no digits or minus sign; leave it empty for none.',
      join(here, 'group'),
    );
    group = undefined;
  }
  const result = { decimal: decimal ?? fallback.decimal, group: group ?? fallback.group };
  if (result.decimal === result.group) {
    report(
      'invalid-value',
      `The decimal mark and the group mark are both "${result.decimal}", so a number could be read two ways.`,
      here,
    );
    return fallback;
  }
  return result;
}

function readDateFormat(map: Data, path: string, report: Report): string {
  const here = join(path, 'date');
  const pattern = readString(map, 'date', path, report);
  if (pattern === undefined) return DEFAULT_VALUE_FORMATS.date;
  const parts = parseDatePattern(pattern);
  const count = (...kinds: string[]): number =>
    parts?.filter((part) => kinds.includes(part.kind)).length ?? 0;
  if (parts === undefined) {
    report(
      'invalid-value',
      `"${pattern}" has a run of D, M or Y that is none of D, DD, M, MM and YYYY.`,
      here,
    );
  } else if (count('D', 'DD') !== 1 || count('M', 'MM') !== 1 || count('YYYY') !== 1) {
    report(
      'invalid-value',
      `"${pattern}" must have the day (D or DD), the month (M or MM) and the year (YYYY), each once.`,
      here,
    );
  } else {
    return pattern;
  }
  return DEFAULT_VALUE_FORMATS.date;
}

function readYesNo(map: Data, path: string, report: Report): ValueFormats['yesNo'] {
  const here = join(path, 'yes-no');
  const value = map['yes-no'];
  if (value === undefined || value === null) return DEFAULT_VALUE_FORMATS.yesNo;
  if (
    !Array.isArray(value) ||
    value.length !== 2 ||
    !value.every((word) => typeof word === 'string' && word.trim() !== '')
  ) {
    report(
      'invalid-type',
      `Expected the two words for yes and no, as in [ja, nee]; found ${describe(value)}.`,
      here,
    );
    return DEFAULT_VALUE_FORMATS.yesNo;
  }
  const [yes, no] = (value as string[]).map((word) => word.trim()) as [string, string];
  if (yes === no) {
    report('invalid-value', `Yes and no are both "${yes}".`, here);
    return DEFAULT_VALUE_FORMATS.yesNo;
  }
  return [yes, no];
}

/** The word for no value; one that is empty or no text has the default. */
function readNone(map: Data, path: string, report: Report): string {
  const word = readString(map, 'none', path, report)?.trim();
  if (word !== '') return word ?? DEFAULT_VALUE_FORMATS.none;
  report('invalid-value', 'The word for no value cannot be empty.', join(path, 'none'));
  return DEFAULT_VALUE_FORMATS.none;
}

/** Where a column shows the unit of its numbers (ADR 0188). */
function readUnitPlace(map: Data, path: string, report: Report): ValueFormats['unit'] {
  const place = readString(map, 'unit', path, report);
  if (place === undefined || place === 'header' || place === 'value') {
    return place ?? DEFAULT_VALUE_FORMATS.unit;
  }
  report(
    'invalid-value',
    `The unit of a column is in its "header" or after each "value", not "${place}".`,
    join(path, 'unit'),
  );
  return DEFAULT_VALUE_FORMATS.unit;
}

/**
 * The `values` of a stylesheet (ADR 0111): how a view writes numbers, dates and yes-no values,
 * the word for no value (ADR 0184), and where a column has the unit of its numbers (ADR 0188).
 * What is left out, or wrong, has its default.
 */
export function readValueFormats(data: Data, report: Report): ValueFormats | undefined {
  const path = 'values';
  if (data[path] === undefined) return undefined;
  const map = data[path] === null ? {} : asMap(data[path], path, report);
  if (map === undefined) return undefined;
  checkKeys(map, ['number', 'date', 'yes-no', 'none', 'unit'], path, report);
  return {
    number: readNumberFormat(map, path, report),
    date: readDateFormat(map, path, report),
    yesNo: readYesNo(map, path, report),
    none: readNone(map, path, report),
    unit: readUnitPlace(map, path, report),
  };
}

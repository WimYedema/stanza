import {
  DEFAULT_CAPTIONS,
  DEFAULT_HEADING_WORDS,
  DEFAULT_TABLE_OF_CONTENTS,
  DIAGRAM_COLOR_ROLES,
  PARAGRAPH_PROPERTIES,
  TEXT_PROPERTIES,
  checkStylesheetLooks,
  isStyleName,
  suppressStyleChecks,
  propertyKeys,
  validateStylesheet,
  VARIANT_NAMES,
  type BandedRows,
  type Border,
  type BreakStyle,
  type LabelWidth,
  type CellStyle,
  type NoteStyle,
  type CaptionKind,
  type CaptionNumbering,
  type CaptionStyle,
  type ReferenceCase,
  type CharacterStyle,
  type ColorValue,
  type Diagnostic,
  type DiagramColorRole,
  type DiagramStyle,
  type FontValue,
  type HeaderRow,
  type HeadingWords,
  type LineSpacing,
  type ParagraphProps,
  type ParagraphStyle,
  type PropertyType,
  type StyleName,
  type StyleProperty,
  type StyleSuppressions,
  type RecordFieldsStyle,
  type Stylesheet,
  type TableBorders,
  type TableOfContentsOptions,
  type TableStyle,
  type TextProps,
  type VariantDeclaration,
  type VariantName,
} from '@stanza/core';
import {
  KEBAB_CASE,
  asMap,
  checkKeys,
  colorOf,
  readColor,
  describe,
  isNonEmptyStringList,
  join,
  readBoolean,
  readString,
  readFormatVersion,
  reportLegacyFormat,
  reportNewerFormat,
  readName,
  readNumber,
  readSuppress,
  readYamlRoot,
  type Data,
  type Mutable,
  type Report,
} from './yaml-decode.js';
import { STYLESHEET_FORMAT_VERSION } from './front-matter.js';
import { readPageTemplate } from './stylesheet-pages.js';
import { readValueFormats } from './stylesheet-values.js';

export interface StylesheetParseResult {
  readonly stylesheet: Stylesheet;
  readonly diagnostics: readonly Diagnostic[];
  /** The `keimeno-format` value found in the file, when there was one. */
  readonly formatVersion: number | undefined;
}

const EMPTY: Stylesheet = {
  tokens: { colors: new Map(), fonts: new Map() },
  paragraphStyles: new Map(),
  characterStyles: new Map(),
  tableStyles: new Map(),
  pageTemplates: new Map(),
  tableOfContents: DEFAULT_TABLE_OF_CONTENTS,
};

function readFont(map: Data, key: string, path: string, report: Report): FontValue | undefined {
  const value = map[key];
  if (value === undefined) return undefined;
  if (typeof value === 'string' && KEBAB_CASE.test(value)) return { kind: 'token', name: value };
  if (isNonEmptyStringList(value)) return { kind: 'families', families: value };
  report(
    'invalid-type',
    `Expected a font token name or a list of family names, found ${describe(value)}.`,
    join(path, key),
  );
  return undefined;
}

/** One of a fixed set of words, reported with all of them when it is none. */
function readChoice(
  map: Data,
  key: string,
  values: readonly string[],
  path: string,
  report: Report,
): string | undefined {
  const value = map[key];
  if (value === undefined) return undefined;
  if (typeof value === 'string' && values.includes(value)) return value;
  const last = values[values.length - 1] ?? '';
  report(
    'invalid-value',
    `Expected ${values.slice(0, -1).join(', ')}, or ${last}.`,
    join(path, key),
  );
  return undefined;
}

/** Reads the value of a property of a kind that is written as one value. */
function readProperty(
  type: PropertyType,
  key: string,
  map: Data,
  path: string,
  report: Report,
): unknown {
  switch (type.kind) {
    case 'number':
      return readNumber(map, key, path, report);
    case 'boolean':
      return readBoolean(map, key, path, report);
    case 'color':
      return readColor(map, key, path, report);
    case 'font':
      return readFont(map, key, path, report);
    case 'choice':
      return readChoice(map, key, type.values, path, report);
    case 'line-spacing':
      return readLineSpacing(map, path, report);
    default:
      // The others are mappings with properties of their own, read where they are used.
      return undefined;
  }
}

/** The properties of a list as the model has them: only those that are set, in list order. */
function readProperties(
  properties: readonly (StyleProperty & { readonly prop: string })[],
  map: Data,
  path: string,
  report: Report,
): Record<string, unknown> {
  const props: Record<string, unknown> = {};
  for (const { key, prop, type } of properties) {
    const value = readProperty(type, key, map, path, report);
    if (value !== undefined) props[prop] = value;
  }
  return props;
}

// The list of properties names the fields of the model, and a test keeps the two together.
function readText(map: Data, path: string, report: Report): TextProps {
  return readProperties(TEXT_PROPERTIES, map, path, report);
}

/** The width of a label column (ADR 0182): `auto`, a percentage as text, or points. */
function readLabelWidth(map: Data, path: string, report: Report): LabelWidth | undefined {
  const value = map['label-width'];
  if (value === undefined) return undefined;
  if (value === 'auto') return { kind: 'auto' };
  if (typeof value === 'number' && Number.isFinite(value)) return { kind: 'points', pt: value };
  const percent = typeof value === 'string' ? /^(\d+(?:\.\d+)?)%$/.exec(value)?.[1] : undefined;
  if (percent !== undefined) return { kind: 'percent', percent: Number(percent) };
  report(
    'invalid-value',
    'Give auto, a percentage such as 25%, or a number of points.',
    join(path, 'label-width'),
  );
  return undefined;
}

function readLineSpacing(map: Data, path: string, report: Report): LineSpacing | undefined {
  if (map['line-spacing'] === undefined) return undefined;
  const here = join(path, 'line-spacing');
  const spacing = asMap(map['line-spacing'], here, report);
  if (spacing === undefined) return undefined;
  checkKeys(spacing, ['at-least', 'exactly', 'multiple'], here, report);
  const atLeast = readNumber(spacing, 'at-least', here, report);
  const exactly = readNumber(spacing, 'exactly', here, report);
  const multiple = readNumber(spacing, 'multiple', here, report);
  const given = [atLeast, exactly, multiple].filter((value) => value !== undefined);
  if (given.length !== 1) {
    report('invalid-value', 'Give exactly one of at-least, exactly, or multiple.', here);
    return undefined;
  }
  if (atLeast !== undefined) return { rule: 'at-least', pt: atLeast };
  if (exactly !== undefined) return { rule: 'exactly', pt: exactly };
  return multiple === undefined ? undefined : { rule: 'multiple', factor: multiple };
}

function readParagraph(map: Data, path: string, report: Report): ParagraphProps {
  return readProperties(PARAGRAPH_PROPERTIES, map, path, report);
}

function readVariants(
  map: Data,
  path: string,
  report: Report,
): Readonly<Partial<Record<VariantName, VariantDeclaration>>> {
  const variants: Partial<Record<VariantName, VariantDeclaration>> = {};
  if (map['variants'] === undefined) return variants;
  const here = join(path, 'variants');
  const declared = asMap(map['variants'], here, report);
  if (declared === undefined) return variants;
  checkKeys(declared, VARIANT_NAMES, here, report);
  for (const mark of VARIANT_NAMES) {
    const value = declared[mark];
    if (value === undefined) continue;
    if (value === false) {
      variants[mark] = null;
      continue;
    }
    const props = asMap(value, join(here, mark), report);
    if (props === undefined) continue;
    checkKeys(props, propertyKeys('variant'), join(here, mark), report);
    variants[mark] = readText(props, join(here, mark), report);
  }
  return variants;
}

/** The `suppress` of a style, as a field to spread into it. */
function suppressOf(map: Data, path: string, report: Report): { suppress?: StyleSuppressions } {
  const suppress = readSuppress(map, path, report);
  return suppress === undefined ? {} : { suppress };
}

function readParagraphStyle(map: Data, path: string, report: Report): ParagraphStyle {
  checkKeys(map, propertyKeys('paragraph-style'), path, report);
  const basedOn = readName(map, 'based-on', path, report);
  const label = readString(map, 'label', path, report);
  return {
    ...(basedOn !== undefined ? { basedOn } : {}),
    ...(label !== undefined ? { label } : {}),
    ...suppressOf(map, path, report),
    text: readText(map, path, report),
    paragraph: readParagraph(map, path, report),
    variants: readVariants(map, path, report),
  };
}

function readCharacterStyle(map: Data, path: string, report: Report): CharacterStyle {
  checkKeys(map, propertyKeys('character-style'), path, report);
  const basedOn = readName(map, 'based-on', path, report);
  const label = readString(map, 'label', path, report);
  return {
    ...(basedOn !== undefined ? { basedOn } : {}),
    ...(label !== undefined ? { label } : {}),
    ...suppressOf(map, path, report),
    text: readText(map, path, report),
  };
}

function readBorder(map: Data, key: string, path: string, report: Report): Border | undefined {
  if (map[key] === undefined) return undefined;
  const here = join(path, key);
  const border = asMap(map[key], here, report);
  if (border === undefined) return undefined;
  checkKeys(border, propertyKeys('border'), here, report);
  const widthPt = readNumber(border, 'width', here, report);
  const color = readColor(border, 'color', here, report);
  if (widthPt === undefined || color === undefined) {
    if (widthPt === undefined && border['width'] === undefined) {
      report('missing-property', 'A border needs a width.', join(here, 'width'));
    }
    if (color === undefined && border['color'] === undefined) {
      report('missing-property', 'A border needs a color.', join(here, 'color'));
    }
    return undefined;
  }
  return { widthPt, color };
}

function readTableStyle(map: Data, path: string, report: Report): TableStyle {
  checkKeys(map, propertyKeys('table-style'), path, report);
  const style: Mutable<TableStyle> = {};
  const basedOn = readName(map, 'based-on', path, report);
  if (basedOn !== undefined) style.basedOn = basedOn;
  const label = readString(map, 'label', path, report);
  if (label !== undefined) style.label = label;
  const suppress = readSuppress(map, path, report);
  if (suppress !== undefined) style.suppress = suppress;
  const cellStyle = readName(map, 'cell-style', path, report);
  if (cellStyle !== undefined) style.cellStyle = cellStyle;

  if (map['border'] !== undefined) {
    const here = join(path, 'border');
    const borders = asMap(map['border'], here, report);
    if (borders !== undefined) {
      checkKeys(borders, propertyKeys('borders'), here, report);
      const result: Mutable<TableBorders> = {};
      const outer = readBorder(borders, 'outer', here, report);
      if (outer !== undefined) result.outer = outer;
      const horizontal = readBorder(borders, 'inside-horizontal', here, report);
      if (horizontal !== undefined) result.insideHorizontal = horizontal;
      const vertical = readBorder(borders, 'inside-vertical', here, report);
      if (vertical !== undefined) result.insideVertical = vertical;
      style.border = result;
    }
  }

  if (map['header-row'] !== undefined) {
    const here = join(path, 'header-row');
    const row = asMap(map['header-row'], here, report);
    if (row !== undefined) {
      checkKeys(row, propertyKeys('header-row'), here, report);
      const header: Mutable<HeaderRow> = { text: readText(row, here, report) };
      const background = readColor(row, 'background', here, report);
      if (background !== undefined) header.background = background;
      const repeat = readBoolean(row, 'repeat', here, report);
      if (repeat !== undefined) header.repeat = repeat;
      style.headerRow = header;
    }
  }

  for (const [key, prop] of [
    ['group-row', 'groupRow'],
    ['footer-row', 'footerRow'],
  ] as const) {
    if (map[key] === undefined) continue;
    const here = join(path, key);
    const row = asMap(map[key], here, report);
    if (row === undefined) continue;
    checkKeys(row, propertyKeys(key), here, report);
    const background = readColor(row, 'background', here, report);
    style[prop] = {
      text: readText(row, here, report),
      ...(background !== undefined ? { background } : {}),
    };
  }

  if (map['banded-rows'] !== undefined) {
    const here = join(path, 'banded-rows');
    const bands = asMap(map['banded-rows'], here, report);
    if (bands !== undefined) {
      checkKeys(bands, propertyKeys('banded-rows'), here, report);
      const result: Mutable<BandedRows> = {};
      const odd = readColor(bands, 'odd', here, report);
      if (odd !== undefined) result.odd = odd;
      const even = readColor(bands, 'even', here, report);
      if (even !== undefined) result.even = even;
      style.bandedRows = result;
    }
  }

  const padding = readNumber(map, 'cell-padding', path, report);
  if (padding !== undefined) style.cellPaddingPt = padding;
  const spaceAfter = readNumber(map, 'space-after', path, report);
  if (spaceAfter !== undefined) style.spaceAfterPt = spaceAfter;
  const fillHeight = readNumber(map, 'fill-height', path, report);
  if (fillHeight !== undefined) style.fillHeightPt = fillHeight;
  const labelWidth = readLabelWidth(map, path, report);
  if (labelWidth !== undefined) style.labelWidth = labelWidth;
  return style;
}

/** A style of a break (ADR 0117): the line it takes, and a text or a rule drawn in it. */
function readBreakStyle(map: Data, path: string, report: Report): BreakStyle {
  checkKeys(map, propertyKeys('break-style'), path, report);
  const style: Mutable<BreakStyle> = {};
  const basedOn = readName(map, 'based-on', path, report);
  if (basedOn !== undefined) style.basedOn = basedOn;
  const label = readString(map, 'label', path, report);
  if (label !== undefined) style.label = label;
  const suppress = readSuppress(map, path, report);
  if (suppress !== undefined) style.suppress = suppress;
  const paragraphStyle = readName(map, 'paragraph-style', path, report);
  if (paragraphStyle !== undefined) style.paragraphStyle = paragraphStyle;
  const text = readString(map, 'text', path, report);
  if (text !== undefined) style.text = text;
  const rule = readBorder(map, 'rule', path, report);
  if (rule !== undefined) style.rule = rule;
  return style;
}

/**
 * A style of a note (ADR 0157): the border all round, the background, the padding, the label with
 * its character style, and the paragraph style of the note's text.
 */
function readNoteStyle(map: Data, path: string, report: Report): NoteStyle {
  checkKeys(map, propertyKeys('note-style'), path, report);
  const style: Mutable<NoteStyle> = {};
  const basedOn = readName(map, 'based-on', path, report);
  if (basedOn !== undefined) style.basedOn = basedOn;
  const label = readString(map, 'label', path, report);
  if (label !== undefined) style.label = label;
  const suppress = readSuppress(map, path, report);
  if (suppress !== undefined) style.suppress = suppress;
  const border = readBorder(map, 'border', path, report);
  if (border !== undefined) style.border = border;
  const background = readColor(map, 'background', path, report);
  if (background !== undefined) style.background = background;
  const padding = readNumber(map, 'padding', path, report);
  if (padding !== undefined) style.paddingPt = padding;
  const labelStyle = readName(map, 'label-style', path, report);
  if (labelStyle !== undefined) style.labelStyle = labelStyle;
  const paragraphStyle = readName(map, 'paragraph-style', path, report);
  if (paragraphStyle !== undefined) style.paragraphStyle = paragraphStyle;
  const spaceAfter = readNumber(map, 'space-after', path, report);
  if (spaceAfter !== undefined) style.spaceAfterPt = spaceAfter;
  return style;
}

/** The look of a cell with a certain value (ADR 0181): its background and its character style. */
function readCellStyle(map: Data, path: string, report: Report): CellStyle {
  checkKeys(map, propertyKeys('cell-style'), path, report);
  const basedOn = readName(map, 'based-on', path, report);
  const label = readString(map, 'label', path, report);
  const suppress = readSuppress(map, path, report);
  const background = readColor(map, 'background', path, report);
  const textStyle = readName(map, 'text', path, report);
  return {
    ...(basedOn !== undefined ? { basedOn } : {}),
    ...(label !== undefined ? { label } : {}),
    ...(suppress !== undefined ? { suppress } : {}),
    ...(background !== undefined ? { background } : {}),
    ...(textStyle !== undefined ? { textStyle } : {}),
  };
}

function readTableOfContents(data: Data, report: Report): TableOfContentsOptions {
  const path = 'table-of-contents';
  if (data[path] === undefined) return DEFAULT_TABLE_OF_CONTENTS;
  const map = data[path] === null ? {} : asMap(data[path], path, report);
  if (map === undefined) return DEFAULT_TABLE_OF_CONTENTS;
  checkKeys(map, ['page-numbers'], path, report);
  const pageNumbers = readBoolean(map, 'page-numbers', path, report);
  return { pageNumbers: pageNumbers ?? DEFAULT_TABLE_OF_CONTENTS.pageNumbers };
}

/**
 * The numbering of captions (ADR 0102): for figures and for tables, the label, the separator after
 * the number and whether the caption is drawn above or below the block. What is left out has its
 * default.
 */
function readCaptions(data: Data, report: Report): CaptionNumbering | undefined {
  const path = 'captions';
  if (data[path] === undefined) return undefined;
  const map = data[path] === null ? {} : asMap(data[path], path, report);
  if (map === undefined) return undefined;
  checkKeys(map, ['figure', 'table', 'reference-case'], path, report);
  const kind = (name: CaptionKind): CaptionStyle => {
    const fallback = DEFAULT_CAPTIONS[name];
    const here = join(path, name);
    if (map[name] === undefined || map[name] === null) return fallback;
    const entry = asMap(map[name], here, report);
    if (entry === undefined) return fallback;
    checkKeys(entry, ['label', 'separator', 'position'], here, report);
    const label = readString(entry, 'label', here, report);
    const separator = readString(entry, 'separator', here, report);
    const position = readString(entry, 'position', here, report);
    if (position !== undefined && position !== 'above' && position !== 'below') {
      report('invalid-value', 'The position is "above" or "below".', join(here, 'position'));
    }
    return {
      label: label ?? fallback.label,
      separator: separator ?? fallback.separator,
      position: position === 'above' || position === 'below' ? position : fallback.position,
    };
  };
  return { figure: kind('figure'), table: kind('table') };
}

/** How the properties of records are drawn as lines (ADR 0180): `record-fields`. */
function readRecordFields(data: Data, report: Report): RecordFieldsStyle | undefined {
  const path = 'record-fields';
  if (data[path] === undefined) return undefined;
  const map = asMap(data[path], path, report);
  if (map === undefined) return undefined;
  checkKeys(map, ['style', 'label'], path, report);
  const label = readName(map, 'label', path, report);
  if (map['style'] === undefined) {
    report('missing-property', 'It needs a paragraph style under "style".', join(path, 'style'));
    return undefined;
  }
  const style = readName(map, 'style', path, report);
  return style === undefined ? undefined : { style, ...(label !== undefined ? { label } : {}) };
}

/** The case of the label in a reference (ADR 0136): `reference-case` in `captions`. */
function readReferenceCase(data: Data, report: Report): ReferenceCase | undefined {
  const captions = data['captions'];
  if (captions === null || typeof captions !== 'object' || Array.isArray(captions))
    return undefined;
  const value = (captions as Data)['reference-case'];
  if (value === undefined) return undefined;
  if (value === 'sentence' || value === 'label') return value;
  report(
    'invalid-value',
    'The reference case is "sentence" or "label".',
    join('captions', 'reference-case'),
  );
  return undefined;
}

/**
 * The words for numbered headings (ADR 0133): what an author types before the number of a chapter
 * and of a section. What is left out has its default; an empty word is refused, since it could
 * never be typed.
 */
function readHeadingWords(data: Data, report: Report): HeadingWords | undefined {
  const path = 'headings';
  if (data[path] === undefined) return undefined;
  const map = data[path] === null ? {} : asMap(data[path], path, report);
  if (map === undefined) return undefined;
  checkKeys(map, ['chapter', 'section'], path, report);
  const word = (name: keyof HeadingWords): string => {
    const value = readString(map, name, path, report)?.trim();
    if (value === '') report('invalid-value', 'The word may not be empty.', join(path, name));
    return value === undefined || value === '' ? DEFAULT_HEADING_WORDS[name] : value;
  };
  return { chapter: word('chapter'), section: word('section') };
}

/** The colours of Mermaid diagrams (ADR 0104): a colour token for each role it names. */
function readDiagrams(data: Data, report: Report): DiagramStyle | undefined {
  const path = 'diagrams';
  if (data[path] === undefined) return undefined;
  const map = data[path] === null ? {} : asMap(data[path], path, report);
  if (map === undefined) return undefined;
  checkKeys(map, ['colors'], path, report);
  const here = join(path, 'colors');
  if (map['colors'] === undefined || map['colors'] === null) return { colors: {} };
  const entries = asMap(map['colors'], here, report);
  if (entries === undefined) return { colors: {} };
  checkKeys(entries, DIAGRAM_COLOR_ROLES, here, report);
  const colors: Partial<Record<DiagramColorRole, ColorValue>> = {};
  for (const role of DIAGRAM_COLOR_ROLES) {
    const color = readColor(entries, role, here, report);
    if (color !== undefined) colors[role] = color;
  }
  return { colors };
}

/** Reads every entry of a section, keyed by style name, and decodes each with `read`. */
function readSection<T>(
  data: Data,
  section: string,
  read: (map: Data, path: string) => T,
  report: Report,
): Map<StyleName, T> {
  const result = new Map<StyleName, T>();
  if (data[section] === undefined) return result;
  const entries = asMap(data[section], section, report);
  if (entries === undefined) return result;
  for (const [name, value] of Object.entries(entries)) {
    const path = join(section, name);
    if (!isStyleName(name)) {
      report('invalid-name', `"${name}" is not a kebab-case name.`, path);
      continue;
    }
    // A style with no properties is written as an empty mapping or left empty.
    const map = value === null ? {} : asMap(value, path, report);
    if (map !== undefined) result.set(name, read(map, path));
  }
  return result;
}

/** The entries of one token section whose names are valid, with their paths. */
function tokenEntries(
  tokens: Data,
  kind: 'colors' | 'fonts',
  report: Report,
): [string, unknown, string][] {
  if (tokens[kind] === undefined) return [];
  const base = join('tokens', kind);
  const entries = asMap(tokens[kind], base, report);
  if (entries === undefined) return [];
  const result: [string, unknown, string][] = [];
  for (const [name, value] of Object.entries(entries)) {
    if (KEBAB_CASE.test(name)) result.push([name, value, join(base, name)]);
    else report('invalid-name', `"${name}" is not a kebab-case name.`, join(base, name));
  }
  return result;
}

function readTokens(data: Data, report: Report): Stylesheet['tokens'] {
  const colors = new Map<string, string>();
  const fonts = new Map<string, readonly string[]>();
  if (data['tokens'] === undefined) return { colors, fonts };
  const tokens = asMap(data['tokens'], 'tokens', report);
  if (tokens === undefined) return { colors, fonts };
  checkKeys(tokens, ['colors', 'fonts'], 'tokens', report);

  for (const [name, value, path] of tokenEntries(tokens, 'colors', report)) {
    const color = colorOf(value, path, report);
    if (color?.kind === 'hex') colors.set(name, color.hex);
    else if (color !== undefined) {
      report('invalid-value', 'A color token must be a #RRGGBB value.', path);
    }
  }
  for (const [name, value, path] of tokenEntries(tokens, 'fonts', report)) {
    if (isNonEmptyStringList(value)) fonts.set(name, value);
    else report('invalid-type', 'Expected a list of family names.', path);
  }
  return { colors, fonts };
}

/**
 * Reads a stylesheet. Problems in the file are reported and the rest is still read. With looks,
 * also the checks of how it looks, and the checks that its styles suppress (ADR 0130), which a
 * project runs and a build does not.
 */
export function parseStylesheet(
  source: string,
  options: { readonly looks?: boolean } = {},
): StylesheetParseResult {
  const diagnostics: Diagnostic[] = [];
  const report: Report = (code, message, path) => {
    diagnostics.push({ severity: 'error', code, message, path });
  };

  const data = readYamlRoot(source, diagnostics);
  if (data === undefined) return { stylesheet: EMPTY, diagnostics, formatVersion: undefined };
  if (
    reportLegacyFormat(data, report) ||
    reportNewerFormat(data, STYLESHEET_FORMAT_VERSION, report)
  ) {
    return { stylesheet: EMPTY, diagnostics, formatVersion: undefined };
  }

  checkKeys(
    data,
    [
      'keimeno-format',
      'tokens',
      'paragraph-styles',
      'character-styles',
      'table-styles',
      'break-styles',
      'note-styles',
      'cell-styles',
      'record-fields',
      'page-templates',
      'table-of-contents',
      'captions',
      'headings',
      'diagrams',
      'values',
    ],
    '',
    report,
  );
  const formatVersion = readFormatVersion(data, report);

  const stylesheet: Stylesheet = {
    tokens: readTokens(data, report),
    paragraphStyles: readSection(
      data,
      'paragraph-styles',
      (m, p) => readParagraphStyle(m, p, report),
      report,
    ),
    characterStyles: readSection(
      data,
      'character-styles',
      (m, p) => readCharacterStyle(m, p, report),
      report,
    ),
    tableStyles: readSection(data, 'table-styles', (m, p) => readTableStyle(m, p, report), report),
    pageTemplates: readSection(
      data,
      'page-templates',
      (m, p) => readPageTemplate(m, p, report),
      report,
    ),
    tableOfContents: readTableOfContents(data, report),
  };
  const breakStyles =
    data['break-styles'] === undefined
      ? undefined
      : readSection(data, 'break-styles', (m, p) => readBreakStyle(m, p, report), report);
  const noteStyles =
    data['note-styles'] === undefined
      ? undefined
      : readSection(data, 'note-styles', (m, p) => readNoteStyle(m, p, report), report);
  const cellStyles =
    data['cell-styles'] === undefined
      ? undefined
      : readSection(data, 'cell-styles', (m, p) => readCellStyle(m, p, report), report);
  const recordFields = readRecordFields(data, report);
  const captions = readCaptions(data, report);
  const referenceCase = readReferenceCase(data, report);
  const headings = readHeadingWords(data, report);
  const diagrams = readDiagrams(data, report);
  const values = readValueFormats(data, report);
  const withCaptions: Stylesheet = {
    ...stylesheet,
    ...(breakStyles === undefined ? {} : { breakStyles }),
    ...(noteStyles === undefined ? {} : { noteStyles }),
    ...(cellStyles === undefined ? {} : { cellStyles }),
    ...(recordFields === undefined ? {} : { recordFields }),
    ...(captions === undefined ? {} : { captions }),
    ...(referenceCase === undefined ? {} : { referenceCase }),
    ...(headings === undefined ? {} : { headings }),
    ...(diagrams === undefined ? {} : { diagrams }),
    ...(values === undefined ? {} : { values }),
  };

  // The meaning of a stylesheet is only checked once it has been read without errors.
  const semantic = diagnostics.length === 0 ? validateStylesheet(withCaptions) : [];
  const checked =
    options.looks === true &&
    diagnostics.length === 0 &&
    !semantic.some((d) => d.severity === 'error');
  // How it looks, only once it means something.
  const looks = checked ? checkStylesheetLooks(withCaptions) : [];
  return {
    stylesheet: withCaptions,
    diagnostics: [
      ...diagnostics,
      ...(checked ? suppressStyleChecks(withCaptions, [...semantic, ...looks]) : semantic),
    ],
    formatVersion,
  };
}

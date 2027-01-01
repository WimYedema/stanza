import { isStyleName, type StyleName } from './style-name.js';
import type { ValueFormats } from './value-formats.js';

/** A color: a literal `#RRGGBB` or the name of a color token. */
export type ColorValue =
  | { readonly kind: 'hex'; readonly hex: string }
  | { readonly kind: 'token'; readonly name: string };

/** A font: a list of families (the first is the one DOCX uses) or the name of a font token. */
export type FontValue =
  | { readonly kind: 'families'; readonly families: readonly string[] }
  | { readonly kind: 'token'; readonly name: string };

/**
 * How the letters of a text are drawn (ADR 0186): all as capitals, the small ones as small
 * capitals, or as typed. The text itself keeps the letters that were typed.
 */
export type Capitals = 'all' | 'small' | 'none';

export interface TextProps {
  readonly font?: FontValue;
  readonly sizePt?: number;
  readonly bold?: boolean;
  readonly italic?: boolean;
  readonly underline?: boolean;
  readonly capitals?: Capitals;
  readonly color?: ColorValue;
  readonly highlight?: ColorValue;
}

export type LineSpacing =
  | { readonly rule: 'at-least'; readonly pt: number }
  | { readonly rule: 'exactly'; readonly pt: number }
  | { readonly rule: 'multiple'; readonly factor: number };

export type Alignment = 'left' | 'center' | 'right' | 'justify';

export interface ParagraphProps {
  readonly spaceBeforePt?: number;
  readonly spaceAfterPt?: number;
  /** `false` leaves out the space between two paragraphs in a row in this style (ADR 0183). */
  readonly spaceBetweenSame?: boolean;
  readonly lineSpacing?: LineSpacing;
  readonly indentLeftPt?: number;
  /** Signed: a negative value is a hanging indent. */
  readonly firstLineIndentPt?: number;
  readonly alignment?: Alignment;
  readonly keepWithNext?: boolean;
  readonly keepTogether?: boolean;
  readonly pageBreakBefore?: boolean;
  /** Headings in this style get a number (ADR 0011). Inherited like other properties. */
  readonly numbered?: boolean;
  readonly background?: ColorValue;
}

/** The marks that a paragraph style can allow. */
export type VariantMark = 'strong' | 'emphasis' | 'code' | 'link';

export const VARIANT_MARKS: readonly VariantMark[] = ['strong', 'emphasis', 'code', 'link'];

/** The variant for the strong text at the start of a block (ADR 0189), which is not a mark. */
export const LEAD_IN = 'lead-in';

/** What a paragraph style can declare in `variants`: a look for each mark, and for a lead-in. */
export type VariantName = VariantMark | typeof LEAD_IN;

export const VARIANT_NAMES: readonly VariantName[] = [...VARIANT_MARKS, LEAD_IN];

/** Extra text properties for a mark or a lead-in, or null to switch off a variant inherited from a base. */
export type VariantDeclaration = TextProps | null;

/** Codes of checks that a style suppresses, each with its reason (ADR 0130). */
export type StyleSuppressions = ReadonlyMap<string, string>;

export interface ParagraphStyle {
  readonly basedOn?: StyleName;
  /** The name that people see (ADR 0034). Absent means the name of the style. */
  readonly label?: string;
  /** Checks this style suppresses, each with its reason (ADR 0130); not inherited. */
  readonly suppress?: StyleSuppressions;
  readonly text: TextProps;
  readonly paragraph: ParagraphProps;
  readonly variants: Readonly<Partial<Record<VariantName, VariantDeclaration>>>;
}

export interface CharacterStyle {
  readonly basedOn?: StyleName;
  readonly label?: string;
  /** Checks this style suppresses, each with its reason (ADR 0130); not inherited. */
  readonly suppress?: StyleSuppressions;
  readonly text: TextProps;
}

export interface Border {
  readonly widthPt: number;
  readonly color: ColorValue;
}

export interface TableBorders {
  readonly outer?: Border;
  readonly insideHorizontal?: Border;
  readonly insideVertical?: Border;
}

export interface HeaderRow {
  readonly text: TextProps;
  readonly background?: ColorValue;
  /** Repeat the header row on every page. */
  readonly repeat?: boolean;
}

/** The look of a group row or a footer row (ADR 0184): bold with no background when left out. */
export interface RowLook {
  readonly text: TextProps;
  readonly background?: ColorValue;
}

/** The background of the odd and the even body rows. The header row is not counted. */
export interface BandedRows {
  readonly odd?: ColorValue;
  readonly even?: ColorValue;
}

/** The width of a label column: from the longest label, a part of the table, or points. */
export type LabelWidth =
  | { readonly kind: 'auto' }
  | { readonly kind: 'percent'; readonly percent: number }
  | { readonly kind: 'points'; readonly pt: number };

export interface TableStyle {
  readonly basedOn?: StyleName;
  readonly label?: string;
  /** Checks this style suppresses, each with its reason (ADR 0130); not inherited. */
  readonly suppress?: StyleSuppressions;
  /** The paragraph style of the text in cells. Absent means `body`. */
  readonly cellStyle?: StyleName;
  readonly border?: TableBorders;
  readonly headerRow?: HeaderRow;
  /** The row above a group of rows. */
  readonly groupRow?: RowLook;
  /** The last row of a table that has a footer. */
  readonly footerRow?: RowLook;
  readonly bandedRows?: BandedRows;
  readonly cellPaddingPt?: number;
  /** The space under the table, or under its caption below it (ADR 0149). */
  readonly spaceAfterPt?: number;
  /**
   * The least height of a body row that has space to fill in by hand (ADR 0172); 28 when no
   * style of the chain sets it.
   */
  readonly fillHeightPt?: number;
  /** The width of the labels in a table of labels and values (ADR 0182); absent means `auto`. */
  readonly labelWidth?: LabelWidth;
}

/**
 * The look of a break (ADR 0117): the line of a paragraph style, with its space before and after,
 * and what is drawn in it: nothing, a text such as ⁂, or a rule across the text column.
 */
export interface BreakStyle {
  readonly basedOn?: StyleName;
  readonly label?: string;
  /** Checks this style suppresses, each with its reason (ADR 0130); not inherited. */
  readonly suppress?: StyleSuppressions;
  /** The paragraph style whose empty line the break takes. Absent means `body`. */
  readonly paragraphStyle?: StyleName;
  /** A text drawn in the line, centred, such as ⁂. */
  readonly text?: string;
  /** A line drawn across the text column. */
  readonly rule?: Border;
}

/**
 * The frame of a note of one kind (ADR 0157): a border all round, a background, padding, and the
 * label that heads it with its character style, then the note's text in a paragraph style. Its
 * `label` is both its name in the editor and the word that heads the note.
 */
export interface NoteStyle {
  readonly basedOn?: StyleName;
  readonly label?: string;
  /** Checks this style suppresses, each with its reason (ADR 0130); not inherited. */
  readonly suppress?: StyleSuppressions;
  readonly border?: Border;
  readonly background?: ColorValue;
  /** The space between the border and the text. */
  readonly paddingPt?: number;
  /** The character style of the label. Absent means the label is strong, as `**Warning**` is. */
  readonly labelStyle?: StyleName;
  /** The paragraph style of the note's paragraphs. Absent means `body`. */
  readonly paragraphStyle?: StyleName;
  /** The space under the frame. */
  readonly spaceAfterPt?: number;
}

/**
 * The look of a cell with a certain value (ADR 0181): a background, and a character style for its
 * text. A choice field of a record type names one for a value.
 */
export interface CellStyle {
  readonly basedOn?: StyleName;
  readonly label?: string;
  /** Checks this style suppresses, each with its reason (ADR 0130); not inherited. */
  readonly suppress?: StyleSuppressions;
  readonly background?: ColorValue;
  /** The character style of the text. */
  readonly textStyle?: StyleName;
}

export interface Tokens {
  /** Token name to `#RRGGBB`. */
  readonly colors: ReadonlyMap<string, string>;
  /** Token name to font families. */
  readonly fonts: ReadonlyMap<string, readonly string[]>;
}

export type PageSize = 'A4' | 'Letter';

export interface PageMargins {
  readonly topPt: number;
  readonly rightPt: number;
  readonly bottomPt: number;
  readonly leftPt: number;
}

/**
 * The values a slot can show (ADR 0017, ADR 0019). The last three are Word fields; the version and
 * the date come from the build (ADR 0153).
 */
export const SLOT_TOKENS = [
  'title',
  'authors',
  'version',
  'date',
  'classification',
  'page',
  'pages',
  'section',
] as const;

export type SlotToken = (typeof SLOT_TOKENS)[number];

/** Tokens that are Word fields, which only make sense on pages that have numbers. */
export const PAGINATION_TOKENS: readonly SlotToken[] = ['page', 'pages', 'section'];

/**
 * Text of a slot: literal text, a token, or a custom metadata field written `field:<name>`. The
 * label is shown when the value is missing.
 */
export type SlotPart =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'token'; readonly token: SlotToken; readonly label: string }
  | { readonly kind: 'field'; readonly name: string; readonly label: string };

/** The header or the footer of a page: three slots on one line. A slot may be empty. */
export interface HeaderFooter {
  /** The paragraph style of the line. Absent means `body`. */
  readonly style?: StyleName;
  readonly left: readonly SlotPart[];
  readonly center: readonly SlotPart[];
  readonly right: readonly SlotPart[];
  /**
   * The distance of the header from the top edge of the page, or of the footer from the bottom
   * edge, in points (ADR 0095). Absent means 1.25 cm.
   */
  readonly distancePt?: number;
  /**
   * A grid in place of the three slots (ADR 0095): columns, rows that grow or have points, and
   * areas with entries, which may show the page fields. The slots are empty then.
   */
  readonly grid?: CoverGrid;
}

/**
 * One entry of a cover page: a paragraph, a table of label and value rows (ADR 0019), or an image
 * in a paragraph of its style (ADR 0089).
 */
export type CoverEntry =
  | { readonly kind: 'paragraph'; readonly style?: StyleName; readonly text: readonly SlotPart[] }
  | { readonly kind: 'table'; readonly style: StyleName; readonly rows: readonly CoverRow[] }
  | CoverImage;

export interface CoverRow {
  readonly label: string;
  readonly value: readonly SlotPart[];
}

/** An image on a cover: a PNG or JPEG of the project, with its aspect ratio kept (ADR 0089). */
export interface CoverImage {
  readonly kind: 'image';
  /** Relative to the project root, with `/`. */
  readonly path: string;
  /** Absent means the size of the image in pixels at 96 per inch. */
  readonly widthPt?: number;
  /** The paragraph style that holds the image. Absent means `body`. */
  readonly style?: StyleName;
}

/** The height of a cover row: in points, a share of what is left, or as tall as its content. */
export type CoverRowHeight =
  | { readonly kind: 'points'; readonly pt: number }
  | { readonly kind: 'share'; readonly fr: number }
  | { readonly kind: 'auto' };

export const COVER_ALIGNMENTS = ['top', 'center', 'bottom'] as const;
export type CoverAlignment = (typeof COVER_ALIGNMENTS)[number];

/** One row of a cover that is divided into rows (ADR 0089). */
export interface CoverLayoutRow {
  readonly height: CoverRowHeight;
  readonly valign: CoverAlignment;
  /** A color token that fills the row from edge to edge of the cover's text area (ADR 0093). */
  readonly background?: ColorValue;
  readonly content: readonly CoverEntry[];
}

/**
 * A cover page: a list of entries written from the top (ADR 0019), or rows that divide the page,
 * with margins of its own (ADR 0089). A side the margins leave out takes the template's margin.
 */
export type Cover =
  | { readonly kind: 'list'; readonly entries: readonly CoverEntry[] }
  | {
      readonly kind: 'rows';
      readonly margins?: Partial<PageMargins>;
      /** A PNG or JPEG that fills the cover page behind everything (ADR 0097). */
      readonly backgroundImage?: string;
      readonly rows: readonly CoverLayoutRow[];
    }
  | CoverGrid;

/** The width of a grid column: in points, or a share of what is left (ADR 0092). */
export type CoverColumnWidth =
  | { readonly kind: 'points'; readonly pt: number }
  | { readonly kind: 'share'; readonly fr: number };

/** The content of a named area of a grid. */
export interface CoverArea {
  readonly valign: CoverAlignment;
  /** A color token that fills the area (ADR 0093). */
  readonly background?: ColorValue;
  readonly content: readonly CoverEntry[];
}

/**
 * A cover divided into columns and rows, with named areas that span them, as the template areas of
 * a CSS grid (ADR 0092). `areas` has a line for each row and a name for each column, or `.` for a
 * cell of no area.
 */
export interface CoverGrid {
  readonly kind: 'grid';
  readonly margins?: Partial<PageMargins>;
  /** A PNG or JPEG that fills the cover page behind everything (ADR 0097); not in a header. */
  readonly backgroundImage?: string;
  readonly columns: readonly CoverColumnWidth[];
  readonly rows: readonly CoverRowHeight[];
  readonly areas: readonly (readonly string[])[];
  readonly area: Readonly<Record<string, CoverArea>>;
}

/** The name of a grid cell that belongs to no area. */
export const EMPTY_AREA = '.';

/** The entries of a cover, from top to bottom; for a grid, by area in the order they are given. */
export function coverEntries(cover: Cover): readonly CoverEntry[] {
  if (cover.kind === 'list') return cover.entries;
  if (cover.kind === 'rows') return cover.rows.flatMap((row) => row.content);
  return Object.values(cover.area).flatMap((area) => area.content);
}

/** The images that the covers, title blocks, headers and footers of page templates show. */
export function coverImagePaths(templates: Iterable<PageTemplate>): readonly string[] {
  const paths = new Set<string>();
  for (const template of templates) {
    const entries = [
      ...(template.cover === undefined ? [] : coverEntries(template.cover)),
      ...(template.titleBlock ?? []),
      ...[template.header?.grid, template.footer?.grid].flatMap((grid) =>
        grid === undefined ? [] : coverEntries(grid),
      ),
    ];
    for (const entry of entries) {
      if (entry.kind === 'image') paths.add(entry.path);
    }
    const cover = template.cover;
    if (cover !== undefined && cover.kind !== 'list' && cover.backgroundImage !== undefined) {
      paths.add(cover.backgroundImage);
    }
  }
  return [...paths];
}

/**
 * The pages of a document: size, margins, header and footer, an optional cover page, and an
 * optional title block at the top of the first body page (ADR 0090).
 */
export interface PageTemplate {
  readonly size: PageSize;
  readonly margins: PageMargins;
  readonly header?: HeaderFooter;
  readonly footer?: HeaderFooter;
  readonly cover?: Cover;
  /** The entries of a cover, written before the content of the body. */
  readonly titleBlock?: readonly CoverEntry[];
  /** The checks of the stylesheet that the template suppresses, code to reason (ADR 0144). */
  readonly suppress?: StyleSuppressions;
}

/**
 * How the properties of a record under its heading are drawn as lines (ADR 0180): each its label in
 * the character style, a tab and its value. The hanging indent of the paragraph style is the column.
 */
export interface RecordFieldsStyle {
  readonly style: StyleName;
  readonly label?: StyleName;
}

export interface Stylesheet {
  readonly tokens: Tokens;
  readonly paragraphStyles: ReadonlyMap<StyleName, ParagraphStyle>;
  readonly characterStyles: ReadonlyMap<StyleName, CharacterStyle>;
  readonly tableStyles: ReadonlyMap<StyleName, TableStyle>;
  /** Styles of breaks (ADR 0117); absent or without `break` means the built-in style for `break`. */
  readonly breakStyles?: ReadonlyMap<StyleName, BreakStyle>;
  /** The frames of notes, one style per kind (ADR 0157); a kind without a style uses `note`. */
  readonly noteStyles?: ReadonlyMap<StyleName, NoteStyle>;
  /** The looks of cells by their value (ADR 0181), which choice fields name. */
  readonly cellStyles?: ReadonlyMap<StyleName, CellStyle>;
  /** How the properties of records are drawn (ADR 0180); absent means as a key-value table. */
  readonly recordFields?: RecordFieldsStyle;
  /** Named page templates, keyed like styles. May be empty (ADR 0016). */
  readonly pageTemplates: ReadonlyMap<StyleName, PageTemplate>;
  readonly tableOfContents: TableOfContentsOptions;
  /** How captions are numbered (ADR 0102); absent means the defaults. */
  readonly captions?: CaptionNumbering;
  /**
   * The case of the label in a reference to a figure or table (ADR 0136), from `reference-case` in
   * `captions`; absent means `sentence`.
   */
  readonly referenceCase?: ReferenceCase;
  /** The words for numbered headings (ADR 0133); absent means the defaults. */
  readonly headings?: HeadingWords;
  /** The colours of Mermaid diagrams by role (ADR 0104); absent means the defaults. */
  readonly diagrams?: DiagramStyle;
  /** How views write numbers, dates and yes-no values (ADR 0111); absent means the defaults. */
  readonly values?: ValueFormats;
}

/** The roles of the colours of a diagram (ADR 0104). */
export const DIAGRAM_COLOR_ROLES = ['fill', 'fill-alt', 'border', 'line', 'text'] as const;

export type DiagramColorRole = (typeof DIAGRAM_COLOR_ROLES)[number];

/** The `diagrams` section of a stylesheet: a colour token for each role it names. */
export interface DiagramStyle {
  readonly colors: Readonly<Partial<Record<DiagramColorRole, ColorValue>>>;
}

/** The kinds of block that have a caption and a number. */
export type CaptionKind = 'figure' | 'table';

/** How the captions of one kind are drawn: "Figure 3. Text", above or below the block. */
export interface CaptionStyle {
  readonly label: string;
  /** Written after the number, before the text of the caption, spaces included. */
  readonly separator: string;
  readonly position: 'above' | 'below';
}

export type CaptionNumbering = Readonly<Record<CaptionKind, CaptionStyle>>;

/**
 * The case of the label in a reference (ADR 0136): `sentence` writes it in lower case inside a
 * sentence and as the stylesheet writes it at the start of one; `label` keeps it as written.
 */
export type ReferenceCase = 'sentence' | 'label';

export const DEFAULT_CAPTIONS: CaptionNumbering = {
  figure: { label: 'Figure', separator: '. ', position: 'below' },
  table: { label: 'Table', separator: '. ', position: 'above' },
};

/**
 * The words an author types before the number of a heading (ADR 0133): "chapter" for a level-1
 * heading, "section" for a lower one. They are never printed; the editor recognises them, in any
 * case, to offer a reference.
 */
export interface HeadingWords {
  readonly chapter: string;
  readonly section: string;
}

export const DEFAULT_HEADING_WORDS: HeadingWords = { chapter: 'Chapter', section: 'Section' };

/** How tables of contents are written (ADR 0018). */
export interface TableOfContentsOptions {
  /** With page numbers a TOC is a Word field that Word asks to update; without, it is plain text. */
  readonly pageNumbers: boolean;
}

export const DEFAULT_TABLE_OF_CONTENTS: TableOfContentsOptions = { pageNumbers: true };

/** The least height of a row with space to fill in by hand, when no table style sets one (ADR 0172). */
export const DEFAULT_FILL_HEIGHT_PT = 28;

function styleName(value: string): StyleName {
  if (!isStyleName(value)) throw new Error(`Invalid style name "${value}".`);
  return value;
}

/** Paragraph styles every stylesheet must define. */
export const RESERVED_PARAGRAPH_STYLES: readonly StyleName[] = [
  'body',
  'heading-1',
  'heading-2',
  'heading-3',
  'heading-4',
  'heading-5',
  'heading-6',
  'code',
  'list-bulleted',
  'list-numbered',
].map(styleName);

/** The table style every stylesheet must define. */
export const RESERVED_TABLE_STYLE: StyleName = styleName('table');

/** The table style a glossary without a style of its own takes, when the stylesheet has it. */
export const GLOSSARY_TABLE_STYLE: StyleName = styleName('glossary');

/**
 * The table style of a glossary (ADR 0162): its own, else `glossary` when the stylesheet declares
 * it, else `table`.
 */
export function glossaryTableStyle(
  stylesheet: Pick<Stylesheet, 'tableStyles'>,
  declared: StyleName | undefined,
): StyleName {
  if (declared !== undefined) return declared;
  return stylesheet.tableStyles.has(GLOSSARY_TABLE_STYLE)
    ? GLOSSARY_TABLE_STYLE
    : RESERVED_TABLE_STYLE;
}

/** The break style that a break without a style has (ADR 0117). */
export const DEFAULT_BREAK_STYLE: StyleName = styleName('break');

/**
 * The look of `break` when the stylesheet does not declare it: `* * *` in an empty line of `body`,
 * so that a break is seen as a thing of its own, not as space (ADR 0117). Plain asterisks, which
 * every font has, not ⁂, which Word drew as another sign in fonts without it (ADR 0139).
 */
export const BUILT_IN_BREAK_STYLE: BreakStyle = { text: '* * *' };

/** The style a note is drawn with when the stylesheet has no style of its kind (ADR 0157). */
export const DEFAULT_NOTE_STYLE: StyleName = styleName('note');

/** The frame of a note when the stylesheet declares no `note` style: a grey border and padding. */
export const BUILT_IN_NOTE_STYLE: NoteStyle = {
  border: { widthPt: 1, color: { kind: 'hex', hex: '#8C8C8C' } },
  background: { kind: 'hex', hex: '#F2F2F2' },
  paddingPt: 6,
  spaceAfterPt: 6,
};

/** The page template that documents use unless they select another. */
export const DEFAULT_PAGE_TEMPLATE_NAME: StyleName = styleName('page');

/** The page of a stylesheet that declares no `page` template: A4 with 2.54 cm margins. */
export const BUILT_IN_PAGE_TEMPLATE: PageTemplate = {
  size: 'A4',
  margins: { topPt: 72, rightPt: 72, bottomPt: 72, leftPt: 72 },
};

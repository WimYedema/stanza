import type { NodeId } from './ids.js';
import type { StyleName } from './style-name.js';

export type MetaValue = string | readonly string[];

export interface DocumentMeta {
  readonly title?: string;
  readonly authors?: readonly string[];
  readonly classification?: string;
  /**
   * For a review document (ADR 0084): the path of the document it reviews, relative to the
   * project root. Such a document is not reported as unlisted and is not built.
   */
  readonly reviews?: string;
  /** The document type the document is of (ADR 0109), from the built-in field `type`. */
  readonly type?: string;
  /** Project-specific entries with kebab-case keys. */
  readonly fields: Readonly<Record<string, MetaValue>>;
  /**
   * What the build sets (ADR 0153), never read from the front matter: the version of the document,
   * and the date of the build as the stylesheet writes dates.
   */
  readonly build?: BuildValues;
}

/** The version and the date of a build (ADR 0153), as the tokens `version` and `date` show them. */
export interface BuildValues {
  readonly version?: string;
  readonly date?: string;
}

export interface Document {
  readonly meta: DocumentMeta;
  /** The author comments about the document (ADR 0192): those above its first block. */
  readonly comments?: readonly string[];
  readonly blocks: readonly Block[];
  /** The author comments after the last block (ADR 0192). */
  readonly endComments?: readonly string[];
}

/** A check that is not a problem on this block, and why (ADR 0110). An empty reason is reported. */
export interface BlockSuppression {
  readonly code: string;
  readonly reason: string;
}

interface BlockBase {
  /** Optional in the model; validation requires it on referenceable blocks. */
  readonly id?: NodeId;
  /** Absent means the default style for the kind of block. */
  readonly style?: StyleName;
  /** Checks suppressed on the block, from `suppress="code: reason"` in its annotation. */
  readonly suppress?: readonly BlockSuppression[];
  /**
   * The author comments right above the block (ADR 0192): plain text for the next author, in no
   * output. Only a block at the top level has them, and the first one never does, as a comment
   * above it is about the document.
   */
  readonly comments?: readonly string[];
}

export type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

/**
 * What a heading says of the headings one level below it: that they are records (ADR 0176), of a
 * record type, in a set.
 */
export interface HeadingRecords {
  /** The name of their record type. */
  readonly type: string;
  /** The name of their set; the set of the type when it is left out. */
  readonly set?: string;
  /** The rich-text field that holds their text, for a type with more than one. */
  readonly body?: string;
  /** The text field that their headings hold, for a type without a field `title` (ADR 0179). */
  readonly title?: string;
}

export interface Heading extends BlockBase {
  readonly type: 'heading';
  readonly level: HeadingLevel;
  readonly content: readonly Inline[];
  /** Set when the headings one level below it are records (ADR 0176). */
  readonly records?: HeadingRecords;
}

export interface Paragraph extends BlockBase {
  readonly type: 'paragraph';
  readonly content: readonly Inline[];
}

export interface List extends BlockBase {
  readonly type: 'list';
  readonly kind: 'bulleted' | 'numbered';
  readonly items: readonly ListItem[];
}

export interface ListItem {
  readonly blocks: readonly ListItemBlock[];
}

/** How a column of a table is aligned (ADR 0154). */
export type ColumnAlign = 'left' | 'center' | 'right' | 'default';

/**
 * Whether a column of a table is space to fill in (ADR 0172): `by-hand` for one filled in on paper,
 * `none`, written `-`, for one that is not.
 */
export type ColumnFill = 'by-hand' | 'none';

export interface Table extends BlockBase {
  readonly type: 'table';
  /** Relative column weights; absent means autofit. */
  readonly widths?: readonly number[];
  /**
   * The alignment of each column, `align="…"` in its annotation (ADR 0154); `default` leaves it to
   * the paragraph style, or right for a number field. Absent means all are `default`.
   */
  readonly align?: readonly ColumnAlign[];
  /**
   * Whether each column is space to fill in by hand, `fill="…"` in its annotation (ADR 0172).
   * Absent means none is.
   */
  readonly fill?: readonly ColumnFill[];
  /** Each row with text only in its first cell is a group row, `group-rows` (ADR 0184). */
  readonly groupRows?: true;
  /** The last row is a footer, such as a total, `footer-row` in its annotation (ADR 0184). */
  readonly footerRow?: true;
  /** The record type of its rows, `type="…"` in its annotation (ADR 0108). */
  readonly recordType?: string;
  /**
   * The set its rows belong to, `set="…"` in its annotation (ADR 0151); without it, the rows of a
   * typed table are in the set named after their type.
   */
  readonly set?: string;
  /**
   * The record type of a form, `form="…"` in its annotation (ADR 0113): the table is one record,
   * a row per field with its label and its value, the first field in the header row.
   */
  readonly form?: string;
  readonly header: readonly TableCell[];
  readonly rows: readonly (readonly TableCell[])[];
  /** The text of its caption (ADR 0102), which gives it a number; only at the top level. */
  readonly caption?: readonly Inline[];
  /**
   * The first column is a header column, as in the table a key-value view draws (ADR 0111). Only
   * a drawn table has it; a table in a file never does.
   */
  readonly headerColumn?: true;
  /** The groups of its rows (ADR 0184). Only the table that a view draws has them. */
  readonly groups?: TableGroups;
  /**
   * The labels that its label column is as wide as (ADR 0182), when they are more than its own, as
   * for the properties of a record. Only a drawn table has it.
   */
  readonly labels?: readonly string[];
}

/**
 * How the rows of a drawn table are grouped (ADR 0184), by the places of its rows. As `rows`, each
 * place is a group row: its first cell goes across the table. As `cells`, a group starts at each
 * place, and its first cell is merged with those of the rows after it.
 */
export interface TableGroups {
  readonly as: 'rows' | 'cells';
  readonly starts: readonly number[];
}

/** What a table cell may hold (ADR 0048). Validation keeps list items to the same two kinds. */
export type CellBlock = Paragraph | List;

/** A cell is empty (no blocks), plain text (one paragraph), or more. */
export interface TableCell {
  readonly blocks: readonly CellBlock[];
  /**
   * The cell style it is drawn in (ADR 0181), which a build works out from its value. A file never
   * holds it.
   */
  readonly style?: StyleName;
}

export interface CodeBlock extends BlockBase {
  readonly type: 'code';
  readonly language?: string;
  readonly text: string;
}

/** A fenced block whose info string starts with `keimeno-`; its body is kept verbatim. */
export interface StanzaBlock extends BlockBase {
  readonly type: 'stanza';
  readonly kind: string;
  readonly text: string;
  /** The caption of a view (ADR 0111), which numbers it with the tables; only at the top level. */
  readonly caption?: readonly Inline[];
  /**
   * The rows of a view as written into the file under it (ADR 0120): what the view gave when it
   * was last written, never a table of the document and never a source of data.
   */
  readonly written?: Table;
}

/** The share of the text width that a figure takes (ADR 0102). */
export type FigureSize = 'full' | 'half';

/**
 * A figure (ADR 0102): an image alone in a top-level paragraph, or a Mermaid diagram drawn from
 * its source (ADR 0104). It always has its ID, so it can be referred to. In the file its caption
 * is the paragraph of the style `caption` after it.
 */
export type Figure = ImageFigure | DiagramFigure;

/** An image alone in a top-level paragraph (ADR 0102). */
export interface ImageFigure extends FigureBase {
  /** The path as written, relative to the document, with URL escapes such as `%20`. */
  readonly src: string;
}

/**
 * A top-level ` ```mermaid ` fence (ADR 0104). Its picture is drawn where a browser is and stored
 * in the project; the build only reads the stored picture.
 */
export interface DiagramFigure extends FigureBase {
  /** The Mermaid source, kept exactly, without the fence's last line break. */
  readonly mermaid: string;
}

/** Whether a figure is a Mermaid diagram rather than an image. */
export const isDiagram = (figure: Figure): figure is DiagramFigure => 'mermaid' in figure;

interface FigureBase extends BlockBase {
  readonly type: 'figure';
  /** The text of the figure for those who cannot see it; empty for a decorative figure. */
  readonly alt: string;
  /** Says that the image only decorates, so it has no alt text. */
  readonly decorative?: true;
  /** Absent means `full`. */
  readonly size?: 'half';
  /** The text of its caption, which gives it a number. */
  readonly caption?: readonly Inline[];
}

/**
 * A break between two parts of a text, such as scenes or stanzas (ADR 0117). It has no content;
 * its look comes from its break style. Written as a thematic break, `***`. Not in a table cell.
 */
export interface Break extends BlockBase {
  readonly type: 'break';
}

/** The kinds of a note (ADR 0157), as GitHub's alerts name them. */
export const NOTE_KINDS = ['note', 'tip', 'important', 'warning', 'caution'] as const;
export type NoteKind = (typeof NOTE_KINDS)[number];

/**
 * A note set apart in a frame (ADR 0157), written as a GitHub alert, `> [!WARNING]`: a kind and
 * its paragraphs and lists. It is a top-level block, never in a list, a cell or another note.
 */
export interface Note extends BlockBase {
  readonly type: 'note';
  readonly kind: NoteKind;
  readonly blocks: readonly CellBlock[];
}

export type Block = Heading | Figure | Note | ListItemBlock;

export type ListItemBlock = Paragraph | List | Table | CodeBlock | StanzaBlock | Break;

export type Inline = Text | NumberReference | PropertyReference;

export interface Text {
  readonly type: 'text';
  readonly text: string;
  readonly marks: readonly Mark[];
}

/**
 * A reference whose text Stanza computes (ADR 0102, in the notation of ADR 0081): it shows the
 * label and number of its target, "Figure 3", and links to it. The number is never stored.
 */
export interface NumberReference {
  readonly type: 'number';
  readonly target: NodeId;
  /** The text in brackets in the file, which names the reference; it is not its value. */
  readonly label: string;
  readonly marks: readonly Mark[];
}

/**
 * A reference that shows a property (ADR 0178): a value of this document's metadata, or with a
 * target the title or a field of what it points at, and a link to it. The value is never stored.
 */
export interface PropertyReference {
  readonly type: 'property';
  /** `title`, another built-in value of the document's own metadata, or a field by its name. */
  readonly property: 'title' | 'authors' | 'classification' | `field:${string}`;
  /** The ID of a block, or of a table with the key of a row (ADR 0121); this document without. */
  readonly target?: string;
  /** The text in brackets in the file, which names the property; it is not its value. */
  readonly label: string;
  readonly marks: readonly Mark[];
}

/** The text of a run, or the label of a reference, where only plain text is wanted. */
export const inlineText = (inline: Inline): string =>
  inline.type === 'text' ? inline.text : inline.label;

export type Mark = StrongMark | EmphasisMark | CodeMark | LinkMark | StyleMark | ScriptMark;

export interface StrongMark {
  readonly type: 'strong';
}

export interface EmphasisMark {
  readonly type: 'emphasis';
}

export interface CodeMark {
  readonly type: 'code';
}

export interface LinkMark {
  readonly type: 'link';
  readonly href: string;
}

/**
 * The place of text against the line: the 2 of H₂O and of m² (ADR 0213). It is part of what the
 * text says, so no stylesheet offers, refuses or changes it, and text is at most one of the two.
 */
export const SCRIPT_MARKS = ['subscript', 'superscript'] as const;
export type ScriptMarkName = (typeof SCRIPT_MARKS)[number];

export interface ScriptMark {
  readonly type: ScriptMarkName;
}

export const isScriptMark = (type: string): type is ScriptMarkName =>
  (SCRIPT_MARKS as readonly string[]).includes(type);

/** A character style such as a status marker. */
export interface StyleMark {
  readonly type: 'style';
  readonly name: StyleName;
}

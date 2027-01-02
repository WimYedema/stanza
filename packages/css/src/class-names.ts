import {
  LABEL_SHARE,
  type LabelColumn,
  type ScriptMarkName,
  type StyleName,
  type VariantMark,
} from '@stanza/core';

/**
 * The class names that tie the generated CSS to the DOM of the editor (ADR 0021). The compiler
 * writes its selectors with them and the editor adapter writes them into the markup, so the two
 * cannot drift apart.
 */

/** The root of the editor, which the CSS is scoped to. */
export const SCOPE_CLASS = 'stanza-document';

/**
 * The colour of what is chosen on a page, in both editors (`ux-principles` principle 18): the block,
 * a figure, a sample, a cell of the marks grid, an area of a cover. A page keeps its own colours
 * whatever the VS Code theme, so this is fixed too: the page of each editor sets the property to
 * the blue of VS Code's focus, which is also the fallback here.
 */
export const PAGE_SELECTION_COLOUR = 'var(--stanza-page-selection, #0078d4)';

/** A bulleted or numbered list element. */
export const LIST_CLASS = 'stanza-list';

/** A block in a paragraph style. */
export const paragraphClass = (name: StyleName): string => `stanza-p-${name}`;

/** A list item, whose text takes its look from the list or paragraph style of the item. */
export const listItemClass = (name: StyleName): string => `stanza-li-${name}`;

/** A run in a character style. */
export const characterClass = (name: StyleName): string => `stanza-c-${name}`;

/** A table in a table style. */
export const tableClass = (name: StyleName): string => `stanza-t-${name}`;

/**
 * A break (ADR 0117), which also has the class of its break style. The style draws its text or its
 * rule in `::before`, so that `::after` stays free for the tag of a selected block in the editor.
 */
export const BREAK_CLASS = 'stanza-break';

/** A break in a break style. */
export const breakClass = (name: StyleName): string => `stanza-b-${name}`;

/** A cell, or the control in it, whose value has a cell style (ADR 0181). */
export const cellClass = (name: string): string => `stanza-cell-${name}`;

/** The variable with the width of the text column, which a label column is a part of (ADR 0182). */
export const TEXT_WIDTH_VARIABLE = '--stanza-text-width';
/** The variable with the width of the labels of the properties of a record. */
export const LABEL_WIDTH_VARIABLE = '--stanza-label-width';

/** The width of a label column in CSS. The text column of an A4 page stands in for an unknown one. */
export function labelWidthCss(column: LabelColumn): string {
  if (column.kind === 'share') return `${String(Math.round(column.share * 10000) / 100)}%`;
  if (column.kind === 'points') return `${String(column.pt)}pt`;
  const part = (share: number): string =>
    `calc(var(${TEXT_WIDTH_VARIABLE}, 453pt) * ${String(share)})`;
  return `clamp(${part(LABEL_SHARE.least)}, ${String(column.pt)}pt, ${part(LABEL_SHARE.most)})`;
}

/** The frame of a note of one kind (ADR 0157), which the editor's note node carries. */
export const noteClass = (kind: string): string => `stanza-note-${kind}`;

/**
 * The label cell of a form (ADR 0113), drawn as a header cell, though only the first one is in the
 * header row of the table.
 */
export const FORM_LABEL_CLASS = 'stanza-form-label';

/** The value cell of a form, drawn as a body cell, though the first one is in the header row. */
export const FORM_VALUE_CLASS = 'stanza-form-value';

/** The one cell of a group row, across the table (ADR 0184). */
export const GROUP_ROW_CLASS = 'stanza-group-row';

/** A cell of the footer row of a table (ADR 0184). */
export const FOOTER_ROW_CLASS = 'stanza-footer-row';

/** The first cell of a group that is merged with those of the rows under it (ADR 0184). */
export const GROUP_CELL_CLASS = 'stanza-group-cell';

/** An empty body cell of a column to fill in by hand (ADR 0172), as tall as the style's fill height. */
export const FILL_CELL_CLASS = 'stanza-fill-cell';

/**
 * The list of fields of a record in a section (ADR 0118), drawn as a key-value table in the table
 * style that a table without one has, as the build draws it.
 */
export const RECORD_FIELDS_CLASS = 'stanza-record-fields';

/**
 * The attribute that says on which side of its block a caption stands, `above` or `below`
 * (ADR 0137); the space after a table goes under a caption below it (ADR 0149).
 */
export const CAPTION_ATTRIBUTE = 'data-stanza-caption';

/** The label of a field in a list of fields, drawn as the header cell of its row. */
export const RECORD_LABEL_CLASS = 'stanza-record-label';

/** The strong text at the start of a block in a style with lead-ins (ADR 0189). */
export const LEAD_IN_CLASS = 'stanza-lead-in';

/** A run with a mark. Marks are nested in the canonical mark order. */
export const markClass = (mark: VariantMark | ScriptMarkName): string => `stanza-m-${mark}`;

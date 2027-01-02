import { planDefineTerm, type TermList } from './commands/terms.js';
import {
  VARIANT_MARKS,
  isStyleName,
  type LinkSchemes,
  type DeclareVariantFix,
  type FigureSize,
  type HeadingLevel,
  type RecordType,
  type StyleName,
  type ColumnAlign,
  type NoteKind,
  type Stylesheet,
  type VariantMark,
  type PropertyName,
} from '@stanza/core';
import { liftListItem, sinkListItem } from '@tiptap/pm/schema-list';
import type { EditorState, Transaction } from '@tiptap/pm/state';
import { planColumnWidths } from './column-widths.js';
import { introducedViolations } from './block-styles.js';
import { planPropertyReference, planReferenceShows, type ReferenceShows } from './property-refs.js';
import { recordsIn } from './records-source.js';
import { insertRecord, type EditorRecords } from './record-sections.js';
import {
  NO_BLOCK,
  type Plan,
  done,
  fromCommand,
  isRefusal,
  refuse,
  refuseMark,
  withoutPlugins,
  markRefusal,
} from './commands/plan.js';
import {
  planCharacterStyle,
  planLink,
  planNumberReference,
  planReference,
  planRemoveLink,
  planToggleMark,
  type ToggledMark,
} from './commands/marks.js';
import {
  planBreak,
  planCodeBlock,
  planHeading,
  planList,
  planMoveLevel,
  planParagraph,
  planSetView,
  planContentsDepth,
  planColumnAlign,
  planColumnFill,
  planInsertNote,
  planNoteKind,
  planStanzaBlock,
  planStyle,
} from './commands/blocks.js';
import { planInsertCaption, planInsertFigure, planSetFigure } from './commands/figures.js';
import {
  planInsertForm,
  planInsertTable,
  planMoveColumn,
  planTable,
  planTurnIntoForm,
} from './commands/tables.js';
export { isAllowedHref } from './commands/marks.js';
export { selectedView } from './commands/blocks.js';
export { selectedFigure } from './commands/figures.js';

/**
 * The semantic commands of the editor (ADR 0023). A command is data, and says what to do and not how
 * it looks: the look comes from styles. Each one is planned against the current state, checked
 * against the rules of the stylesheet, and only then applied, so a refused command changes nothing.
 */

export type EditorCommand =
  | { readonly type: 'toggle-mark'; readonly mark: ToggledMark }
  /**
   * The selected text, or the whole link at the cursor, goes to an address (ADR 0075). With nothing
   * selected and no link at the cursor, `text` is inserted as the link (ADR 0201).
   */
  | { readonly type: 'set-link'; readonly href: string; readonly text?: string }
  /**
   * A reference to a block (ADR 0068, 0069), or to a row of a table as `<table ID>/<key>` (ADR
   * 0121): the selected text becomes a link to `#id` and keeps its text; with nothing selected,
   * `text` is inserted as the link.
   */
  | {
      readonly type: 'set-reference';
      readonly id: string;
      readonly text: string;
      /** Text that stands just before the cursor and goes, such as the `@` that opened the list. */
      readonly replaces?: string;
    }
  /**
   * A reference whose text Stanza computes (ADR 0102): an atom that shows the number of a figure
   * or table, "Figure 3", in place of the selection or at the cursor. `label` names it in the file.
   */
  | {
      readonly type: 'insert-number-reference';
      readonly target: string;
      readonly label: string;
      /** Text that stands just before the cursor and goes, such as the `@` that opened the list. */
      readonly replaces?: string;
    }
  /**
   * A reference that shows a property (ADR 0178), in place of the selection or at the cursor: a
   * value of this document, or with a target the title or a field of what it points at.
   */
  | {
      readonly type: 'insert-property-reference';
      readonly property: PropertyName;
      readonly target?: string;
      readonly replaces?: string;
    }
  /** Changes what the reference at the cursor shows: its text, a number or a property. */
  | { readonly type: 'set-reference-shows'; readonly shows: ReferenceShows }
  | { readonly type: 'remove-link' }
  | { readonly type: 'toggle-character-style'; readonly style: StyleName }
  | { readonly type: 'set-heading'; readonly level: HeadingLevel }
  | { readonly type: 'set-paragraph' }
  | { readonly type: 'set-style'; readonly style: StyleName | null }
  | { readonly type: 'toggle-list'; readonly kind: 'bulleted' | 'numbered' }
  | { readonly type: 'sink-list-item' }
  | { readonly type: 'lift-list-item' }
  /**
   * A heading one level up (`out`) or down (`in`) with every heading of its section, or a list item
   * one level out or in with the items nested in it (item 327). One step of the history.
   */
  | { readonly type: 'move-level'; readonly direction: 'out' | 'in' }
  | { readonly type: 'toggle-code-block'; readonly language?: string }
  | { readonly type: 'insert-stanza-block'; readonly kind: string; readonly text: string }
  /** A break after the block at the cursor (ADR 0117), with a paragraph after it for the cursor. */
  | { readonly type: 'insert-break' }
  | { readonly type: 'insert-table'; readonly columns: number; readonly rows: number }
  /**
   * A figure (ADR 0102) after the top-level block of the selection, which is then selected. It needs
   * alt text unless it is decorative.
   */
  | {
      readonly type: 'insert-figure';
      readonly src: string;
      readonly alt: string;
      readonly decorative?: boolean;
      readonly size?: FigureSize;
    }
  /**
   * A Mermaid diagram (ADR 0104), placed and selected as a new figure is. It is drawn from its
   * source, so it has no image; it needs alt text as a figure does.
   */
  | {
      readonly type: 'insert-diagram';
      readonly mermaid: string;
      readonly alt: string;
      readonly decorative?: boolean;
      readonly size?: FigureSize;
    }
  /**
   * Gives the selected figure, or the top-level table of the cursor, a caption (ADR 0102): a
   * paragraph of the style `caption` after it, with the cursor in it. Where it has one already, the
   * cursor goes there.
   */
  | { readonly type: 'insert-caption' }
  /**
   * Changes the selected figure; what is left out stays. The figure keeps its ID. `mermaid` is the
   * source of a diagram, and only a diagram has one.
   */
  | {
      readonly type: 'set-figure';
      readonly src?: string;
      readonly mermaid?: string;
      readonly alt?: string;
      readonly decorative?: boolean;
      readonly size?: FigureSize;
    }
  /**
   * Changes the YAML of the selected view (ADR 0111), as the inspector writes it from its form.
   * The view keeps its ID, style and caption.
   */
  | { readonly type: 'set-view'; readonly text: string }
  /** How many levels of headings the selected table of contents lists, from 1 to 6 (ADR 0018). */
  | { readonly type: 'set-contents-depth'; readonly depth: number }
  /** An empty note of a kind after the block at the cursor (ADR 0157). */
  | { readonly type: 'insert-note'; readonly kind: NoteKind }
  /** The kind of the note the cursor is in (ADR 0157). */
  | { readonly type: 'set-note-kind'; readonly kind: NoteKind }
  /** The alignment of a column of the table with an ID, from its menu (ADR 0154). */
  | {
      readonly type: 'set-column-align';
      readonly table: string;
      readonly column: number;
      readonly align: ColumnAlign;
    }
  /**
   * The widths of the shown columns of the table at a position, in percent, or none, so that they
   * fit their text (ADR 0221); the editor gives the record types.
   */
  | {
      readonly type: 'set-column-widths';
      readonly at: number;
      readonly widths: readonly number[] | null;
      readonly recordTypes?: readonly RecordType[];
    }
  /** Whether a column of the table with an ID is space to fill in by hand, from its menu (ADR 0172). */
  | {
      readonly type: 'set-column-fill';
      readonly table: string;
      readonly column: number;
      readonly byHand: boolean;
    }
  /**
   * A row, which in a table of records gets the next key of its type's sequence (B-393); the
   * editor gives the record types.
   */
  | {
      readonly type: 'add-row';
      readonly where: 'before' | 'after';
      readonly recordTypes?: readonly RecordType[];
    }
  | { readonly type: 'add-column'; readonly where: 'before' | 'after' }
  | { readonly type: 'delete-row' }
  | { readonly type: 'delete-column' }
  | { readonly type: 'delete-table' }
  /** The row at the cursor, or the selected rows, one up or down (ADR 0185). */
  | { readonly type: 'move-row'; readonly direction: 'up' | 'down' }
  /**
   * A column of the table with an ID one to the left or the right, from its menu (ADR 0185), past
   * the column of Stanza's own key; the editor gives the record types.
   */
  | {
      readonly type: 'move-column';
      readonly table: string;
      readonly column: number;
      readonly direction: 'left' | 'right';
      readonly recordTypes?: readonly RecordType[];
    }
  /**
   * Makes the rows with text only in their first cell group rows (ADR 0184), from one of them, or
   * plain rows again.
   */
  | { readonly type: 'toggle-group-rows' }
  /** Makes the last row the footer of the table, with the cursor in it, or a plain row again. */
  | { readonly type: 'toggle-footer-row' }
  /** A form of a record type, a row per field with its label (ADR 0113). */
  | { readonly type: 'insert-form'; readonly recordType: RecordType }
  /** The table at the cursor as a form, its labels the fields of the record type (ADR 0113). */
  | { readonly type: 'turn-into-form'; readonly recordType: RecordType }
  /**
   * A record in a section (ADR 0118): a heading of the records' level with the list of fields of
   * its type and the next number of its sequence, after the record at the cursor.
   */
  | { readonly type: 'insert-record'; readonly records: EditorRecords }
  /**
   * Define term (ADR 0158): the selected text becomes a term of the project's list, a new row of
   * its table in this document or of a new table at the end, and a reference to it; the cursor
   * goes to its definition. A term that the table has already only gets the reference.
   */
  | { readonly type: 'define-term'; readonly list: TermList };

export type RefusalReason =
  /** A mark that the style of the text does not allow. */
  | 'mark-not-allowed'
  /** A change of style or kind that would leave marks the new style does not allow. */
  | 'marks-not-allowed'
  /** A heading that would be more than one level deeper than the heading before it. */
  | 'heading-level'
  | 'unknown-style'
  | 'header-row'
  /** A row that is at the top or at the bottom of its table already (ADR 0185). */
  | 'first-row'
  | 'last-row'
  | 'invalid-argument'
  /** A break next to a break (ADR 0117): one separates two parts. */
  | 'break-repeated'
  /** Nothing to apply the command to at the selection. */
  | 'not-applicable';

export type CommandResult =
  | {
      readonly ok: true;
      /** What the command did that is not plain to see, to say to the author. */
      readonly note?: string;
    }
  | {
      readonly ok: false;
      readonly reason: RefusalReason;
      readonly message: string;
      /** What the stylesheet needs for the command to be possible. The person editing decides. */
      readonly fix?: DeclareVariantFix;
      /**
       * The mark is left off on purpose in `from`, the style or a base (ADR 0107). There is no fix
       * then: undoing that decision is for the style editor.
       */
      readonly leftOff?: LeftOff;
      /** The style takes strong text at the start of a block only, as its lead-in (ADR 0189). */
      readonly startOnly?: true;
    };

/** A mark that a style leaves off on purpose: `from` is where the `false` is written. */
export interface LeftOff {
  readonly style: StyleName;
  readonly mark: VariantMark;
  readonly from: StyleName;
}

function plan(
  state: EditorState,
  command: EditorCommand,
  stylesheet: Stylesheet,
  schemes: LinkSchemes,
): Plan {
  switch (command.type) {
    case 'toggle-mark':
      return planToggleMark(state, command.mark, stylesheet);
    case 'set-link':
      return planLink(state, command.href, schemes, command.text);
    case 'set-reference':
      return planReference(state, command.id, command.text, command.replaces);
    case 'remove-link':
      return planRemoveLink(state);
    case 'insert-number-reference':
      return planNumberReference(state, command.target, command.label, command.replaces);
    case 'insert-property-reference':
      return planPropertyReference(state, command, command.replaces);
    case 'set-reference-shows':
      return planReferenceShows(state, command.shows, stylesheet);
    case 'toggle-character-style':
      return planCharacterStyle(state, command.style, stylesheet);
    case 'set-heading':
      return planHeading(state, command.level);
    case 'set-paragraph':
      return planParagraph(state);
    case 'set-style':
      return command.style !== null && !isStyleName(command.style)
        ? refuse('invalid-argument', `"${String(command.style)}" is not a style name.`)
        : planStyle(state, command.style, stylesheet);
    case 'toggle-list':
      return planList(state, command.kind);
    case 'sink-list-item': {
      const item = state.schema.nodes['listItem'];
      return item === undefined
        ? refuse('not-applicable', NO_BLOCK)
        : fromCommand(
            state,
            sinkListItem(item),
            'Put the cursor in a list item that has one before it.',
          );
    }
    case 'lift-list-item': {
      const item = state.schema.nodes['listItem'];
      return item === undefined
        ? refuse('not-applicable', NO_BLOCK)
        : fromCommand(state, liftListItem(item), 'Put the cursor in a list item.');
    }
    case 'move-level':
      return planMoveLevel(state, command.direction);
    case 'toggle-code-block':
      return planCodeBlock(state, command.language);
    case 'insert-stanza-block':
      return planStanzaBlock(state, command.kind, command.text);
    case 'insert-break':
      return planBreak(state);
    case 'insert-table':
      return planInsertTable(state, command.columns, command.rows);
    case 'insert-form':
      return planInsertForm(state, command.recordType);
    case 'turn-into-form':
      return planTurnIntoForm(state, command.recordType);
    case 'insert-record': {
      const made = insertRecord(state, command.records);
      return typeof made === 'string' ? refuse('not-applicable', made) : done(made);
    }
    case 'insert-figure':
    case 'insert-diagram':
      return planInsertFigure(state, command);
    case 'set-figure':
      return planSetFigure(state, command);
    case 'set-view':
      return planSetView(state, command.text);
    case 'set-contents-depth':
      return planContentsDepth(state, command.depth, stylesheet);
    case 'insert-note':
      return planInsertNote(state, command.kind);
    case 'set-note-kind':
      return planNoteKind(state, command.kind);
    case 'set-column-align':
      return planColumnAlign(state, command.table, command.column, command.align);
    case 'set-column-widths':
      return planColumnWidths(state, command.at, command.widths, command.recordTypes ?? []);
    case 'set-column-fill':
      return planColumnFill(state, command.table, command.column, command.byHand);
    case 'move-column':
      return planMoveColumn(state, command);
    case 'insert-caption':
      return planInsertCaption(state, stylesheet);
    case 'define-term':
      return planDefineTerm(state, command.list);
    default:
      return planTable(state, command);
  }
}

const MARK_COMMANDS: ReadonlySet<EditorCommand['type']> = new Set([
  'toggle-mark',
  'set-link',
  'set-reference',
  'toggle-character-style',
  'define-term',
]);

/** Plans a command and checks it against the stylesheet: what to do, or why not. */
function evaluate(
  state: EditorState,
  command: EditorCommand,
  stylesheet: Stylesheet,
  schemes: LinkSchemes,
): Plan {
  const planned = plan(state, command, stylesheet, schemes);
  if (isRefusal(planned)) return planned;
  let result = withoutPlugins(state);
  for (const tr of planned.transactions) result = result.apply(tr);
  const introduced = introducedViolations(state.doc, result.doc, stylesheet, recordsIn(state));
  const [first] = introduced;
  if (first === undefined) return planned;
  const marks = (style: StyleName): string =>
    VARIANT_MARKS.filter((mark: VariantMark) =>
      introduced.some((violation) => violation.style === style && violation.mark === mark),
    ).join(', ');
  return MARK_COMMANDS.has(command.type)
    ? refuseMark(
        stylesheet,
        'mark-not-allowed',
        markRefusal(stylesheet, first.style, marks(first.style)),
        first.style,
        first.mark,
      )
    : refuseMark(
        stylesheet,
        'marks-not-allowed',
        `The text has marks that the style "${first.style}" does not allow: ${marks(first.style)}. Remove them first.`,
        first.style,
        first.mark,
      );
}

/** What `runCommand` would answer, with nothing changed. */
export function checkCommand(
  state: EditorState,
  command: EditorCommand,
  stylesheet: Stylesheet,
  schemes: LinkSchemes = {},
): CommandResult {
  const planned = evaluate(state, command, stylesheet, schemes);
  return isRefusal(planned) ? planned : { ok: true };
}

/**
 * Runs a command. It is refused, and changes nothing, when it would give a block a mark that its
 * style does not allow: a mark that the style does not offer (ADR 0006) is never added, and a
 * change of style or kind is not allowed to leave one behind. Marks that are already wrong are
 * left for validation, and removing a mark is always possible. A refusal that a declared variant
 * would remove carries that fix (ADR 0026).
 */
export function runCommand(
  state: EditorState,
  dispatch: (tr: Transaction) => void,
  command: EditorCommand,
  stylesheet: Stylesheet,
  schemes: LinkSchemes = {},
): CommandResult {
  const planned = evaluate(state, command, stylesheet, schemes);
  if (isRefusal(planned)) return planned;
  for (const tr of planned.transactions) dispatch(tr);
  return { ok: true, ...(planned.note !== undefined ? { note: planned.note } : {}) };
}

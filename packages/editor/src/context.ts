import {
  DEFAULT_BREAK_STYLE,
  VARIANT_MARKS,
  breakStyles,
  isStyleName,
  type FigureSize,
  type HeadingLevel,
  type StyleName,
  type Stylesheet,
  type VariantMark,
  SCRIPT_MARKS,
  type ScriptMarkName,
} from '@stanza/core';
import type { Mark } from '@tiptap/pm/model';
import { NodeSelection, type EditorState } from '@tiptap/pm/state';
import { formOf } from './forms.js';
import { rowKindOf } from './marked-rows.js';
import { leadInEnd, markAllowedAt, styleOf, textStyle } from './block-styles.js';
import { recordsIn } from './records-source.js';
import { selectedFigure, selectedView } from './commands.js';
import { cellPlace, inNote, markActive, selectedBlocks, tableDepth } from './selection.js';

export interface MarkState {
  /** The text at the selection has the mark, or typing at the cursor will have it. */
  readonly active: boolean;
  /** Every block of the selection has a style that allows the mark (ADR 0006). */
  readonly allowed: boolean;
}

/** A figure that is selected as a whole (ADR 0102), as the prompt of the figure shows it. */
export interface FigureState {
  readonly id: string | undefined;
  readonly src: string;
  readonly alt: string;
  readonly decorative: boolean;
  readonly size: FigureSize;
  /** For a diagram (ADR 0104): its Mermaid source, which it has in place of an image. */
  readonly mermaid?: string;
}

/**
 * The state at the selection, for the parts of an interface that show it: what kind of block it is,
 * which style it has, which marks are on and which are allowed (ADR 0026). It is plain data.
 */
export interface EditorContext {
  /** The first block of text of the selection, or undefined where there is none. */
  readonly block: 'paragraph' | 'heading' | 'code-block' | 'table-cell' | undefined;
  /** The figure that is selected, when the selection is one. */
  readonly figure?: FigureState;
  /** The break that is selected, when the selection is one (ADR 0117): its break style. */
  readonly break?: { readonly style: StyleName };
  /** The selection is a view, selected as a whole (ADR 0111). */
  readonly viewSelected: boolean;
  /** The first block is anywhere in a table, so that the commands on the table apply. */
  readonly inTable: boolean;
  /**
   * The whole selection is within one table that is not a form, so that the top bar can show the
   * buttons of that table (ADR 0200).
   */
  readonly inOneTable: boolean;
  /** The row at the cursor is a group row or the footer row of its table (ADR 0184). */
  readonly tableRow?: 'group' | 'footer';
  /**
   * The first block is in a note (ADR 0157), whose paragraphs and lists take the style of the
   * note and have none of their own, and which holds no other blocks (B-442).
   */
  readonly inNote: boolean;
  /** The level of the first block, when it is a heading. */
  readonly level: HeadingLevel | undefined;
  /** The kind of the innermost list that holds the first block. */
  readonly list: 'bulleted' | 'numbered' | undefined;
  /**
   * The style that the block names itself, or undefined for the default one. For a table cell it
   * is the style of the table.
   */
  readonly style: StyleName | undefined;
  /** The paragraph style that decides which marks the block takes, or undefined if it takes none. */
  readonly textStyle: StyleName | undefined;
  readonly marks: Readonly<Record<VariantMark, MarkState>>;
  /** Subscript or superscript, when the text at the selection is that (ADR 0213). */
  readonly script?: ScriptMarkName;
  /**
   * Where the selection is in a block whose style has lead-ins (ADR 0189): at its start or in the
   * lead-in, where bold is the lead-in, or after it. Undefined in a style without them.
   */
  readonly leadIn: 'here' | 'after' | undefined;
  /** The character styles at the selection. */
  readonly characterStyles: readonly StyleName[];
  /** What the stylesheet declares, to choose from: table styles for a cell, else paragraph styles. */
  readonly available: {
    readonly paragraph: readonly StyleName[];
    readonly character: readonly StyleName[];
    readonly table: readonly StyleName[];
    /** The break styles, the built-in `break` among them. */
    readonly break: readonly StyleName[];
  };
  /** The labels of the styles that have one (ADR 0034): what people see in place of the name. */
  readonly labels: {
    readonly paragraph: ReadonlyMap<StyleName, string>;
    readonly character: ReadonlyMap<StyleName, string>;
    readonly table: ReadonlyMap<StyleName, string>;
    readonly break: ReadonlyMap<StyleName, string>;
  };
}

/** Whether both ends of the selection are in the same table, and it is not a form (ADR 0200). */
function withinOneTable({ selection: { $from, $to } }: EditorState): boolean {
  for (let depth = $from.sharedDepth($to.pos); depth > 0; depth -= 1) {
    const node = $from.node(depth);
    if (node.type.name === 'table') return formOf(node) === undefined;
  }
  return false;
}

/** The group row or footer row that holds the cursor. */
function markedRowAt({ selection: { $from } }: EditorState): 'group' | 'footer' | undefined {
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    if ($from.node(depth).type.name !== 'tableRow') continue;
    const kind = rowKindOf($from.node(depth - 1), $from.index(depth - 1));
    return kind === 'body' ? undefined : kind;
  }
  return undefined;
}

function activeCharacterStyles(state: EditorState): readonly StyleName[] {
  const names = new Set<StyleName>();
  const add = (marks: readonly Mark[]): void => {
    for (const mark of marks) {
      const name: unknown = mark.attrs['name'];
      if (mark.type.name === 'style' && typeof name === 'string' && isStyleName(name)) {
        names.add(name);
      }
    }
  };
  const { selection } = state;
  if (selection.empty) add(state.storedMarks ?? selection.$from.marks());
  else {
    for (const range of selection.ranges) {
      state.doc.nodesBetween(range.$from.pos, range.$to.pos, (node) => {
        if (node.isText) add(node.marks);
      });
    }
  }
  return [...names];
}

function listKind(state: EditorState, pos: number): 'bulleted' | 'numbered' | undefined {
  const $pos = state.doc.resolve(pos);
  for (let depth = $pos.depth; depth > 0; depth -= 1) {
    const name = $pos.node(depth).type.name;
    if (name === 'bulletList') return 'bulleted';
    if (name === 'orderedList') return 'numbered';
    // A list around a table is not the list of what is in its cells.
    if (name === 'tableCell' || name === 'tableHeader') return undefined;
  }
  return undefined;
}

function labelsOf(
  styles: ReadonlyMap<StyleName, { readonly label?: string }>,
): ReadonlyMap<StyleName, string> {
  return new Map(
    [...styles].flatMap(([name, { label }]) =>
      label === undefined ? [] : [[name, label] as const],
    ),
  );
}

export function editorContext(state: EditorState, stylesheet: Stylesheet): EditorContext {
  const blocks = selectedBlocks(state);
  const records = recordsIn(state);
  const first = blocks[0];
  const kind = first?.node.type.name;
  const place = first === undefined ? undefined : cellPlace(state.doc.resolve(first.pos));
  const block =
    kind === undefined
      ? undefined
      : kind === 'heading'
        ? 'heading'
        : kind === 'codeBlock'
          ? 'code-block'
          : place === 'cell'
            ? 'table-cell'
            : 'paragraph';
  let style: StyleName | undefined;
  if (first !== undefined) {
    const $pos = state.doc.resolve(first.pos);
    style = styleOf(block === 'table-cell' ? $pos.node(tableDepth($pos)) : first.node);
  }
  const marks = Object.fromEntries(
    VARIANT_MARKS.map((mark) => {
      const type = state.schema.marks[mark];
      return [
        mark,
        {
          active: type !== undefined && markActive(state, type),
          allowed:
            blocks.length > 0 &&
            blocks.every(({ node, pos }) =>
              markAllowedAt(state.doc, pos, node, mark, state.selection.from, stylesheet, records),
            ),
        },
      ];
    }),
  ) as Record<VariantMark, MarkState>;
  const script = SCRIPT_MARKS.find((name) => {
    const type = state.schema.marks[name];
    return type !== undefined && markActive(state, type);
  });
  const leadEnd =
    first === undefined
      ? undefined
      : leadInEnd(state.doc, first.pos, first.node, stylesheet, records);
  const level: unknown = block === 'heading' ? first?.node.attrs['level'] : undefined;
  const figure = selectedFigure(state)?.node.attrs;
  const { selection } = state;
  const row = markedRowAt(state);
  const selectedBreak =
    selection instanceof NodeSelection && selection.node.type.name === 'break'
      ? selection.node
      : undefined;
  return {
    block,
    ...(selectedBreak !== undefined
      ? { break: { style: styleOf(selectedBreak) ?? DEFAULT_BREAK_STYLE } }
      : {}),
    ...(figure !== undefined
      ? {
          figure: {
            id: typeof figure['id'] === 'string' ? figure['id'] : undefined,
            src: String(figure['src']),
            alt: String(figure['alt']),
            decorative: figure['decorative'] === true,
            size: figure['size'] === 'half' ? 'half' : 'full',
            ...(typeof figure['mermaid'] === 'string' ? { mermaid: figure['mermaid'] } : {}),
          },
        }
      : {}),
    viewSelected: selectedView(state) !== undefined,
    inTable: place !== undefined,
    inOneTable: withinOneTable(state),
    ...(row !== undefined ? { tableRow: row } : {}),
    inNote: first !== undefined && inNote(state.doc.resolve(first.pos)),
    level:
      typeof level === 'number' && level >= 1 && level <= 6 ? (level as HeadingLevel) : undefined,
    list: first === undefined ? undefined : listKind(state, first.pos),
    style,
    textStyle:
      first === undefined
        ? undefined
        : textStyle(state.doc, first.pos, first.node, stylesheet, records),
    marks,
    ...(script !== undefined ? { script } : {}),
    leadIn:
      first === undefined || leadEnd === undefined
        ? undefined
        : state.selection.from <= leadEnd
          ? 'here'
          : 'after',
    characterStyles: activeCharacterStyles(state),
    available: {
      paragraph: [...stylesheet.paragraphStyles.keys()],
      character: [...stylesheet.characterStyles.keys()],
      table: [...stylesheet.tableStyles.keys()],
      break: [...breakStyles(stylesheet).keys()],
    },
    labels: {
      paragraph: labelsOf(stylesheet.paragraphStyles),
      character: labelsOf(stylesheet.characterStyles),
      table: labelsOf(stylesheet.tableStyles),
      break: labelsOf(breakStyles(stylesheet)),
    },
  };
}

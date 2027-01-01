import { guessUnit } from '@stanza/core';
import type { ColumnAlign, RecordFieldType, RecordType, Table } from '@stanza/core';
import type { ColumnMenuRequest } from '@stanza/editor';
import { cellText, type ColumnChoice } from '@stanza/format';

/**
 * The menu of a column of a table without a type (ADR 0145), at the button of its header cell:
 * what the column holds, in the words of the editor (principle 19 of `ux-principles`), and whether
 * a value is required. The first choice makes the table data, with the defaults of the rest; Set
 * column types shows the plan first, in the Properties tab. Every table has the alignment of the
 * column (ADR 0154), and Move left and Move right (ADR 0185). Show keys, which ADR 0145 put here, is in the Properties tab (B-447).
 */

export interface ColumnMenuHost {
  /** The table, as the editor holds it now. */
  table(id: string): Table | undefined;
  /** The record types of the project, which a column can link to. */
  recordTypes(): readonly RecordType[];
  /** Makes the table data with the choice made in the menu. */
  choose(request: ColumnMenuRequest, choice: ColumnChoice): void;
  /** Opens Set column types in the Properties tab, for the table. */
  setUp(request: ColumnMenuRequest): void;
  /** Gives the focus back to the editor. */
  back(): void;
  /** Aligns a column of the table (ADR 0154). */
  align(request: ColumnMenuRequest, align: ColumnAlign): void;
  /** Makes a column space to fill in by hand, or not (ADR 0172). */
  fill(request: ColumnMenuRequest, byHand: boolean): void;
  /** Moves a column one to the left or the right (ADR 0185). */
  move(request: ColumnMenuRequest, direction: 'left' | 'right'): void;
}

/** The choices of the alignment of a column, in the words of the editor (ADR 0154). */
export const ALIGN_ITEMS: readonly (readonly [ColumnAlign, string])[] = [
  ['left', 'Align left'],
  ['center', 'Align center'],
  ['right', 'Align right'],
  ['default', 'Align as the style does'],
];

/**
 * Where the menu goes, in the coordinates of the window (B-452): under its button, or above it when
 * there is no room below and more room above; inside the window from side to side, and from top to
 * bottom as far as it fits.
 */
export function menuPosition(
  anchor: { readonly left: number; readonly top: number; readonly bottom: number },
  menu: { readonly width: number; readonly height: number },
  view: { readonly width: number; readonly height: number },
): { left: number; top: number } {
  const MARGIN = 4;
  const GAP = 2;
  const left = Math.max(MARGIN, Math.min(anchor.left, view.width - menu.width - MARGIN));
  const below = view.height - anchor.bottom - GAP - MARGIN;
  const above = anchor.top - GAP - MARGIN;
  const top =
    menu.height > below && above > below
      ? Math.max(MARGIN, anchor.top - GAP - menu.height)
      : Math.max(MARGIN, Math.min(anchor.bottom + GAP, view.height - menu.height - MARGIN));
  return { left: Math.round(left), top: Math.round(top) };
}

export interface ColumnMenu {
  open(request: ColumnMenuRequest): void;
  close(): void;
}

/** A choice of the menu: its words and the type it gives the column. */
export interface ColumnTypeItem {
  readonly label: string;
  readonly type: RecordFieldType;
}

/**
 * What a column can hold, as the menu offers it: the types of a value, a choice of the values the
 * column has, and a link to each record type of the project.
 */
export function columnTypeItems(
  values: readonly string[],
  recordTypes: readonly RecordType[],
): ColumnTypeItem[] {
  const distinct = [
    ...new Set(values.map((value) => value.trim()).filter((value) => value !== '')),
  ];
  const unit = guessUnit(values.filter((value) => value.trim() !== ''));
  return [
    { label: 'Text', type: { kind: 'text' } },
    { label: 'Number', type: { kind: 'number' } },
    // The unit that every value has after its number (ADR 0188).
    ...(unit === undefined
      ? []
      : [{ label: `Number in ${unit}`, type: { kind: 'number', unit } as const }]),
    { label: 'Date', type: { kind: 'date', month: false } },
    { label: 'Month', type: { kind: 'date', month: true } },
    { label: 'Checkbox', type: { kind: 'yes-no' } },
    ...(distinct.length === 0
      ? []
      : [
          {
            label: `Choice: ${distinct.slice(0, 3).join(', ')}${distinct.length > 3 ? ', …' : ''}`,
            type: { kind: 'choice', values: distinct } as const,
          },
        ]),
    { label: 'Multiple values', type: { kind: 'list', of: { kind: 'text' } } },
    ...recordTypes.map((recordType): ColumnTypeItem => ({
      label: `Link to ${recordType.label}`,
      type: { kind: 'reference', to: recordType.name },
    })),
  ];
}

export function createColumnMenu(root: HTMLElement, host: ColumnMenuHost): ColumnMenu {
  root.setAttribute('role', 'menu');
  let current: ColumnMenuRequest | undefined;

  function close(back: boolean): void {
    root.hidden = true;
    root.replaceChildren();
    current = undefined;
    if (back) host.back();
  }

  const item = (text: string, run: () => void, title?: string): HTMLButtonElement => {
    const made = document.createElement('button');
    made.type = 'button';
    made.setAttribute('role', 'menuitem');
    made.textContent = text;
    if (title !== undefined) made.title = title;
    made.addEventListener('click', run);
    return made;
  };

  root.addEventListener('keydown', (event) => {
    if (current === undefined) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      close(true);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const buttons = [...root.querySelectorAll('button')];
      const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
      const step = event.key === 'ArrowDown' ? 1 : -1;
      buttons[(at + step + buttons.length) % buttons.length]?.focus();
    }
  });
  root.addEventListener('focusout', (event) => {
    if (!(event.relatedTarget instanceof Node && root.contains(event.relatedTarget))) close(false);
  });

  return {
    open(request) {
      const table = host.table(request.table);
      if (table === undefined) return;
      current = request;
      const box = request.anchor.getBoundingClientRect();
      const place = (): void => {
        root.hidden = false;
        const at = menuPosition(
          box,
          { width: root.offsetWidth, height: root.offsetHeight },
          { width: window.innerWidth, height: window.innerHeight },
        );
        root.style.left = `${String(at.left)}px`;
        root.style.top = `${String(at.top)}px`;
      };
      // The alignment of the column (ADR 0154), which every table has; the one it has now is marked.
      const now = table.align?.[request.column] ?? 'default';
      const aligns = ALIGN_ITEMS.map(([align, label]) => {
        const button = item(
          now === align ? `${label} ✓` : label,
          () => {
            close(true);
            host.align(request, align);
          },
          align === 'default'
            ? 'Align the column as the paragraph style does; a number column of a table of data is right'
            : `${label} every cell of the column`,
        );
        button.setAttribute('aria-checked', String(now === align));
        button.setAttribute('role', 'menuitemradio');
        return button;
      });
      // Its place among the columns (ADR 0185): the first has no Move left, the last no Move right.
      const moves = (['left', 'right'] as const)
        .filter((direction) => request.canMove[direction])
        .map((direction) =>
          item(
            `Move ${direction}`,
            () => {
              close(true);
              host.move(request, direction);
            },
            `Move the column one place to the ${direction}`,
          ),
        );
      const line = (): HTMLHRElement => document.createElement('hr');
      // Whether the column is left to fill in by hand (ADR 0172), which every table may have.
      const byHand = table.fill?.[request.column] === 'by-hand';
      const fill = item(
        byHand ? 'Space to fill in ✓' : 'Space to fill in',
        () => {
          close(true);
          host.fill(request, !byHand);
        },
        'Leave the empty cells of this column to be filled in by hand, as for a signature.',
      );
      fill.setAttribute('role', 'menuitemcheckbox');
      fill.setAttribute('aria-checked', String(byHand));
      if (request.typed) {
        // A table of data: the alignment; Show keys is in the Properties tab (B-447).
        root.replaceChildren(
          ...moves,
          ...(moves.length > 0 ? [line()] : []),
          ...aligns,
          line(),
          fill,
        );
        place();
        (moves[0] ?? aligns[0])?.focus();
        return;
      }
      const values = table.rows.map((row) => cellText(row[request.column] ?? { blocks: [] }));
      const name = request.header === '' ? `column ${String(request.column + 1)}` : request.header;
      const about = document.createElement('p');
      about.className = 'hint';
      about.textContent = `What "${name}" holds. Choosing makes each row of the table checked, with + Row and links to its rows.`;
      const choose = (choice: ColumnChoice): void => {
        close(false);
        host.choose(request, choice);
      };
      const types = columnTypeItems(values, host.recordTypes()).map((each) =>
        item(each.label, () => {
          choose({ column: request.column, type: each.type });
        }),
      );
      const required = item(
        'Required',
        () => {
          choose({ column: request.column, required: true });
        },
        'Every row must have a value in this column',
      );
      const setUp = item(
        'Set column types…',
        () => {
          close(false);
          host.setUp(request);
        },
        'See and change every column, the name and the ID before anything is written',
      );
      root.replaceChildren(
        about,
        ...types,
        line(),
        required,
        line(),
        setUp,
        line(),
        ...moves,
        ...(moves.length > 0 ? [line()] : []),
        ...aligns,
        line(),
        fill,
      );
      place();
      types[0]?.focus();
    },
    close() {
      close(false);
    },
  };
}

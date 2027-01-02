import {
  BODY_STYLE,
  CODE_STYLE,
  RESERVED_PARAGRAPH_STYLES,
  defaultHeadingStyle,
  type HeadingLevel,
  type RecordType,
} from '@stanza/core';
import type {
  CommandResult,
  EditorCommand,
  EditorContext,
  EditorRecords,
  StanzaEditor,
} from '@stanza/editor';
import { listIcon, type ListIcon } from './list-icons.js';
import { createMenuButton, type MenuEntry, type MenuSection } from '../shared/menu.js';

/**
 * The top bar (ADRs 0027, 0029, 0105, 0203; item 271), one row. The block list; Strong, Emphasis,
 * Code and Link; the middle; and at the right Export DOCX and More, which has the Style editor and
 * the Data editor. The middle is the lists and Insert, with the menus Table, Figure and Other, or
 * the buttons of the table the cursor is in, or of the selected figure, diagram or view; a switch
 * after the marks, such as Text and Table, says which and goes between them (ADR 0200). A button
 * shows whether its command is on at the cursor, and is disabled with its reason when the command
 * has no place there.
 *
 * The bar never wraps. When it is too narrow, groups fold in a fixed order: Export DOCX into the
 * More menu (`⋯`), then the middle from its end: the insert group into one Insert menu, and the
 * buttons of a table, figure, diagram or view one by one. The block list, the marks and the switch
 * never fold; in a bar too narrow for those the block list gets smaller.
 *
 * Tab stops at the bar once, and the arrow keys go along it.
 */
interface ButtonSpec {
  /** The text on the button. */
  readonly text: string;
  /** An icon in place of the text (ADR 0203). */
  readonly icon?: ListIcon;
  /** The full name, for screen readers, the title and the menus. */
  readonly label: string;
  /** What the title says in place of the full name, where the name says too little. */
  readonly title?: string;
  /** The command the button runs, and that its state is checked against. */
  readonly command?: EditorCommand;
  /** A button that opens something, in place of running its command, which is then only checked. */
  readonly action?:
    | 'add-column'
    | 'edit-link'
    | 'insert-image'
    | 'insert-diagram'
    | 'alt-text'
    | 'edit-diagram'
    | 'replace-image'
    | 'export'
    | 'edit-styles'
    | 'edit-data';
  /** A button of the selected view, of which the host says what it does and whether it can. */
  readonly ofView?: ViewButton;
  /** The key, written for the title. */
  readonly key?: string;
  /** How the text is drawn, as in a word processor. */
  readonly look?: 'bold' | 'italic' | 'mono';
  /** Whether the command is on at the cursor, for the buttons that toggle. */
  readonly pressed?: (context: EditorContext) => boolean;
}

/** The groups of the bar, by name, in their order. */
type GroupName = 'block' | 'marks' | 'lists' | 'insert' | BarPart | 'app';

interface GroupSpec {
  readonly name: GroupName;
  /** The heading of the group in a menu that it folds into. */
  readonly title: string;
  readonly buttons: readonly ButtonSpec[];
  /**
   * The buttons fold one by one, in this order of their labels, in place of the group at once
   * (ADR 0200).
   */
  readonly folds?: readonly string[];
}

const MARKS_GROUP: GroupSpec = {
  name: 'marks',
  title: 'Marks',
  buttons: [
    {
      text: 'B',
      label: 'Strong',
      look: 'bold',
      command: { type: 'toggle-mark', mark: 'strong' },
      key: 'Ctrl+B',
      pressed: (context) => context.marks.strong.active,
    },
    {
      text: 'I',
      label: 'Emphasis',
      look: 'italic',
      command: { type: 'toggle-mark', mark: 'emphasis' },
      key: 'Ctrl+I',
      pressed: (context) => context.marks.emphasis.active,
    },
    {
      text: '</>',
      label: 'Code',
      look: 'mono',
      command: { type: 'toggle-mark', mark: 'code' },
      key: 'Ctrl+E',
      pressed: (context) => context.marks.code.active,
    },
    {
      text: 'Link',
      label: 'Link',
      title: 'Link to a web page, heading, figure or term',
      // Checked as a link on the selection or at the cursor; one that is there can always change.
      command: { type: 'set-link', href: 'https://a.b', text: 'x' },
      action: 'edit-link',
      key: 'Ctrl+Shift+K',
      pressed: (context) => context.marks.link.active,
    },
  ],
};

/** Subscript and superscript, in the menu of the character styles (ADR 0213). */
const SCRIPTS: readonly ButtonSpec[] = [
  {
    text: 'Subscript',
    label: 'Subscript',
    title: 'Subscript, as in H₂O',
    command: { type: 'toggle-mark', mark: 'subscript' },
    key: 'Ctrl+Shift+,',
    pressed: (context) => context.script === 'subscript',
  },
  {
    text: 'Superscript',
    label: 'Superscript',
    title: 'Superscript, as in m²',
    command: { type: 'toggle-mark', mark: 'superscript' },
    key: 'Ctrl+Shift+.',
    pressed: (context) => context.script === 'superscript',
  },
];

const LISTS_GROUP: GroupSpec = {
  name: 'lists',
  title: 'Lists',
  buttons: [
    {
      icon: 'bulleted',
      text: '',
      label: 'Bulleted list',
      command: { type: 'toggle-list', kind: 'bulleted' },
      pressed: (context) => context.list === 'bulleted',
    },
    {
      icon: 'numbered',
      text: '',
      label: 'Numbered list',
      command: { type: 'toggle-list', kind: 'numbered' },
      pressed: (context) => context.list === 'numbered',
    },
    {
      icon: 'outdent',
      text: '',
      label: 'Outdent list item',
      command: { type: 'lift-list-item' },
      key: 'Shift+Tab',
    },
    {
      icon: 'indent',
      text: '',
      label: 'Indent list item',
      command: { type: 'sink-list-item' },
      key: 'Tab',
    },
  ],
};

/** What the Figure menu inserts: the kinds of figure (ADR 0203). */
const FIGURES: readonly ButtonSpec[] = [
  {
    text: 'Image…',
    label: 'Image…',
    command: { type: 'insert-figure', src: 'image.png', alt: 'An image' },
    action: 'insert-image',
  },
  {
    text: 'Diagram…',
    label: 'Diagram…',
    command: { type: 'insert-diagram', mermaid: 'flowchart LR', alt: 'A diagram' },
    action: 'insert-diagram',
  },
];

/** The first entries of the Other menu, before Contents and Form. */
const OTHERS: readonly ButtonSpec[] = [
  {
    // A note set apart in a frame (ADR 0157), which "> " at the start of a paragraph also makes.
    text: 'Note',
    label: 'Note',
    command: { type: 'insert-note', kind: 'note' },
    key: '> and a space',
  },
  {
    // A break between two parts (ADR 0117), which Enter twice also makes.
    text: 'Break',
    label: 'Break',
    command: { type: 'insert-break' },
    key: 'Enter twice',
    pressed: (context) => context.break !== undefined,
  },
];

/** The first entry of the Table menu (B-448). */
const EMPTY_TABLE: ButtonSpec = {
  text: 'Empty table',
  label: 'Empty table',
  command: { type: 'insert-table', columns: 3, rows: 2 },
};

/** What the Other menu has under Contents. */
const CONTENTS: readonly ButtonSpec[] = [
  {
    text: 'Table of contents',
    label: 'Table of contents',
    command: { type: 'insert-stanza-block', kind: 'toc', text: 'depth: 2' },
  },
  {
    text: 'List of figures',
    label: 'List of figures',
    command: { type: 'insert-stanza-block', kind: 'toc', text: 'of: figures' },
  },
  {
    text: 'List of tables',
    label: 'List of tables',
    command: { type: 'insert-stanza-block', kind: 'toc', text: 'of: tables' },
  },
  {
    // The terms the document uses, with their definitions (ADR 0158).
    text: 'Glossary',
    label: 'Glossary',
    command: { type: 'insert-stanza-block', kind: 'toc', text: 'of: terms' },
  },
];

const DELETE_TABLE: ButtonSpec = {
  text: '− Table',
  label: 'Delete table',
  command: { type: 'delete-table' },
};

const TABLE_GROUP: GroupSpec = {
  name: 'table',
  title: 'Table',
  // From the end, but the marked rows before the buttons that delete, so that adding and deleting
  // a row stay one click away for the longest.
  folds: [
    'Delete table',
    'Footer row',
    'Group row',
    'Delete column',
    'Add column after',
    'Delete row',
    'Add row below',
  ],
  buttons: [
    { text: '+ Row below', label: 'Add row below', command: { type: 'add-row', where: 'after' } },
    {
      text: '+ Column after',
      label: 'Add column after',
      command: { type: 'add-column', where: 'after' },
      action: 'add-column',
    },
    {
      text: 'Group row',
      label: 'Group row',
      command: { type: 'toggle-group-rows' },
      pressed: (context) => context.tableRow === 'group',
    },
    {
      text: 'Footer row',
      label: 'Footer row',
      command: { type: 'toggle-footer-row' },
      pressed: (context) => context.tableRow === 'footer',
    },
    { text: '− Row', label: 'Delete row', command: { type: 'delete-row' } },
    { text: '− Column', label: 'Delete column', command: { type: 'delete-column' } },
    DELETE_TABLE,
  ],
};

/** The width of the selected figure or diagram, the one it has being on. */
const SIZES: readonly ButtonSpec[] = [
  {
    text: 'Full width',
    label: 'Full width',
    title: 'As wide as the text',
    command: { type: 'set-figure', size: 'full' },
    pressed: (context) => context.figure?.size === 'full',
  },
  {
    text: 'Half width',
    label: 'Half width',
    title: 'Half as wide as the text',
    command: { type: 'set-figure', size: 'half' },
    pressed: (context) => context.figure?.size === 'half',
  },
];

/** Goes to the field of the alt text in the Properties tab, its one home (ADR 0200). */
const ALT_TEXT: ButtonSpec = {
  text: 'Alt text…',
  label: 'Alt text…',
  title: 'What the picture shows, in the Properties tab',
  action: 'alt-text',
};

const FIGURE_GROUP: GroupSpec = {
  name: 'figure',
  title: 'Figure',
  folds: ['Alt text…', 'Half width', 'Full width', 'Replace image…'],
  buttons: [
    { text: 'Replace image…', label: 'Replace image…', action: 'replace-image' },
    ...SIZES,
    ALT_TEXT,
  ],
};

const DIAGRAM_GROUP: GroupSpec = {
  name: 'diagram',
  title: 'Diagram',
  folds: ['Alt text…', 'Half width', 'Full width', 'Edit diagram…'],
  buttons: [
    {
      text: 'Edit diagram…',
      label: 'Edit diagram…',
      title: 'Edit the text the diagram is drawn from',
      action: 'edit-diagram',
    },
    ...SIZES,
    ALT_TEXT,
  ],
};

/** The buttons of a view; Lock is Unlock while it is locked. */
const VIEW_GROUP: GroupSpec = {
  name: 'view',
  title: 'Table',
  folds: ['Open data', 'Sort…', 'Filter…', 'Columns…', 'Unlock'],
  buttons: [
    { text: 'Unlock', label: 'Unlock', ofView: 'lock' },
    { text: 'Columns…', label: 'Columns…', ofView: 'columns' },
    { text: 'Filter…', label: 'Filter…', ofView: 'filter' },
    { text: 'Sort…', label: 'Sort…', ofView: 'sort' },
    { text: 'Open data', label: 'Open data', ofView: 'data' },
  ],
};

const APP_GROUP: GroupSpec = {
  name: 'app',
  title: 'Document',
  buttons: [{ text: 'Export DOCX', label: 'Export DOCX', action: 'export' }],
};

/** Always in the More menu, with Export DOCX when that is folded (ADR 0203). */
const EDITORS: readonly ButtonSpec[] = [
  { text: 'Style editor', label: 'Style editor', action: 'edit-styles' },
  { text: 'Data editor', label: 'Data editor', action: 'edit-data' },
];

/**
 * The order in which groups fold when the bar is too narrow: the groups that the host adds first,
 * as they are on their way to other places, then the document's buttons, and then the middle from
 * its end (ADR 0200). The block list, the marks and the switch are not in it.
 */
const FOLD_ORDER: readonly GroupName[] = [
  'app',
  'insert',
  'lists',
  'table',
  'figure',
  'diagram',
  'view',
];

/**
 * What the cursor can be in that has buttons of its own in the middle of the bar (ADR 0200): the
 * name on the switch, by the kind that is kept with the choice.
 */
export type BarPart = 'table' | 'figure' | 'diagram' | 'view';
const PARTS: Readonly<Record<BarPart, string>> = {
  table: 'Table',
  figure: 'Figure',
  diagram: 'Diagram',
  // A view draws a table, and is called one, as in the path bar.
  view: 'Table',
};

/** The part of the bar for what the cursor is in, or undefined where the bar has only its own. */
function partAt(context: EditorContext): BarPart | undefined {
  if (context.figure !== undefined) {
    return context.figure.mermaid === undefined ? 'figure' : 'diagram';
  }
  if (context.viewSelected) return 'view';
  return context.inOneTable ? 'table' : undefined;
}

/** The parts that were left for the buttons of text, as the webview kept them. */
export function parseTextParts(value: unknown): readonly BarPart[] {
  return Array.isArray(value)
    ? value.filter(
        (part): part is BarPart => typeof part === 'string' && Object.hasOwn(PARTS, part),
      )
    : [];
}

const LEVELS: readonly HeadingLevel[] = [1, 2, 3, 4, 5, 6];

export interface StyleChoice {
  readonly value: string;
  readonly label: string;
  readonly command: EditorCommand;
}

export interface StyleGroup {
  readonly label: string;
  readonly choices: readonly StyleChoice[];
}

/** The paragraph styles that the kinds of block already stand for, so the list does not repeat them. */
const KIND_STYLES: ReadonlySet<string> = new Set(RESERVED_PARAGRAPH_STYLES);

/**
 * What the list of the block offers: its kind (paragraph, a heading level or code block) and the other
 * paragraph styles, or for a table cell the table styles (ADR 0029).
 */
export function styleGroups(context: EditorContext): readonly StyleGroup[] {
  // A selected break takes a break style (ADR 0117).
  if (context.break !== undefined) {
    return [
      {
        label: 'Break style',
        choices: context.available.break.map((name) => ({
          value: `break:${name}`,
          label: `⁂ ${context.labels.break.get(name) ?? name}`,
          command: { type: 'set-style', style: name } as const,
        })),
      },
    ];
  }
  if (context.block === undefined) return [];
  // A paragraph or list of a note takes the note's style (ADR 0157, B-442).
  if (context.inNote) return [];
  if (context.block === 'table-cell') {
    return [
      {
        label: 'Table style',
        choices: [
          { value: '', label: '(default)', command: { type: 'set-style', style: null } },
          ...context.available.table.map((name) => ({
            value: name,
            label: context.labels.table.get(name) ?? name,
            command: { type: 'set-style', style: name } as const,
          })),
        ],
      },
    ];
  }
  const kinds: StyleChoice[] = [
    { value: 'paragraph', label: 'Paragraph', command: { type: 'set-paragraph' } },
    ...LEVELS.map((level) => ({
      value: `heading:${String(level)}`,
      label: `Heading ${String(level)}`,
      command: { type: 'set-heading', level } as const,
    })),
    {
      value: 'code-block',
      label: 'Code block',
      // One with a style of its own loses it, as the paragraph of a style does.
      command:
        context.block === 'code-block'
          ? { type: 'set-style', style: null }
          : { type: 'toggle-code-block' },
    },
  ];
  const others = context.available.paragraph
    .filter((name) => !KIND_STYLES.has(name))
    .map((name) => ({
      value: name,
      label: context.labels.paragraph.get(name) ?? name,
      command: { type: 'set-style', style: name } as const,
    }));
  return [
    { label: 'Block', choices: kinds },
    ...(others.length > 0 ? [{ label: 'Styles', choices: others }] : []),
  ];
}

/** The value of the list for the block: its own style, or else what its kind stands for. */
export function styleValue(context: EditorContext): string {
  if (context.break !== undefined) return `break:${context.break.style}`;
  if (context.block === 'table-cell') return context.style ?? '';
  const kindStyle =
    context.block === 'heading' && context.level !== undefined
      ? defaultHeadingStyle(context.level)
      : context.block === 'code-block'
        ? CODE_STYLE
        : BODY_STYLE;
  if (context.style !== undefined && context.style !== kindStyle) return context.style;
  if (context.block === 'heading') return `heading:${String(context.level ?? '')}`;
  return context.block === 'code-block' ? 'code-block' : 'paragraph';
}

/**
 * A group that the host puts in the bar, such as the inspector button. It folds before the groups
 * of the bar, into the More menu, where its entries stand for it.
 */
export interface HostGroup {
  readonly name: string;
  /** The heading of its entries in the More menu. */
  readonly title: string;
  readonly element: HTMLElement;
  /** What the More menu offers for it while it is folded; a group without entries never folds. */
  readonly entries?: () => readonly MenuEntry[];
}

/** The buttons for a selected view (ADR 0200). */
export type ViewButton = 'lock' | 'columns' | 'filter' | 'sort' | 'data';

/** What a button of the selected view does now. */
export interface ViewAction {
  /** The name of the button, where it changes: Lock or Unlock. */
  readonly label?: string;
  readonly title: string;
  /** Set when the button cannot be used; the title then says why. */
  readonly off: boolean;
  readonly run: () => void;
}

export interface ToolbarHost {
  /** The editor, or nothing while there is none. */
  editor(): StanzaEditor | undefined;
  /** Shows what a command answered. A refusal with a fix offers it (ADR 0026). */
  answered(command: EditorCommand, result: CommandResult): void;
  /**
   * + Column on a table of data, which the host adds to its type too (ADR 0160). Says whether it
   * took the column; else the editor adds it as to any table.
   */
  addColumn(): boolean;
  /** The kinds of thing for which the author chose the buttons of text (ADR 0200). */
  textParts?(): readonly BarPart[];
  /** Keeps that choice, for the next document and session. */
  keepTextParts?(parts: readonly BarPart[]): void;
  /** Opens the list of what a link can go to (ADR 0201). */
  editLink(): void;
  /** Asks for an image and inserts it as a figure (ADR 0102). */
  insertImage(): void;
  /** Asks what a new diagram shows and inserts it (item 268). */
  insertDiagram(): void;
  /** Goes to the alt text of the selected figure or diagram, in the Properties tab. */
  altText(): void;
  /** Opens the text that the selected diagram is drawn from (item 268). */
  editDiagram(): void;
  /** Asks for another image for the selected figure. */
  replaceImage(): void;
  /** What a button does for the selected view, or nothing when no view is selected. */
  viewAction(button: ViewButton): ViewAction | undefined;
  /** Writes the DOCX of the document (ADR 0032). */
  exportDocx(): void;
  /** Opens the style editor. */
  editStyles(): void;
  /** Opens the data editor, at the document's own data when it has some (B-363). */
  editData(): void;
  /** Entries that are always in the More menu, until they move to the inspector (items 254, 257). */
  moreEntries?(): readonly MenuSection[];
  /** The record types of the project, each of which can be inserted as a form (ADR 0113). */
  recordTypes?(): readonly RecordType[];
  /** The type of the records at the cursor, when it is among records, and what finds them. */
  records?(): { readonly recordType: RecordType; readonly records: EditorRecords } | undefined;
  /** The lists of the project that a view can show as a table (ADR 0111), with their rows (B-427). */
  projectLists?(): readonly ProjectList[];
}

/** A list of the project, as From a list of the Table menu offers it: its name and how many rows it has. */
export interface ProjectList {
  readonly name: string;
  readonly rows: number;
}

/** The text of the view that shows a list as a table, with the columns of its type (ADR 0111). */
export function listViewText(name: string): string {
  return `data: ${name}`;
}

export interface Toolbar {
  /** Shows the state at the cursor now. */
  readonly refresh: () => void;
  /** Shows it after a short pause, for a call on every transaction. */
  readonly schedule: () => void;
  /** Puts a group of the host in the bar: before the right-hand group, or after it. */
  readonly addGroup: (group: HostGroup, where: 'middle' | 'end') => void;
  /** Folds what does not fit, again; for a change in the width of what the bar holds. */
  readonly fit: () => void;
  /** Whether the editing controls can be used; the view and the inspector always can. */
  readonly setEditable: (editable: boolean) => void;
}

/** The pause that keeps the checks of the buttons from running for each letter typed. */
const REFRESH_DELAY_MS = 80;

const BLOCK_LABELS = {
  paragraph: 'Paragraph',
  'code-block': 'Code block',
  'table-cell': 'Table cell',
} as const;

/** The state at the cursor as a line of text: the block, its style, and the marks that are on. */
export function describeContext(context: EditorContext): string {
  const { figure } = context;
  if (context.break !== undefined) {
    const style = context.break.style;
    return `Break | style: ${context.labels.break.get(style) ?? style}`;
  }
  if (figure !== undefined) {
    const size = figure.size === 'half' ? 'half width' : 'full width';
    const alt = figure.decorative ? 'decorative' : `alt text: ${figure.alt}`;
    return `${figure.mermaid === undefined ? 'Figure' : 'Diagram'} | ${size} | ${alt}`;
  }
  if (context.block === undefined) return 'No text block at the cursor';
  const kind =
    context.block === 'heading'
      ? `Heading ${String(context.level ?? '')}`.trim()
      : BLOCK_LABELS[context.block];
  const where = context.list === undefined ? '' : ` in a ${context.list} list`;
  const labels = context.block === 'table-cell' ? context.labels.table : context.labels.paragraph;
  const shown =
    context.style === undefined ? 'default' : (labels.get(context.style) ?? context.style);
  const style = `${context.block === 'table-cell' ? 'table style' : 'style'}: ${shown}`;
  const on = [
    ...(['strong', 'emphasis', 'code', 'link'] as const).filter(
      (mark) => context.marks[mark].active,
    ),
    ...(context.script === undefined ? [] : [context.script]),
    ...context.characterStyles.map((name) => context.labels.character.get(name) ?? name),
  ];
  return `${kind}${where} | ${style} | ${on.length === 0 ? 'no marks' : on.join(', ')}`;
}

/** A click on the toolbar must not take the selection away from the editor. */
export const keepSelection = (element: HTMLElement): void => {
  element.addEventListener('mousedown', (event) => {
    event.preventDefault();
  });
};

function addOption(select: HTMLSelectElement, value: string, label: string): HTMLOptionElement {
  const option = document.createElement('option');
  option.value = value;
  option.textContent = label;
  select.append(option);
  return option;
}

/**
 * Whether a refusal has a note with something to do: Declare variant for a mark that is undeclared,
 * Edit style for one left off on purpose (ADR 0107). Such a command stays enabled, to reach it.
 */
const hasOffer = (result: { readonly fix?: unknown; readonly leftOff?: unknown }): boolean =>
  result.fix !== undefined || result.leftOff !== undefined;

/** Disables an option that would be refused for good, and marks one that the stylesheet decides. */
function checked(option: HTMLOptionElement, label: string, result: CommandResult): void {
  if (result.ok) return;
  option.title = result.message;
  if (result.fix !== undefined) option.textContent = `${label} (needs ${result.fix.mark})`;
  else if (result.leftOff !== undefined) {
    option.textContent = `${label} (${result.leftOff.mark} left off)`;
  } else option.disabled = true;
}

const tableStyle = (choice: StyleChoice): string =>
  `Table: ${choice.value === '' ? 'default' : choice.label}`;

/** The name of a selected block that holds no text: "Figure", "Diagram", "Table of risks". */
function selectedName(editor: StanzaEditor): string {
  const level = editor.getSelectionPath().at(-1);
  if (level === undefined) return '';
  if (level.figure !== undefined) {
    return level.figure.mermaid === undefined ? 'Figure' : 'Diagram';
  }
  const data = /^data:\s*(\S.*?)\s*$/mu.exec(level.view?.text ?? '')?.[1];
  return data === undefined ? level.label : `Table of ${data}`;
}

/**
 * The block list. What it offers depends on the selection, so its options are checked against the
 * stylesheet when it is used. Between uses it only shows what the block is. The returned function
 * shows that, without checks, for a move of the cursor.
 */
function addBlockList(container: HTMLElement, host: ToolbarHost): () => void {
  const styles = document.createElement('select');
  styles.title = 'Kind and style of the block, or the style of the table';
  styles.setAttribute('aria-label', 'Block style');
  let choices = new Map<string, StyleChoice>();

  const fillStyles = (editor: StanzaEditor, withChecks = true): void => {
    const context = editor.getContext();
    const groups = styleGroups(context);
    const current = styleValue(context);
    styles.replaceChildren();
    styles.disabled = groups.length === 0;
    choices = new Map(groups.flatMap((group) => group.choices.map((c) => [c.value, c] as const)));
    // With no text at the cursor the list names what is selected (ADR 0200).
    if (groups.length === 0 && !context.inNote) {
      addOption(styles, current, selectedName(editor)).disabled = true;
    }
    // In a note the menu says where the cursor is, with no style to choose (B-442).
    if (context.inNote) addOption(styles, 'note', 'Note').disabled = true;
    if (groups.length > 0 && !choices.has(current)) {
      // What the block is has no option of its own, such as a style that is not declared.
      addOption(styles, current, current).disabled = true;
    }
    for (const group of groups) {
      const element = document.createElement('optgroup');
      element.label = group.label;
      styles.append(element);
      for (const choice of group.choices) {
        // A style of the table says that it is one, as the list is that of the block elsewhere.
        const label = context.block === 'table-cell' ? tableStyle(choice) : choice.label;
        const option = addOption(styles, choice.value, label);
        element.append(option);
        if (withChecks) checked(option, label, editor.check(choice.command));
      }
    }
    styles.value = context.inNote ? 'note' : current;
  };

  for (const event of ['focus', 'mousedown'] as const) {
    styles.addEventListener(event, () => {
      const editor = host.editor();
      if (editor !== undefined) fillStyles(editor);
    });
  }
  styles.addEventListener('change', () => {
    const editor = host.editor();
    const choice = choices.get(styles.value);
    if (editor === undefined || choice === undefined) return;
    host.answered(choice.command, editor.run(choice.command));
    // What the list shows is what the block is, also when the command was refused.
    fillStyles(editor, false);
  });
  container.append(styles);
  return () => {
    const editor = host.editor();
    if (editor !== undefined) fillStyles(editor, false);
  };
}

/** The command a button is checked against: a link at the cursor is changed, not made. */
function commandAt(spec: ButtonSpec, context: EditorContext): EditorCommand | undefined {
  if (spec.action === 'edit-link' && context.marks.link.active) return { type: 'remove-link' };
  // Whether the size can change at all, as the one it has stays on.
  if (spec.command?.type === 'set-figure') return { type: 'set-figure' };
  return spec.command;
}

const named = (spec: ButtonSpec): string =>
  spec.key === undefined ? spec.label : `${spec.label} (${spec.key})`;

/** Shows a button as on, and as disabled with the reason when its command has no place here. */
function showButton(button: HTMLButtonElement, spec: ButtonSpec, editor: StanzaEditor): void {
  const context = editor.getContext();
  const command = commandAt(spec, context);
  const result: CommandResult = command === undefined ? { ok: true } : editor.check(command);
  if (spec.pressed !== undefined) {
    button.setAttribute('aria-pressed', String(spec.pressed(context)));
  }
  // A refusal that the stylesheet decides leaves the button enabled, to reach the note.
  const needsVariant = !result.ok && hasOffer(result);
  button.disabled = !result.ok && !needsVariant;
  // A mark left off on purpose is a choice, drawn quietly; an undeclared one is a gap (principle 18).
  const leftOff = !result.ok && result.leftOff !== undefined;
  button.classList.toggle('needs-variant', needsVariant && !leftOff);
  button.classList.toggle('left-off', leftOff);
  const title = named({ ...spec, label: spec.title ?? spec.label });
  button.title = result.ok ? title : `${title}: ${result.message}`;
}

/** What a menu offers for a button, checked at the cursor now. */
function entryOf(spec: ButtonSpec, editor: StanzaEditor | undefined, run: () => void): MenuEntry {
  const context = editor?.getContext();
  const command = context === undefined ? undefined : commandAt(spec, context);
  const result: { ok: boolean; message?: string; fix?: unknown; leftOff?: unknown } =
    command === undefined
      ? { ok: true }
      : editor === undefined
        ? { ok: false, message: 'There is no document yet.' }
        : editor.check(command);
  return {
    label: spec.label,
    run,
    ...(spec.key !== undefined ? { key: spec.key } : {}),
    ...(spec.pressed !== undefined && context !== undefined
      ? { checked: spec.pressed(context) }
      : {}),
    // As for a button: a refusal that the stylesheet decides stays enabled, to reach the note.
    ...(!result.ok && !hasOffer(result) ? { disabled: result.message ?? '' } : {}),
    ...(!result.ok && hasOffer(result) ? { title: `${spec.label}: ${result.message ?? ''}` } : {}),
  };
}

interface BuiltGroup {
  readonly name: string;
  readonly title: string;
  readonly element: HTMLElement;
  /** The labels of its buttons in the order they fold, when they fold one by one. */
  readonly folds?: readonly string[];
  /** The buttons, for the groups of the bar. */
  readonly buttons: readonly (readonly [HTMLButtonElement, ButtonSpec])[];
  /** What the More menu offers while the group is folded. */
  readonly entries: () => readonly MenuEntry[];
}

function newGroup(name: string): HTMLElement {
  const element = document.createElement('div');
  element.className = 'group';
  element.dataset['group'] = name;
  element.setAttribute('role', 'group');
  return element;
}

const isInert = (element: HTMLElement): boolean =>
  element.closest<HTMLElement>('.group')?.inert === true;

/** Fills the toolbar. */
export function buildToolbar(container: HTMLElement, host: ToolbarHost): Toolbar {
  let editable = true;

  const runSpec = (spec: ButtonSpec): void => {
    if (spec.ofView !== undefined) {
      const now = host.viewAction(spec.ofView);
      if (now !== undefined && !now.off) now.run();
      return;
    }
    if (spec.action === 'add-column' && host.addColumn()) return;
    switch (spec.action) {
      case 'edit-link':
        host.editLink();
        return;
      case 'insert-image':
        host.insertImage();
        return;
      case 'insert-diagram':
        host.insertDiagram();
        return;
      case 'alt-text':
        host.altText();
        return;
      case 'edit-diagram':
        host.editDiagram();
        return;
      case 'replace-image':
        host.replaceImage();
        return;
      case 'export':
        host.exportDocx();
        return;
      case 'edit-styles':
        host.editStyles();
        return;
      case 'edit-data':
        host.editData();
        return;
      case 'add-column':
      case undefined: {
        const editor = host.editor();
        if (editor !== undefined && spec.command !== undefined) {
          host.answered(spec.command, editor.run(spec.command));
        }
      }
    }
  };
  /** Whether a button changes the document, and so waits while the document cannot be edited. */
  const edits = (spec: ButtonSpec): boolean =>
    spec.action !== 'export' && spec.action !== 'edit-styles' && spec.action !== 'edit-data';
  const entry = (spec: ButtonSpec): MenuEntry => {
    const checkedEntry = entryOf(spec, host.editor(), () => {
      runSpec(spec);
    });
    const view = spec.ofView === undefined ? undefined : host.viewAction(spec.ofView);
    const made: MenuEntry =
      view === undefined
        ? checkedEntry
        : {
            ...checkedEntry,
            label: view.label ?? spec.label,
            ...(view.off ? { disabled: view.title } : { title: view.title }),
          };
    return !editable && edits(spec)
      ? { ...made, disabled: 'The document is not editable yet.' }
      : made;
  };

  const makeButton = (spec: ButtonSpec): HTMLButtonElement => {
    const button = document.createElement('button');
    button.type = 'button';
    if (spec.icon === undefined) button.textContent = spec.text;
    else button.append(listIcon(spec.icon));
    button.setAttribute('aria-label', spec.label);
    button.title = named(spec);
    if (spec.look !== undefined) button.classList.add(`look-${spec.look}`);
    keepSelection(button);
    button.addEventListener('click', () => {
      runSpec(spec);
    });
    return button;
  };

  const build = (spec: GroupSpec): BuiltGroup => {
    const element = newGroup(spec.name);
    element.setAttribute('aria-label', spec.title);
    const buttons = spec.buttons.map((item) => {
      const button = makeButton(item);
      element.append(button);
      return [button, item] as const;
    });
    return {
      name: spec.name,
      title: spec.title,
      element,
      ...(spec.folds !== undefined ? { folds: spec.folds } : {}),
      buttons,
      entries: () => spec.buttons.map(entry),
    };
  };

  // The block list.
  const blockGroup = newGroup('block');
  const refreshBlockList = addBlockList(blockGroup, host);

  const markButtons = build(MARKS_GROUP);
  // The character styles of the stylesheet (ADR 0167), after Link, as the Properties tab lists them.
  const characterSpecs = (): ButtonSpec[] => {
    const context = host.editor()?.getContext();
    if (context === undefined) return [];
    return context.available.character.map((name) => {
      const label = context.labels.character.get(name) ?? name;
      return {
        text: label,
        label,
        command: { type: 'toggle-character-style', style: name },
        pressed: (now: EditorContext) => now.characterStyles.includes(name),
      };
    });
  };
  // A short form, as B and I are for the marks beside it; the full name for a screen reader.
  const characterMenu = createMenuButton('Aa ▾', 'More marks', () => {
    const styles = characterSpecs().map(entry);
    return [
      { entries: SCRIPTS.map(entry) },
      ...(styles.length > 0 ? [{ label: 'Character styles', entries: styles }] : []),
    ];
  });
  characterMenu.button.title = 'Subscript, superscript and the character styles of the stylesheet';
  markButtons.element.append(characterMenu.button);
  // Folded into More, the marks bring their character styles with them.
  const marks: BuiltGroup = {
    ...markButtons,
    entries: () => [
      ...markButtons.entries(),
      ...SCRIPTS.map(entry),
      ...characterSpecs().map(entry),
    ],
  };
  const lists = build(LISTS_GROUP);
  // A form of each record type of the project (ADR 0113).
  const formSpecs = (): ButtonSpec[] =>
    (host.recordTypes?.() ?? []).map((type) => ({
      text: type.label,
      label: `Form of ${type.label}`,
      command: { type: 'insert-form', recordType: type },
    }));
  const formEntries = (): MenuEntry[] => formSpecs().map(entry);
  // A view of a list of the project, as a table (B-427): where an author meets data from the
  // other side, such as the risks of the risk sections shown in a summary.
  const listSpecs = (): ButtonSpec[] =>
    (host.projectLists?.() ?? []).map((list) => {
      const label = `${list.name} (${String(list.rows)} ${list.rows === 1 ? 'row' : 'rows'})`;
      return {
        text: label,
        label,
        command: { type: 'insert-stanza-block', kind: 'view', text: listViewText(list.name) },
      };
    });
  const listEntries = (): MenuEntry[] => listSpecs().map(entry);
  // One Table menu (B-448): an empty table, or a view of a list; without lists, why there are none.
  const tableMenu = createMenuButton('Table ▾', 'Table', () => {
    const lists = listEntries();
    return lists.length > 0
      ? [{ entries: [entry(EMPTY_TABLE)] }, { label: 'From a list', entries: lists }]
      : [
          {
            entries: [
              entry(EMPTY_TABLE),
              {
                label: 'From a list…',
                run: () => undefined,
                disabled: 'The project has no list that a table can show',
              },
            ],
          },
        ];
  });
  const figureMenu = createMenuButton('Figure ▾', 'Figure', () => [
    { entries: FIGURES.map(entry) },
  ]);
  /** What is no table or figure; Form only in a project with record types, as it is a record of one. */
  const otherSections = (): MenuSection[] => [
    { entries: OTHERS.map(entry) },
    { label: 'Contents', entries: CONTENTS.map(entry) },
    { label: 'Form', entries: formEntries() },
  ];
  const otherMenu = createMenuButton('Other ▾', 'Other', otherSections);
  // The name of the group is on it, as what its menus have in common (ADR 0203).
  const insertElement = newGroup('insert');
  insertElement.setAttribute('aria-label', 'Insert');
  const insertName = document.createElement('span');
  insertName.className = 'group-name';
  insertName.setAttribute('aria-hidden', 'true');
  insertName.textContent = 'Insert:';
  insertElement.append(insertName, tableMenu.button, figureMenu.button, otherMenu.button);
  // A record in a section, among the records of the type of the document (ADR 0118) or of the
  // section at the cursor (ADR 0176).
  const recordSpecs = (): ButtonSpec[] => {
    const at = host.records?.();
    return at === undefined
      ? []
      : [
          {
            text: `New ${at.recordType.label}`,
            label: `Insert a new ${at.recordType.label} after the section at the cursor`,
            command: { type: 'insert-record', records: at.records },
          },
        ];
  };
  const record = makeButton({ text: 'New', label: 'Insert a new section with properties' });
  // The button's own spec has no command: the records are those of the document now.
  record.addEventListener('click', () => {
    const [spec] = recordSpecs();
    if (spec !== undefined) runSpec(spec);
  });
  record.hidden = true;
  insertElement.append(record);
  // The Insert menu stands for the insert group while it is folded.
  const insertSections = (): MenuSection[] => [
    { entries: recordSpecs().map(entry) },
    { label: 'Table', entries: [entry(EMPTY_TABLE)] },
    { label: 'Table from a list', entries: listEntries() },
    { label: 'Figure', entries: FIGURES.map(entry) },
    ...otherSections().map((section) => ({ label: 'Other', ...section })),
  ];
  const insert: BuiltGroup = {
    name: 'insert',
    title: 'Insert',
    element: insertElement,
    buttons: [],
    entries: () => insertSections().flatMap((section) => section.entries),
  };
  const insertMenuGroup = newGroup('insert-menu');
  const insertMenu = createMenuButton('Insert ▾', 'Insert', insertSections);
  insertMenuGroup.append(insertMenu.button);
  insertMenuGroup.hidden = true;
  const table = build(TABLE_GROUP);
  /** The groups for what the cursor is in, each named as its part (ADR 0200). */
  const partGroups: readonly BuiltGroup[] = [
    table,
    build(FIGURE_GROUP),
    build(DIAGRAM_GROUP),
    build(VIEW_GROUP),
  ];

  // The switch between the buttons of text and those of what the cursor is in (ADR 0200).
  let textParts: readonly BarPart[] | undefined;
  const partsOfText = (): readonly BarPart[] => textParts ?? host.textParts?.() ?? [];
  const partNow = (): BarPart | undefined => {
    const context = host.editor()?.getContext();
    return context === undefined ? undefined : partAt(context);
  };
  /** The part whose buttons the middle shows, or undefined for the buttons of text. */
  const shownPart = (): BarPart | undefined => {
    const part = partNow();
    return part === undefined || partsOfText().includes(part) ? undefined : part;
  };
  const switchGroup = newGroup('switch');
  switchGroup.setAttribute('aria-label', 'Buttons for');
  switchGroup.hidden = true;
  const switchButton = (text: boolean): HTMLButtonElement => {
    const button = document.createElement('button');
    button.type = 'button';
    keepSelection(button);
    button.addEventListener('click', () => {
      const part = partNow();
      if (part === undefined) return;
      const chosen = new Set(partsOfText());
      if (text) chosen.add(part);
      else chosen.delete(part);
      textParts = [...chosen];
      host.keepTextParts?.(textParts);
      refresh();
    });
    switchGroup.append(button);
    return button;
  };
  const toText = switchButton(true);
  toText.textContent = 'Text';
  toText.title = 'Show the buttons for text';
  const toPart = switchButton(false);
  const showSwitch = (): void => {
    const part = partNow();
    switchGroup.hidden = part === undefined;
    if (part === undefined) return;
    toPart.textContent = PARTS[part];
    toPart.title = `Show the buttons for the ${PARTS[part].toLowerCase()}`;
    const inner = shownPart() !== undefined;
    toText.setAttribute('aria-pressed', String(!inner));
    toPart.setAttribute('aria-pressed', String(inner));
  };
  const middle = document.createElement('div');
  middle.className = 'host-groups';
  middle.style.display = 'contents';
  const spacer = document.createElement('div');
  spacer.className = 'spacer';
  const app = build(APP_GROUP);
  const end = document.createElement('div');
  end.className = 'host-groups';
  end.style.display = 'contents';

  /** The groups that fold, in the order they fold. Host groups go first, in the order they came. */
  const hostGroups: BuiltGroup[] = [];
  const barGroups: readonly BuiltGroup[] = [marks, lists, insert, ...partGroups, app];
  const byName = new Map<string, BuiltGroup>(barGroups.map((group) => [group.name, group]));
  const foldOrder = (): BuiltGroup[] => [
    ...hostGroups,
    ...FOLD_ORDER.flatMap((name) => {
      const group = byName.get(name);
      return group === undefined ? [] : [group];
    }),
  ];
  const folded = new Set<string>();
  /** How many buttons are folded of the group whose buttons fold one by one. */
  let foldedButtons = 0;
  const isFolded = (group: BuiltGroup, label: string): boolean =>
    folded.has(group.name) || group.folds?.slice(0, foldedButtons).includes(label) === true;

  /** Whether a group applies at the cursor, apart from folding. */
  const applies = (group: BuiltGroup): boolean => {
    if (partGroups.includes(group)) return shownPart() === group.name;
    return (group !== lists && group !== insert) || shownPart() === undefined;
  };
  /** What a group has in the More menu: all of it, or its buttons that folded. */
  const foldedEntries = (group: BuiltGroup): readonly MenuEntry[] =>
    folded.has(group.name)
      ? group.entries()
      : group.buttons
          .filter(([, spec]) => isFolded(group, spec.label))
          .map(([, spec]) => entry(spec));

  /** A form, whose table has no part in the bar (ADR 0200), can still be deleted from More. */
  const tableEntries = (): MenuSection[] => {
    const context = host.editor()?.getContext();
    return context?.inTable === true && !context.inOneTable
      ? [{ label: TABLE_GROUP.title, entries: [entry(DELETE_TABLE)] }]
      : [];
  };

  const more = createMenuButton('⋯', 'More actions', () => [
    ...[...barGroups, ...hostGroups]
      .filter((group) => group !== insert && group !== app && applies(group))
      .map((group) => ({ label: group.title, entries: foldedEntries(group) })),
    ...tableEntries(),
    { label: app.title, entries: [...foldedEntries(app), ...EDITORS.map(entry)] },
    ...(host.moreEntries?.() ?? []),
  ]);
  const moreGroup = newGroup('more');
  moreGroup.append(more.button);

  container.append(
    blockGroup,
    marks.element,
    switchGroup,
    lists.element,
    insertElement,
    insertMenuGroup,
    ...partGroups.map((group) => group.element),
    middle,
    spacer,
    app.element,
    end,
    moreGroup,
  );

  /** Shows each group as it applies and as it is folded. */
  const show = (): void => {
    for (const group of [...barGroups, ...hostGroups]) {
      group.element.hidden = folded.has(group.name) || !applies(group);
      if (group.folds === undefined) continue;
      for (const [button, spec] of group.buttons) button.hidden = isFolded(group, spec.label);
    }
    insertMenuGroup.hidden = !folded.has('insert') || !applies(insert);
    showSwitch();
  };

  /** The controls of the bar that can have the focus now, in their order. */
  const controls = (): HTMLElement[] =>
    [...container.querySelectorAll<HTMLButtonElement | HTMLSelectElement>('button, select')].filter(
      (control) => !control.disabled && control.closest('[hidden]') === null && !isInert(control),
    );
  /** The control that Tab goes to: the one that had the focus last, or the first. */
  let tabStop: HTMLElement | undefined;
  const oneTabStop = (): void => {
    const all = controls();
    const stop = all.find((control) => control === tabStop) ?? all[0];
    for (const control of container.querySelectorAll<HTMLElement>('button, select')) {
      control.tabIndex = control === stop ? 0 : -1;
    }
  };
  container.addEventListener('focusin', (event) => {
    if (event.target instanceof HTMLElement) tabStop = event.target;
    oneTabStop();
  });
  // The arrow keys go along the bar, as in the bars of VS Code; Up and Down stay with the list.
  container.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
    const all = controls();
    const at = all.findIndex((control) => control === event.target);
    if (at < 0) return;
    const to = {
      ArrowRight: (at + 1) % all.length,
      ArrowLeft: (at - 1 + all.length) % all.length,
      Home: 0,
      End: all.length - 1,
    }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    all[to]?.focus();
  });

  /**
   * Folds groups, in their order, until the bar fits. It unfolds all first, so that a wider bar
   * gets them back. A bar that is not laid out, being hidden, keeps all.
   */
  const fit = (): void => {
    folded.clear();
    foldedButtons = 0;
    container.classList.remove('tight');
    show();
    if (container.clientWidth === 0) return;
    const tooWide = (): boolean => container.scrollWidth > container.clientWidth;
    for (const group of foldOrder()) {
      if (!tooWide()) break;
      if (!applies(group)) continue;
      if (group.folds !== undefined) {
        while (tooWide() && foldedButtons < group.buttons.length - 1) {
          foldedButtons += 1;
          show();
        }
        if (!tooWide()) break;
      }
      folded.add(group.name);
      show();
    }
    container.classList.toggle('tight', tooWide());
    for (const menu of [more, insertMenu, tableMenu, figureMenu, otherMenu, characterMenu]) {
      menu.close();
    }
    oneTabStop();
  };

  /** Which groups apply at the cursor, to fit again only when that changes. */
  let applying = '';
  let waiting: ReturnType<typeof setTimeout> | undefined;
  const refresh = (): void => {
    clearTimeout(waiting);
    waiting = undefined;
    const editor = host.editor();
    if (editor === undefined) return;
    const [recordSpec] = recordSpecs();
    record.hidden = recordSpec === undefined;
    if (recordSpec !== undefined) {
      record.setAttribute('aria-label', recordSpec.label);
      record.title = recordSpec.label;
      // The button names the type of the records: "New Risk" (principle 19 of ux-principles).
      record.textContent = recordSpec.text;
    }
    const now =
      barGroups.map((group) => (applies(group) ? '1' : '0')).join('') +
      (partNow() ?? '') +
      String(recordSpec !== undefined);
    if (now !== applying) {
      applying = now;
      fit();
    }
    for (const group of barGroups) {
      if (group.element.hidden) continue;
      for (const [button, spec] of group.buttons) {
        const view = spec.ofView === undefined ? undefined : host.viewAction(spec.ofView);
        if (view === undefined) {
          showButton(button, spec, editor);
          continue;
        }
        button.textContent = view.label ?? spec.text;
        button.setAttribute('aria-label', view.label ?? spec.label);
        button.title = view.title;
        button.disabled = view.off;
      }
    }
    refreshBlockList();
    oneTabStop();
  };
  const schedule = (): void => {
    if (waiting === undefined) waiting = setTimeout(refresh, REFRESH_DELAY_MS);
  };

  if (typeof ResizeObserver !== 'undefined') {
    let width = -1;
    new ResizeObserver(() => {
      if (container.clientWidth === width) return;
      width = container.clientWidth;
      fit();
    }).observe(container);
  }

  return {
    refresh,
    schedule,
    fit,
    addGroup(group, where) {
      const element = newGroup(group.name);
      element.setAttribute('aria-label', group.title);
      element.append(group.element);
      (where === 'middle' ? middle : end).append(element);
      if (group.entries !== undefined) {
        hostGroups.push({
          name: group.name,
          title: group.title,
          element,
          buttons: [],
          entries: group.entries,
        });
      }
      fit();
    },
    setEditable(value) {
      editable = value;
      for (const element of [
        blockGroup,
        marks.element,
        lists.element,
        insertElement,
        insertMenuGroup,
        ...partGroups.map((group) => group.element),
      ]) {
        element.inert = !value;
      }
      oneTabStop();
    },
  };
}

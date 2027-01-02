import {
  BODY_STYLE,
  MAX_TOC_DEPTH,
  VARIANT_MARKS,
  levelsWithoutTocStyle,
  markState,
  parseReferenceLink,
  resolveBreakStyle,
  rowTarget,
  suggestReferences,
  type Document,
  type Diagnostic,
  type NoteKind,
  type RecordType,
  type StyleName,
  type Stylesheet,
  type VariantMark,
  type Table,
  propertyLabel,
  type PropertyName,
  noteStyleName,
} from '@stanza/core';
import {
  mostFor,
  termOfLink,
  withWidth,
  type CommandResult,
  type EditorCommand,
  type EditorContext,
  type EditorTerm,
  type PathLevel,
  type StanzaEditor,
  type ReferenceAt,
  type ReferenceShows,
} from '@stanza/editor';
import { describeAppearance } from './appearance.js';
import { el, option, redrawKeepingFocus } from '../shared/dom.js';
import { styleGroups, styleValue } from './toolbar.js';
import type { DataSetView, EditedStyleKind } from '../../shared/protocol.js';
import {
  nameOf,
  readViewBlock,
  recordTypeOfHeaders,
  referableRows,
  setNameOf,
  type TableDataPlan,
  type SectionDataOffer,
  type SectionDataPlan,
} from '@stanza/format';
import { viewForm, type ViewFormHost } from './view-form.js';
import {
  createDataSetSection,
  documentDataSection,
  recordSection,
  sectionRecordSection,
  setLabel,
  tableSetUpSection,
  type DataSectionsHost,
  type NewDataSet,
  type NewField,
} from './data-sections.js';
import type { PropertyChoice } from './properties.js';
import {
  newPropertyForm,
  sectionSetUp,
  type PropertyDraft,
  type SectionSetup,
} from './section-setup.js';
import { recordForm, type RecordForms } from './record-form.js';
import { catalogued } from './views.js';

/**
 * The Properties tab of the inspector (ADR 0105, which called it the Object tab): the node chosen in
 * the path bar, by default the block at the cursor, in three bands (ADR 0167). First the way up, on
 * one line; then the First band: the problems of the node, if it has any, and what it is and holds,
 * which depends on what is selected (`firstKeys`), each section folding from its heading; then
 * More (n), with the rest: the full list of marks, the bookmark and what refers to it, the look read
 * only, and others. A refused mark opens More. Edit style is next to the style. The document itself,
 * the first level of the path bar, shows its properties (item 257). With the cursor in a link, a Link
 * section shows where it goes, to change, remove or follow it (item 325).
 */

export interface ObjectTabHost {
  editor(): StanzaEditor | undefined;
  /** The project's sets of data, for the form of a view (ADR 0111). */
  dataSets(): readonly DataSetView[];
  /** Whether the view of a block is unlocked, and what changes that (ADR 0191). */
  viewLock?(id: string): ViewFormHost['lock'];
  /** The record types of the project, for a form (ADR 0113). */
  recordTypes(): readonly RecordType[];
  /** The terms of the project, so that a use of one shows its definition (ADR 0158). */
  terms?(): readonly EditorTerm[] | undefined;
  stylesheet(): Stylesheet | undefined;
  /** Shows what a command answered. A refusal with a fix offers it (ADR 0026). */
  answered(command: EditorCommand, result: CommandResult): void;
  /** Declares a mark in a style, as the fix of a refusal does (ADR 0026). */
  declareVariant(style: StyleName, mark: VariantMark): void;
  /**
   * Adds the styles of a table of contents of `depth` levels to the stylesheet, and runs the
   * command that needs them when they are there.
   */
  addContentsStyles(depth: number, command?: EditorCommand): void;
  /** Opens the style editor at a style (ADR 0055), at the cell of a mark when one is given (ADR 0107). */
  editStyle(kind: EditedStyleKind, name: StyleName, mark?: VariantMark): void;
  /** Opens the data editor at a set or a record type (ADR 0114). */
  openData(target: { readonly set: string } | { readonly recordType: string }): void;
  /** Adds a field to a record type from a line of a record, and saves the project (ADR 0127). */
  addField(field: NewField): void;
  /** Adds a column after the last one to a table of data, and its property to the type (ADR 0160). */
  addColumn(table: string): void;
  /** Turns Show keys on or off, for this person (ADR 0145, B-447). */
  showKeys?(shown: boolean): void;
  /** Makes the headings at a level records of a new data set (ADR 0127). */
  createDataSet(setup: NewDataSet): void;
  /** The document with its record headings in the style they are drawn in, for their numbers. */
  styled?(document: Document): Document;
  /** What a reference to this target can show besides its text and number (ADR 0178). */
  referenceChoices?(target: string): readonly PropertyChoice[];
  /** What the heading with this ID can be given (ADR 0177); undefined where nothing can be. */
  sectionData?(id: string): SectionDataOffer | undefined;
  /**
   * Gives the sections under a heading properties (ADR 0177); `added` is the one to go on writing
   * in, and the heading of its section.
   */
  makeSectionData?(
    plan: SectionDataPlan,
    setup: SectionSetup,
    added?: { readonly heading: string; readonly field: string },
  ): void;
  /** Makes the sections under a heading records of a type that the project has. */
  useSectionType?(plan: SectionDataPlan, recordType: string): void;
  /** Turns a table of data into sections, and sections into a table (ADR 0179). */
  readonly recordForms?: RecordForms;
  /** The plan of a table without a type as data, or why not (ADR 0145). */
  tablePlan(
    id: string,
  ):
    | { readonly table: Table; readonly plan: TableDataPlan | { readonly refused: string } }
    | undefined;
  /** Makes a table data with a plan set up in the tab (ADR 0145). */
  makeTableData(id: string, plan: TableDataPlan): void;
  /** Makes a table data of a record type that exists, with its set (ADR 0145). */
  useTableType(id: string, recordType: string, set?: string): void;
  /** Asks the host for another image for the selected figure. */
  replaceImage(): void;
  /** Opens the source of the selected diagram under its drawing (item 268). */
  editDiagram(): void;
  /** Follows a reference or a link of a project scheme, as Ctrl+click does (ADR 0063). */
  followLink(href: string): void;
  /** Puts a reference on the clipboard, as text and as a link. */
  copy(text: string, html: string): void;
  /** Whether the tab can be seen; it is not drawn while it cannot. */
  visible(): boolean;
  /** The properties of the document, shown when the document is chosen (ADR 0080, item 257). */
  documentPanel(): HTMLElement;
  /** The sections of the First band that this person folded, by kind (ADR 0167). */
  folded?(): readonly string[];
  /** Keeps which sections are folded, for this person, never in the project. */
  fold?(folded: readonly string[]): void;
}

export interface ObjectTab {
  refresh(): void;
  schedule(): void;
  /** Opens More, as a refused mark does (ADR 0167), and draws the tab. */
  openMore(): void;
  /**
   * Puts the focus on the first control that matches, opening More or a folded section when it is
   * there (ADR 0134); false when there is none.
   */
  focus(selector: string): boolean;
  /**
   * Puts the focus on the first control of the First band, as Stanza: Show Properties does (ADR
   * 0167): in the first open section, else the first section heading, else More. False when the tab
   * has no control.
   */
  focusFirst(): boolean;
}

const DRAW_DELAY_MS = 80;

const FOR_SECTIONS = 'Properties for sections';
const NEW_PROPERTY_CLASS = 'inspector-add-property';
const RECORD_FORM_CLASS = 'inspector-turn-into';

/** The first control of Set up properties…, for sections and for a whole document. */
export const SET_UP_CONTROL = '[aria-label="Each section is a"], [aria-label="Name of the type"]';

const MARK_NAMES: Readonly<Record<VariantMark, string>> = {
  strong: 'Strong',
  emphasis: 'Emphasis',
  code: 'Code',
  link: 'Link',
};
/** The name of a mark at the selection: bold at the start is the lead-in, where there is one. */
const markName = (context: EditorContext, mark: VariantMark): string =>
  mark === 'strong' && context.leadIn === 'here' ? 'Lead-in' : MARK_NAMES[mark];

const MARK_KEYS: Readonly<Partial<Record<VariantMark, string>>> = {
  strong: 'Ctrl+B',
  emphasis: 'Ctrl+I',
  code: 'Ctrl+E',
};

const escapeHtml = (text: string): string =>
  text.replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c,
  );

/** What a reference to a node is, as Markdown and as HTML for the clipboard (ADR 0068, 0102). */
export function referenceTo(level: PathLevel): { text: string; html: string } | undefined {
  const { id } = level;
  if (id === undefined) return undefined;
  if (level.kind === 'figure' || level.kind === 'table') {
    const kind = level.kind;
    return {
      text: `![${kind}](keimeno:number:${id})`,
      html: `<span data-stanza-number="${escapeHtml(id)}" data-stanza-label="${kind}">${kind}</span>`,
    };
  }
  const words = level.text !== undefined && level.text !== '' ? level.text : id;
  return {
    text: `[${words.replace(/([[\]\\])/g, '\\$1')}](#${id})`,
    html: `<a href="#${escapeHtml(id)}">${escapeHtml(words)}</a>`,
  };
}

/** The kinds of note in the words of the editor, as the list of `> ` offers them (ADR 0157). */
const NOTE_KIND_WORDS: readonly (readonly [NoteKind, string])[] = [
  ['note', 'Note'],
  ['tip', 'Tip'],
  ['important', 'Important'],
  ['warning', 'Warning'],
  ['caution', 'Caution'],
];

function section(title: string, ...parts: HTMLElement[]): HTMLElement {
  const node = el('section', 'inspector-section');
  node.append(el('h2', undefined, title), ...parts);
  return node;
}

/** A section with the kind it is kept by when folded, and whether it goes under More (ADR 0167). */
interface Placed {
  readonly key: string;
  readonly node: HTMLElement;
}

/**
 * The bands of the tab (ADR 0167): which sections come first, in their order, for what is selected.
 * The others go under More, in the order they are listed. A key that is not drawn for the selection
 * is left out.
 */
export function firstKeys(
  kind: PathLevel['kind'],
  typed: boolean,
  drawn: boolean,
): readonly string[] {
  if (drawn) return ['problems', 'contents', 'source'];
  switch (kind) {
    // "+ Caption" on a table, a figure or a view adds a caption (ADR 0166, ADR 0170), so the
    // Caption section of each is under More.
    case 'figure':
      return ['problems', 'figure', 'reference'];
    case 'view':
      return ['problems', 'view', 'reference'];
    case 'table':
      return typed
        ? ['problems', 'row', 'style', 'widths', 'reference']
        : ['problems', 'style', 'columns', 'widths', 'reference'];
    default:
      return typed
        ? ['problems', 'note', 'row', 'shows', 'style', 'properties', 'link', 'marks', 'reference']
        : [
            'problems',
            'note',
            'shows',
            'style',
            'properties',
            'columns',
            'link',
            'marks',
            'reference',
          ];
  }
}

/** The order of the sections under More (ADR 0167). */
const MORE_ORDER: readonly string[] = [
  'marks-in',
  'for-sections',
  'widths',
  'record-form',
  'form',
  'caption',
  'style',
  'source',
  'bookmark',
  'appearance',
];

function button(text: string, run: () => void, title?: string): HTMLButtonElement {
  const made = el('button', undefined, text);
  made.type = 'button';
  if (title !== undefined) made.title = title;
  made.addEventListener('click', run);
  return made;
}

function row(term: string, value: string | HTMLElement): HTMLElement {
  const node = el('div', 'inspector-row');
  node.append(
    el('span', 'term', term),
    typeof value === 'string' ? el('span', 'value', value) : value,
  );
  return node;
}

/**
 * Where a link goes, in words (item 325): for a reference in the document, the heading, figure or
 * table it points at, with its number, as the reference picker lists it.
 */
export function describeLink(
  href: string,
  document: Document | undefined,
  stylesheet: Stylesheet | undefined,
  recordTypes: readonly RecordType[] = [],
): string {
  const reference = parseReferenceLink(href);
  if (reference !== undefined) {
    const { target } = reference;
    if (reference.file !== '') {
      let file = reference.file;
      try {
        file = decodeURIComponent(file);
      } catch {
        // Shown as it is written.
      }
      return target === undefined ? `The document ${file}` : `A block in the document ${file}`;
    }
    if (target === undefined || target === '') return 'This document';
    const slash = target.indexOf('/');
    if (slash >= 0) {
      // Stanza's own key of a row is not shown: its title or its place names it (B-484).
      const row =
        document === undefined
          ? undefined
          : referableRows(document, recordTypes).find(
              (each) => rowTarget(each.table, each.key) === target,
            );
      if (row?.ownKey === true) return `${row.title}, in a table in this document`;
      return `The row ${target.slice(slash + 1)} of a table in this document`;
    }
    const found =
      document === undefined
        ? undefined
        : suggestReferences(document, '', stylesheet ?? {}).find((each) => each.id === target);
    if (found === undefined) return `Nothing in this document has the ID ${target}.`;
    if (found.kind !== 'heading') return found.text;
    return `The heading ${found.number === undefined ? '' : `${found.number} `}${found.text}`;
  }
  if (/^https?:/i.test(href)) return 'A web page';
  if (/^mailto:/i.test(href)) return 'A mail address';
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(href)?.[1];
  return scheme === undefined ? 'An address' : `An item of the link scheme ${scheme}`;
}

/** Whether a link can be followed in the editor, as Ctrl+click follows it: not a web page or mail. */
const followable = (href: string): boolean =>
  parseReferenceLink(href) !== undefined || !/^(https?|mailto):/i.test(href);

export function createObjectTab(root: HTMLElement, host: ObjectTabHost): ObjectTab {
  let drawn: string | undefined;
  /** The stylesheet the tab was drawn with; another one draws it again. */
  let sheet: Stylesheet | undefined;
  /** The sets of data the tab was drawn with; others draw it again. */
  let sets: readonly DataSetView[] | undefined;
  let types: readonly RecordType[] | undefined;
  let waiting: ReturnType<typeof setTimeout> | undefined;
  /** Whether More is open; once opened it stays open for the session (ADR 0167). */
  /** The table or heading whose form of Turn into… is open. */
  let turning: string | undefined;
  let moreOpen = false;
  /** The levels asked for a table of contents that the stylesheet has no styles for yet (B-525). */
  let wantedDepth: { readonly pos: number; readonly depth: number } | undefined;
  /** The form of + New property that is open, and what is typed in it. */
  let adding: { readonly heading: string; readonly draft: PropertyDraft } | undefined;

  /** The chosen level is the block at the cursor, so that commands on the selection act on it. */
  const atCursor = (path: readonly PathLevel[], level: PathLevel): boolean =>
    path.filter((each) => each.kind !== 'mark').at(-1) === level;

  function styleSection(
    editor: StanzaEditor,
    context: EditorContext,
    path: readonly PathLevel[],
    level: PathLevel,
  ): HTMLElement | undefined {
    if (level.style === undefined) return undefined;
    // A block of a note takes the note's style and has none to choose (ADR 0157, B-442).
    if (level.kind === 'block' && level.family !== 'character' && context.inNote) return undefined;
    const label =
      level.family === 'character'
        ? 'Character style'
        : level.family === 'table'
          ? 'Table style'
          : level.family === 'break'
            ? 'Break style'
            : 'Style';
    const choosable =
      (level.kind === 'block' && level.family === 'break' && context.break !== undefined) ||
      (level.kind === 'block' && atCursor(path, level) && context.block !== 'table-cell') ||
      (level.kind === 'table' && context.inTable);
    const edit = editStyleButton(level);
    const withEdit = (part: HTMLElement): HTMLElement => {
      if (edit === undefined) return part;
      const line = el('div', 'inspector-style-line');
      line.append(part, edit);
      return line;
    };
    if (!choosable) return section('Style', withEdit(row(label, level.style)));
    const select = el('select');
    select.setAttribute('aria-label', label);
    const groups = styleGroups(context);
    const choices = new Map(groups.flatMap((g) => g.choices.map((c) => [c.value, c] as const)));
    for (const group of groups) {
      const element = el('optgroup');
      element.label = group.label;
      for (const choice of group.choices) element.append(option(choice.value, choice.label));
      select.append(element);
    }
    select.value = styleValue(context);
    select.addEventListener('change', () => {
      const choice = choices.get(select.value);
      if (choice === undefined) return;
      host.answered(choice.command, editor.run(choice.command));
    });
    const field = el('label', 'inspector-field');
    field.append(el('span', 'term', label), select);
    return section('Style', withEdit(field));
  }

  /** Edit style for the style of a level, next to the style (ADR 0167); none for a character style. */
  function editStyleButton(level: PathLevel): HTMLButtonElement | undefined {
    const { style, family } = level;
    if (host.stylesheet() === undefined || style === undefined || family === undefined) {
      return undefined;
    }
    if (family === 'character') return undefined;
    const kind =
      family === 'table' ? 'table-style' : family === 'break' ? 'break-style' : 'paragraph-style';
    return button(
      'Edit style',
      () => {
        host.editStyle(kind, style);
      },
      'Open the style editor at this style',
    );
  }

  /** The style that leaves a mark off on purpose, for a style that does not offer it. */
  function leftOffIn(style: StyleName, mark: VariantMark): StyleName | undefined {
    const sheet = host.stylesheet();
    if (sheet === undefined) return undefined;
    const state = markState(sheet, style, mark);
    return state.state === 'left-off' ? state.from : undefined;
  }

  function marksSection(
    editor: StanzaEditor,
    context: EditorContext,
    path: readonly PathLevel[],
    level: PathLevel,
  ): HTMLElement | undefined {
    const style = context.textStyle;
    if (level.kind !== 'block' || !atCursor(path, level) || style === undefined) return undefined;
    const list = el('ul', 'inspector-marks');
    for (const mark of VARIANT_MARKS) {
      const state = context.marks[mark];
      const item = el('li');
      const key = MARK_KEYS[mark];
      const startOnly =
        mark === 'strong' && context.leadIn === 'after'
          ? 'Strong: only at the start, as the lead-in'
          : undefined;
      if (state.allowed) {
        item.append(
          el('span', 'term', markName(context, mark)),
          el(
            'span',
            state.active ? 'value on' : 'value',
            state.active ? `on${key === undefined ? '' : ` · ${key}`}` : 'offered',
          ),
        );
      } else if (leftOffIn(style, mark) !== undefined) {
        // A decision of the stylesheet, changed in the style editor (ADR 0107).
        item.className = 'left-off';
        item.append(
          el('span', 'term', startOnly ?? `${MARK_NAMES[mark]}: left off on purpose`),
          button(
            'Edit style…',
            () => {
              host.editStyle('paragraph-style', style, mark);
            },
            `Open the marks of ${style} in the style editor, where ${mark} is left off`,
          ),
        );
      } else {
        item.className = 'not-offered';
        item.append(
          el('span', 'term', startOnly ?? `${MARK_NAMES[mark]}: not offered`),
          button(
            'Declare variant…',
            () => {
              host.declareVariant(style, mark);
            },
            `Declare ${mark} in the style ${style}, so that it is offered here`,
          ),
        );
      }
      list.append(item);
    }
    const labelled = context.labels.paragraph.get(style) ?? style;
    return section(`Marks in ${labelled}`, list);
  }

  /**
   * The marks that are on at the cursor and the character styles, in the First band (ADR 0167);
   * none when no mark is on and the stylesheet has no character styles.
   */
  function marksOnSection(
    editor: StanzaEditor,
    context: EditorContext,
    path: readonly PathLevel[],
    level: PathLevel,
  ): HTMLElement | undefined {
    if (level.kind !== 'block' || !atCursor(path, level) || context.textStyle === undefined) {
      return undefined;
    }
    const list = el('ul', 'inspector-marks');
    for (const mark of VARIANT_MARKS) {
      const state = context.marks[mark];
      if (!state.allowed || !state.active) continue;
      const key = MARK_KEYS[mark];
      const item = el('li');
      item.append(
        el('span', 'term', markName(context, mark)),
        el('span', 'value on', `on${key === undefined ? '' : ` · ${key}`}`),
      );
      list.append(item);
    }
    if (context.script !== undefined) {
      const subscript = context.script === 'subscript';
      const item = el('li');
      item.append(
        el('span', 'term', subscript ? 'Subscript' : 'Superscript'),
        el('span', 'value on', `on · ${subscript ? 'Ctrl+Shift+,' : 'Ctrl+Shift+.'}`),
      );
      list.append(item);
    }
    for (const name of context.available.character) {
      const on = context.characterStyles.includes(name);
      const shown = context.labels.character.get(name) ?? name;
      const command: EditorCommand = { type: 'toggle-character-style', style: name };
      const item = el('li');
      const toggle = button(on ? 'on' : 'off', () => {
        host.answered(command, editor.run(command));
      });
      toggle.setAttribute('aria-pressed', String(on));
      toggle.setAttribute('aria-label', `Character style ${shown}`);
      toggle.title = on ? `Remove ${shown} from the selection` : `Apply ${shown} to the selection`;
      // What can never be done here is disabled with its reason; a missing variant offers the fix.
      const result = editor.check(command);
      if (!result.ok && result.fix === undefined) {
        toggle.disabled = true;
        toggle.title = result.message;
      }
      item.append(el('span', 'term', shown), toggle);
      list.append(item);
    }
    return list.childElementCount === 0 ? undefined : section('Marks', list);
  }

  /**
   * The Reference line of a node that can be referred to (ADR 0167): Copy reference, and how many
   * places refer to it, which opens More at the list.
   */
  function referenceSection(editor: StanzaEditor, level: PathLevel): HTMLElement | undefined {
    const { id } = level;
    const reference = referenceTo(level);
    if (id === undefined || reference === undefined) return undefined;
    const line = el('div', 'inspector-actions');
    line.append(
      button(
        'Copy reference',
        () => {
          host.copy(reference.text, reference.html);
        },
        `Copy ${reference.text}, to paste where it should be referred to`,
      ),
    );
    const places = editor.referencesTo(id);
    if (places.length === 0) {
      line.append(el('span', 'muted', 'Not referred to in this document.'));
    } else {
      line.append(
        button(
          `Referred to by ${String(places.length)}`,
          () => {
            moreOpen = true;
            drawn = undefined;
            draw();
            root.querySelector<HTMLElement>('.inspector-links button')?.focus();
          },
          'Show the places that refer to it, under More',
        ),
      );
    }
    return section('Reference', line);
  }

  /** The bookmark of a node, its ID, and the places that refer to it, under More (ADR 0167). */
  function bookmarkSection(editor: StanzaEditor, level: PathLevel): HTMLElement | undefined {
    const { id } = level;
    if (id === undefined) return undefined;
    const parts: HTMLElement[] = [row('Bookmark', id)];
    const places = editor.referencesTo(id);
    if (places.length > 0) {
      const referred = el('ul', 'inspector-links');
      for (const place of places) {
        const item = el('li');
        item.append(
          button(
            place.text === '' ? `Block ${String(place.block + 1)}` : place.text,
            () => {
              editor.selectAt(place.pos);
              editor.focus();
            },
            'Go to this reference',
          ),
        );
        referred.append(item);
      }
      parts.push(el('p', 'term', `Referred to by ${String(places.length)}`), referred);
    }
    return section('Bookmark', ...parts);
  }

  /**
   * The link at the cursor (item 325): where it goes, in a field that changes it, with Remove link
   * and, for a reference, Follow. The commands are those of the Link button (ADR 0075).
   */
  function linkSection(
    editor: StanzaEditor,
    path: readonly PathLevel[],
    level: PathLevel,
    href: string | undefined,
  ): HTMLElement | undefined {
    if (href === undefined) return undefined;
    const onLink = level.kind === 'mark' && level.label === 'link';
    if (!onLink && !(level.kind !== 'mark' && atCursor(path, level))) return undefined;
    const input = el('input');
    input.type = 'text';
    input.value = href;
    input.placeholder = 'https://…, mailto:…, #id, document.k.md#id or scheme://id';
    const hint = el('p', 'inspector-hint');
    hint.setAttribute('role', 'status');
    const apply = (): void => {
      const value = input.value.trim();
      if (value === href) return;
      const command: EditorCommand =
        value === '' ? { type: 'remove-link' } : { type: 'set-link', href: value };
      const result = editor.run(command);
      if (!result.ok && result.reason === 'invalid-argument') {
        hint.textContent = result.message;
        return;
      }
      host.answered(command, result);
    };
    input.addEventListener('change', apply);
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        apply();
      }
    });
    const field = el('label', 'inspector-field');
    field.append(el('span', 'term', 'Goes to'), input);
    const actions = el('div', 'inspector-actions');
    if (followable(href)) {
      actions.append(
        button(
          'Follow',
          () => {
            host.followLink(href);
          },
          `Go to ${href}, as Ctrl+click does`,
        ),
      );
    }
    actions.append(
      button(
        'Remove link',
        () => {
          const command: EditorCommand = { type: 'remove-link' };
          host.answered(command, editor.run(command));
        },
        'Take the link off; the text stays',
      ),
    );
    const sheet = host.stylesheet();
    // A use of a term says the term and its definition (ADR 0158).
    const term = termOfLink(host.terms?.(), href);
    const said =
      term === undefined
        ? [el('p', undefined, describeLink(href, documentOf(editor), sheet, host.recordTypes()))]
        : [
            el('p', undefined, `The term ${term.term}, defined in the list of terms:`),
            ...(term.lines.length === 0
              ? [el('p', 'inspector-hint', 'It has no definition yet.')]
              : term.lines.map((line) => el('p', 'inspector-definition', line))),
          ];
    return section('Link', ...said, field, actions, hint);
  }

  function figureSection(editor: StanzaEditor, level: PathLevel): HTMLElement | undefined {
    const figure = level.figure;
    const pos = level.pos;
    if (figure === undefined || pos === undefined) return undefined;
    const alt = el('input');
    alt.type = 'text';
    alt.value = figure.alt;
    alt.disabled = figure.decorative;
    alt.placeholder = 'What the image shows';
    const decorative = el('input');
    decorative.type = 'checkbox';
    decorative.checked = figure.decorative;
    const size = el('select');
    size.append(option('full', 'Full text width'), option('half', 'Half the text width'));
    size.value = figure.size;
    const hint = el('p', 'inspector-hint');
    hint.setAttribute('role', 'status');
    const apply = (): void => {
      if (
        alt.value === figure.alt &&
        decorative.checked === figure.decorative &&
        size.value === figure.size
      ) {
        return;
      }
      editor.selectAt(pos);
      const command: EditorCommand = {
        type: 'set-figure',
        alt: alt.value,
        decorative: decorative.checked,
        size: size.value === 'half' ? 'half' : 'full',
      };
      const result = editor.run(command);
      if (!result.ok && result.reason === 'invalid-argument') {
        hint.textContent = result.message;
        return;
      }
      host.answered(command, result);
    };
    alt.addEventListener('change', apply);
    alt.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        apply();
      }
    });
    decorative.addEventListener('change', () => {
      alt.disabled = decorative.checked;
      apply();
    });
    size.addEventListener('change', apply);
    const altField = el('label', 'inspector-field');
    altField.append(el('span', 'term', 'Alt text'), alt);
    const decorativeField = el('label', 'inspector-check');
    decorativeField.append(decorative, ' Only decorates: no alt text');
    const sizeField = el('label', 'inspector-field');
    sizeField.append(el('span', 'term', 'Size'), size);
    const actions = el('div', 'inspector-actions');
    if (figure.mermaid !== undefined) {
      actions.append(
        button('Edit source', () => {
          editor.selectAt(pos);
          host.editDiagram();
        }),
      );
    } else if (figure.src !== '') {
      actions.append(
        button('Replace image…', () => {
          editor.selectAt(pos);
          host.replaceImage();
        }),
      );
    }
    const source =
      figure.mermaid !== undefined ? 'A diagram, drawn from its Mermaid source' : figure.src;
    return section(
      'Picture',
      row('Image', source),
      altField,
      decorativeField,
      sizeField,
      actions,
      hint,
    );
  }

  /**
   * How many levels of headings a table of contents lists (B-525). A level that the stylesheet has
   * no style for changes nothing yet: the section says so, and adds the style when asked.
   */
  function contentsSection(
    editor: StanzaEditor,
    level: PathLevel,
    wanted: number | undefined,
  ): HTMLElement | undefined {
    const { pos, contentsDepth } = level;
    if (contentsDepth === undefined || pos === undefined) return undefined;
    const shown = wanted ?? contentsDepth;
    const choice = el('select');
    for (let depth = 1; depth <= MAX_TOC_DEPTH; depth += 1) {
      choice.append(
        option(String(depth), depth === 1 ? 'Heading 1' : `Heading 1 to ${String(depth)}`),
      );
    }
    choice.value = String(shown);
    const missingAt = (depth: number): readonly number[] => {
      const sheet = host.stylesheet();
      return sheet === undefined ? [] : levelsWithoutTocStyle(sheet, depth);
    };
    const command = (depth: number): EditorCommand => ({ type: 'set-contents-depth', depth });
    choice.addEventListener('change', () => {
      const depth = Number(choice.value);
      if (depth === contentsDepth || missingAt(depth).length > 0) {
        wantedDepth = depth === contentsDepth ? undefined : { pos, depth };
        draw();
        return;
      }
      wantedDepth = undefined;
      editor.selectAt(pos);
      host.answered(command(depth), editor.run(command(depth)));
    });
    const field = el('label', 'inspector-field');
    field.append(el('span', 'term', 'Lists'), choice);
    const missing = missingAt(shown);
    if (missing.length === 0) return section('Contents', field);
    const one = missing.length === 1;
    const names = missing
      .map(String)
      .join(', ')
      .replace(/, (\d)$/, ' and $1');
    const hint = el(
      'p',
      'inspector-hint',
      `The stylesheet has no style for level${one ? '' : 's'} ${names} of a table of contents${wanted === undefined ? '' : ', so nothing was changed'}.`,
    );
    hint.setAttribute('role', 'status');
    const actions = el('div', 'inspector-actions');
    actions.append(
      button(
        one ? 'Add the style' : 'Add the styles',
        () => {
          editor.selectAt(pos);
          host.addContentsStyles(shown, wanted === undefined ? undefined : command(wanted));
        },
        `Add ${one ? 'it' : 'them'} to the stylesheet, each like the level above it and indented one step further`,
      ),
    );
    return section('Contents', field, hint, actions);
  }

  /** A view as a form of its set, layout, fields, filter and sort (ADR 0111). */
  function viewSection(editor: StanzaEditor, level: PathLevel): HTMLElement | undefined {
    const pos = level.pos;
    if (level.kind !== 'view' || level.view === undefined || pos === undefined) return undefined;
    const lock = level.id === undefined ? undefined : host.viewLock?.(level.id);
    const parts = viewForm(level.view.text, {
      ...(lock !== undefined ? { lock } : {}),
      sets: catalogued(host.dataSets()),
      change: (text) => {
        editor.selectAt(pos);
        const command: EditorCommand = { type: 'set-view', text };
        host.answered(command, editor.run(command));
      },
    });
    const set = readViewBlock(level.view.text).view?.data;
    if (set === undefined) return section('Table', ...parts);
    const actions = el('div', 'inspector-actions');
    actions.append(
      button(
        `Show all ${setLabel(set)}`,
        () => {
          host.openData({ set });
        },
        `Open ${setLabel(set)} in the data editor`,
      ),
    );
    return section('Table', ...parts, actions);
  }

  /** Opens the record type of a table or a form in the data editor (ADR 0114). */
  function editRecordType(recordType: string): HTMLElement {
    const actions = el('div', 'inspector-actions');
    actions.append(
      button(
        'Edit properties…',
        () => {
          host.openData({ recordType });
        },
        `Open the properties of ${recordType} in the data editor`,
      ),
    );
    return actions;
  }

  /** What the data sections are drawn from, and where they lead (item 310). */
  const dataHost = (): DataSectionsHost => ({
    recordTypes: host.recordTypes(),
    dataSets: host.dataSets(),
    openData: (target) => {
      host.openData(target);
    },
    addField: (field) => {
      host.addField(field);
    },
    addPropertyLine: () => {
      host.editor()?.addPropertyLine();
    },
    addColumn: (table) => {
      host.addColumn(table);
    },
    keysShown: host.editor()?.keysShown() ?? false,
    ...(host.showKeys !== undefined
      ? {
          showKeys: (shown: boolean) => {
            host.showKeys?.(shown);
          },
        }
      : {}),
  });

  /** A table of records (ADR 0108): the record of the row at the cursor (item 310). */
  function recordPart(
    path: readonly PathLevel[],
    level: PathLevel,
    diagnostics: readonly Diagnostic[],
  ): HTMLElement | undefined {
    const parts = recordSection(path, level, diagnostics, dataHost());
    return parts.length === 0 ? undefined : section('Row', ...parts);
  }

  /** A record in a section (ADR 0118): the record that holds the cursor (B-356). */
  function sectionRecordPart(editor: StanzaEditor): HTMLElement | undefined {
    const record = editor.getRecordAt();
    if (record === undefined) return undefined;
    const problems = editor.getDiagnosticsAt(record.headingPos);
    return section('Properties', ...sectionRecordSection(record, problems, dataHost()));
  }

  /** The note the cursor is in (ADR 0157): its kind, which a choice changes. */
  function noteSection(editor: StanzaEditor): HTMLElement | undefined {
    const at = editor.noteAt();
    if (at === undefined) return undefined;
    const choice = el('select');
    choice.setAttribute('aria-label', 'Kind of note');
    for (const [kind, words] of NOTE_KIND_WORDS) {
      const item = el('option', undefined, words);
      item.value = kind;
      choice.append(item);
    }
    choice.value = at.kind;
    choice.addEventListener('change', () => {
      const kind = NOTE_KIND_WORDS.find(([each]) => each === choice.value)?.[0];
      if (kind === undefined) return;
      const command = { type: 'set-note-kind', kind } as const;
      host.answered(command, editor.run(command));
    });
    const line = el('div', 'inspector-style-line');
    line.append(
      row('Kind', choice),
      button(
        'Edit style',
        () => {
          host.editStyle('note-style', at.style ?? noteStyleName(at.kind));
        },
        'Open the style editor at the frame of this kind of note',
      ),
    );
    return section('Note', line);
  }

  function documentOf(editor: StanzaEditor): Document | undefined {
    const { document } = editor.getDocument();
    return document && (host.styled?.(document) ?? document);
  }

  /**
   * What the reference at the cursor shows (ADR 0178): the text its author typed, the number of its
   * target, or a property, to change in place.
   */
  function showsSection(
    editor: StanzaEditor,
    at: ReferenceAt | undefined,
  ): HTMLElement | undefined {
    if (at === undefined) return undefined;
    const { target } = at;
    if (target === undefined) {
      return section(
        'This reference',
        row('Shows', propertyLabel(at.shows as PropertyName)),
        el(
          'p',
          'muted',
          'A property of this document. Change it in the properties of the document.',
        ),
      );
    }
    const command = (shows: ReferenceShows): EditorCommand => ({
      type: 'set-reference-shows',
      shows,
    });
    const choices: { readonly shows: ReferenceShows; readonly label: string }[] = [
      { shows: 'text', label: 'Text you typed' },
      { shows: 'number', label: 'Number' },
      ...(host.referenceChoices?.(target) ?? []).map(({ property, label }) => ({
        shows: property,
        label,
      })),
    ];
    // What it shows now is always there, also when its target has it no more.
    if (!choices.some((each) => each.shows === at.shows)) {
      choices.push({ shows: at.shows, label: propertyLabel(at.shows as PropertyName) });
    }
    const choice = el('select');
    choice.setAttribute('aria-label', 'What this reference shows');
    for (const { shows, label } of choices) {
      if (shows !== at.shows && !editor.check(command(shows)).ok) continue;
      choice.append(option(shows, label));
    }
    choice.value = at.shows;
    choice.addEventListener('change', () => {
      const chosen = choices.find((each) => each.shows === choice.value);
      if (chosen === undefined) return;
      const run = command(chosen.shows);
      host.answered(run, editor.run(run));
    });
    const line = el('div', 'inspector-row');
    line.append(el('span', 'term', 'Shows'), choice);
    const actions = el('div', 'inspector-actions');
    actions.append(
      button(
        'Follow',
        () => {
          host.followLink(`#${target}`);
        },
        'Go to what it refers to',
      ),
    );
    return section('This reference', line, ...(at.shows === 'text' ? [] : [actions]));
  }

  /** What the heading that the tab shows can be given (ADR 0177). */
  function offerAt(level: PathLevel): SectionDataOffer | undefined {
    const onHeading =
      level.kind === 'section' || (level.kind === 'block' && level.level !== undefined);
    return onHeading && level.id !== undefined ? host.sectionData?.(level.id) : undefined;
  }

  /** + New property and Set up properties… on a heading of prose, or the form of the first. */
  function newPropertyPart(
    level: PathLevel,
    offer: SectionDataOffer | undefined,
  ): HTMLElement | undefined {
    const { id } = level;
    if (offer?.kind !== 'sections' || id === undefined) return undefined;
    const { plan } = offer;
    if (adding?.heading === id) {
      const close = (): void => {
        adding = undefined;
        drawn = undefined;
        draw();
      };
      return section(
        'Properties',
        ...newPropertyForm(plan, adding.draft, {
          recordTypes: host.recordTypes(),
          add: (setup, field) => {
            close();
            host.makeSectionData?.(plan, setup, { heading: id, field });
          },
          cancel: () => {
            close();
            root.querySelector<HTMLElement>(`.${NEW_PROPERTY_CLASS}`)?.focus();
          },
        }),
      );
    }
    const actions = el('div', 'inspector-actions');
    const add = el('button', NEW_PROPERTY_CLASS, '+ New property');
    add.type = 'button';
    add.title = 'Give this section and the ones beside it a property, such as Priority';
    add.addEventListener('click', () => {
      adding = { heading: id, draft: { label: '', choices: '' } };
      drawn = undefined;
      draw();
      root.querySelector<HTMLElement>('[aria-label="Name of the property"]')?.focus();
    });
    const setUp = el('button', undefined, 'Set up properties…');
    setUp.type = 'button';
    setUp.title = 'Choose the properties, their types and IDs for these sections';
    setUp.addEventListener('click', () => {
      focusControl(SET_UP_CONTROL);
    });
    actions.append(add, setUp);
    return section('Properties', actions);
  }

  /** Properties for sections: with questions, of the sections beside a heading or the document. */
  function forSectionsPart(
    editor: StanzaEditor,
    level: PathLevel,
    offer: SectionDataOffer | undefined,
  ): HTMLElement | undefined {
    if (offer === undefined || offer.kind === 'document') return createDataSetPart(editor, level);
    if (offer.kind === 'none') {
      return offer.reason === undefined
        ? undefined
        : section(FOR_SECTIONS, el('p', 'muted', offer.reason));
    }
    const { plan } = offer;
    return section(
      FOR_SECTIONS,
      ...sectionSetUp(plan, {
        recordTypes: host.recordTypes(),
        make: (setup) => host.makeSectionData?.(plan, setup),
        use: (recordType) => host.useSectionType?.(plan, recordType),
      }),
    );
  }

  /** Turn into sections…, on a table of data, and Turn into a table…, or the form of one of them. */
  function recordFormPart(level: PathLevel): HTMLElement | undefined {
    const forms = host.recordForms;
    const into = level.id === undefined ? undefined : forms?.into(level.id);
    if (forms === undefined || level.id === undefined || into === undefined) return undefined;
    const { id } = level;
    const redraw = (): void => {
      drawn = undefined;
      draw();
    };
    if (turning !== id) {
      const open = button(
        into === 'sections' ? 'Turn into sections…' : 'Turn into a table…',
        () => {
          turning = id;
          forms.ask({ into, id });
          redraw();
          root.querySelector<HTMLElement>('.inspector-record-form :is(select, button)')?.focus();
        },
        into === 'sections'
          ? 'Write each row as a section with properties, with room for more text'
          : 'Write the sections under this heading as the rows of one table',
      );
      open.classList.add(RECORD_FORM_CLASS);
      const actions = el('div', 'inspector-actions');
      actions.append(open);
      return section(into === 'sections' ? 'As sections' : 'As a table', actions);
    }
    const close = (): void => {
      turning = undefined;
      redraw();
    };
    return section(
      into === 'sections' ? 'As sections' : 'As a table',
      ...recordForm(into, forms.planned(id), {
        choose: (columns) => {
          forms.ask({ into, id, ...columns });
        },
        change: (columns) => {
          close();
          forms.change({ into, id, ...columns });
        },
        cancel: () => {
          close();
          root.querySelector<HTMLElement>(`.${RECORD_FORM_CLASS}`)?.focus();
        },
      }),
    );
  }

  function createDataSetPart(editor: StanzaEditor, level: PathLevel): HTMLElement | undefined {
    const document = editor.getDocument().document;
    if (document === undefined) return undefined;
    const parts = createDataSetSection(document, level, dataHost(), (setup) => {
      host.createDataSet(setup);
    });
    return parts.length === 0 ? undefined : section(FOR_SECTIONS, ...parts);
  }

  /**
   * Set column types, for a table without a type that has a header row and rows (ADR 0145). Not
   * for a table that can be a form, which the form part offers.
   */
  function tableSetUpPart(editor: StanzaEditor, level: PathLevel): HTMLElement | undefined {
    if (level.kind !== 'table' || level.id === undefined || level.form !== undefined)
      return undefined;
    const found = host.tablePlan(level.id);
    if (found === undefined || 'refused' in found.plan) return undefined;
    const id = level.id;
    const type = recordTypeOfHeaders(found.table, host.recordTypes());
    const sets = host.dataSets();
    const taken = new Set(sets.map((each) => each.name));
    // The sets of tables of the type that the rows can join; a set named after the type that is
    // no such set, as one of the catalogue, leaves them a set of their own (ADR 0151).
    const join =
      type === undefined
        ? []
        : sets
            .filter((each) => each.tables === true && each.type.name === type.name)
            .map((each) => each.name);
    const mustOwn = type !== undefined && join.length === 0 && taken.has(type.name);
    const title = editor.getDocument().document?.meta.title ?? '';
    const own = setNameOf(nameOf(title) || (type?.name ?? 'rows'), taken);
    return section(
      'Columns',
      ...tableSetUpSection(
        found.table,
        found.plan,
        host.recordTypes(),
        (plan) => {
          host.makeTableData(id, plan);
        },
        type === undefined
          ? undefined
          : {
              type,
              join,
              own,
              mustOwn,
              taken,
              use: (set) => {
                host.useTableType(id, type.name, set);
              },
            },
      ),
    );
  }

  /**
   * The widths of the columns of a table (ADR 0221): a number for each, and the way back to columns
   * that fit their text.
   */
  function widthsSection(editor: StanzaEditor, level: PathLevel): HTMLElement | undefined {
    const pos = level.pos;
    if (level.kind !== 'table' || pos === undefined) return undefined;
    const columns = editor.getColumnWidths(pos);
    if (columns === undefined) return undefined;
    const set = (widths: readonly number[] | null): void => {
      const command: EditorCommand = { type: 'set-column-widths', at: pos, widths };
      host.answered(command, editor.run(command));
      // A change of the document ends the choice in the path bar; the table stays shown here.
      if (level.chosen) editor.choosePathLevel(level);
      draw();
    };
    const actions = el('div', 'inspector-actions');
    const { widths } = columns;
    if (widths === undefined) {
      actions.append(
        button(
          'Set widths',
          () => {
            set(editor.getColumnWidths(pos)?.drawn ?? columns.drawn);
          },
          'Keep the widths that the columns have now, and change them here',
        ),
      );
      return section(
        'Column widths',
        el(
          'p',
          'muted',
          'The columns fit their text. Drag the border between two columns to change that.',
        ),
        actions,
      );
    }
    const hint = el('p', 'inspector-hint');
    hint.setAttribute('role', 'status');
    const fields = columns.headers.map((header, column) => {
      const name = header === '' ? `Column ${String(column + 1)}` : header;
      const input = el('input');
      input.type = 'number';
      input.min = '1';
      input.step = 'any';
      input.value = String(widths[column] ?? '');
      input.setAttribute('aria-label', `Width of ${name} in percent`);
      input.addEventListener('change', () => {
        const next =
          input.value === '' ? undefined : withWidth(widths, column, Number(input.value));
        if (next !== undefined) {
          // After Tab has put the focus on the next field, which the tab keeps when it is drawn.
          setTimeout(() => {
            if (JSON.stringify(next) !== JSON.stringify(widths)) set(next);
            // As Tab selects what is in a field, which drawing it again undoes.
            const active = root.ownerDocument.activeElement;
            if (active instanceof HTMLInputElement && active.closest('.inspector-width') !== null) {
              active.select();
            }
          }, 0);
          return;
        }
        hint.textContent = `${name} can be 1 to ${String(mostFor(widths, column))} percent.`;
        input.value = String(widths[column] ?? '');
      });
      const field = el('label', 'inspector-width');
      field.append(el('span', 'term', name), input, '%');
      return field;
    });
    actions.append(
      button(
        'Automatic widths',
        () => {
          set(null);
        },
        'Let the columns fit their text again',
      ),
    );
    return section('Column widths', ...fields, hint, actions);
  }

  /** The tables of records, forms and views of the document, with their problems (item 310). */
  function documentData(editor: StanzaEditor): HTMLElement | undefined {
    const problems = new Map<string, number>();
    for (const { diagnostic } of editor.getDiagnosticPlaces()) {
      if (diagnostic.nodeId !== undefined) {
        problems.set(diagnostic.nodeId, (problems.get(diagnostic.nodeId) ?? 0) + 1);
      }
    }
    return documentDataSection(
      editor.getDocument().document?.blocks ?? [],
      problems,
      dataHost(),
      editor.getRecords(),
    );
  }

  /**
   * A form (ADR 0113): its record type and its key. A table that is no form can be turned into
   * one, when its first column names the fields of a record type.
   */
  function formSection(editor: StanzaEditor, level: PathLevel): HTMLElement | undefined {
    const pos = level.pos;
    if (level.kind !== 'table' || pos === undefined) return undefined;
    const types = host.recordTypes();
    const { form } = level;
    if (form !== undefined) {
      const type = types.find((each) => each.name === form.recordType);
      if (type === undefined) {
        return section(
          'Form',
          row('Form of', form.recordType),
          el(
            'p',
            'error',
            `The project has no type ${form.recordType}. Check the name in the table's settings, or add it in the data editor.`,
          ),
        );
      }
      const keyField =
        type.key === undefined ? undefined : type.fields.find((field) => field.name === type.key);
      const keyRow =
        keyField === undefined
          ? undefined
          : form.rows.find((each) => each.label === keyField.label || each.label === keyField.name);
      const key =
        keyField !== undefined
          ? row(
              `ID (${keyField.label})`,
              keyRow?.value === undefined || keyRow.value === '' ? '—' : keyRow.value,
            )
          : row('ID', level.id ?? 'none: the form needs a bookmark');
      return section(
        'Form',
        el('p', 'muted', `One ${type.label}; each row is one of its properties.`),
        row('Form of', type.label),
        key,
        editRecordType(type.name),
      );
    }
    if (types.length === 0) return undefined;
    const choice = el('select');
    choice.setAttribute('aria-label', 'Type');
    for (const type of types) choice.append(option(type.name, type.label));
    const turn = (type: RecordType): EditorCommand => ({
      type: 'turn-into-form',
      recordType: type,
    });
    // The first record type whose fields the labels name is chosen; another says why it does not
    // fit before the button is used, not only in a notice at the cursor.
    const fitting = types.find((type) => editor.check(turn(type)).ok);
    if (fitting !== undefined) choice.value = fitting.name;
    const why = el('p', 'muted');
    const go = button(
      'Turn into a form',
      () => {
        const type = types.find((each) => each.name === choice.value);
        if (type === undefined) return;
        editor.selectAt(pos);
        host.answered(turn(type), editor.run(turn(type)));
      },
      'Make this table one item: a row per property, the names in the first column',
    );
    const explain = (): void => {
      const type = types.find((each) => each.name === choice.value);
      const result = type === undefined ? undefined : editor.check(turn(type));
      go.disabled = result?.ok !== true;
      why.textContent = result === undefined || result.ok ? '' : result.message;
    };
    choice.addEventListener('change', explain);
    explain();
    const actions = el('div', 'inspector-actions');
    actions.append(choice, go);
    return section(
      'Form',
      el(
        'p',
        'muted',
        'A table of two columns whose first column names the properties of a type can be a form of it.',
      ),
      actions,
      why,
    );
  }

  /** Where drawn content comes from and how to change it (ADR 0115), first for such a block. */
  function sourceSection(level: PathLevel): HTMLElement | undefined {
    if (level.source === undefined) return undefined;
    return section('Source', el('p', 'drawn-value', level.source));
  }

  /** Add caption for a figure or table without one, Go to caption for one with it (ADR 0102). */
  function captionSection(editor: StanzaEditor, level: PathLevel): HTMLElement | undefined {
    const pos = level.pos;
    if (
      (level.kind !== 'figure' && level.kind !== 'table' && level.kind !== 'view') ||
      pos === undefined
    ) {
      return undefined;
    }
    // A view draws a table, and its caption is a table's (ADR 0111).
    const kind = level.kind === 'figure' ? 'figure' : 'table';
    const actions = el('div', 'inspector-actions');
    actions.append(
      button(
        level.captioned === true ? 'Go to caption' : 'Add caption',
        () => {
          // A figure is selected, and the cursor goes into a table, as the command needs.
          editor.selectAt(pos);
          const command: EditorCommand = { type: 'insert-caption' };
          host.answered(command, editor.run(command));
          editor.focus();
        },
        level.captioned === true
          ? `Put the cursor in the caption of this ${kind}`
          : `Add a caption to this ${kind}, where the stylesheet puts captions of ${kind}s`,
      ),
    );
    return section(
      'Caption',
      el(
        'p',
        level.captioned === true ? undefined : 'muted',
        level.captioned === true
          ? `The ${kind} has a caption; it numbers the ${kind}.`
          : `The ${kind} has no caption, so it has no number and is not in a list of ${kind}s.`,
      ),
      actions,
    );
  }

  function appearanceSection(level: PathLevel): HTMLElement | undefined {
    const sheet = host.stylesheet();
    const { style, family } = level;
    if (
      sheet === undefined ||
      style === undefined ||
      family === undefined ||
      family === 'character'
    ) {
      return undefined;
    }
    if (family === 'break') {
      return section(
        'Appearance',
        el('p', undefined, describeBreak(sheet, style)),
        el(
          'p',
          'inspector-hint',
          "The thin line is the editor's: it shows where a break is, whatever its style draws. It is not in the DOCX.",
        ),
      );
    }
    return section('Appearance', el('p', undefined, describeAppearance(sheet, family, style)));
  }

  /**
   * The problems of the node (ADR 0167), first, and only when there are some: the Problems tab has
   * the count, so a node with none has no section.
   */
  function problemsSection(diagnostics: readonly Diagnostic[]): HTMLElement | undefined {
    if (diagnostics.length === 0) return undefined;
    const list = el('ul', 'inspector-checks');
    for (const diagnostic of diagnostics) {
      list.append(el('li', diagnostic.severity, `${diagnostic.code}: ${diagnostic.message}`));
    }
    return section(`Problems here (${String(diagnostics.length)})`, list);
  }

  /** Makes the heading of a First-band section a button that folds it (ADR 0167). */
  function foldable(placed: Placed): HTMLElement {
    const { key, node } = placed;
    const heading = node.querySelector('h2');
    if (heading === null) return node;
    const title = heading.textContent;
    const toggle = el('button', 'inspector-fold', title);
    toggle.type = 'button';
    const body = el('div', 'inspector-section-body');
    while (heading.nextSibling !== null) body.append(heading.nextSibling);
    const folded = new Set(host.folded?.() ?? []);
    const set = (shut: boolean): void => {
      toggle.setAttribute('aria-expanded', String(!shut));
      body.hidden = shut;
      node.classList.toggle('folded', shut);
    };
    set(folded.has(key));
    toggle.addEventListener('click', () => {
      const now = new Set(host.folded?.() ?? []);
      const shut = !now.has(key);
      if (shut) now.add(key);
      else now.delete(key);
      host.fold?.([...now].sort());
      set(shut);
    });
    heading.replaceChildren(toggle);
    node.append(body);
    return node;
  }

  /** The way up, on one line (ADR 0167): `↑ Report › Table 2 › Row 3`, each name a button. */
  function wayUp(editor: StanzaEditor, path: readonly PathLevel[], level: PathLevel): HTMLElement {
    const line = el('nav', 'inspector-way-up');
    line.setAttribute('aria-label', 'The way up');
    line.append(el('span', 'inspector-up-arrow', '↑'));
    const above = path.slice(0, path.indexOf(level)).filter((each) => each.kind !== 'mark');
    above.forEach((each, index) => {
      if (index > 0) line.append(el('span', 'inspector-up-sep', ' › '));
      const link = el(
        'button',
        index === 0 ? 'inspector-document-link' : 'inspector-level-link',
        each.label,
      );
      link.type = 'button';
      link.title = `Show the properties of ${each.label}`;
      link.addEventListener('click', () => {
        editor.choosePathLevel(each);
        draw();
      });
      line.append(link);
    });
    return line;
  }

  function draw(): void {
    clearTimeout(waiting);
    waiting = undefined;
    const editor = host.editor();
    if (editor === undefined || !host.visible()) {
      if (editor === undefined) {
        root.replaceChildren(el('p', 'muted', 'Nothing is open.'));
        drawn = undefined;
      }
      return;
    }
    if (host.stylesheet() !== sheet || host.dataSets() !== sets || host.recordTypes() !== types) {
      sheet = host.stylesheet();
      sets = host.dataSets();
      types = host.recordTypes();
      drawn = undefined;
    }
    const path = editor.getSelectionPath();
    const level = path.find((each) => each.chosen) ?? path.at(-1);
    if (level === undefined) return;
    // The levels asked for are forgotten when the table of contents has them or is left.
    if (wantedDepth?.pos !== level.pos || wantedDepth?.depth === level.contentsDepth) {
      wantedDepth = undefined;
    }
    const wanted = wantedDepth?.depth;
    const context = editor.getContext();
    const diagnostics = level.pos === undefined ? [] : editor.getDiagnosticsAt(level.pos);
    const places = level.id === undefined ? [] : editor.referencesTo(level.id);
    const data = level.kind === 'document' ? documentData(editor) : undefined;
    const record = level.kind === 'document' ? undefined : sectionRecordPart(editor);
    const offer = record === undefined ? offerAt(level) : undefined;
    const reference = editor.getReferenceAt();
    const href = editor.getLinkHref();
    const linkTarget =
      href === undefined
        ? undefined
        : describeLink(href, documentOf(editor), host.stylesheet(), host.recordTypes());
    // The widths on the page change with every letter, so they do not draw the tab again.
    const tablePos = path
      .slice(0, path.indexOf(level) + 1)
      .reverse()
      .find((each) => each.kind === 'table')?.pos;
    const widthsNow = tablePos === undefined ? undefined : editor.getColumnWidths(tablePos);
    const columns = [widthsNow?.headers, widthsNow?.widths];
    const key = JSON.stringify([
      href,
      linkTarget,
      data?.textContent ?? '',
      record?.textContent ?? '',
      offer ?? '',
      turning === undefined ? '' : (host.recordForms?.planned(turning) ?? turning),
      reference ?? '',
      path,
      context.marks,
      context.characterStyles,
      context.textStyle,
      context.style,
      diagnostics.map((d) => [d.code, d.message]),
      places,
      moreOpen,
      wanted,
      columns,
    ]);
    if (key === drawn) return;
    drawn = key;
    redrawKeepingFocus(root, () => {
      const heading = el('p', 'inspector-heading', level.label);
      if (level.kind === 'document') {
        // The same element each time, so that a draft of the properties is kept.
        root.replaceChildren(heading, host.documentPanel(), ...(data === undefined ? [] : [data]));
        return;
      }
      // A table of records or one that can be a form shows that from any level inside it (B-380).
      const table = path
        .slice(0, path.indexOf(level) + 1)
        .reverse()
        .find((each) => each.kind === 'table');
      const all: Record<string, HTMLElement | undefined> = {
        problems: level.pos === undefined ? undefined : problemsSection(diagnostics),
        note: noteSection(editor),
        style: styleSection(editor, context, path, level),
        link: linkSection(editor, path, level, href),
        shows: showsSection(editor, reference),
        marks: marksOnSection(editor, context, path, level),
        'marks-in': marksSection(editor, context, path, level),
        source: sourceSection(level),
        figure: figureSection(editor, level),
        view: viewSection(editor, level),
        contents: contentsSection(editor, level, wanted),
        form: formSection(editor, table ?? level),
        row: recordPart(path, table ?? level, diagnostics),
        properties: record ?? newPropertyPart(level, offer),
        'for-sections': forSectionsPart(editor, level, offer),
        'record-form': recordFormPart(table ?? level),
        widths: widthsSection(editor, table ?? level),
        columns: tableSetUpPart(editor, table ?? level),
        caption: captionSection(editor, level),
        reference: referenceSection(editor, level),
        bookmark: bookmarkSection(editor, level),
        appearance: appearanceSection(level),
      };
      const typed = (table ?? level).kind === 'table' && all['row'] !== undefined;
      const order = firstKeys(level.kind, typed, level.source !== undefined);
      const first: Placed[] = [];
      for (const key of order) {
        const node = all[key];
        if (node !== undefined) first.push({ key, node });
      }
      const rest = Object.keys(all).filter((key) => !order.includes(key));
      const more: HTMLElement[] = [];
      for (const key of [...MORE_ORDER, ...rest.filter((each) => !MORE_ORDER.includes(each))]) {
        const node = all[key];
        if (node !== undefined && rest.includes(key)) more.push(node);
      }
      const parts: HTMLElement[] = [wayUp(editor, path, level), heading, ...first.map(foldable)];
      if (more.length > 0) {
        const count = String(more.length);
        const toggle = el('button', 'inspector-more', `More (${count})`);
        toggle.type = 'button';
        toggle.setAttribute('aria-label', `More: ${count} sections`);
        toggle.setAttribute('aria-expanded', String(moreOpen));
        const body = el('div', 'inspector-more-body');
        body.hidden = !moreOpen;
        body.append(...more);
        toggle.addEventListener('click', () => {
          moreOpen = !moreOpen;
          toggle.setAttribute('aria-expanded', String(moreOpen));
          body.hidden = !moreOpen;
          drawn = undefined;
        });
        parts.push(toggle, body);
      }
      root.replaceChildren(...parts);
    });
  }

  function focusControl(selector: string): boolean {
    draw();
    let control = root.querySelector<HTMLElement>(selector);
    // A section that the author folded opens for it.
    const shut = control?.closest('.inspector-section.folded');
    shut?.querySelector<HTMLElement>('.inspector-fold')?.click();
    if (control?.closest('[hidden]') != null) {
      moreOpen = true;
      drawn = undefined;
      draw();
      control = root.querySelector<HTMLElement>(selector);
    }
    if (control === null) return false;
    control.focus();
    return true;
  }

  return {
    refresh: draw,
    schedule() {
      clearTimeout(waiting);
      waiting = setTimeout(draw, DRAW_DELAY_MS);
    },
    openMore() {
      if (moreOpen) return;
      moreOpen = true;
      drawn = undefined;
      draw();
    },
    focusFirst() {
      draw();
      const controls = 'button, select, input, textarea, [tabindex="0"]';
      const inBody = [
        ...root.querySelectorAll<HTMLElement>(`.inspector-section-body :is(${controls})`),
      ].find(
        (control) =>
          control.closest('[hidden]') === null &&
          control.closest('.inspector-more-body') === null &&
          !(control as HTMLButtonElement).disabled,
      );
      const target =
        inBody ??
        root.querySelector<HTMLElement>('.inspector-fold') ??
        root.querySelector<HTMLElement>('.inspector-more') ??
        // The document shows its properties, which are not in bands.
        [...root.querySelectorAll<HTMLElement>(controls)].find(
          (control) => control.closest('.inspector-way-up') === null,
        );
      if (target === undefined) return false;
      target.focus();
      return true;
    },
    focus: focusControl,
  };
}

/** What a break style draws (ADR 0117), in a sentence. */
export function describeBreak(sheet: Stylesheet, name: StyleName): string {
  const style = resolveBreakStyle(sheet, name);
  const line = `an empty line of ${style?.paragraphStyle ?? BODY_STYLE}`;
  if (style?.text !== undefined)
    return `Separates two parts with ${style.text}, centered in ${line}.`;
  if (style?.rule !== undefined) return `Separates two parts with a rule across ${line}.`;
  return `Separates two parts with ${line}, and draws nothing in it.`;
}

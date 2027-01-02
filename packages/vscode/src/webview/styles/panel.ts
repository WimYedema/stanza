import { checksBox, drawOwnChecks } from './own-checks.js';
import {
  PARAGRAPH_PROPERTIES,
  TEXT_PROPERTIES,
  LEAD_IN,
  VARIANT_NAMES,
  isReservedStyle,
  propertiesAt,
  propertyState,
  breakStyles,
  noteStylesOfKinds,
  resolveTableStyle,
  type Border,
  type BreakStyle,
  type CellStyle,
  type NoteStyle,
  type Diagnostic,
  type PropertyPlace,
  type PropertyState,
  type PropertyType,
  type StyleFamily,
  type StyleName,
  type Stylesheet,
  type TableTokenPart,
  type TextProps,
  type TokenPlace,
  type Tokens,
  type VariantMark,
} from '@stanza/core';
import { DEFAULT_VARIANTS } from '@stanza/format';
import type {
  StyleKind,
  StyleUseCount,
  StylesWebviewMessage,
} from '../../shared/styles-protocol.js';
import type { Entry, Family } from './families.js';
import { el, option } from '../shared/dom.js';
import {
  borderControl,
  booleanControl,
  choiceControl,
  labelWidthControl,
  lineSpacingControl,
  numberControl,
  row,
  styleNameControl,
  textControl,
  tokenControl,
  type ColorContext,
  type Commit,
  type Control,
  type Row,
  type OpenToken,
} from './controls.js';
import { paragraphGroups, underMore } from './groups.js';
import { borderText, titleOf, valueText } from '../shared/style-properties.js';
import { TABLE_PARTS, partTitle, type TablePart } from './table-parts.js';

/**
 * The inspector of a style (ADR 0107, after ADRs 0037 to 0041): the breadcrumb, the label, name
 * and base, then what the style sets, each with a reset and Set a property for more; what it
 * inherits and from which style; the properties nobody sets behind one link; the marks of a
 * paragraph style; and how much the project uses it. A table style is shown one part at a time,
 * with the other parts as links (ADR 0107). Every change is a message for the host to
 * make in the text of the stylesheet. The rows are built once per style and only shown or hidden,
 * so the focus stays where it is when the file comes back (ADR 0037).
 */

const FAMILY_OF: Record<StyleKind, StyleFamily> = {
  'paragraph-style': 'paragraph',
  'character-style': 'character',
  'table-style': 'table',
  'break-style': 'break',
  'note-style': 'note',
  'cell-style': 'cell',
};

/** The first level of the breadcrumb. */
const FAMILY_TITLE: Record<StyleKind, string> = {
  'paragraph-style': 'Paragraph styles',
  'character-style': 'Character styles',
  'table-style': 'Table styles',
  'break-style': 'Break styles',
  'note-style': 'Note styles',
  'cell-style': 'Cell styles',
};

export interface PanelOptions {
  readonly root: HTMLElement;
  readonly send: (message: StylesWebviewMessage) => void;
  readonly openToken: OpenToken;
  /** Selects another style, such as the base a value comes from. */
  readonly selectStyle?: (kind: StyleKind, name: string) => void;
  /** Selects the first level of the breadcrumb: the family, with no style selected. */
  readonly selectFamily?: (kind: StyleKind) => void;
  /** Selects a part of a table style, from the links to the other parts. */
  readonly selectPart?: (name: string, part: TablePart) => void;
  /** Shows the Uses in project view of the style (ADR 0107). */
  readonly openUses?: () => void;
}

export interface ShowContext {
  /** A built-in style that the file leaves out (ADR 0107): it has no Delete. */
  readonly builtIn?: boolean;
  /** A cell of the marks grid: its mark is the third level of the breadcrumb, its row outlined. */
  readonly mark?: VariantMark;
  /** Opens the properties of that mark's variant, after Declare it with changes. */
  readonly openMark?: boolean;
  /** The part of a table style that is shown; the table if none is given. */
  readonly part?: TablePart;
  /** The checks of how the stylesheet looks (ADR 0130), of every style; the panel shows its own. */
  readonly checks?: readonly Diagnostic[];
}

export interface Panel {
  /**
   * Shows a paragraph, character, table, break or note style, or hides the panel for anything else, and says
   * whether it is shown. The same style is updated in place.
   */
  show(entry: Entry | undefined, stylesheet: Stylesheet, context?: ShowContext): boolean;
  /** How much the documents of the project use each style, from the host. */
  setUsage(
    usage: Readonly<Record<StyleKind, Readonly<Record<string, StyleUseCount>>>>,
    cellValues: Readonly<Record<string, readonly string[]>>,
  ): void;
  /** A change was refused: says why, and shows the stylesheet as it is. */
  refused(message: string): void;
}

const NO_TOKENS: Tokens = { colors: new Map(), fonts: new Map() };

/** A property of a style as the inspector shows it. */
interface Spec {
  readonly title: string;
  /** The group it is listed under in Set a property (ADR 0038). */
  readonly group: string;
  /** Its path under the style. */
  readonly path: readonly string[];
  readonly type: PropertyType;
  /** What one style declares, without its bases. */
  readonly read: (style: never) => unknown;
  /**
   * A property that cannot be set with this one: setting this one takes it off the style, as a
   * break draws a text or a rule, not both (ADR 0117).
   */
  readonly excludes?: {
    readonly path: readonly string[];
    readonly read: (style: never) => unknown;
  };
}

/** A spec with what was built for one style. */
interface Built {
  readonly spec: Spec;
  readonly id: string;
  readonly state: () => PropertyState;
  readonly edit: Row;
  readonly inherited: HTMLElement;
  readonly inheritedValue: HTMLElement;
  readonly inheritedFrom: HTMLButtonElement;
  readonly unset: HTMLElement;
}

const typeAt = (place: PropertyPlace, key: string): PropertyType => {
  const found = propertiesAt(place).find((property) => property.key === key);
  if (found === undefined) throw new Error(`There is no property ${key} at ${place}.`);
  return found.type;
};

const BORDER: PropertyType = { kind: 'border' };

/** The group of + Set a property for the properties under More (ADR 0155). */
const MORE_GROUP = 'More';

/** The text properties of a style, a header row or a variant, read by `text`. */
function textSpecs(
  group: string,
  prefix: readonly string[],
  text: (style: never) => TextProps | undefined,
): Spec[] {
  return TEXT_PROPERTIES.map(({ key, prop, type }) => ({
    title: titleOf(key),
    group,
    path: [...prefix, key],
    type,
    read: (style: never) => text(style)?.[prop],
  }));
}

/** The properties of a style of a kind, in the order of the groups of ADR 0038. */
export function specsOf(kind: StyleKind, family: Family): readonly Spec[] {
  if (kind === 'character-style') {
    return textSpecs('Text', [], (style: { text: TextProps }) => style.text);
  }
  if (kind === 'paragraph-style') {
    const specs = textSpecs('Text', [], (style: { text: TextProps }) => style.text);
    for (const { title, keys } of paragraphGroups(family)) {
      for (const key of keys) {
        const found = PARAGRAPH_PROPERTIES.find((property) => property.key === key);
        if (found === undefined) continue;
        specs.push({
          title: titleOf(key),
          group: title,
          path: [key],
          type: found.type,
          read: (style: { paragraph: Record<string, unknown> }) => style.paragraph[found.prop],
        });
      }
    }
    return specs;
  }
  if (kind === 'break-style') {
    const text: Spec['excludes'] = { path: ['text'], read: (s: BreakStyle) => s.text };
    const rule: Spec['excludes'] = { path: ['rule'], read: (s: BreakStyle) => s.rule };
    return [
      {
        title: titleOf('paragraph-style'),
        group: 'Break',
        path: ['paragraph-style'],
        type: typeAt('break-style', 'paragraph-style'),
        read: (s: BreakStyle) => s.paragraphStyle,
      },
      {
        ...text,
        title: 'Text',
        group: 'Break',
        type: typeAt('break-style', 'text'),
        excludes: rule,
      },
      { ...rule, title: 'Rule', group: 'Break', type: BORDER, excludes: text },
    ];
  }
  if (kind === 'note-style') {
    const note = (key: string, read: (style: NoteStyle) => unknown): Spec => ({
      title: titleOf(key),
      group: 'Note',
      path: [key],
      type: typeAt('note-style', key),
      read,
    });
    return [
      note('border', (s) => s.border),
      note('background', (s) => s.background),
      note('padding', (s) => s.paddingPt),
      note('space-after', (s) => s.spaceAfterPt),
      note('label-style', (s) => s.labelStyle),
      note('paragraph-style', (s) => s.paragraphStyle),
    ];
  }
  if (kind === 'cell-style') {
    const cell = (key: string, read: (style: CellStyle) => unknown): Spec => ({
      title: titleOf(key),
      group: 'Cell',
      path: [key],
      type: typeAt('cell-style', key),
      read,
    });
    return [
      cell('background', (s) => s.background),
      { ...cell('text', (s) => s.textStyle), title: 'Text style' },
    ];
  }
  type Table = Stylesheet['tableStyles'] extends ReadonlyMap<StyleName, infer T> ? T : never;
  const table = (
    group: string,
    path: readonly string[],
    type: PropertyType,
    read: (style: Table) => unknown,
  ): Spec => ({ title: titleOf(path.at(-1) ?? ''), group, path, type, read });
  return [
    table('Table', ['cell-style'], typeAt('table-style', 'cell-style'), (s) => s.cellStyle),
    table('Table', ['cell-padding'], typeAt('table-style', 'cell-padding'), (s) => s.cellPaddingPt),
    table('Table', ['space-after'], typeAt('table-style', 'space-after'), (s) => s.spaceAfterPt),
    // The least height of a row with space to fill in by hand (ADR 0172).
    table('Table', ['fill-height'], typeAt('table-style', 'fill-height'), (s) => s.fillHeightPt),
    // The labels of forms, key-value views, properties and cover tables (ADR 0182).
    table('Table', ['label-width'], typeAt('table-style', 'label-width'), (s) => s.labelWidth),
    table('Borders', ['border', 'outer'], BORDER, (s) => s.border?.outer),
    table('Borders', ['border', 'inside-horizontal'], BORDER, (s) => s.border?.insideHorizontal),
    table('Borders', ['border', 'inside-vertical'], BORDER, (s) => s.border?.insideVertical),
    table(
      'Header row',
      ['header-row', 'background'],
      typeAt('header-row', 'background'),
      (s) => s.headerRow?.background,
    ),
    table(
      'Header row',
      ['header-row', 'repeat'],
      typeAt('header-row', 'repeat'),
      (s) => s.headerRow?.repeat,
    ),
    ...textSpecs('Header row', ['header-row'], (s: Table) => s.headerRow?.text),
    // The row above a group of rows (ADR 0184).
    table(
      'Group row',
      ['group-row', 'background'],
      typeAt('group-row', 'background'),
      (s) => s.groupRow?.background,
    ),
    ...textSpecs('Group row', ['group-row'], (s: Table) => s.groupRow?.text),
    // The last row of a table with a footer (ADR 0184).
    table(
      'Footer row',
      ['footer-row', 'background'],
      typeAt('footer-row', 'background'),
      (s) => s.footerRow?.background,
    ),
    ...textSpecs('Footer row', ['footer-row'], (s: Table) => s.footerRow?.text),
    table(
      'Banded rows',
      ['banded-rows', 'odd'],
      typeAt('banded-rows', 'odd'),
      (s) => s.bandedRows?.odd,
    ),
    table(
      'Banded rows',
      ['banded-rows', 'even'],
      typeAt('banded-rows', 'even'),
      (s) => s.bandedRows?.even,
    ),
  ];
}

/** Where the theme says that a property of a style uses a color (ADR 0107), by its path. */
export function placeOf(kind: StyleKind, style: StyleName, path: readonly string[]): TokenPlace {
  if (kind === 'table-style') {
    const part = path[0] === 'border' ? 'borders' : (path[0] as TableTokenPart);
    return { kind, style, part };
  }
  return kind === 'paragraph-style' && path[0] === 'variants'
    ? { kind, style, mark: path[1] as VariantMark }
    : { kind, style };
}

/** A value in a few words after its name: "bold", "not italic", "size 11 pt". */
function wordsOf(key: string, type: PropertyType, value: unknown): string {
  if (type.kind === 'boolean') return value === true ? key : `not ${key}`;
  return `${key} ${type.kind === 'border' ? borderText(value as Border) : valueText(type, value)}`;
}

/** How a declared variant changes the text, in a few words: "bold, italic". */
function variantText(props: TextProps): string {
  const words = TEXT_PROPERTIES.flatMap(({ key, prop, type }) => {
    const value = props[prop];
    return value === undefined ? [] : [wordsOf(key, type, value)];
  });
  return words.length === 0 ? 'no changes of its own' : words.join(', ');
}

/** Which values of choices have a cell style (ADR 0181). */
const cellUsesText = (values: readonly string[]): string =>
  values.length === 0
    ? 'No value of a choice has it yet. A value gets it in the data editor, at its field.'
    : `Values that have it: ${values.join(', ')}.`;

const usesText = (count: StyleUseCount | undefined): string => {
  if (count === undefined) return 'Not counted yet.';
  const parts: string[] = [];
  if (count.blocks === 0) parts.push('Not used in the project.');
  else {
    const blocks = `${String(count.blocks)} ${count.blocks === 1 ? 'block' : 'blocks'}`;
    const documents = `${String(count.documents)} ${count.documents === 1 ? 'document' : 'documents'}`;
    parts.push(`${blocks} in ${documents}.`);
  }
  if (count.inherited > 0) {
    parts.push(`${String(count.inherited)} more through the styles based on it.`);
  }
  return parts.join(' ');
};

export function createPanel({
  root,
  send,
  openToken,
  selectStyle,
  selectFamily,
  selectPart,
  openUses,
}: PanelOptions): Panel {
  const status = el('p', 'status');
  status.setAttribute('role', 'status');
  // The checks of how the style looks, each at the property to set (ADR 0130, B-383).
  const checks = checksBox();
  let current:
    | {
        readonly stylesheet: Stylesheet;
        readonly name: StyleName;
        readonly family: Family;
        readonly kind: StyleKind;
        readonly builtIn: boolean;
      }
    | undefined;
  let builtKey: string | undefined;
  let built: Built[] = [];
  let headRows: Row[] = [];
  let markRows: (() => void)[] = [];
  /** Properties chosen with Set a property, shown to be set until another style is selected. */
  const adding = new Set<string>();
  /** Whether the properties nobody sets are shown; kept when another style is selected. */
  let showUnset = false;
  /** Whether More is open (ADR 0155); once opened it stays open for the session. */
  let showMore = false;
  /** The mark of a cell of the marks grid that the panel shows the style for (ADR 0107). */
  let focusMark: VariantMark | undefined;
  /** The part of a table style shown (ADR 0107). */
  let part: TablePart = 'table';
  let partRows: (() => void)[] = [];
  let familyCrumb: HTMLButtonElement | undefined;
  let cellValues: Readonly<Record<string, readonly string[]>> = {};
  let usage: Readonly<Record<StyleKind, Readonly<Record<string, StyleUseCount>>>> | undefined;

  // The parts that are filled for each style.
  const crumb = el('nav', 'breadcrumb');
  crumb.setAttribute('aria-label', 'Selection path');
  const head = el('section', 'style-head');
  const setsTitle = el('h2');
  const setsRows = el('div', 'sets');
  const setsNone = el('p', 'muted', 'It sets nothing of its own.');
  const setProperty = el('select', 'set-property');
  setProperty.setAttribute('aria-label', 'Set a property');
  const inheritedRows = el('div', 'inherited');
  const inheritedNone = el('p', 'muted', 'Nothing comes from a base.');
  const unsetToggle = el('button', 'link-button');
  unsetToggle.type = 'button';
  const unsetRows = el('div', 'unset');
  const moreToggle = el('button', 'link-button');
  moreToggle.type = 'button';
  const moreRows = el('div', 'unset more');
  const marks = el('div', 'marks');
  const uses = el('p', 'uses');
  const partLinks = el('div', 'part-links');

  const section = (title: HTMLElement | string, ...parts: HTMLElement[]): HTMLElement => {
    const node = el('section', 'inspector-section');
    node.append(typeof title === 'string' ? el('h2', undefined, title) : title, ...parts);
    return node;
  };
  const setsSection = section(setsTitle, setsRows, setsNone, setProperty);
  const inheritedSection = section(
    'Inherited',
    inheritedRows,
    inheritedNone,
    unsetToggle,
    unsetRows,
    moreToggle,
    moreRows,
  );
  const marksTitle = el('h2');
  const marksSection = section(marksTitle, marks);
  const partsSection = section('Other parts', partLinks);
  const usesLink = el('button', 'link-button uses-link', 'Show every use');
  usesLink.type = 'button';
  usesLink.title = 'List the uses of this style by document, each opening the document there';
  usesLink.addEventListener('click', () => {
    openUses?.();
  });
  const usesSection = section('Uses in project', uses, usesLink);
  root.replaceChildren(
    status,
    crumb,
    checks,
    head,
    setsSection,
    inheritedSection,
    marksSection,
    partsSection,
    usesSection,
  );

  const stylePath = (...keys: readonly string[]): string[] => [
    current === undefined ? '' : `${current.kind}s`,
    current?.name ?? '',
    ...keys,
  ];
  const change =
    (at: string[]): Commit =>
    (value, added) => {
      status.textContent = '';
      send(
        value === null
          ? { type: 'unset', path: at }
          : { type: 'set', path: at, value, ...(added === undefined ? {} : { color: added }) },
      );
    };
  const named = (): ReadonlyMap<StyleName, { basedOn?: StyleName; label?: string }> => {
    if (current === undefined) return new Map();
    const sheet = current.stylesheet;
    if (current.kind === 'table-style') return sheet.tableStyles;
    if (current.kind === 'break-style') return breakStyles(sheet);
    if (current.kind === 'note-style') return noteStylesOfKinds(sheet);
    if (current.kind === 'cell-style') return sheet.cellStyles ?? new Map();
    return current.kind === 'character-style' ? sheet.characterStyles : sheet.paragraphStyles;
  };
  const style = () => (current === undefined ? undefined : named().get(current.name));
  const displayName = (): string => style()?.label ?? current?.name ?? '';
  const tokens = (): Tokens => current?.stylesheet.tokens ?? NO_TOKENS;

  /** What the list of colors of a property needs: where it is, and a name for a new color. */
  const colorContext = (spec: Spec): ColorContext => ({
    title: spec.title,
    stylesheet: () => current?.stylesheet,
    where: () => {
      if (current === undefined) return undefined;
      const group =
        current.kind === 'table-style' || spec.path[0] === 'variants'
          ? spec.path.slice(-2, -1).map((key) => key.replaceAll('-', ' '))
          : [];
      const words = [displayName(), ...group, spec.title.toLowerCase()];
      return {
        place: placeOf(current.kind, current.name, spec.path),
        property: spec.path.at(-1) ?? '',
        suggestion: words.join(' '),
      };
    },
    change: ({ name, hex }) => {
      change(['tokens', 'colors', name])(hex);
    },
  });

  function controlOf(spec: Spec, commit: Commit, state: () => PropertyState): Control {
    const { type } = spec;
    switch (type.kind) {
      case 'number':
        return numberControl(type, commit);
      case 'boolean':
        return booleanControl(commit);
      case 'choice':
        return choiceControl(type.values, commit);
      case 'color':
        return tokenControl(tokens, commit, openToken, colorContext(spec));
      case 'font':
        return tokenControl(tokens, commit, openToken);
      case 'label-width':
        return labelWidthControl(commit);
      case 'line-spacing':
        return lineSpacingControl(commit);
      case 'border':
        return borderControl(
          commit,
          () => state().inherited?.value as Border | undefined,
          tokens,
          openToken,
          colorContext(spec),
        );
      case 'style-name':
        return styleNameControl(
          () => {
            const sheet = current?.stylesheet;
            const styles =
              type.of === 'character' ? sheet?.characterStyles : sheet?.paragraphStyles;
            return [...(styles?.keys() ?? [])];
          },
          commit,
          (name) => {
            selectStyle?.(type.of === 'character' ? 'character-style' : 'paragraph-style', name);
          },
        );
      default:
        return textControl(commit, String, (text) => text.trim() || null);
    }
  }

  const textOf = (type: PropertyType, value: unknown): string =>
    type.kind === 'border' ? borderText(value as Border) : valueText(type, value);

  function buildSpec(spec: Spec): Built {
    const at = stylePath(...spec.path);
    const id = spec.path.join('.');
    const setValue = change(at);
    const { excludes } = spec;
    const commit: Commit =
      excludes === undefined
        ? setValue
        : (value, added) => {
            setValue(value, added);
            const own = style();
            if (value !== null && own !== undefined && excludes.read(own as never) !== undefined) {
              change(stylePath(...excludes.path))(null);
            }
          };
    const state = (): PropertyState =>
      current === undefined
        ? { own: undefined, inherited: undefined }
        : propertyState(named() as ReadonlyMap<StyleName, never>, current.name, spec.read);
    const edit = row(
      spec.title,
      controlOf(spec, commit, state),
      state,
      (value) => textOf(spec.type, value),
      () => {
        adding.delete(id);
        commit(null);
      },
    );
    edit.node.dataset['property'] = id;

    const inherited = el('div', 'inherited-row');
    const inheritedValue = el('span', 'value');
    const inheritedFrom = el('button', 'from');
    inheritedFrom.type = 'button';
    inheritedFrom.addEventListener('click', () => {
      const from = state().inherited?.from;
      if (from !== undefined && current !== undefined) selectStyle?.(current.kind, from);
    });
    const override = el('button', 'set-here', 'Set here');
    override.type = 'button';
    override.title = `Set ${spec.title.toLowerCase()} in this style`;
    override.addEventListener('click', () => {
      startSetting(id);
    });
    const term = el('span', 'term', spec.title);
    inherited.append(term, inheritedValue, inheritedFrom, override);

    const unset = el('div', 'unset-row');
    const set = el('button', 'set-here', 'Set');
    set.type = 'button';
    set.title = `Set ${spec.title.toLowerCase()} in this style`;
    set.addEventListener('click', () => {
      startSetting(id);
    });
    unset.append(el('span', 'term', spec.title), el('span', 'muted', spec.group), set);
    return { spec, id, state, edit, inherited, inheritedValue, inheritedFrom, unset };
  }

  /** Shows a property among those the style sets, to be given a value, and puts the focus there. */
  function startSetting(id: string): void {
    adding.add(id);
    update();
    built
      .find((each) => each.id === id)
      ?.edit.node.querySelector<HTMLElement>('input, select, button')
      ?.focus();
  }

  setProperty.addEventListener('change', () => {
    const id = setProperty.value;
    setProperty.value = '';
    if (id !== '') startSetting(id);
  });
  unsetToggle.addEventListener('click', () => {
    showUnset = !showUnset;
    update();
  });
  moreToggle.addEventListener('click', () => {
    showMore = !showMore;
    update();
  });

  /** The group of properties shown: a part of a table style, or all of them for other styles. */
  const shownGroup = (): string | undefined =>
    current?.kind === 'table-style' ? partTitle(part) : undefined;

  /**
   * The breadcrumb: the family, the style, and the mark of a cell of the marks grid or the part of
   * a table style other than the table itself.
   */
  function drawCrumb(): void {
    if (current === undefined || familyCrumb === undefined) return;
    const third =
      focusMark !== undefined
        ? titleOf(focusMark)
        : current.kind === 'table-style' && part !== 'table'
          ? partTitle(part)
          : undefined;
    if (third === undefined) {
      crumb.replaceChildren(familyCrumb, ' › ', el('b', 'crumb-current', displayName()));
      return;
    }
    const { kind, name } = current;
    const styleCrumb = el('button', 'crumb', displayName());
    styleCrumb.type = 'button';
    styleCrumb.addEventListener('click', () => {
      selectStyle?.(kind, name);
    });
    crumb.replaceChildren(familyCrumb, ' › ', styleCrumb, ' › ', el('b', 'crumb-current', third));
  }

  /**
   * The links to the other parts of a table style, each with what it gives in a few words
   * ("Borders: inside horizontal 0.5 pt rule"), and the cell text, which selects the cell style.
   */
  function buildParts(): void {
    partRows = [];
    partLinks.replaceChildren();
    if (current?.kind !== 'table-style') return;
    const { name } = current;
    for (const [id, title] of TABLE_PARTS) {
      const link = el('button', 'part-link');
      link.type = 'button';
      link.dataset['part'] = id;
      link.addEventListener('click', () => {
        selectPart?.(name, id);
      });
      partLinks.append(link);
      partRows.push(() => {
        link.hidden = id === part;
        const words = built
          .filter((each) => each.spec.group === title)
          .flatMap((each) => {
            const state = each.state();
            const value = state.own ?? state.inherited?.value;
            return value === undefined
              ? []
              : [wordsOf(each.spec.title.toLowerCase(), each.spec.type, value)];
          });
        link.replaceChildren(
          el('b', undefined, title),
          `: ${words.length > 0 ? words.join(', ') : id === 'group-row' || id === 'footer-row' ? 'bold' : 'nothing set'}`,
        );
      });
    }
    const cellText = el('button', 'part-link');
    cellText.type = 'button';
    cellText.dataset['part'] = 'cell-text';
    const cellStyle = (): StyleName =>
      (current === undefined ? undefined : resolveTableStyle(current.stylesheet, current.name))
        ?.cellStyle ?? ('body' as StyleName);
    cellText.addEventListener('click', () => {
      selectStyle?.('paragraph-style', cellStyle());
    });
    partLinks.append(cellText);
    partRows.push(() => {
      cellText.replaceChildren(el('b', undefined, 'Cell text'), `: the style ${cellStyle()}`);
    });
  }

  function buildHead(): void {
    headRows = [];
    if (current === undefined) return;
    const { kind, name } = current;
    familyCrumb = el('button', 'crumb', FAMILY_TITLE[kind]);
    familyCrumb.type = 'button';
    familyCrumb.addEventListener('click', () => {
      selectFamily?.(kind);
    });

    const labelCommit = change(stylePath('label'));
    const label = row(
      'Label',
      textControl(labelCommit, String, (text) => text.trim() || null),
      () => ({ own: style()?.label, inherited: undefined }),
      String,
      () => {
        labelCommit(null);
      },
    );
    const baseCommit = change(stylePath('based-on'));
    const base = row(
      'Based on',
      styleNameControl(() => [...named().keys()].filter((n) => n !== current?.name), baseCommit),
      () => ({ own: style()?.basedOn, inherited: undefined }),
      String,
      () => {
        baseCommit(null);
      },
    );
    headRows = [label, base];
    const nameLine = el('p', 'muted style-name', `Name: ${name}`);
    const parts: HTMLElement[] = [nameLine, label.node, base.node];
    if (current.builtIn) {
      parts.push(
        el(
          'p',
          'muted built-in',
          'Built in: the stylesheet does not have this style yet. The first change writes it there, with the rest as it is now.',
        ),
      );
    } else if (isReservedStyle(FAMILY_OF[kind], name)) {
      parts.push(
        el(
          'p',
          'muted reserved',
          'Reserved: Stanza uses this style by default, so it cannot be deleted.',
        ),
      );
    } else {
      const remove = el('button', 'delete', 'Delete style');
      remove.type = 'button';
      remove.title = 'Delete this style if no document uses it and nothing refers to it';
      remove.addEventListener('click', () => {
        status.textContent = '';
        send({ type: 'delete-style', kind, name });
      });
      parts.push(remove);
    }
    head.replaceChildren(...parts);
  }

  function buildMarks(): void {
    markRows = [];
    marks.replaceChildren();
    if (current?.kind !== 'paragraph-style') return;
    for (const mark of VARIANT_NAMES) {
      const at = stylePath('variants', mark);
      const commit = change(at);
      const line = el('div', 'mark-row');
      line.dataset['mark'] = mark;
      const stateText = el('span', 'mark-state');
      const actions = el('span', 'mark-actions');
      const details = el('details', 'variant');
      details.append(el('summary', undefined, `Properties of ${mark}`));
      const variantRows: Row[] = [];
      // A variant's properties are read from the variant that the style declares itself.
      for (const spec of textSpecs('Text', ['variants', mark], (variant: TextProps) => variant)) {
        const own = (): PropertyState => {
          const declared = current?.stylesheet.paragraphStyles.get(current.name)?.variants[mark];
          return {
            own:
              declared === null || declared === undefined
                ? undefined
                : spec.read(declared as never),
            inherited: undefined,
          };
        };
        const variantCommit = change(stylePath(...spec.path));
        const inner = row(
          spec.title,
          controlOf(spec, variantCommit, own),
          own,
          (value) => textOf(spec.type, value),
          () => {
            variantCommit(null);
          },
        );
        variantRows.push(inner);
        details.append(inner.node);
      }
      line.append(el('span', 'title', titleOf(mark)), stateText, actions);
      marks.append(line, details);

      const button = (text: string, title: string, run: () => void): HTMLButtonElement => {
        const made = el('button', undefined, text);
        made.type = 'button';
        made.title = title;
        made.addEventListener('click', run);
        return made;
      };
      const declare = button('Declare', `Offer ${mark} in this style, with its usual look`, () => {
        commit(mark === LEAD_IN ? { bold: true } : DEFAULT_VARIANTS[mark]);
      });
      const changeHere = button(
        'Change here',
        `Declare ${mark} in this style, to change it here`,
        () => {
          commit({});
          details.open = true;
        },
      );
      const turnOn = button(
        'Turn on',
        'Give the bold text at the start of a block of this style a look of its own',
        () => {
          commit({ bold: true });
          details.open = true;
        },
      );
      const turnOff = button('Turn off', 'Show the bold text at the start as other bold', () => {
        const inherits =
          current !== undefined &&
          propertyState(
            current.stylesheet.paragraphStyles,
            current.name,
            (style) => style.variants[LEAD_IN],
          ).inherited?.value;
        commit(inherits === null || inherits === undefined ? null : false);
      });
      const leaveOff = button('Leave off', `Do not offer ${mark} in this style, on purpose`, () => {
        commit(false);
      });
      const reset = button('×', `Take what this style says about ${mark} off`, () => {
        commit(null);
      });
      reset.className = 'reset';

      markRows.push(() => {
        if (current === undefined) return;
        const state = propertyState(
          current.stylesheet.paragraphStyles,
          current.name,
          (style) => style.variants[mark],
        );
        const own = state.own;
        const inherited = state.inherited;
        let text: string;
        let offered: HTMLElement[];
        if (mark === LEAD_IN) {
          // Off until it is turned on, so that no style has a gap here (ADR 0189).
          const there = own === undefined ? inherited?.value : own;
          text =
            there === undefined || there === null
              ? 'off'
              : own === undefined
                ? `as in ${String(inherited?.from)}`
                : variantText(there);
          offered =
            there === undefined || there === null
              ? [turnOn]
              : own === undefined
                ? [changeHere, turnOff]
                : [turnOff];
        } else if (own !== undefined && own !== null) {
          text = `declared here: ${variantText(own)}`;
          offered = [leaveOff, reset];
        } else if (own === null) {
          text = 'left off on purpose';
          offered = [reset];
        } else if (inherited !== undefined && inherited.value !== null) {
          text = `as in ${inherited.from}`;
          offered = [changeHere, leaveOff];
        } else if (inherited !== undefined) {
          text = `left off in ${inherited.from}`;
          offered = [declare];
        } else {
          text = 'undeclared';
          offered = [declare, leaveOff];
        }
        stateText.textContent = text;
        line.classList.toggle(
          'undeclared',
          mark !== LEAD_IN && own === undefined && inherited === undefined,
        );
        line.classList.toggle(
          'left-off',
          own === null ||
            (own === undefined && inherited !== undefined && inherited.value === null),
        );
        actions.replaceChildren(...offered);
        details.hidden = own === undefined || own === null;
        for (const each of variantRows) each.update();
      });
    }
  }

  function build(): void {
    if (current === undefined) return;
    adding.clear();
    built = specsOf(current.kind, current.family).map(buildSpec);
    setsRows.replaceChildren(...built.map((each) => each.edit.node));
    inheritedRows.replaceChildren(...built.map((each) => each.inherited));
    const style = current;
    const isMore = (each: Built): boolean =>
      underMore(style.kind, style.family, style.name, each.spec.path[0] ?? '');
    unsetRows.replaceChildren(...built.filter((each) => !isMore(each)).map((each) => each.unset));
    moreRows.replaceChildren(...built.filter(isMore).map((each) => each.unset));
    buildHead();
    buildMarks();
    buildParts();
  }

  function update(): void {
    if (current === undefined) return;
    const style = current;
    // A property that the style's family does not show first is under More (ADR 0155), unless it
    // is set or inherited, which is shown as it is.
    const more = (each: Built): boolean =>
      underMore(style.kind, style.family, style.name, each.spec.path[0] ?? '');
    drawCrumb();
    for (const line of marks.querySelectorAll<HTMLElement>('.mark-row')) {
      line.classList.toggle('focused', line.dataset['mark'] === focusMark);
    }
    const group = shownGroup();
    setsTitle.textContent = `${group === undefined || part === 'table' ? displayName() : group} sets`;
    marksTitle.textContent = `Marks in ${displayName()}`;
    for (const each of headRows) each.update();

    let setCount = 0;
    let inheritedCount = 0;
    let unsetCount = 0;
    let moreCount = 0;
    const groups = new Map<string, HTMLOptionElement[]>();
    for (const each of built) {
      if (group !== undefined && each.spec.group !== group) {
        each.edit.node.hidden = true;
        each.inherited.hidden = true;
        each.unset.hidden = true;
        continue;
      }
      const state = each.state();
      const own = state.own !== undefined;
      if (own) adding.delete(each.id);
      const editing = own || adding.has(each.id);
      each.edit.update();
      each.edit.node.hidden = !editing;
      const fromBase = !editing && state.inherited !== undefined;
      each.inherited.hidden = !fromBase;
      if (fromBase) {
        each.inheritedValue.textContent = textOf(each.spec.type, state.inherited.value);
        each.inheritedFrom.textContent = `from ${state.inherited.from}`;
        each.inheritedFrom.title = `Select ${state.inherited.from}`;
      }
      const nobody = !editing && state.inherited === undefined;
      const hiddenMore = nobody && more(each);
      each.unset.hidden = !nobody || !showUnset || (hiddenMore && !showMore);
      if (editing) setCount += 1;
      if (fromBase) inheritedCount += 1;
      if (nobody) unsetCount += 1;
      if (hiddenMore) moreCount += 1;
      if (!editing) {
        const title = more(each) ? MORE_GROUP : each.spec.group;
        const list = groups.get(title) ?? [];
        list.push(option(each.id, each.spec.title));
        groups.set(title, list);
      }
    }
    // More is the last group of + Set a property.
    const moreOptions = groups.get(MORE_GROUP);
    if (moreOptions !== undefined) {
      groups.delete(MORE_GROUP);
      groups.set(MORE_GROUP, moreOptions);
    }
    moreToggle.hidden = !showUnset || moreCount === 0;
    moreToggle.textContent = showMore
      ? `Hide the ${String(moreCount)} more`
      : `More (${String(moreCount)})`;
    moreToggle.title =
      'Properties that styles of this kind seldom set; every one of them can still be set';
    moreToggle.setAttribute('aria-expanded', String(showMore));
    setsNone.hidden = setCount > 0;
    inheritedNone.hidden = inheritedCount > 0;
    setProperty.replaceChildren(
      option('', '+ Set a property'),
      ...[...groups].map(([title, options]) => {
        const group = el('optgroup');
        group.label = title;
        group.append(...options);
        return group;
      }),
    );
    setProperty.hidden = groups.size === 0;
    unsetToggle.hidden = unsetCount === 0;
    unsetToggle.textContent = showUnset
      ? `Hide the ${String(unsetCount)} properties nobody sets`
      : `Show the ${String(unsetCount)} ${unsetCount === 1 ? 'property' : 'properties'} nobody sets`;
    unsetToggle.setAttribute('aria-expanded', String(showUnset));

    marksSection.hidden = current.kind !== 'paragraph-style';
    for (const each of markRows) each();
    partsSection.hidden = current.kind !== 'table-style';
    for (const each of partRows) each();
    const count = usage?.[current.kind][current.name];
    uses.textContent =
      current.kind === 'cell-style'
        ? cellUsesText(cellValues[current.name] ?? [])
        : usesText(count);
    usesLink.hidden =
      openUses === undefined || count === undefined || count.blocks + count.inherited === 0;
  }

  return {
    show(entry, stylesheet, context = {}) {
      if (
        entry?.kind !== 'paragraph-style' &&
        entry?.kind !== 'character-style' &&
        entry?.kind !== 'table-style' &&
        entry?.kind !== 'break-style' &&
        entry?.kind !== 'note-style' &&
        entry?.kind !== 'cell-style'
      ) {
        current = undefined;
        builtKey = undefined;
        root.hidden = true;
        return false;
      }
      current = {
        stylesheet,
        name: entry.name as StyleName,
        family: entry.family,
        kind: entry.kind,
        builtIn: context.builtIn === true,
      };
      const key = `${entry.kind}:${entry.family}:${entry.name}:${String(current.builtIn)}`;
      if (builtKey !== key) {
        status.textContent = '';
        build();
        builtKey = key;
      }
      root.hidden = false;
      const focusChanged = focusMark !== context.mark;
      focusMark = current.kind === 'paragraph-style' ? context.mark : undefined;
      part = current.kind === 'table-style' ? (context.part ?? 'table') : 'table';
      drawOwnChecks(checks, `${current.kind}s.${current.name}`, context.checks ?? []);
      update();
      if (focusMark !== undefined && (focusChanged || context.openMark === true)) {
        // A cell of the marks grid (ADR 0107): its row, and with changes its properties, open.
        const line = marks.querySelector<HTMLElement>(`.mark-row[data-mark="${focusMark}"]`);
        const details = line?.nextElementSibling;
        if (context.openMark === true && details instanceof HTMLDetailsElement) details.open = true;
        line?.scrollIntoView({ block: 'nearest' });
      }
      return true;
    },
    setUsage(next, values) {
      usage = next;
      cellValues = values;
      update();
    },
    refused(message) {
      status.textContent = message;
      update();
    },
  };
}

import { NOTE_KINDS, isScriptMark, type Mark, type NoteKind } from './document.js';
import { isStyleName, type StyleName } from './style-name.js';
import {
  BUILT_IN_BREAK_STYLE,
  BUILT_IN_NOTE_STYLE,
  DEFAULT_BREAK_STYLE,
  DEFAULT_NOTE_STYLE,
  LEAD_IN,
  VARIANT_NAMES,
  type BreakStyle,
  type CellStyle,
  type ColorValue,
  type RowLook,
  type HeaderRow,
  type NoteStyle,
  type BandedRows,
  type ParagraphProps,
  type Stylesheet,
  type TableBorders,
  type TableStyle,
  type TextProps,
  type VariantMark,
  type VariantName,
} from './stylesheet.js';

export type InheritanceChain<T> =
  | { readonly ok: true; readonly chain: readonly T[] }
  | {
      readonly ok: false;
      readonly problem: 'unknown-style' | 'style-cycle';
      readonly name: StyleName;
    };

/** The style and its bases, root first. Fails on an unknown name or a cycle. */
export function inheritanceChain<T extends { readonly basedOn?: StyleName }>(
  styles: ReadonlyMap<StyleName, T>,
  name: StyleName,
): InheritanceChain<T> {
  const chain: T[] = [];
  const seen = new Set<StyleName>();
  let current: StyleName | undefined = name;
  while (current !== undefined) {
    if (seen.has(current)) return { ok: false, problem: 'style-cycle', name: current };
    seen.add(current);
    const style = styles.get(current);
    if (style === undefined) return { ok: false, problem: 'unknown-style', name: current };
    chain.unshift(style);
    current = style.basedOn;
  }
  return { ok: true, chain };
}

/**
 * The style and its bases, nearest first, as far as they go. Unlike `inheritanceChain` it never
 * fails: it stops before a name that is not a style or that it has seen, so an editor can still
 * show a stylesheet that validation rejects. Empty for an unknown name.
 */
export function styleLineage<T extends { readonly basedOn?: StyleName }>(
  styles: ReadonlyMap<StyleName, T>,
  name: StyleName,
): readonly { readonly name: StyleName; readonly style: T }[] {
  const lineage: { name: StyleName; style: T }[] = [];
  const seen = new Set<StyleName>();
  for (let next: StyleName | undefined = name; next !== undefined && !seen.has(next);) {
    seen.add(next);
    const style = styles.get(next);
    if (style === undefined) break;
    lineage.push({ name: next, style });
    next = style.basedOn;
  }
  return lineage;
}

/** What a style sets for one property itself, and what the nearest base that sets it gives. */
export interface PropertyState<V = unknown> {
  /** What the style sets itself; undefined when it sets nothing. */
  readonly own: V | undefined;
  /** The value of the nearest base that sets it, and which base that is. */
  readonly inherited: { readonly value: V; readonly from: StyleName } | undefined;
}

/**
 * Where a property of a style comes from (ADRs 0037, 0054). `read` gives the value a single style
 * declares, without its bases, such as `(style) => style.text.sizePt` or
 * `(style) => style.variants.strong`; anything but undefined counts as set, so a `null` that
 * switches a variant off is a value.
 */
export function propertyState<T extends { readonly basedOn?: StyleName }, V>(
  styles: ReadonlyMap<StyleName, T>,
  name: StyleName,
  read: (style: T) => V | undefined,
): PropertyState<V> {
  const [self, ...bases] = styleLineage(styles, name);
  const own = self === undefined ? undefined : read(self.style);
  for (const base of bases) {
    const value = read(base.style);
    if (value !== undefined) return { own, inherited: { value, from: base.name } };
  }
  return { own, inherited: undefined };
}

function merge<T extends object>(layers: readonly T[], empty: T): T {
  return layers.reduce<T>((merged, layer) => ({ ...merged, ...layer }), empty);
}

export interface ResolvedParagraphStyle {
  readonly name: StyleName;
  readonly text: TextProps;
  readonly paragraph: ParagraphProps;
  /** The marks this style allows and its lead-in (ADR 0189), with their extra properties. */
  readonly variants: Readonly<Partial<Record<VariantName, TextProps>>>;
}

/** A paragraph style with its bases applied, or undefined for an unknown name or a cycle. */
export function resolveParagraphStyle(
  stylesheet: Stylesheet,
  name: StyleName,
): ResolvedParagraphStyle | undefined {
  const result = inheritanceChain(stylesheet.paragraphStyles, name);
  if (!result.ok) return undefined;
  const variants = new Map<VariantName, TextProps>();
  for (const style of result.chain) {
    for (const mark of VARIANT_NAMES) {
      const declared = style.variants[mark];
      if (declared === undefined) continue;
      if (declared === null) variants.delete(mark);
      else variants.set(mark, { ...variants.get(mark), ...declared });
    }
  }
  return {
    name,
    text: merge(
      result.chain.map((style) => style.text),
      {},
    ),
    paragraph: merge(
      result.chain.map((style) => style.paragraph),
      {},
    ),
    variants: Object.fromEntries(variants),
  };
}

/** A character style's text properties with its bases applied. */
export function resolveCharacterStyle(
  stylesheet: Stylesheet,
  name: StyleName,
): TextProps | undefined {
  const result = inheritanceChain(stylesheet.characterStyles, name);
  return result.ok
    ? merge(
        result.chain.map((style) => style.text),
        {},
      )
    : undefined;
}

function mergeBorders(layers: readonly (TableBorders | undefined)[]): TableBorders | undefined {
  const defined = layers.filter((layer): layer is TableBorders => layer !== undefined);
  return defined.length === 0 ? undefined : merge(defined, {});
}

/** The header, group or footer row of a table style, property by property. */
function mergeRows(layers: readonly (HeaderRow | undefined)[]): HeaderRow | undefined {
  const defined = layers.filter((layer) => layer !== undefined);
  if (defined.length === 0) return undefined;
  return {
    ...merge(defined, { text: {} }),
    text: merge(
      defined.map((row) => row.text),
      {},
    ),
  };
}

export type ResolvedTableStyle = Omit<TableStyle, 'basedOn'> & { readonly name: StyleName };

/** A table style with its bases applied. Borders and the header row merge property by property. */
export function resolveTableStyle(
  stylesheet: Stylesheet,
  name: StyleName,
): ResolvedTableStyle | undefined {
  const result = inheritanceChain(stylesheet.tableStyles, name);
  if (!result.ok) return undefined;
  const border = mergeBorders(result.chain.map((style) => style.border));
  const headerRow = mergeRows(result.chain.map((style) => style.headerRow));
  const groupRow = mergeRows(result.chain.map((style) => style.groupRow));
  const footerRow = mergeRows(result.chain.map((style) => style.footerRow));
  const banded = result.chain
    .map((style) => style.bandedRows)
    .filter((layer): layer is BandedRows => layer !== undefined);
  const bandedRows = banded.length === 0 ? undefined : merge(banded, {});
  const padding = result.chain.map((style) => style.cellPaddingPt).filter((p) => p !== undefined);
  const cellPaddingPt = padding[padding.length - 1];
  const spaces = result.chain.map((style) => style.spaceAfterPt).filter((s) => s !== undefined);
  const spaceAfterPt = spaces[spaces.length - 1];
  const heights = result.chain.map((style) => style.fillHeightPt).filter((h) => h !== undefined);
  const fillHeightPt = heights[heights.length - 1];
  const widths = result.chain.map((style) => style.labelWidth).filter((w) => w !== undefined);
  const labelWidth = widths[widths.length - 1];
  const cellStyles = result.chain.map((style) => style.cellStyle).filter((s) => s !== undefined);
  const cellStyle = cellStyles[cellStyles.length - 1];
  return {
    name,
    ...(cellStyle !== undefined ? { cellStyle } : {}),
    ...(border !== undefined ? { border } : {}),
    ...(headerRow !== undefined ? { headerRow } : {}),
    ...(groupRow !== undefined ? { groupRow } : {}),
    ...(footerRow !== undefined ? { footerRow } : {}),
    ...(bandedRows !== undefined ? { bandedRows } : {}),
    ...(cellPaddingPt !== undefined ? { cellPaddingPt } : {}),
    ...(spaceAfterPt !== undefined ? { spaceAfterPt } : {}),
    ...(fillHeightPt !== undefined ? { fillHeightPt } : {}),
    ...(labelWidth !== undefined ? { labelWidth } : {}),
  };
}

/** The look of a marked row of a table style (ADR 0184): bold unless the style says otherwise. */
export const rowLook = (
  style: Pick<TableStyle, 'groupRow' | 'footerRow'> | undefined,
  row: 'groupRow' | 'footerRow',
): RowLook => ({
  ...style?.[row],
  text: { bold: true, ...style?.[row]?.text },
});

/**
 * The break styles of a stylesheet (ADR 0117), with the built-in `break` when it declares none of
 * that name.
 */
export function breakStyles(stylesheet: Stylesheet): ReadonlyMap<StyleName, BreakStyle> {
  const declared = stylesheet.breakStyles ?? new Map<StyleName, BreakStyle>();
  if (declared.has(DEFAULT_BREAK_STYLE)) return declared;
  return new Map([[DEFAULT_BREAK_STYLE, BUILT_IN_BREAK_STYLE], ...declared]);
}

export type ResolvedBreakStyle = Omit<BreakStyle, 'basedOn'> & { readonly name: StyleName };

/** A break style with its bases applied; each property is taken from the nearest style that sets it. */
export function resolveBreakStyle(
  stylesheet: Stylesheet,
  name: StyleName,
): ResolvedBreakStyle | undefined {
  const result = inheritanceChain(breakStyles(stylesheet), name);
  if (!result.ok) return undefined;
  const last = <K extends keyof BreakStyle>(key: K): BreakStyle[K] | undefined =>
    result.chain
      .map((style) => style[key])
      .filter((value) => value !== undefined)
      .at(-1);
  const label = last('label');
  const paragraphStyle = last('paragraphStyle');
  const text = last('text');
  const rule = last('rule');
  return {
    name,
    ...(label !== undefined ? { label } : {}),
    ...(paragraphStyle !== undefined ? { paragraphStyle } : {}),
    ...(text !== undefined ? { text } : {}),
    ...(rule !== undefined ? { rule } : {}),
  };
}

/**
 * The note styles of a stylesheet (ADR 0157), with the built-in `note` when it declares none of
 * that name.
 */
export function noteStyles(stylesheet: Stylesheet): ReadonlyMap<StyleName, NoteStyle> {
  const declared = stylesheet.noteStyles ?? new Map<StyleName, NoteStyle>();
  if (declared.has(DEFAULT_NOTE_STYLE)) return declared;
  return new Map([[DEFAULT_NOTE_STYLE, BUILT_IN_NOTE_STYLE], ...declared]);
}

/** The name of the style of a kind of note, which is that of the kind. */
export const noteStyleName = (kind: NoteKind): StyleName => {
  if (!isStyleName(kind)) throw new Error(`${kind} is no style name.`);
  return kind;
};

/**
 * The note styles as the style editor lists them (B-435): those of the stylesheet, and each kind it
 * has no style for, as the style it is drawn with, `note`, under its own word.
 */
export function noteStylesOfKinds(stylesheet: Stylesheet): ReadonlyMap<StyleName, NoteStyle> {
  const styles = new Map(noteStyles(stylesheet));
  for (const kind of NOTE_KINDS) {
    const name = noteStyleName(kind);
    if (!styles.has(name)) {
      styles.set(name, { label: noteKindLabel(kind), basedOn: DEFAULT_NOTE_STYLE });
    }
  }
  return styles;
}

/** The word that heads a note of a kind when its style gives no label of its own. */
export function noteKindLabel(kind: NoteKind): string {
  return kind.charAt(0).toUpperCase() + kind.slice(1);
}

export type ResolvedNoteStyle = Omit<NoteStyle, 'basedOn' | 'label' | 'suppress'> & {
  readonly name: StyleName;
  /** The word that heads the note. */
  readonly label: string;
};

/**
 * The frame of a note: the style named in its annotation, else the style of its kind, else `note`,
 * with its bases applied. The label is the style's own when the style is the kind's or the one
 * named; a kind drawn with `note` keeps its own word, so a warning still says "Warning".
 */
export function resolveNoteStyle(
  stylesheet: Stylesheet,
  kind: NoteKind,
  style?: StyleName,
): ResolvedNoteStyle {
  const styles = noteStyles(stylesheet);
  const own = style !== undefined && styles.has(style) ? style : undefined;
  const ofKind = [...styles.keys()].find((name) => String(name) === kind);
  const name = own ?? ofKind ?? DEFAULT_NOTE_STYLE;
  const result = inheritanceChain(styles, name);
  const chain = result.ok ? result.chain : [BUILT_IN_NOTE_STYLE];
  const last = <K extends keyof NoteStyle>(key: K): NoteStyle[K] | undefined =>
    chain
      .map((entry) => entry[key])
      .filter((value) => value !== undefined)
      .at(-1);
  const keepsLabel = own !== undefined || ofKind !== undefined;
  const border = last('border');
  const background = last('background');
  const paddingPt = last('paddingPt');
  const labelStyle = last('labelStyle');
  const paragraphStyle = last('paragraphStyle');
  const spaceAfterPt = last('spaceAfterPt');
  return {
    name,
    label: (keepsLabel ? last('label') : undefined) ?? noteKindLabel(kind),
    ...(border !== undefined ? { border } : {}),
    ...(background !== undefined ? { background } : {}),
    ...(paddingPt !== undefined ? { paddingPt } : {}),
    ...(labelStyle !== undefined ? { labelStyle } : {}),
    ...(paragraphStyle !== undefined ? { paragraphStyle } : {}),
    ...(spaceAfterPt !== undefined ? { spaceAfterPt } : {}),
  };
}

/** The background and the character style of a cell style through its bases (ADR 0181). */
export function resolveCellStyle(
  { cellStyles = new Map() }: Pick<Stylesheet, 'cellStyles'>,
  name: StyleName,
): Pick<CellStyle, 'background' | 'textStyle'> | undefined {
  const result = inheritanceChain(cellStyles, name);
  if (!result.ok) return undefined;
  let background: ColorValue | undefined;
  let textStyle: StyleName | undefined;
  for (const style of result.chain) {
    background = style.background ?? background;
    textStyle = style.textStyle ?? textStyle;
  }
  return {
    ...(background !== undefined ? { background } : {}),
    ...(textStyle !== undefined ? { textStyle } : {}),
  };
}

/** Whether a paragraph style decides about a mark; character styles and scripts are always allowed. */
export function isVariantMark(type: Mark['type']): type is VariantMark {
  return type !== 'style' && !isScriptMark(type);
}

/** Whether a paragraph style offers a mark. The editor must refuse a mark that is not allowed. */
export function markAllowed(stylesheet: Stylesheet, style: StyleName, mark: VariantMark): boolean {
  return resolveParagraphStyle(stylesheet, style)?.variants[mark] !== undefined;
}

/**
 * The text properties of a run: the paragraph style's, then `base` if given (properties that a
 * container such as a table header row adds to the paragraph style), then the variant of each
 * mark, then each character style. Marks that the paragraph style does not allow add nothing. In
 * a lead-in the variant `lead-in`, where there is one, stands in for `strong` (ADR 0189).
 */
export function resolveTextProps(
  stylesheet: Stylesheet,
  paragraphStyle: StyleName,
  marks: readonly Mark[],
  base: TextProps = {},
  inLeadIn = false,
): TextProps | undefined {
  const paragraph = resolveParagraphStyle(stylesheet, paragraphStyle);
  if (paragraph === undefined) return undefined;
  let props = { ...paragraph.text, ...base };
  for (const mark of marks) {
    if (!isVariantMark(mark.type)) continue;
    const leadIn = inLeadIn && mark.type === 'strong' ? paragraph.variants[LEAD_IN] : undefined;
    props = { ...props, ...(leadIn ?? paragraph.variants[mark.type]) };
  }
  for (const mark of marks) {
    if (mark.type === 'style') {
      props = { ...props, ...resolveCharacterStyle(stylesheet, mark.name) };
    }
  }
  return props;
}

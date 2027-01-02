import {
  BODY_STYLE,
  CAPTION_STYLE,
  NOTE_KINDS,
  breakStyles,
  resolveBreakStyle,
  noteStyles,
  resolveCellStyle,
  resolveNoteStyle,
  resolveCharacterStyle,
  resolveParagraphStyle,
  resolveTableStyle,
  DEFAULT_FILL_HEIGHT_PT,
  rowLook,
  validateStylesheet,
  LEAD_IN,
  SCRIPT_MARKS,
  VARIANT_MARKS,
  type ColorValue,
  type Diagnostic,
  type FontValue,
  type ParagraphProps,
  type StyleName,
  type Stylesheet,
  type TextProps,
} from '@stanza/core';
import {
  BREAK_CLASS,
  CAPTION_ATTRIBUTE,
  FILL_CELL_CLASS,
  FOOTER_ROW_CLASS,
  GROUP_CELL_CLASS,
  GROUP_ROW_CLASS,
  FORM_LABEL_CLASS,
  FORM_VALUE_CLASS,
  LIST_CLASS,
  RECORD_FIELDS_CLASS,
  RECORD_LABEL_CLASS,
  SCOPE_CLASS,
  breakClass,
  characterClass,
  listItemClass,
  LEAD_IN_CLASS,
  markClass,
  noteClass,
  LABEL_WIDTH_VARIABLE,
  cellClass,
  paragraphClass,
  tableClass,
} from './class-names.js';

/**
 * The width of the label column of a list of fields drawn as a key-value table (ADR 0118), which
 * the editor works out from the labels of the record type (ADR 0182).
 */
const RECORD_LABEL_WIDTH = `var(${LABEL_WIDTH_VARIABLE}, 30%)`;

export interface CssOptions {
  /** The class of the editor root that every rule is scoped to. Defaults to `stanza-document`. */
  readonly scopeClass?: string;
}

export interface CssResult {
  /** Undefined when the stylesheet has errors. */
  readonly css: string | undefined;
  readonly diagnostics: readonly Diagnostic[];
}

/** Declarations in the order they were first set; setting a name again changes its value. */
type Declarations = Map<string, string>;

/** The strong text of a lead-in, which the class is on or in (ADR 0189). */
const LEAD_IN_TEXT = `.${LEAD_IN_CLASS}, :has(.${LEAD_IN_CLASS})`;

const CLASS_NAME = /^[A-Za-z_][A-Za-z0-9_-]*$/;

/** The paper that the editor shows, whatever the theme of the host. */
const PAPER = new Map([
  ['background-color', '#FFFFFF'],
  ['color', '#000000'],
  ['font-size', '11pt'],
]);

const number = (value: number): string => String(Math.round(value * 1000) / 1000);
const pt = (value: number): string => (value === 0 ? '0' : `${number(value)}pt`);

/** A CSS string with everything that could end it or the style element written as an escape. */
function cssString(text: string): string {
  const escaped = Array.from(text)
    .map((char) => {
      const code = char.codePointAt(0) ?? 0;
      const unsafe = code < 0x20 || code === 0x7f || '\\"<>&'.includes(char);
      return unsafe ? `\\${code.toString(16)} ` : char;
    })
    .join('');
  return `"${escaped}"`;
}

const hasErrors = (diagnostics: readonly Diagnostic[]): boolean =>
  diagnostics.some((diagnostic) => diagnostic.severity === 'error');

class Compiler {
  constructor(
    private readonly stylesheet: Stylesheet,
    private readonly scope: string,
  ) {}

  private color(value: ColorValue): string | undefined {
    return value.kind === 'hex' ? value.hex : this.stylesheet.tokens.colors.get(value.name);
  }

  private fonts(value: FontValue): readonly string[] | undefined {
    return value.kind === 'families'
      ? value.families
      : this.stylesheet.tokens.fonts.get(value.name);
  }

  private text(props: TextProps, into: Declarations): void {
    const families = props.font === undefined ? undefined : this.fonts(props.font);
    if (families !== undefined) into.set('font-family', families.map(cssString).join(', '));
    if (props.sizePt !== undefined) into.set('font-size', pt(props.sizePt));
    if (props.bold !== undefined) into.set('font-weight', props.bold ? '700' : '400');
    if (props.italic !== undefined) into.set('font-style', props.italic ? 'italic' : 'normal');
    if (props.underline !== undefined) {
      into.set('text-decoration', props.underline ? 'underline' : 'none');
    }
    if (props.capitals !== undefined) {
      into.set('text-transform', props.capitals === 'all' ? 'uppercase' : 'none');
      into.set('font-variant-caps', props.capitals === 'small' ? 'small-caps' : 'normal');
    }
    const color = props.color === undefined ? undefined : this.color(props.color);
    if (color !== undefined) into.set('color', color);
    const highlight = props.highlight === undefined ? undefined : this.color(props.highlight);
    if (highlight !== undefined) into.set('background-color', highlight);
  }

  private paragraph(props: ParagraphProps, into: Declarations, firstLine: boolean): void {
    if (props.spaceBeforePt !== undefined) into.set('margin-top', pt(props.spaceBeforePt));
    if (props.spaceAfterPt !== undefined) into.set('margin-bottom', pt(props.spaceAfterPt));
    if (props.indentLeftPt !== undefined) into.set('margin-left', pt(props.indentLeftPt));
    if (firstLine && props.firstLineIndentPt !== undefined) {
      into.set('text-indent', pt(props.firstLineIndentPt));
    }
    const spacing = props.lineSpacing;
    if (spacing !== undefined) {
      into.set(
        'line-height',
        spacing.rule === 'multiple' ? number(spacing.factor) : pt(spacing.pt),
      );
    }
    if (props.alignment !== undefined) into.set('text-align', props.alignment);
    const background = props.background === undefined ? undefined : this.color(props.background);
    if (background !== undefined) into.set('background-color', background);
  }

  private rule(selectors: readonly string[], declarations: Declarations): string {
    const lines = [...declarations].map(([name, value]) => `  ${name}: ${value};`);
    const list = selectors.map((selector) => `.${this.scope} ${selector}`).join(',\n');
    return `${list} {\n${lines.join('\n')}\n}`;
  }

  /** What a browser would otherwise add to a block, so that only the style decides. */
  private blockReset(listItem: boolean): Declarations {
    const reset: Declarations = new Map([
      ['margin-top', '0'],
      ['margin-bottom', '0'],
      ['margin-left', '0'],
    ]);
    // Outside markers already give a list item its hanging indent.
    if (!listItem) reset.set('text-indent', '0');
    reset.set('font-size', 'inherit');
    reset.set('font-weight', '400');
    reset.set('font-style', 'normal');
    return reset;
  }

  /**
   * The properties of a record as lines (ADR 0180): the label hangs to the left of the value, in the
   * indent of the paragraph style. One that is wider than the indent pushes the value along on its
   * first line, and the next lines are back in the column.
   */
  private recordLineRules(): string[] {
    const { recordFields } = this.stylesheet;
    if (recordFields === undefined) return [];
    const style = resolveParagraphStyle(this.stylesheet, recordFields.style);
    if (style === undefined) return [];
    const hanging = Math.max(0, -(style.paragraph.firstLineIndentPt ?? 0));
    const fields = `.${RECORD_FIELDS_CLASS}`;
    const line = this.blockReset(false);
    this.text(style.text, line);
    this.paragraph(style.paragraph, line, false);
    // Its own box, so that the label stays within the line.
    line.set('display', 'flow-root');
    line.set('position', 'relative');
    line.set('min-height', '1lh');
    const label: Declarations = new Map([
      ['float', 'left'],
      ['box-sizing', 'border-box'],
      ['min-width', pt(hanging)],
      ['margin-left', pt(-hanging)],
      ['padding-right', '0.5em'],
    ]);
    const look =
      recordFields.label === undefined
        ? undefined
        : resolveCharacterStyle(this.stylesheet, recordFields.label);
    if (look !== undefined) this.text(look, label);
    const list: Declarations = new Map([
      ['list-style', 'none'],
      ['margin', '0'],
      ['padding', '0'],
      ['border', '0'],
    ]);
    return [
      this.rule([fields], list),
      this.rule([`${fields} > li`], line),
      ...(style.paragraph.spaceBetweenSame === false
        ? this.close([`${fields} > li + li`], [`${fields} > li:has(+ li)`])
        : []),
      this.rule([`${fields} .${RECORD_LABEL_CLASS}`], label),
      // A line has no cell to color: the value keeps the character style of its cell style alone.
      ...[...(this.stylesheet.cellStyles ?? new Map()).keys()].map((name: StyleName) =>
        this.rule([`${fields} .${cellClass(name)}`], new Map([['background-image', 'none']])),
      ),
    ];
  }

  /**
   * A cell whose value has a cell style (ADR 0181). Its color is drawn as an image, which lies over
   * the background that the header column or a banded row gives the cell, whichever rule that is.
   * Its text is in a paragraph, whose own style would else win.
   */
  private cellRules(name: StyleName): string[] {
    const style = resolveCellStyle(this.stylesheet, name);
    if (style === undefined) return [];
    const rules: string[] = [];
    const selector = `.${cellClass(name)}`;
    const color = style.background === undefined ? undefined : this.color(style.background);
    if (color !== undefined) {
      const image = `linear-gradient(${color}, ${color})`;
      rules.push(this.rule([selector], new Map([['background-image', image]])));
    }
    const look =
      style.textStyle === undefined
        ? undefined
        : resolveCharacterStyle(this.stylesheet, style.textStyle);
    if (look !== undefined) {
      const text: Declarations = new Map();
      this.text(look, text);
      if (text.size > 0) rules.push(this.rule([selector, `${selector} > p`], text));
    }
    return rules;
  }

  private paragraphRules(name: StyleName): string[] {
    const style = resolveParagraphStyle(this.stylesheet, name);
    if (style === undefined) return [];
    const rules: string[] = [];
    for (const listItem of [false, true]) {
      const declarations = this.blockReset(listItem);
      this.text(style.text, declarations);
      this.paragraph(style.paragraph, declarations, !listItem);
      const selector = `.${listItem ? listItemClass(name) : paragraphClass(name)}`;
      rules.push(this.rule([selector], declarations));
    }
    if (style.paragraph.spaceBetweenSame === false) rules.push(...this.closeRules(name));
    for (const mark of VARIANT_MARKS) {
      const variant = style.variants[mark];
      if (variant === undefined) continue;
      const declarations: Declarations = new Map();
      this.text(variant, declarations);
      if (declarations.size === 0) continue;
      const plain = mark === 'strong' && style.variants[LEAD_IN] !== undefined;
      const within = (cls: string): string =>
        `.${cls} .${markClass(mark)}${plain ? `:not(${LEAD_IN_TEXT})` : ''}`;
      rules.push(
        this.rule([within(paragraphClass(name)), within(listItemClass(name))], declarations),
      );
    }
    const leadIn = style.variants[LEAD_IN];
    if (leadIn !== undefined) {
      // In place of the look of strong (ADR 0189), and of the bold that a browser gives it.
      const declarations: Declarations = new Map([['font-weight', 'inherit']]);
      this.text(leadIn, declarations);
      const within = (cls: string): string => `.${cls} .${markClass('strong')}:is(${LEAD_IN_TEXT})`;
      rules.push(
        this.rule([within(paragraphClass(name)), within(listItemClass(name))], declarations),
      );
    }
    return rules;
  }

  /**
   * No space between two paragraphs in a row in a style (ADR 0183): not under the first, nor above
   * the second. An item of a list has its spacing on the item, which also holds the lists in it.
   */
  private closeRules(name: StyleName): string[] {
    const text = `.${paragraphClass(name)}`;
    const item = `.${listItemClass(name)}`;
    return this.close(
      [`${text} + ${text}`, `${item} + ${item}`, `${item} > * > ${item}:first-child`],
      [
        `${text}:has(+ ${text})`,
        `${item}:has(+ ${item})`,
        // The last item of a list in an item, when an item comes after that one.
        `${item}:has(+ ${item}) ${item}:last-child`,
      ],
    );
  }

  /** The paragraphs without the space above them, and those without the space under them. */
  private close(above: readonly string[], below: readonly string[]): string[] {
    return [
      this.rule(above, new Map([['margin-top', '0']])),
      this.rule(below, new Map([['margin-bottom', '0']])),
    ];
  }

  private characterRule(name: StyleName): string[] {
    const props = resolveCharacterStyle(this.stylesheet, name);
    if (props === undefined) return [];
    const declarations: Declarations = new Map();
    this.text(props, declarations);
    return declarations.size === 0 ? [] : [this.rule([`.${characterClass(name)}`], declarations)];
  }

  private tableRules(name: StyleName): string[] {
    const style = resolveTableStyle(this.stylesheet, name);
    if (style === undefined) return [];
    const table = `.${tableClass(name)}`;
    const border = (width: number, color: ColorValue): string | undefined => {
      const value = this.color(color);
      return value === undefined ? undefined : `${pt(width)} solid ${value}`;
    };
    const rules: string[] = [];
    const whole: Declarations = new Map([
      ['border-collapse', 'collapse'],
      ['width', '100%'],
    ]);
    const { outer, insideHorizontal, insideVertical } = style.border ?? {};
    const outerBorder = outer === undefined ? undefined : border(outer.widthPt, outer.color);
    if (outerBorder !== undefined) whole.set('border', outerBorder);
    // The space under the table, or under its caption below it (ADR 0149); margins overlap with
    // the space before of the next paragraph, as the build takes the larger of the two.
    if (style.spaceAfterPt !== undefined) whole.set('margin-bottom', pt(style.spaceAfterPt));
    rules.push(this.rule([table], whole));
    if (style.spaceAfterPt !== undefined) {
      const below = `p[${CAPTION_ATTRIBUTE}="below"]`;
      rules.push(this.rule([`${table}:has(+ ${below})`], new Map([['margin-bottom', '0']])));
      const caption = resolveParagraphStyle(this.stylesheet, CAPTION_STYLE)?.paragraph.spaceAfterPt;
      rules.push(
        this.rule(
          [`${table} + ${below}`],
          new Map([['margin-bottom', pt(Math.max(caption ?? 0, style.spaceAfterPt))]]),
        ),
      );
    }

    const horizontal =
      insideHorizontal === undefined
        ? undefined
        : border(insideHorizontal.widthPt, insideHorizontal.color);
    if (horizontal !== undefined) {
      rules.push(this.rule([`${table} tr + tr > *`], new Map([['border-top', horizontal]])));
    }
    const vertical =
      insideVertical === undefined
        ? undefined
        : border(insideVertical.widthPt, insideVertical.color);
    if (vertical !== undefined) {
      rules.push(this.rule([`${table} tr > * + *`], new Map([['border-left', vertical]])));
      // The rows under a merged cell start with their second cell, which has no line on its left.
      rules.push(
        this.rule([`${table} td.${GROUP_CELL_CLASS}`], new Map([['border-right', vertical]])),
      );
    }

    // A browser makes header cells bold and centred, which only the style may do.
    const cells: Declarations = new Map([
      ['padding', pt(style.cellPaddingPt ?? 0)],
      ['text-align', 'left'],
      ['vertical-align', 'top'],
      ['font-weight', '400'],
    ]);
    rules.push(this.rule([`${table} th`, `${table} td`], cells));
    // A cell to fill in by hand is as tall as the fill height (ADR 0172); a cell's height is its
    // least height, so a row with text in another cell can still grow.
    rules.push(
      this.rule(
        [`${table} td.${FILL_CELL_CLASS}`],
        new Map([['height', pt(style.fillHeightPt ?? DEFAULT_FILL_HEIGHT_PT)]]),
      ),
    );
    // The header cells: those of the header row, and the labels of a form (ADR 0113), whose first
    // value is in the header row of the table but is drawn as a body cell.
    const headerCells = [
      `${table} th:not(.${FORM_VALUE_CLASS})`,
      `${table} td.${FORM_LABEL_CLASS}`,
    ];

    const header: Declarations = new Map([['font-weight', '400']]);
    if (style.headerRow !== undefined) {
      this.text(style.headerRow.text, header);
      const background =
        style.headerRow.background === undefined
          ? undefined
          : this.color(style.headerRow.background);
      if (background !== undefined) header.set('background-color', background);
    }
    rules.push(this.rule(headerCells, header));
    // The blocks of a header cell have the reset of their own class, so they take the header text
    // from this rule, which is more specific, and not from the cell they are in.
    const headerText: Declarations = new Map();
    if (style.headerRow !== undefined) this.text(style.headerRow.text, headerText);
    if (headerText.size > 0) {
      rules.push(
        this.rule(
          headerCells.flatMap((cell) => [`${cell} p`, `${cell} li`]),
          headerText,
        ),
      );
    }
    // The header row is not counted: the first body row is odd, as in a Word table style band. A
    // row that only starts with a header cell, as in a form or a key-value view (ADRs 0111, 0113),
    // is a body row.
    const headerRow = `tr:first-child > th:last-child:not(.${FORM_VALUE_CLASS})`;
    const headed = `${table}:has(${headerRow})`;
    const headless = `${table}:not(:has(${headerRow}))`;
    const band = (color: ColorValue | undefined, headedRow: string, headlessRow: string): void => {
      const value = color === undefined ? undefined : this.color(color);
      if (value === undefined) return;
      rules.push(
        this.rule(
          [
            `${headed} tr:nth-child(${headedRow}) > td`,
            `${headless} tr:nth-child(${headlessRow}) > td`,
          ],
          new Map([['background-color', value]]),
        ),
      );
    };
    band(style.bandedRows?.odd, 'even', 'odd');
    band(style.bandedRows?.even, 'odd', 'even');
    // A group row or a footer row (ADR 0184) goes over the bands, which count it as a row, as Word
    // does.
    for (const [marked, row] of [
      [GROUP_ROW_CLASS, 'groupRow'],
      [FOOTER_ROW_CLASS, 'footerRow'],
    ] as const) {
      const look = rowLook(style, row);
      const text: Declarations = new Map();
      this.text(look.text, text);
      const cell = `td.${marked}`;
      rules.push(
        this.rule([`${table} ${cell}`, `${table} ${cell} p`, `${table} ${cell} li`], text),
      );
      const color = look.background === undefined ? undefined : this.color(look.background);
      if (color === undefined) continue;
      rules.push(
        this.rule(
          [`${headed} tr > ${cell}`, `${headless} tr > ${cell}`],
          new Map([['background-color', color]]),
        ),
      );
    }

    if (this.stylesheet.recordFields !== undefined) return rules;
    // The list of fields of a record in a section (ADR 0118) is drawn as a key-value table: a row
    // per item, the label of its field in a header column and the value beside it.
    const fields = `${table}.${RECORD_FIELDS_CLASS}`;
    const padding = pt(style.cellPaddingPt ?? 0);
    // The space and the indent that a browser gives a list would push it out of the margins (B-474).
    const list: Declarations = new Map([
      ['list-style', 'none'],
      ['box-sizing', 'border-box'],
      ['margin-top', '0'],
      ...(style.spaceAfterPt === undefined ? [['margin-bottom', '0'] as const] : []),
      ['padding', '0'],
    ]);
    if (outerBorder !== undefined) list.set('border', outerBorder);
    rules.push(this.rule([fields], list));
    // A line holds its text and its label (ADR 0137); the label stands in the column on the left.
    rules.push(
      this.rule(
        [`${fields} > li`],
        new Map([
          ['position', 'relative'],
          ['margin-left', '0'],
          ['padding', padding],
          ['padding-left', `calc(${RECORD_LABEL_WIDTH} + ${padding})`],
          ['text-indent', '0'],
          // The label is beside the text, so a line with an empty value, such as a new one, would
          // have no height of its own (B-390).
          ['min-height', '1lh'],
        ]),
      ),
    );
    if (horizontal !== undefined) {
      rules.push(this.rule([`${fields} > li + li`], new Map([['border-top', horizontal]])));
    }
    const label: Declarations = new Map([
      ['position', 'absolute'],
      ['top', '0'],
      ['bottom', '0'],
      ['left', '0'],
      ['width', RECORD_LABEL_WIDTH],
      ['box-sizing', 'border-box'],
      ['padding', padding],
      ['overflow', 'hidden'],
      ...header,
    ]);
    if (vertical !== undefined) label.set('border-right', vertical);
    rules.push(this.rule([`${fields} .${RECORD_LABEL_CLASS}`], label));
    return rules;
  }

  /**
   * A break (ADR 0117): the empty line of its paragraph style, with that style's space before and
   * after, and its text centred in it, or its rule across the middle.
   */
  private breakRules(name: StyleName): string[] {
    const style = resolveBreakStyle(this.stylesheet, name);
    const line = resolveParagraphStyle(this.stylesheet, style?.paragraphStyle ?? BODY_STYLE);
    if (style === undefined || line === undefined) return [];
    const selector = `.${breakClass(name)}`;
    const declarations = this.blockReset(false);
    this.text(line.text, declarations);
    this.paragraph(line.paragraph, declarations, false);
    declarations.set('height', '1lh');
    const rules = [this.rule([selector], declarations)];
    const color = style.rule === undefined ? undefined : this.color(style.rule.color);
    if (style.rule !== undefined && color !== undefined) {
      const gradient = `linear-gradient(${color}, ${color}) center / 100% ${pt(style.rule.widthPt)} no-repeat`;
      rules.push(
        this.rule(
          [`${selector}::before`],
          new Map([
            ['content', '""'],
            ['display', 'block'],
            ['height', '100%'],
            ['background', gradient],
          ]),
        ),
      );
    } else if (style.text !== undefined) {
      // On the paper, so that a line drawn behind it by the editor stops at the text.
      rules.push(
        this.rule(
          [`${selector}::before`],
          new Map([
            ['content', cssString(style.text)],
            ['display', 'block'],
            ['width', 'fit-content'],
            ['margin', '0 auto'],
            ['padding', '0 0.5em'],
            ['background-color', PAPER.get('background-color') ?? '#FFFFFF'],
          ]),
        ),
      );
    }
    return rules;
  }

  /**
   * The frame of a note of a kind (ADR 0157), from the note style it is drawn with: the border all
   * round, the background, the padding and the space under it, and the label that heads it in its
   * character style, or bold.
   */
  private noteRules(kind: (typeof NOTE_KINDS)[number], own?: StyleName): string[] {
    const style = resolveNoteStyle(this.stylesheet, kind, own);
    const selector = `.${noteClass(own ?? kind)}`;
    const frame: Declarations = new Map();
    const color = style.border === undefined ? undefined : this.color(style.border.color);
    if (style.border !== undefined && color !== undefined) {
      frame.set('border', `${pt(style.border.widthPt)} solid ${color}`);
    }
    const background = style.background === undefined ? undefined : this.color(style.background);
    if (background !== undefined) frame.set('background', background);
    if (style.paddingPt !== undefined) frame.set('padding', pt(style.paddingPt));
    if (style.spaceAfterPt !== undefined) frame.set('margin-bottom', pt(style.spaceAfterPt));
    const label: Declarations = new Map([['content', cssString(style.label)]]);
    const labelText =
      style.labelStyle === undefined
        ? undefined
        : resolveCharacterStyle(this.stylesheet, style.labelStyle);
    // The label is a line of the note's text, as in the DOCX, before its own look.
    const line = resolveParagraphStyle(this.stylesheet, style.paragraphStyle ?? BODY_STYLE);
    if (line !== undefined) this.text(line.text, label);
    if (labelText === undefined) label.set('font-weight', '700');
    else this.text(labelText, label);
    return [this.rule([selector], frame), this.rule([`${selector}::before`], label)];
  }

  compile(): string {
    const root = [...PAPER].map(([name, value]) => `  ${name}: ${value};`).join('\n');
    const rules: string[] = [
      `.${this.scope} {\n${root}\n}`,
      this.rule(
        [`.${LIST_CLASS}`],
        new Map([
          ['margin', '0'],
          ['padding', '0'],
        ]),
      ),
      // Raised and lowered text as Word draws it, which leaves the height of the line alone (ADR 0213).
      ...SCRIPT_MARKS.map((mark) =>
        this.rule(
          [`.${markClass(mark)}`],
          new Map([
            ['font-size', '0.65em'],
            ['line-height', '0'],
            ['vertical-align', mark === 'subscript' ? 'sub' : 'super'],
          ]),
        ),
      ),
      // A browser draws an `hr` as an inset line; a break draws only what its style says.
      this.rule(
        [`.${BREAK_CLASS}`],
        new Map([
          ['display', 'block'],
          ['border', '0'],
          ['padding', '0'],
          ['color', 'inherit'],
          ['overflow', 'visible'],
        ]),
      ),
    ];
    for (const name of this.stylesheet.paragraphStyles.keys())
      rules.push(...this.paragraphRules(name));
    for (const name of this.stylesheet.characterStyles.keys())
      rules.push(...this.characterRule(name));
    for (const name of this.stylesheet.tableStyles.keys()) rules.push(...this.tableRules(name));
    for (const name of this.stylesheet.cellStyles?.keys() ?? [])
      rules.push(...this.cellRules(name));
    rules.push(...this.recordLineRules());
    for (const name of breakStyles(this.stylesheet).keys()) rules.push(...this.breakRules(name));
    for (const kind of NOTE_KINDS) rules.push(...this.noteRules(kind));
    // A style that a note names in its annotation, after those of the kinds, which it wins over.
    for (const name of noteStyles(this.stylesheet).keys()) {
      if (!NOTE_KINDS.some((kind) => kind === name)) rules.push(...this.noteRules('note', name));
    }
    return `${rules.join('\n\n')}\n`;
  }
}

/**
 * Compiles a validated stylesheet to CSS for the editor (ADR 0021). Every rule is scoped to one
 * root class and written against the class names of `class-names.ts`. The result is a pure
 * function of the stylesheet, so the same input gives the same text.
 */
export function compileStylesheetToCss(
  stylesheet: Stylesheet,
  options: CssOptions = {},
): CssResult {
  const scope = options.scopeClass ?? SCOPE_CLASS;
  if (!CLASS_NAME.test(scope)) {
    return {
      css: undefined,
      diagnostics: [
        {
          severity: 'error',
          code: 'invalid-scope-class',
          message: `The scope "${scope}" is not a class name.`,
        },
      ],
    };
  }
  const diagnostics = validateStylesheet(stylesheet);
  if (hasErrors(diagnostics)) return { css: undefined, diagnostics };
  return { css: new Compiler(stylesheet, scope).compile(), diagnostics };
}

import { isCheck } from './check-codes.js';
import type { Diagnostic } from './diagnostic.js';
import { BODY_STYLE, CODE_STYLE, LIST_STYLES, defaultHeadingStyle } from './default-styles.js';
import { hasTitleMatter } from './page-template.js';
import {
  breakStyles,
  resolveParagraphStyle,
  resolveTableStyle,
  styleLineage,
} from './style-resolution.js';
import { comesWithWord } from './word-fonts.js';
import type { StyleName } from './style-name.js';
import { LEAD_IN } from './stylesheet.js';
import type {
  ColorValue,
  CoverEntry,
  CoverGrid,
  FontValue,
  Stylesheet,
  StyleSuppressions,
  TextProps,
} from './stylesheet.js';

/**
 * Checks of how a stylesheet looks (ADR 0130): styles that invite the habits of a word processor,
 * such as body paragraphs with no space between them or a heading that looks like body text. Each
 * is a warning at the property to set, and a style can suppress one with a reason.
 */

/** What a paragraph style is for: the reserved style it is based on, the nearest first. */
type Role = 'heading' | 'code' | 'list' | 'body';

const HEADINGS: readonly StyleName[] = [1, 2, 3, 4, 5, 6].map(defaultHeadingStyle);

const ROLES = new Map<StyleName, Role>([
  ...HEADINGS.map((name) => [name, 'heading'] as const),
  [CODE_STYLE, 'code'],
  [LIST_STYLES.bulleted, 'list'],
  [LIST_STYLES.numbered, 'list'],
  [BODY_STYLE, 'body'],
]);

/** Fonts whose letters all have one width, besides those named so. */
const MONOSPACE = new Set(
  [
    'Andale Mono',
    'Consolas',
    'Courier',
    'Courier New',
    'Hack',
    'Inconsolata',
    'Lucida Console',
    'Menlo',
    'Monaco',
    'OCR A Extended',
    'SF Mono',
    'monospace',
  ].map((family) => family.toLowerCase()),
);
const MONOSPACE_NAME = /\bmono\b|\bcode\b|typewriter|courier/i;

/** Text whose size differs by less than this from another's does not look different. */
const SIZE_STEP_PT = 1;
/** The size that a style without one is compared with. */
const FALLBACK_SIZE_PT = 11;

export function isMonospace(family: string): boolean {
  return MONOSPACE.has(family.toLowerCase()) || MONOSPACE_NAME.test(family);
}

/** The checks of ADR 0130 on a stylesheet that was read without errors. */
export function checkStylesheetLooks(stylesheet: Stylesheet): readonly Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const warn = (code: string, message: string, path: string): void => {
    diagnostics.push({ severity: 'warning', code, message, path });
  };
  const styles = stylesheet.paragraphStyles;
  const roleOf = (name: StyleName): Role =>
    styleLineage(styles, name)
      .map((entry) => ROLES.get(entry.name))
      .find((role) => role !== undefined) ?? 'body';
  const firstFamily = (font: FontValue | undefined): string | undefined =>
    font === undefined
      ? undefined
      : font.kind === 'token'
        ? stylesheet.tokens.fonts.get(font.name)?.[0]
        : font.families[0];
  const hex = (color: ColorValue | undefined): string | undefined =>
    color === undefined
      ? undefined
      : color.kind === 'token'
        ? stylesheet.tokens.colors.get(color.name)
        : color.hex;
  const lookAlike = (a: TextProps, b: TextProps): boolean =>
    firstFamily(a.font)?.toLowerCase() === firstFamily(b.font)?.toLowerCase() &&
    hex(a.color) === hex(b.color) &&
    hex(a.highlight) === hex(b.highlight) &&
    (a.bold ?? false) === (b.bold ?? false) &&
    (a.italic ?? false) === (b.italic ?? false) &&
    (a.underline ?? false) === (b.underline ?? false) &&
    (a.capitals ?? 'none') === (b.capitals ?? 'none') &&
    Math.abs((a.sizePt ?? FALLBACK_SIZE_PT) - (b.sizePt ?? FALLBACK_SIZE_PT)) < SIZE_STEP_PT;

  const page = pageStyles(stylesheet);
  const cells = cellStyles(stylesheet);
  const body = resolveParagraphStyle(stylesheet, BODY_STYLE);

  for (const name of styles.keys()) {
    const style = resolveParagraphStyle(stylesheet, name);
    if (style === undefined) continue;
    const path = `paragraph-styles.${name}`;
    const role = roleOf(name);
    const { paragraph, text } = style;
    // The lines of properties are meant to stand close together (ADR 0180).
    const fields = stylesheet.recordFields?.style === name;
    const running = !page.has(name) && !cells.has(name) && !fields;

    if (fields && !((paragraph.firstLineIndentPt ?? 0) < 0)) {
      warn(
        'record-fields-not-aligned',
        `The properties of records are drawn in "${name}", which has no hanging indent, so their values do not line up. Set indent-left, and first-line-indent to the same number below zero.`,
        `${path}.first-line-indent`,
      );
    }

    if (
      role === 'body' &&
      running &&
      (paragraph.spaceBeforePt ?? 0) === 0 &&
      (paragraph.spaceAfterPt ?? 0) === 0 &&
      (paragraph.firstLineIndentPt ?? 0) <= 0
    ) {
      warn(
        'paragraphs-not-separated',
        `Paragraphs in "${name}" have no space between them and no first-line indent, so they run together; authors then press Enter for space. Set space-after, or a first-line indent.`,
        `${path}.space-after`,
      );
    }
    if (role === 'heading') {
      if (body !== undefined && lookAlike(text, body.text)) {
        warn(
          'heading-like-body',
          `The heading style "${name}" looks like body text, so a heading cannot be told from a paragraph. Give it a larger size, bold, or another font or color.`,
          `${path}.size`,
        );
      }
      if ((paragraph.spaceAfterPt ?? 0) > (paragraph.spaceBeforePt ?? 0)) {
        warn(
          'heading-space-reversed',
          `"${name}" has more space after than before, so a heading looks like part of the section above. Set space-before above space-after.`,
          `${path}.space-after`,
        );
      }
      if (paragraph.keepWithNext !== true) {
        warn(
          'heading-not-kept',
          `"${name}" is not kept with the next paragraph, so a heading can end a page alone; authors then insert page breaks. Set keep-with-next.`,
          `${path}.keep-with-next`,
        );
      }
    }
    if (
      paragraph.pageBreakBefore === true &&
      running &&
      !styleLineage(styles, name).some((entry) => entry.name === HEADINGS[0])
    ) {
      warn(
        'page-break-before-style',
        `"${name}" starts a new page. Usually only level-1 headings do; suppress this for an appendix or a part that should.`,
        `${path}.page-break-before`,
      );
    }
    for (const mark of ['strong', 'emphasis', LEAD_IN] as const) {
      const variant = style.variants[mark];
      if (variant !== undefined && !page.has(name) && lookAlike(text, { ...text, ...variant })) {
        warn(
          'variant-invisible',
          `In "${name}", ${mark} text looks like the text around it. Give the variant a property that shows, or switch it off with false.`,
          `${path}.variants.${mark}`,
        );
      }
    }
    if (role === 'list' && (paragraph.indentLeftPt ?? 0) <= 0) {
      warn(
        'list-levels-alike',
        `"${name}" has no left indent, and each level of a nested list is indented by it, so the levels line up. Set indent-left.`,
        `${path}.indent-left`,
      );
    }
    if (role === 'code') {
      const family = firstFamily(text.font);
      if (family === undefined || !isMonospace(family)) {
        warn(
          'code-not-monospace',
          `"${name}" is for code, but ${family === undefined ? 'it has no font of its own' : `"${family}" is not a monospace font`}, so code does not line up. Use a monospace font.`,
          `${path}.font`,
        );
      }
    }
  }

  // Two heading levels next to each other that look alike.
  for (let level = 1; level < HEADINGS.length; level += 1) {
    const upper = HEADINGS[level - 1];
    const lower = HEADINGS[level];
    if (upper === undefined || lower === undefined) continue;
    const a = resolveParagraphStyle(stylesheet, upper);
    const b = resolveParagraphStyle(stylesheet, lower);
    if (a === undefined || b === undefined) continue;
    // The number tells two numbered levels apart (ADR 0131).
    if (a.paragraph.numbered === true && b.paragraph.numbered === true) continue;
    if (lookAlike(a.text, b.text)) {
      warn(
        'headings-alike',
        `"${lower}" looks like "${upper}", so the two levels cannot be told apart. Number both levels, or make "${lower}" at least ${String(SIZE_STEP_PT)} pt smaller, or change its weight, style or color.`,
        `paragraph-styles.${lower}.size`,
      );
    }
  }

  for (const name of stylesheet.tableStyles.keys()) {
    const table = resolveTableStyle(stylesheet, name);
    if (table === undefined || page.has(name)) continue;
    const cell = resolveParagraphStyle(stylesheet, table.cellStyle ?? BODY_STYLE);
    if (cell === undefined) continue;
    const header = table.headerRow;
    if (
      header?.background === undefined &&
      lookAlike(cell.text, { ...cell.text, ...header?.text })
    ) {
      warn(
        'header-row-like-rows',
        `The header row of "${name}" looks like the rows below it. Give it a background, bold, or another color.`,
        `table-styles.${name}.header-row`,
      );
    }
  }

  // A DOCX has only the first font of a token; the others are for the preview (B-339).
  for (const [name, [first, ...others]] of stylesheet.tokens.fonts) {
    if (first === undefined || comesWithWord(first)) continue;
    warn(
      'font-not-with-word',
      `"${first}" does not come with Word, so a reader who does not have it sees another font, and pages may break elsewhere. ${others.length === 0 ? '' : 'Word does not use the other fonts of the list. '}Put a font that comes with Word first, such as ${suggestion(name, [first, ...others])}.`,
      `tokens.fonts.${name}`,
    );
  }

  // A template whose documents show their title nowhere on the page (ADR 0144).
  for (const [name, template] of stylesheet.pageTemplates) {
    if (hasTitleMatter(template)) continue;
    warn(
      'no-title-matter',
      `Documents on the page template "${name}" show their title nowhere on the page, since it has neither a title block nor a cover. Add a title block, or suppress this for a template that needs none, such as a form.`,
      `page-templates.${name}`,
    );
  }

  return diagnostics;
}

/** A font that comes with Word to name first: the next in the list that does, else a common one. */
function suggestion(token: string, families: readonly string[]): string {
  const next = families.find(comesWithWord);
  if (next !== undefined) return next;
  return families.some(isMonospace) || isMonospace(token) ? 'Consolas' : 'Calibri or Cambria';
}

/**
 * The styles of the page around the text: of headers, footers, covers and title blocks, and the
 * styles they are based on, paragraph and table styles both. Authors seldom type in them, so marks and header rows are not checked.
 */
function pageStyles(stylesheet: Stylesheet): ReadonlySet<StyleName> {
  const names = new Set<StyleName>();
  const entry = (item: CoverEntry): void => {
    if (item.style !== undefined) names.add(item.style);
  };
  const grid = (cover: CoverGrid): void => {
    for (const area of Object.values(cover.area)) area.content.forEach(entry);
  };
  for (const template of stylesheet.pageTemplates.values()) {
    for (const part of [template.header, template.footer]) {
      if (part?.style !== undefined) names.add(part.style);
      if (part?.grid !== undefined) grid(part.grid);
    }
    template.titleBlock?.forEach(entry);
    const cover = template.cover;
    if (cover?.kind === 'list') cover.entries.forEach(entry);
    else if (cover?.kind === 'rows') for (const row of cover.rows) row.content.forEach(entry);
    else if (cover !== undefined) grid(cover);
  }
  // A style that page styles are based on is of the page too, as the cover presets have one that
  // only their centred styles use (ADR 0144); the reserved styles stay styles of running text.
  for (const name of [...names]) {
    for (const base of styleLineage(stylesheet.paragraphStyles, name)) {
      if (!ROLES.has(base.name)) names.add(base.name);
    }
  }
  return names;
}

/** The cell styles of the table styles, other than `body`. */
function cellStyles(stylesheet: Stylesheet): ReadonlySet<StyleName> {
  return new Set(
    [...stylesheet.tableStyles.values()]
      .map((table) => table.cellStyle)
      .filter((name): name is StyleName => name !== undefined && name !== BODY_STYLE),
  );
}

/** The sections of a stylesheet whose styles, and page templates, can suppress a check. */
function suppressing(stylesheet: Stylesheet): readonly (readonly [string, StyleSuppressions])[] {
  const sections = [
    ['paragraph-styles', stylesheet.paragraphStyles],
    ['character-styles', stylesheet.characterStyles],
    ['table-styles', stylesheet.tableStyles],
    ['break-styles', breakStyles(stylesheet)],
    ['page-templates', stylesheet.pageTemplates],
  ] as const;
  return sections.flatMap(([section, styles]) =>
    [...styles].flatMap(([name, style]) =>
      style.suppress === undefined ? [] : [[`${section}.${name}`, style.suppress] as const],
    ),
  );
}

/**
 * The diagnostics of a stylesheet without the checks that its styles suppress with a reason (ADR
 * 0130), with a warning for a suppression without a reason and for one that suppresses nothing,
 * as for blocks (ADR 0110). A suppression is of the style itself, not of the styles based on it.
 */
export function suppressStyleChecks(
  stylesheet: Stylesheet,
  diagnostics: readonly Diagnostic[],
): readonly Diagnostic[] {
  let kept = [...diagnostics];
  const problems: Diagnostic[] = [];
  for (const [style, suppress] of suppressing(stylesheet)) {
    for (const [code, reason] of suppress) {
      const path = `${style}.suppress.${code}`;
      if (reason.trim() === '') {
        problems.push({
          severity: 'warning',
          code: 'suppression-without-reason',
          message: `The suppression of ${code} gives no reason; write the reason as its value.`,
          path,
        });
        continue;
      }
      const matches = (d: Diagnostic): boolean =>
        d.code === code && (d.path === style || (d.path?.startsWith(`${style}.`) ?? false));
      const before = kept.length;
      if (isCheck(code)) kept = kept.filter((d) => !matches(d));
      if (kept.length === before) {
        problems.push({
          severity: 'warning',
          code: 'unused-suppression',
          message: isCheck(code)
            ? `The suppression of ${code} suppresses nothing; remove it.`
            : `${code} is no check, so it cannot be suppressed.`,
          path,
        });
      }
    }
  }
  return [...kept, ...problems];
}

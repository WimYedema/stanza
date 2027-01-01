import {
  BODY_STYLE,
  DEFAULT_BREAK_STYLE,
  breakStyles,
  type Block,
  resolveBreakStyle,
  type CharacterStyle,
  type Diagnostic,
  type ParagraphStyle,
  type StyleName,
  type Stylesheet,
} from '@stanza/core';
import {
  AlignmentType,
  BorderStyle,
  type ICharacterStyleOptions,
  type IParagraphStyleOptions,
} from 'docx';
import { colorHex, paragraphProps, runProps } from './docx-props.js';
import { wordStyleId, wordStyleName } from './style-ids.js';

/** Word style IDs are shared by every kind of style, so two stylesheet names must not map to one. */
export function checkStyleIds(stylesheet: Stylesheet): readonly Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const owners = new Map<string, string>();
  const nameOwners = new Map<string, string>();
  const sections: readonly (readonly [
    string,
    ReadonlyMap<StyleName, { readonly label?: string }>,
  ])[] = [
    ['paragraph-styles', stylesheet.paragraphStyles],
    ['character-styles', stylesheet.characterStyles],
    ['table-styles', stylesheet.tableStyles],
    ['break-styles', breakStyles(stylesheet)],
  ];
  for (const [section, styles] of sections) {
    for (const [name, style] of styles) {
      const path = `${section}.${name}`;
      const id = wordStyleId(name);
      const owner = owners.get(id);
      if (owner !== undefined) {
        diagnostics.push({
          severity: 'error',
          code: 'style-id-collision',
          message: `"${name}" and "${owner}" both become the Word style "${id}".`,
          path,
        });
        continue;
      }
      owners.set(id, path);
      // Word tells styles apart by name too, ignoring case, so a label cannot repeat a name.
      const display = wordStyleName(name, style.label);
      const nameOwner = nameOwners.get(display.toLowerCase());
      if (nameOwner === undefined) nameOwners.set(display.toLowerCase(), path);
      else {
        diagnostics.push({
          severity: 'error',
          code: 'style-name-collision',
          message: `"${name}" and "${nameOwner}" both have the Word name "${display}".`,
          path,
        });
      }
    }
  }
  return diagnostics;
}

function paragraphStyleOptions(name: StyleName, style: ParagraphStyle, sheet: Stylesheet) {
  // Heading styles carry their outline level, so that Word lists them in a table of contents
  // and in its navigation, and styles based on them inherit it.
  const heading = /^heading-([1-6])$/.exec(name)?.[1];
  const options: IParagraphStyleOptions = {
    id: wordStyleId(name),
    name: wordStyleName(name, style.label),
    quickFormat: true,
    ...(style.basedOn !== undefined ? { basedOn: wordStyleId(style.basedOn) } : {}),
    run: runProps(sheet.tokens, style.text),
    paragraph: {
      ...paragraphProps(sheet.tokens, style.paragraph),
      ...(heading !== undefined ? { outlineLevel: Number(heading) - 1 } : {}),
    },
  };
  return options;
}

function characterStyleOptions(name: StyleName, style: CharacterStyle, sheet: Stylesheet) {
  const options: ICharacterStyleOptions = {
    id: wordStyleId(name),
    name: wordStyleName(name, style.label),
    quickFormat: true,
    ...(style.basedOn !== undefined ? { basedOn: wordStyleId(style.basedOn) } : {}),
    run: runProps(sheet.tokens, style.text),
  };
  return options;
}

/**
 * A break style as a Word paragraph style (ADR 0117): based on the paragraph style whose line it
 * takes, kept with the next paragraph so that a page does not start with it, and centred for a
 * text or with a bottom border for a rule. Its bases are applied here, as Word has no break styles.
 */
function breakStyleOptions(name: StyleName, sheet: Stylesheet): IParagraphStyleOptions[] {
  const style = resolveBreakStyle(sheet, name);
  if (style === undefined) return [];
  const color = style.rule === undefined ? undefined : colorHex(sheet.tokens, style.rule.color);
  const rule =
    style.rule === undefined || color === undefined
      ? undefined
      : {
          bottom: {
            style: BorderStyle.SINGLE,
            size: Math.max(2, Math.round(style.rule.widthPt * 8)),
            space: 0,
            color,
          },
        };
  return [
    {
      id: wordStyleId(name),
      name: wordStyleName(name, style.label),
      basedOn: wordStyleId(style.paragraphStyle ?? BODY_STYLE),
      paragraph: {
        keepNext: true,
        ...(style.text !== undefined ? { alignment: AlignmentType.CENTER } : {}),
        ...(rule !== undefined ? { border: rule } : {}),
      },
    },
  ];
}

/**
 * Every declared paragraph and character style, with its own properties and its base, and the
 * break styles: those declared, and the built-in one when a document uses it.
 */
export function declaredStyles(
  stylesheet: Stylesheet,
  breaks: ReadonlySet<StyleName> = new Set(),
): {
  readonly paragraphStyles: readonly IParagraphStyleOptions[];
  readonly characterStyles: readonly ICharacterStyleOptions[];
} {
  const breakNames = [...breakStyles(stylesheet).keys()].filter(
    (name) => stylesheet.breakStyles?.has(name) === true || breaks.has(name),
  );
  return {
    paragraphStyles: [
      ...[...stylesheet.paragraphStyles].map(([name, style]) =>
        paragraphStyleOptions(name, style, stylesheet),
      ),
      ...breakNames.flatMap((name) => breakStyleOptions(name, stylesheet)),
    ],
    characterStyles: [...stylesheet.characterStyles].map(([name, style]) =>
      characterStyleOptions(name, style, stylesheet),
    ),
  };
}

/** The Word styles whose own `page-break-before` is set; the library cannot write it into a style. */
export function pageBreakStyles(stylesheet: Stylesheet): ReadonlyMap<string, boolean> {
  return new Map(
    [...stylesheet.paragraphStyles].flatMap(([name, style]) =>
      style.paragraph.pageBreakBefore === undefined
        ? []
        : [[wordStyleId(name), style.paragraph.pageBreakBefore] as const],
    ),
  );
}

/** The break styles that the breaks of a document have, at the top level and in list items. */
export function usedBreakStyles(blocks: readonly Block[]): ReadonlySet<StyleName> {
  const used = new Set<StyleName>();
  const visit = (block: Block): void => {
    if (block.type === 'break') used.add(block.style ?? DEFAULT_BREAK_STYLE);
    if (block.type === 'list') for (const item of block.items) item.blocks.forEach(visit);
  };
  blocks.forEach(visit);
  return used;
}

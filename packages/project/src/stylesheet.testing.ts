/**
 * The smallest stylesheet text that the checks of how a stylesheet looks (ADR 0130) pass: the
 * reserved styles, each told apart from the others, for tests that load a project.
 */

/** The `paragraph-styles` section with the reserved styles, two spaces in. */
export const RESERVED_STYLES = `paragraph-styles:
  body: { space-after: 6 }
  heading-1: { size: 16, bold: true, space-before: 12, keep-with-next: true }
  heading-2: { based-on: heading-1, size: 15 }
  heading-3: { based-on: heading-1, size: 14 }
  heading-4: { based-on: heading-1, size: 13 }
  heading-5: { based-on: heading-1, size: 12 }
  heading-6: { based-on: heading-1, size: 11 }
  code: { font: mono }
  list-bulleted: { indent-left: 18 }
  list-numbered: { indent-left: 18 }`;

/** The fonts the reserved styles use. */
export const RESERVED_TOKENS = `tokens:
  fonts:
    mono: ['Consolas']`;

/** A whole stylesheet with the reserved styles and the reserved table style. */
export const MINIMAL_STYLESHEET = `keimeno-format: 1
${RESERVED_TOKENS}
${RESERVED_STYLES}
table-styles:
  table: { header-row: { bold: true } }
`;

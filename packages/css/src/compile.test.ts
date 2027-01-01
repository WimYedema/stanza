import { readFileSync } from 'node:fs';
import type { Stylesheet } from '@stanza/core';
import { parseStylesheet } from '@stanza/format';
import { describe, expect, it } from 'vitest';
import { compileStylesheetToCss } from './compile.js';
import {
  LIST_CLASS,
  SCOPE_CLASS,
  characterClass,
  listItemClass,
  markClass,
  paragraphClass,
  tableClass,
} from './class-names.js';

const RESERVED = [
  'heading-1',
  'heading-2',
  'heading-3',
  'heading-4',
  'heading-5',
  'heading-6',
  'code',
  'list-bulleted',
  'list-numbered',
];

/** A stylesheet with the reserved styles and the given parts. `body` and `table` are overridable. */
function sheet(extra: string, body = '  body: {}\n', table = '  table: {}\n'): Stylesheet {
  const source = `keimeno-format: 1\n${extra}\nparagraph-styles:\n${body}${RESERVED.map(
    (name) => `  ${name}: {}\n`,
  ).join('')}table-styles:\n${table}`;
  const result = parseStylesheet(source);
  expect(result.diagnostics).toEqual([]);
  return result.stylesheet;
}

/** A stylesheet that lacks the reserved style `code`, so it does not validate. */
function sheetWithoutCode(): Stylesheet {
  const names = ['body', ...RESERVED.filter((name) => name !== 'code')];
  const body = names.map((name) => `  ${name}: {}\n`).join('');
  const source = `keimeno-format: 1\nparagraph-styles:\n${body}table-styles:\n  table: {}\n`;
  return parseStylesheet(source).stylesheet;
}

function css(stylesheet: Stylesheet, scopeClass?: string): string {
  const result = compileStylesheetToCss(stylesheet, scopeClass === undefined ? {} : { scopeClass });
  expect(result.diagnostics).toEqual([]);
  if (result.css === undefined) throw new Error('No CSS.');
  return result.css;
}

/** The selectors of the header cells of the table style `table`, the labels of a form among them. */
const HEADER_CELLS = [
  '.stanza-document .stanza-t-table th:not(.stanza-form-value)',
  '.stanza-document .stanza-t-table td.stanza-form-label',
].join(',\n');

/** The declarations of the rule with exactly this selector list. */
function rule(text: string, selector: string): string[] {
  const start = text.indexOf(`${selector} {\n`);
  if (start < 0) throw new Error(`No rule for ${selector}.`);
  const from = start + selector.length + 3;
  return text
    .slice(from, text.indexOf('\n}', from))
    .split('\n')
    .map((line) => line.trim());
}

const EXAMPLE = parseStylesheet(
  readFileSync(
    new URL('../../../fixtures/example-project/styles/default.yaml', import.meta.url),
    'utf8',
  ),
).stylesheet;

describe('class names', () => {
  it('are written once and used by the rules', () => {
    const name = 'body' as Parameters<typeof paragraphClass>[0];
    expect(SCOPE_CLASS).toBe('stanza-document');
    expect(LIST_CLASS).toBe('stanza-list');
    expect(paragraphClass(name)).toBe('stanza-p-body');
    expect(listItemClass(name)).toBe('stanza-li-body');
    expect(characterClass(name)).toBe('stanza-c-body');
    expect(tableClass(name)).toBe('stanza-t-body');
    expect(markClass('strong')).toBe('stanza-m-strong');
  });
});

describe('compileStylesheetToCss', () => {
  it('shows a white paper, whatever the theme of the host', () => {
    expect(rule(css(sheet('')), '.stanza-document')).toEqual([
      'background-color: #FFFFFF;',
      'color: #000000;',
      'font-size: 11pt;',
    ]);
  });

  it('writes every rule under the scope, which can be changed', () => {
    const text = css(sheet(''), 'editor');
    expect(text).toContain('.editor .stanza-p-body {');
    expect(text).not.toContain('.stanza-document');
  });

  it('refuses a scope that is not a class name', () => {
    for (const scope of ['', 'a b', '.a', 'a{}', '1a']) {
      const result = compileStylesheetToCss(sheet(''), { scopeClass: scope });
      expect(result.css).toBeUndefined();
      expect(result.diagnostics.map((d) => d.code)).toEqual(['invalid-scope-class']);
    }
  });

  it('gives nothing back for a stylesheet with errors', () => {
    const result = compileStylesheetToCss(sheetWithoutCode());
    expect(result.css).toBeUndefined();
    expect(result.diagnostics.map((d) => d.code)).toContain('missing-reserved-style');
  });

  it('writes the resolved properties of a style, with a reset below them', () => {
    const text = css(
      sheet(
        'tokens:\n  colors:\n    brand: "#2E75B6"\n    pale: "#EEEEEE"\n  fonts:\n    serif: ["Georgia", "Times New Roman"]',
        `  body:
    font: serif
    size: 11
    color: brand
    space-before: 3
    space-after: 6
    indent-left: 36
    first-line-indent: -18
    alignment: justify
    background: pale
    line-spacing: { multiple: 1.15 }
`,
      ),
    );
    expect(rule(text, '.stanza-document .stanza-p-body')).toEqual([
      'margin-top: 3pt;',
      'margin-bottom: 6pt;',
      'margin-left: 36pt;',
      'text-indent: -18pt;',
      'font-size: 11pt;',
      'font-weight: 400;',
      'font-style: normal;',
      'font-family: "Georgia", "Times New Roman";',
      'color: #2E75B6;',
      'line-height: 1.15;',
      'text-align: justify;',
      'background-color: #EEEEEE;',
    ]);
  });

  it('resets what a browser adds when a style sets nothing', () => {
    expect(rule(css(sheet('')), '.stanza-document .stanza-p-code')).toEqual([
      'margin-top: 0;',
      'margin-bottom: 0;',
      'margin-left: 0;',
      'text-indent: 0;',
      'font-size: inherit;',
      'font-weight: 400;',
      'font-style: normal;',
    ]);
  });

  it('inherits through based-on, and a derived style overrides what it sets', () => {
    const text = css(
      sheet(
        '',
        '  body:\n    size: 11\n    bold: true\n    space-after: 6\n  heading-1x:\n    based-on: body\n    size: 18\n    bold: false\n',
      ),
    );
    expect(rule(text, '.stanza-document .stanza-p-heading-1x')).toEqual([
      'margin-top: 0;',
      'margin-bottom: 6pt;',
      'margin-left: 0;',
      'text-indent: 0;',
      'font-size: 18pt;',
      'font-weight: 400;',
      'font-style: normal;',
    ]);
  });

  it('writes the line spacing rules as a factor or as points', () => {
    const lines = (spacing: string): string =>
      rule(
        css(sheet('', `  body: { line-spacing: ${spacing} }\n`)),
        '.stanza-document .stanza-p-body',
      ).find((line) => line.startsWith('line-height')) ?? '';
    expect(lines('{ multiple: 1.5 }')).toBe('line-height: 1.5;');
    expect(lines('{ exactly: 14 }')).toBe('line-height: 14pt;');
    expect(lines('{ at-least: 12.5 }')).toBe('line-height: 12.5pt;');
  });

  it('does not write what has no meaning in continuous editing', () => {
    const text = css(
      sheet('', '  body: { keep-with-next: true, keep-together: true, page-break-before: true }\n'),
    );
    expect(text).not.toMatch(/keep|page-break/);
  });

  it('gives list items a rule without a first-line indent, since markers hang outside', () => {
    const text = css(
      sheet('', '  body: {}\n  list-x:\n    indent-left: 18\n    first-line-indent: -9\n'),
    );
    expect(rule(text, '.stanza-document .stanza-li-list-x')).toEqual([
      'margin-top: 0;',
      'margin-bottom: 0;',
      'margin-left: 18pt;',
      'font-size: inherit;',
      'font-weight: 400;',
      'font-style: normal;',
    ]);
    expect(rule(text, '.stanza-document .stanza-p-list-x')).toContain('text-indent: -9pt;');
    expect(rule(text, '.stanza-document .stanza-list')).toEqual(['margin: 0;', 'padding: 0;']);
  });

  it('writes a mark as a rule under its paragraph style and its list item, only if allowed', () => {
    const text = css(
      sheet(
        '',
        '  body:\n    variants:\n      strong: { bold: true }\n      emphasis: {}\n      link: { underline: true }\n  plain: {}\n  sans:\n    based-on: body\n    variants:\n      link: false\n',
      ),
    );
    const selector =
      '.stanza-document .stanza-p-body .stanza-m-strong,\n.stanza-document .stanza-li-body .stanza-m-strong';
    expect(rule(text, selector)).toEqual(['font-weight: 700;']);
    // A variant without properties is allowed but has nothing to write.
    expect(text).not.toContain('.stanza-p-body .stanza-m-emphasis');
    expect(text).toContain('.stanza-p-body .stanza-m-link');
    // A style without the variant gets no rule, and a variant that is switched off neither.
    expect(text).not.toContain('.stanza-p-plain .stanza-m-');
    expect(text).toContain('.stanza-p-sans .stanza-m-strong');
    expect(text).not.toContain('.stanza-p-sans .stanza-m-link');
  });

  it('draws a lead-in in its own look, in place of that of strong (ADR 0189)', () => {
    const text = css(
      sheet(
        '',
        '  body:\n    variants:\n      strong: { bold: true, underline: true }\n  terms:\n    based-on: body\n    variants:\n      lead-in: { italic: true }\n',
      ),
    );
    const of = (style: string, rest: string): string =>
      ['p', 'li']
        .map((kind) => `.stanza-document .stanza-${kind}-${style} .stanza-m-strong${rest}`)
        .join(',\n');
    const inside = '(.stanza-lead-in, :has(.stanza-lead-in))';
    expect(rule(text, of('terms', `:not${inside}`))).toContain('font-weight: 700;');
    const leadIn = rule(text, of('terms', `:is${inside}`));
    expect(leadIn).toContain('font-weight: inherit;');
    expect(leadIn.join()).not.toContain('underline');
    expect(rule(text, of('body', ''))).toContain('font-weight: 700;');
  });

  it('writes a character style with its bases applied', () => {
    const out = css(
      sheet(
        'tokens:\n  colors:\n    muted: "#7F7F7F"\ncharacter-styles:\n  marker:\n    bold: true\n  loud:\n    based-on: marker\n    color: muted\n  empty: {}',
      ),
    );
    expect(rule(out, '.stanza-document .stanza-c-marker')).toEqual(['font-weight: 700;']);
    expect(rule(out, '.stanza-document .stanza-c-loud')).toEqual([
      'font-weight: 700;',
      'color: #7F7F7F;',
    ]);
    expect(out).not.toContain('stanza-c-empty');
  });

  it('escapes what could end a CSS string or the style element', () => {
    const text = css(
      sheet(
        'tokens:\n  fonts:\n    odd: ["A\\"B", "C</style><b>", "D\\\\E", "F\\nG"]',
        '  body:\n    font: odd\n',
      ),
    );
    const line = rule(text, '.stanza-document .stanza-p-body').find((l) =>
      l.startsWith('font-family'),
    );
    expect(line).toBe(
      'font-family: "A\\22 B", "C\\3c /style\\3e \\3c b\\3e ", "D\\5c E", "F\\a G";',
    );
    expect(text).not.toContain('</style>');
  });

  it('writes a table with its borders, padding and header row', () => {
    const text = css(
      sheet(
        'tokens:\n  colors:\n    rule: "#BFBFBF"\n    black: "#000000"\n    surface: "#F2F2F2"',
        '  body: {}\n',
        `  table:
    border:
      outer: { width: 0.75, color: rule }
      inside-horizontal: { width: 0.5, color: black }
    header-row:
      bold: true
      background: surface
    cell-padding: 4
  table-grid:
    based-on: table
    border:
      inside-vertical: { width: 0.5, color: rule }
`,
      ),
    );
    expect(rule(text, '.stanza-document .stanza-t-table')).toEqual([
      'border-collapse: collapse;',
      'width: 100%;',
      'border: 0.75pt solid #BFBFBF;',
    ]);
    expect(rule(text, '.stanza-document .stanza-t-table tr + tr > *')).toEqual([
      'border-top: 0.5pt solid #000000;',
    ]);
    expect(text).not.toContain('stanza-t-table tr > * + *');
    expect(rule(text, '.stanza-document .stanza-t-table-grid tr > * + *')).toEqual([
      'border-left: 0.5pt solid #BFBFBF;',
    ]);
    expect(
      rule(text, '.stanza-document .stanza-t-table th,\n.stanza-document .stanza-t-table td'),
    ).toEqual(['padding: 4pt;', 'text-align: left;', 'vertical-align: top;', 'font-weight: 400;']);
    // The header cells, and the labels of a form (ADR 0113), whose first value is in the header row.
    expect(rule(text, HEADER_CELLS)).toEqual(['font-weight: 700;', 'background-color: #F2F2F2;']);
    // The paragraphs and list items of a header cell have their own reset, so they get the header text.
    expect(
      rule(
        text,
        [
          '.stanza-document .stanza-t-table th:not(.stanza-form-value) p',
          '.stanza-document .stanza-t-table th:not(.stanza-form-value) li',
          '.stanza-document .stanza-t-table td.stanza-form-label p',
          '.stanza-document .stanza-t-table td.stanza-form-label li',
        ].join(',\n'),
      ),
    ).toEqual(['font-weight: 700;']);
  });

  it('puts the space after a table under it, or under its caption below it (ADR 0149)', () => {
    const text = css(
      sheet(
        'tokens:\n  colors:\n    rule: "#BFBFBF"',
        '  body: {}\n  caption:\n    based-on: body\n    space-after: 3\n',
        '  table:\n    space-after: 9\n  table-plain:\n    based-on: table\n',
      ),
    );
    expect(rule(text, '.stanza-document .stanza-t-table')).toEqual([
      'border-collapse: collapse;',
      'width: 100%;',
      'margin-bottom: 9pt;',
    ]);
    expect(
      rule(text, '.stanza-document .stanza-t-table:has(+ p[data-stanza-caption="below"])'),
    ).toEqual(['margin-bottom: 0;']);
    expect(rule(text, '.stanza-document .stanza-t-table + p[data-stanza-caption="below"]')).toEqual(
      ['margin-bottom: 9pt;'],
    );
    // A style based on it inherits it.
    expect(rule(text, '.stanza-document .stanza-t-table-plain')).toContain('margin-bottom: 9pt;');
  });

  it('draws the list of fields of a record as a key-value table of the style (ADR 0118)', () => {
    const text = css(
      sheet(
        'tokens:\n  colors:\n    rule: "#BFBFBF"\n    surface: "#F2F2F2"',
        '  body: {}\n',
        `  table:
    border:
      outer: { width: 0.75, color: rule }
      inside-horizontal: { width: 0.5, color: rule }
      inside-vertical: { width: 0.5, color: rule }
    header-row:
      bold: true
      background: surface
    cell-padding: 4
`,
      ),
    );
    const fields = '.stanza-document .stanza-t-table.stanza-record-fields';
    // As wide as the text and no wider, whatever a browser gives a list (B-474).
    expect(rule(text, fields)).toEqual([
      'list-style: none;',
      'box-sizing: border-box;',
      'margin-top: 0;',
      'margin-bottom: 0;',
      'padding: 0;',
      'border: 0.75pt solid #BFBFBF;',
    ]);
    expect(rule(text, `${fields} > li + li`)).toEqual(['border-top: 0.5pt solid #BFBFBF;']);
    // A line holds its text and its label (ADR 0137); a line with an empty value keeps its height.
    expect(rule(text, `${fields} > li`)).toEqual([
      'position: relative;',
      'margin-left: 0;',
      'padding: 4pt;',
      'padding-left: calc(var(--stanza-label-width, 30%) + 4pt);',
      'text-indent: 0;',
      'min-height: 1lh;',
    ]);
    expect(rule(text, `${fields} .stanza-record-label`)).toEqual([
      'position: absolute;',
      'top: 0;',
      'bottom: 0;',
      'left: 0;',
      'width: var(--stanza-label-width, 30%);',
      'box-sizing: border-box;',
      'padding: 4pt;',
      'overflow: hidden;',
      'font-weight: 700;',
      'background-color: #F2F2F2;',
      'border-right: 0.5pt solid #BFBFBF;',
    ]);
  });

  it('writes banded rows by their place among the body rows, not counting the header row', () => {
    const text = css(
      sheet(
        'tokens:\n  colors:\n    band: "#EEEEEE"\n    white: "#FFFFFF"\n    grey: "#DDDDDD"',
        '  body: {}\n',
        `  table:
    banded-rows:
      odd: band
      even: white
  table-b:
    based-on: table
    banded-rows:
      even: grey
`,
      ),
    );
    const bands = (table: string, odd: boolean): string => {
      // A form's first value is a header cell of the table, but not of the header row (ADR 0113).
      const row = 'tr:first-child > th:last-child:not(.stanza-form-value)';
      const headed = `.stanza-document .stanza-t-${table}:has(${row})`;
      const headless = `.stanza-document .stanza-t-${table}:not(:has(${row}))`;
      return odd
        ? `${headed} tr:nth-child(even) > td,\n${headless} tr:nth-child(odd) > td`
        : `${headed} tr:nth-child(odd) > td,\n${headless} tr:nth-child(even) > td`;
    };
    expect(rule(text, bands('table', true))).toEqual(['background-color: #EEEEEE;']);
    expect(rule(text, bands('table', false))).toEqual(['background-color: #FFFFFF;']);
    expect(rule(text, bands('table-b', true))).toEqual(['background-color: #EEEEEE;']);
    expect(rule(text, bands('table-b', false))).toEqual(['background-color: #DDDDDD;']);
    expect(css(sheet(''))).not.toContain(':has(');
  });

  it('writes group rows over the bands, bold unless the style says otherwise (ADR 0184)', () => {
    const cell = '.stanza-document .stanza-t-table td.stanza-group-row';
    const selector = `${cell},\n${cell} p,\n${cell} li`;
    expect(rule(css(sheet('')), selector)).toEqual(['font-weight: 700;']);
    const text = css(
      sheet(
        'tokens:\n  colors:\n    wash: "#EEEEEE"',
        '  body: {}\n',
        '  table:\n    group-row: { bold: false, italic: true, background: wash }\n',
      ),
    );
    expect(rule(text, selector)).toEqual(['font-weight: 400;', 'font-style: italic;']);
    expect(rule(text, selector.replaceAll('group-row', 'footer-row'))).toEqual([
      'font-weight: 700;',
    ]);
    const row = 'tr:first-child > th:last-child:not(.stanza-form-value)';
    const table = '.stanza-document .stanza-t-table';
    expect(
      rule(
        text,
        `${table}:has(${row}) tr > td.stanza-group-row,\n${table}:not(:has(${row})) tr > td.stanza-group-row`,
      ),
    ).toEqual(['background-color: #EEEEEE;']);
  });

  it('does not let the browser style header cells of a table without a header row', () => {
    expect(rule(css(sheet('')), HEADER_CELLS)).toEqual(['font-weight: 400;']);
    expect(css(sheet(''))).not.toContain('stanza-t-table th p');
  });

  it('compiles the example stylesheet to the same text every time, without gaps', () => {
    const first = css(EXAMPLE);
    expect(css(EXAMPLE)).toBe(first);
    expect(first).not.toMatch(/undefined|NaN|\[object/);
    expect(first).toContain('.stanza-document .stanza-p-cover-title {');
    expect(first).toContain('font-family: "Calibri", "Arial";');
    expect(first.endsWith('}\n')).toBe(true);
  });
});

describe('the properties of a record as lines (ADR 0180)', () => {
  it('draw capitals without changing the text (ADR 0186)', () => {
    const of = (value: string): string[] =>
      rule(
        css(sheet('', `  body: {}\n  line: { capitals: ${value} }\n`)),
        '.stanza-document .stanza-p-line',
      );
    expect(of('all')).toEqual(
      expect.arrayContaining(['text-transform: uppercase;', 'font-variant-caps: normal;']),
    );
    expect(of('small')).toEqual(
      expect.arrayContaining(['text-transform: none;', 'font-variant-caps: small-caps;']),
    );
    expect(of('none')).toEqual(
      expect.arrayContaining(['text-transform: none;', 'font-variant-caps: normal;']),
    );
  });

  it('stand close together in a style that says so, and keep the space around them (ADR 0183)', () => {
    const of = (line: string): string => css(sheet('', `  body: {}\n  line: { ${line} }\n`));
    const text = of('space-before: 3, space-after: 8, space-between-same: false');
    const line = '.stanza-document .stanza-p-line';
    expect(rule(text, line)).toContain('margin-bottom: 8pt;');
    expect(text).toContain(`${line} + .stanza-p-line,`);
    expect(text).toContain(`${line}:has(+ .stanza-p-line),`);
    expect(of('space-after: 8')).not.toContain(':has(+ .stanza-p-line)');
  });

  it('draw a value with a cell style without its color (ADR 0181)', () => {
    const text = css(
      sheet(
        `tokens:\n  colors: { rule: '#BFBFBF' }\nrecord-fields: { style: code }\ncharacter-styles:\n  loud: { bold: true }\ncell-styles:\n  alarm: { background: rule, text: loud }\n`,
      ),
    );
    const cell = '.stanza-document .stanza-cell-alarm';
    // An image lies over the background of a header column or a banded row.
    expect(rule(text, cell)).toEqual(['background-image: linear-gradient(#BFBFBF, #BFBFBF);']);
    expect(text).toContain(`${cell},\n${cell} > p {\n  font-weight: 700;`);
    expect(rule(text, '.stanza-document .stanza-record-fields .stanza-cell-alarm')).toEqual([
      'background-image: none;',
    ]);
  });

  it('hang their label in the indent of the paragraph style, and draw no table', () => {
    const text = css(
      sheet(
        'record-fields: { style: code, label: loud }\ncharacter-styles:\n  loud: { bold: true }\n',
      ),
    );
    const fields = '.stanza-document .stanza-record-fields';
    expect(text).not.toContain('.stanza-t-table.stanza-record-fields');
    expect(rule(text, fields)).toContain('border: 0;');
    expect(rule(text, `${fields} > li`)).toContain('display: flow-root;');
    expect(rule(text, `${fields} .stanza-record-label`)).toEqual([
      'float: left;',
      'box-sizing: border-box;',
      'min-width: 0;',
      'margin-left: 0;',
      'padding-right: 0.5em;',
      'font-weight: 700;',
    ]);
  });
});

describe('notes (ADR 0157)', () => {
  it('draw the frame of a style that a note names, after those of the kinds (B-435)', () => {
    const text = css(
      sheet('note-styles:\n  note: { padding: 6 }\n  aside: { based-on: note, label: Aside }\n'),
    );
    expect(rule(text, '.stanza-document .stanza-note-aside')).toEqual(['padding: 6pt;']);
    expect(text.indexOf('.stanza-note-aside')).toBeGreaterThan(
      text.indexOf('.stanza-note-caution'),
    );
  });

  it('draw the frame of each kind from its note style, and its label', () => {
    const text = css(
      sheet(
        "tokens:\n  colors:\n    amber: '#C28A1C'\n    cream: '#FFF4E0'\nnote-styles:\n  note:\n    padding: 6\n    space-after: 4\n  warning:\n    label: Watch out\n    based-on: note\n    border: { width: 1, color: amber }\n    background: cream\n",
      ),
    );
    expect(rule(text, '.stanza-document .stanza-note-warning')).toEqual([
      'border: 1pt solid #C28A1C;',
      'background: #FFF4E0;',
      'padding: 6pt;',
      'margin-bottom: 4pt;',
    ]);
    expect(rule(text, '.stanza-document .stanza-note-warning::before')).toEqual([
      'content: "Watch out";',
      'font-weight: 700;',
    ]);
    expect(rule(text, '.stanza-document .stanza-note-tip::before')).toEqual([
      'content: "Tip";',
      'font-weight: 700;',
    ]);
  });
});

describe('breaks (ADR 0117)', () => {
  it('draw the built-in * * * on the paper, in an empty line of body with its space', () => {
    const text = css(sheet('', '  body: { size: 11, space-after: 6 }\n'));
    expect(rule(text, '.stanza-document .stanza-break')).toEqual([
      'display: block;',
      'border: 0;',
      'padding: 0;',
      'color: inherit;',
      'overflow: visible;',
    ]);
    expect(rule(text, `.stanza-document .stanza-b-break`)).toEqual(
      expect.arrayContaining(['font-size: 11pt;', 'margin-bottom: 6pt;', 'height: 1lh;']),
    );
    expect(rule(text, '.stanza-document .stanza-b-break::before')).toEqual([
      'content: "* * *";',
      'display: block;',
      'width: fit-content;',
      'margin: 0 auto;',
      'padding: 0 0.5em;',
      'background-color: #FFFFFF;',
    ]);
  });

  it('draw a rule across the middle, and nothing for a style of space alone', () => {
    const text = css(
      sheet(
        'tokens:\n  colors:\n    ink: "#333333"\nbreak-styles:\n  break: {}\n  line:\n    rule: { width: 1, color: ink }\n',
      ),
    );
    expect(rule(text, '.stanza-document .stanza-b-line::before')).toEqual([
      'content: "";',
      'display: block;',
      'height: 100%;',
      'background: linear-gradient(#333333, #333333) center / 100% 1pt no-repeat;',
    ]);
    expect(text).not.toContain('.stanza-b-break::before');
  });
});

describe('space to fill in by hand (ADR 0172)', () => {
  const cell = '.stanza-document .stanza-t-table td.stanza-fill-cell';
  it('makes a cell to fill in as tall as the fill height, 28 pt by default', () => {
    expect(rule(css(sheet('')), cell)).toEqual(['height: 28pt;']);
    expect(rule(css(sheet('', undefined, '  table:\n    fill-height: 40\n')), cell)).toEqual([
      'height: 40pt;',
    ]);
  });
});

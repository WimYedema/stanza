import {
  BODY_STYLE,
  resolveNoteStyle,
  resolveParagraphStyle,
  type ParagraphProps,
  resolveTableStyle,
  rowLook,
  type NoteKind,
  type Border,
  type ColorValue,
  type StyleName,
  type Stylesheet,
  type TextProps,
} from '@stanza/core';
import { colorHex, fontFamily } from './docx-props.js';
import { wordStyleId, wordStyleName } from './style-ids.js';

const NAMESPACE = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

const twips = (pt: number): number => Math.round(pt * 20);

function escape(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
}

/** A border side; `sz` is in eighths of a point. */
function side(tag: string, border: Border | undefined, stylesheet: Stylesheet): string {
  const color = border === undefined ? undefined : colorHex(stylesheet.tokens, border.color);
  if (border === undefined || color === undefined) return '';
  const size = String(Math.max(2, Math.round(border.widthPt * 8)));
  return `<w:${tag} w:val="single" w:sz="${size}" w:space="0" w:color="${color}"/>`;
}

/** Run properties in schema order. Bold and italic are toggles, so they are always explicit. */
function runPropertiesXml(text: TextProps, stylesheet: Stylesheet): string {
  const tokens = stylesheet.tokens;
  const family = text.font === undefined ? undefined : fontFamily(tokens, text.font);
  const color = text.color === undefined ? undefined : colorHex(tokens, text.color);
  const highlight = text.highlight === undefined ? undefined : colorHex(tokens, text.highlight);
  const flag = (tag: string, on: boolean | undefined): string =>
    on === undefined ? '' : on ? `<w:${tag}/>` : `<w:${tag} w:val="0"/>`;
  const parts = [
    family === undefined
      ? ''
      : `<w:rFonts w:ascii="${escape(family)}" w:hAnsi="${escape(family)}" w:eastAsia="${escape(family)}" w:cs="${escape(family)}"/>`,
    flag('b', text.bold),
    flag('bCs', text.bold),
    flag('i', text.italic),
    flag('iCs', text.italic),
    text.capitals === undefined
      ? ''
      : flag('caps', text.capitals === 'all') + flag('smallCaps', text.capitals === 'small'),
    color === undefined ? '' : `<w:color w:val="${color}"/>`,
    text.sizePt === undefined ? '' : `<w:sz w:val="${String(Math.round(text.sizePt * 2))}"/>`,
    text.sizePt === undefined ? '' : `<w:szCs w:val="${String(Math.round(text.sizePt * 2))}"/>`,
    text.underline === undefined ? '' : `<w:u w:val="${text.underline ? 'single' : 'none'}"/>`,
    highlight === undefined ? '' : `<w:shd w:val="clear" w:color="auto" w:fill="${highlight}"/>`,
  ].join('');
  return parts === '' ? '' : `<w:rPr>${parts}</w:rPr>`;
}

/** The spacing of a paragraph style, in schema order, for a table style to repeat. */
function spacingXml(props: ParagraphProps): string {
  const line = props.lineSpacing;
  const attributes = [
    props.spaceBeforePt === undefined ? '' : ` w:before="${String(twips(props.spaceBeforePt))}"`,
    props.spaceAfterPt === undefined ? '' : ` w:after="${String(twips(props.spaceAfterPt))}"`,
    line === undefined
      ? ''
      : line.rule === 'multiple'
        ? ` w:line="${String(Math.round(line.factor * 240))}" w:lineRule="auto"`
        : ` w:line="${String(twips(line.pt))}" w:lineRule="${line.rule === 'at-least' ? 'atLeast' : 'exact'}"`,
  ].join('');
  return attributes === '' ? '' : `<w:pPr><w:spacing${attributes}/></w:pPr>`;
}

function tableStyleXml(name: StyleName, stylesheet: Stylesheet): string {
  const style = resolveTableStyle(stylesheet, name);
  if (style === undefined) return '';
  const border = style.border;
  const borders = [
    side('top', border?.outer, stylesheet),
    side('left', border?.outer, stylesheet),
    side('bottom', border?.outer, stylesheet),
    side('right', border?.outer, stylesheet),
    side('insideH', border?.insideHorizontal, stylesheet),
    side('insideV', border?.insideVertical, stylesheet),
  ].join('');
  const padding =
    style.cellPaddingPt === undefined ? undefined : String(twips(style.cellPaddingPt));
  const margins =
    padding === undefined
      ? ''
      : ['top', 'left', 'bottom', 'right']
          .map((tag) => `<w:${tag} w:w="${padding}" w:type="dxa"/>`)
          .join('');
  // Word counts the bands after the first row when the table look has a header row.
  const band = (type: 'band1Horz' | 'band2Horz', color: ColorValue | undefined): string => {
    const fill = color === undefined ? undefined : colorHex(stylesheet.tokens, color);
    return fill === undefined
      ? ''
      : `<w:tblStylePr w:type="${type}"><w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="${fill}"/></w:tcPr></w:tblStylePr>`;
  };
  const bands =
    band('band1Horz', style.bandedRows?.odd) + band('band2Horz', style.bandedRows?.even);

  // Word shows no bands unless the band size is written.
  const bandSize = bands === '' ? '' : '<w:tblStyleRowBandSize w:val="1"/>';
  const tblPr =
    bandSize === '' && borders === '' && margins === ''
      ? ''
      : `<w:tblPr>${bandSize}${borders === '' ? '' : `<w:tblBorders>${borders}</w:tblBorders>`}${margins === '' ? '' : `<w:tblCellMar>${margins}</w:tblCellMar>`}</w:tblPr>`;

  const header = style.headerRow;
  const background =
    header?.background === undefined ? undefined : colorHex(stylesheet.tokens, header.background);
  // The header column of a key-value view (ADR 0111) looks as the header row; only a table whose
  // look has a first column shows it.
  const headerLook = (type: 'firstRow' | 'firstCol'): string =>
    header === undefined
      ? ''
      : `<w:tblStylePr w:type="${type}">${runPropertiesXml(header.text, stylesheet)}${
          background === undefined
            ? ''
            : `<w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="${background}"/></w:tcPr>`
        }</w:tblStylePr>`;
  const firstRow = headerLook('firstRow') + headerLook('firstCol');
  // The footer row (ADR 0184); only a table whose look has a last row shows it.
  const footer = rowLook(style, 'footerRow');
  const footerFill =
    footer.background === undefined ? undefined : colorHex(stylesheet.tokens, footer.background);
  const lastRow = `<w:tblStylePr w:type="lastRow">${runPropertiesXml(footer.text, stylesheet)}${
    footerFill === undefined
      ? ''
      : `<w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="${footerFill}"/></w:tcPr>`
  }</w:tblStylePr>`;

  // Resolved values are written without `basedOn`, since Word's merging of inherited borders is unclear.
  return (
    `<w:style w:type="table" w:customStyle="1" w:styleId="${wordStyleId(name)}">` +
    `<w:name w:val="${escape(wordStyleName(name, stylesheet.tableStyles.get(name)?.label))}"/><w:basedOn w:val="TableNormal"/>` +
    `<w:uiPriority w:val="59"/>${tblPr}${bands}${firstRow}${lastRow}</w:style>`
  );
}

/**
 * The Word table style of the frame of a note (ADR 0157). Its ID and name have "Frame" after the
 * style's, so that a note style never takes the Word style of a paragraph style of the same name.
 */
export function noteFrameStyleId(name: StyleName): string {
  return `${wordStyleId(name)}Frame`;
}

/**
 * The frame of a note as a table style, from the note style that a note of a kind is drawn with:
 * the border all round, the background of the cell, the padding as its margins.
 */
function noteStyleXml(kind: NoteKind, style: StyleName | undefined, stylesheet: Stylesheet) {
  const resolved = resolveNoteStyle(stylesheet, kind, style);
  const borders = ['top', 'left', 'bottom', 'right']
    .map((tag) => side(tag, resolved.border, stylesheet))
    .join('');
  const padding = resolved.paddingPt === undefined ? undefined : String(twips(resolved.paddingPt));
  const margins =
    padding === undefined
      ? ''
      : ['top', 'left', 'bottom', 'right']
          .map((tag) => `<w:${tag} w:w="${padding}" w:type="dxa"/>`)
          .join('');
  const fill =
    resolved.background === undefined
      ? undefined
      : colorHex(stylesheet.tokens, resolved.background);
  const tblPr =
    borders === '' && margins === ''
      ? ''
      : `<w:tblPr>${borders === '' ? '' : `<w:tblBorders>${borders}</w:tblBorders>`}${margins === '' ? '' : `<w:tblCellMar>${margins}</w:tblCellMar>`}</w:tblPr>`;
  const tcPr =
    fill === undefined
      ? ''
      : `<w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="${fill}"/></w:tcPr>`;
  // Word and LibreOffice let a table style win over Normal in its cells, and fall back to the
  // document defaults where the table style says nothing; so the frame repeats the look of the
  // note's paragraph style, which a note of body text would otherwise lose.
  const text = resolveParagraphStyle(stylesheet, resolved.paragraphStyle ?? BODY_STYLE);
  const look =
    text === undefined ? '' : spacingXml(text.paragraph) + runPropertiesXml(text.text, stylesheet);
  return (
    `<w:style w:type="table" w:customStyle="1" w:styleId="${noteFrameStyleId(resolved.name)}">` +
    `<w:name w:val="${escape(`${wordStyleName(resolved.name, stylesheet.noteStyles?.get(resolved.name)?.label)} frame`)}"/><w:basedOn w:val="TableNormal"/>` +
    `<w:uiPriority w:val="59"/>${look}${tblPr}${tcPr}</w:style>`
  );
}

/** A note as the frame style names it: its kind and the style of its annotation. */
export interface NoteUse {
  readonly kind: NoteKind;
  readonly style?: StyleName;
}

/**
 * The `externalStyles` part of the package: every declared table style, and the frame of each note
 * style that a note of the document is drawn with.
 */
export function tableStylesXml(stylesheet: Stylesheet, notes: readonly NoteUse[] = []): string {
  const frames = new Map<string, string>();
  for (const note of notes) {
    const name = resolveNoteStyle(stylesheet, note.kind, note.style).name;
    if (!frames.has(name)) frames.set(name, noteStyleXml(note.kind, note.style, stylesheet));
  }
  const styles =
    [...stylesheet.tableStyles.keys()].map((name) => tableStyleXml(name, stylesheet)).join('') +
    [...frames.values()].join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="${NAMESPACE}">${styles}</w:styles>`;
}

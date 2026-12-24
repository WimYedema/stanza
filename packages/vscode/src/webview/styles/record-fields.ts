/**
 * How the properties of records are drawn, in the Styles view under the tables (ADR 0180): a sample
 * of the properties under a heading, and the choice between a table and lines, with the two styles
 * of the lines.
 */
import {
  RESERVED_TABLE_STYLE,
  labelColumn,
  resolveParagraphStyle,
  type StyleName,
  type Stylesheet,
} from '@stanza/core';
import {
  LABEL_WIDTH_VARIABLE,
  RECORD_FIELDS_CLASS,
  RECORD_LABEL_CLASS,
  SCOPE_CLASS,
  labelWidthCss,
  tableClass,
} from '@stanza/css';
import type { StylesWebviewMessage } from '../../shared/styles-protocol.js';
import { el, option } from '../shared/dom.js';

/** The names of the styles that Lines writes when the stylesheet does not have them. */
const LINE_STYLE = 'record-field';
const LABEL_STYLE = 'field-label';
/**
 * The properties of a line that is new: a column for the labels, and no space between the lines. The
 * space after the last one is that of body (ADR 0183).
 */
const NEW_LINE_STYLE = {
  'based-on': 'body',
  'indent-left': 90,
  'first-line-indent': -90,
  'space-between-same': false,
};

const PROPERTIES: readonly (readonly [string, string])[] = [
  ['Owner', 'Ann Peters'],
  ['Status', 'In progress'],
  ['Depends on', 'The pumps, the filters and the pipe between the two buildings'],
];

/** The changes that draw the properties as lines, with the styles that are not there yet. */
export function linesOf(stylesheet: Stylesheet): readonly StylesWebviewMessage[] {
  const set = (path: readonly string[], value: object): StylesWebviewMessage =>
    ({ type: 'set', path, value }) as StylesWebviewMessage;
  return [
    ...(stylesheet.paragraphStyles.has(LINE_STYLE as StyleName)
      ? []
      : [set(['paragraph-styles', LINE_STYLE], NEW_LINE_STYLE)]),
    ...(stylesheet.characterStyles.has(LABEL_STYLE as StyleName)
      ? []
      : [set(['character-styles', LABEL_STYLE], { bold: true })]),
    set(['record-fields'], { style: LINE_STYLE, label: LABEL_STYLE }),
  ];
}

const hangs = (stylesheet: Stylesheet, name: StyleName): boolean =>
  (resolveParagraphStyle(stylesheet, name)?.paragraph.firstLineIndentPt ?? 0) < 0;

/** The card: the sample, and under it the choice. */
export function recordFieldsCard(
  stylesheet: Stylesheet,
  send: (message: StylesWebviewMessage) => void,
  openStyle: (kind: 'paragraph-style' | 'character-style', name: string) => void,
): HTMLElement[] {
  const { recordFields } = stylesheet;
  const item = el('div', 'sample record-fields-sample');
  const name = el('div', 'sample-name');
  name.append(el('b', undefined, 'Properties of a record'));
  name.append(el('span', 'about', 'under its heading'));
  const body = el('div', `sample-body ${SCOPE_CLASS}`);
  const list = el('ul', `${RECORD_FIELDS_CLASS} ${tableClass(RESERVED_TABLE_STYLE)}`);
  list.style.setProperty(
    LABEL_WIDTH_VARIABLE,
    labelWidthCss(
      labelColumn(
        stylesheet,
        RESERVED_TABLE_STYLE,
        PROPERTIES.map(([label]) => label),
      ),
    ),
  );
  for (const [label, value] of PROPERTIES) {
    const line = el('li');
    line.append(el('span', RECORD_LABEL_CLASS, label), value);
    list.append(line);
  }
  body.append(list);
  item.append(name, body);

  const bar = el('div', 'table-parts');
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Properties of a record');
  const choice = (
    label: string,
    entries: readonly (readonly [string, string])[],
    value: string,
    change: (value: string) => void,
  ): HTMLSelectElement => {
    const select = el('select');
    select.setAttribute('aria-label', label);
    select.dataset['key'] = `record-fields:${label}`;
    for (const [key, text] of entries) select.append(option(key, text));
    select.value = value;
    select.addEventListener('change', () => {
      change(select.value);
    });
    const field = el('label', 'record-fields-choice', `${label} `);
    field.append(select);
    bar.append(field);
    return select;
  };
  choice(
    'Draw properties as',
    [
      ['table', 'Table'],
      ['lines', 'Lines'],
    ],
    recordFields === undefined ? 'table' : 'lines',
    (value) => {
      if (value === 'table') send({ type: 'unset', path: ['record-fields'] });
      else linesOf(stylesheet).forEach(send);
    },
  );
  if (recordFields === undefined) return [item, bar];

  const names = (styles: ReadonlyMap<StyleName, { readonly label?: string }>) =>
    [...styles].map(([key, style]) => [key, style.label ?? key] as const);
  const edit = (kind: 'paragraph-style' | 'character-style', style: string): void => {
    const button = el('button', undefined, 'Edit');
    button.type = 'button';
    button.title = `Select the style ${style}`;
    button.dataset['key'] = `record-fields:edit-${kind}`;
    button.addEventListener('click', () => {
      openStyle(kind, style);
    });
    bar.append(button);
  };
  // Only a style with a hanging indent has a column for the values; the one in use is there too.
  choice(
    'Line style',
    names(
      new Map(
        [...stylesheet.paragraphStyles].filter(
          ([key]) => key === recordFields.style || hangs(stylesheet, key),
        ),
      ),
    ),
    recordFields.style,
    (value) => {
      send({ type: 'set', path: ['record-fields', 'style'], value });
    },
  );
  edit('paragraph-style', recordFields.style);
  choice(
    'Label style',
    [['', 'As the line'], ...names(stylesheet.characterStyles)],
    recordFields.label ?? '',
    (value) => {
      const path = ['record-fields', 'label'];
      send(value === '' ? { type: 'unset', path } : { type: 'set', path, value });
    },
  );
  if (recordFields.label !== undefined) edit('character-style', recordFields.label);
  return [item, bar];
}

import {
  NOTE_KINDS,
  hasLeadIn,
  RESERVED_TABLE_STYLE,
  resolveNoteStyle,
  resolveTableStyle,
  type StyleName,
  type Stylesheet,
} from '@stanza/core';
import {
  BREAK_CLASS,
  LIST_CLASS,
  SCOPE_CLASS,
  breakClass,
  cellClass,
  characterClass,
  FOOTER_ROW_CLASS,
  GROUP_ROW_CLASS,
  noteClass,
  LEAD_IN_CLASS,
  listItemClass,
  markClass,
  paragraphClass,
  tableClass,
} from '@stanza/css';
import type {
  CharacterSample,
  StyleKind,
  StylesWebviewMessage,
} from '../../shared/styles-protocol.js';
import { el } from '../shared/dom.js';
import type { AddForm } from './add.js';
import { TABLE_PARTS, partAt, type TablePart } from './table-parts.js';
import {
  SAMPLE_GROUPS,
  matches,
  samplesOf,
  type Sample,
  type SampleGroup,
} from './style-groups.js';
import { recordFieldsCard } from './record-fields.js';

/**
 * The samples of the Styles view (ADR 0107): every paragraph, table, break, note and character style
 * once, in groups that can be collapsed, each sample labelled with its label, name and base and
 * drawn with the CSS of the stylesheet on real content where there is some. They are read-only; a click or
 * Enter selects a style for the inspector. A table style is selected with one of its parts, by
 * where the sample is clicked or from the buttons under it. Only text is written into the page,
 * never markup.
 */

export interface SampleTexts {
  readonly paragraphStyles: Readonly<Record<string, string>>;
  readonly characterStyles: Readonly<Record<string, CharacterSample>>;
}

export interface SamplesOptions {
  /** Asks for a change of the stylesheet, for how properties are drawn (ADR 0180). */
  readonly send: (message: StylesWebviewMessage) => void;
  readonly root: HTMLElement;
  readonly addForm: AddForm;
  /** Called when a style is selected, or undefined when the selected one is gone. */
  readonly select: (sample: Sample | undefined) => void;
  /** The groups that were collapsed when the editor was last open. */
  readonly collapsed: readonly SampleGroup[];
  readonly keepCollapsed: (groups: readonly SampleGroup[]) => void;
}

export interface Samples {
  /** Draws the samples of a stylesheet, keeping the selection if the style is still there. */
  show(stylesheet: Stylesheet): void;
  setTexts(texts: SampleTexts): void;
  /**
   * The text of the block the person came from in the document editor, which the sample of its
   * paragraph style shows in place of the first use (ADR 0107).
   */
  setCameFrom(name: string, text: string): void;
  /** Shows only the styles whose name or label has the text. */
  setFind(text: string): void;
  /**
   * Selects a style, opening its group, and brings it into view if `reveal`. A table style is
   * selected with a part, the table if none is given.
   */
  select(kind: StyleKind, name: string, reveal: boolean, part?: TablePart): void;
  /** Selects no style, and brings the group of the one that was selected into view. */
  clearSelection(): void;
  selected(): Sample | undefined;
  /** The part of the selected table style, or undefined when no table style is selected. */
  selectedPart(): TablePart | undefined;
}

const keyOf = (kind: StyleKind, name: string): string => `${kind}:${name}`;

/** The rows of the sample table of a table style: a header row and four body rows, for the bands. */
const TABLE_ROWS: readonly (readonly string[])[] = [
  ['Pump', 'Before', 'After'],
  ['North', '410 l/s', '520 l/s'],
  ['South', '385 l/s', '515 l/s'],
  ['East', '290 l/s', '330 l/s'],
  ['West', '300 l/s', '345 l/s'],
  // The footer row (ADR 0184).
  ['Total', '1,385 l/s', '1,710 l/s'],
];

export function createSamples(options: SamplesOptions): Samples {
  const { root, addForm } = options;
  const collapsed = new Set<SampleGroup>(options.collapsed);
  let stylesheet: Stylesheet | undefined;
  let all: readonly Sample[] = [];
  let texts: SampleTexts = { paragraphStyles: {}, characterStyles: {} };
  let cameFrom: { readonly name: string; readonly text: string } | undefined;
  let find = '';
  let selectedKey: string | undefined;
  let selectedPart: TablePart = 'table';
  /** The group whose New style opened the form. */
  let addingGroup: SampleGroup | undefined;

  const selected = (): Sample | undefined =>
    all.find((sample) => keyOf(sample.kind, sample.name) === selectedKey);

  /** The text of a paragraph style, from real content, else from a style it stands near, else its label. */
  function textOf(sample: Sample): string {
    if (cameFrom?.name === sample.name) return cameFrom.text;
    const own = texts.paragraphStyles[sample.name];
    if (own !== undefined) return own;
    const toc = /^toc-(\d+)$/.exec(sample.name);
    const near =
      toc !== null
        ? texts.paragraphStyles[`heading-${toc[1] ?? ''}`]
        : sample.name === 'table-of-figures'
          ? texts.paragraphStyles['caption']
          : undefined;
    return near ?? sample.label ?? sample.name;
  }

  /** The text of a paragraph style, after a lead-in when the style has them (ADR 0189). */
  function paragraphText(sample: Sample): (HTMLElement | string)[] {
    const text = textOf(sample);
    if (stylesheet === undefined || !hasLeadIn(stylesheet, sample.name)) return [text];
    return [el('strong', `${markClass('strong')} ${LEAD_IN_CLASS}`, 'Lead-in.'), ` ${text}`];
  }

  function paragraphBody(sample: Sample): HTMLElement {
    const name = sample.name;
    if (sample.group === 'lists') {
      const list = el(name === 'list-numbered' ? 'ol' : 'ul', LIST_CLASS);
      const item = el('li', listItemClass(name));
      item.append(...paragraphText(sample));
      list.append(item);
      return list;
    }
    if (name === 'figure') {
      const figure = el('p', paragraphClass(name));
      figure.append(el('span', 'picture', 'Picture'));
      return figure;
    }
    const paragraph = el(name === 'code' ? 'pre' : 'p', paragraphClass(name));
    paragraph.append(...paragraphText(sample));
    return paragraph;
  }

  function characterBody(sample: Sample): HTMLElement {
    const run = texts.characterStyles[sample.name];
    const paragraph = el('p', paragraphClass('body' as StyleName));
    paragraph.append(
      run?.before ?? 'Text with ',
      el('span', characterClass(sample.name), run?.run ?? sample.label ?? sample.name),
      run?.after ?? ' in it.',
    );
    return paragraph;
  }

  /**
   * A break between the end of one part and the start of the next, as its style draws it, with the
   * light line of the document editor across it, so that a break of space alone is seen too.
   */
  function breakBody(sample: Sample): HTMLElement[] {
    const body = paragraphClass('body' as StyleName);
    const line = el('div', `${BREAK_CLASS} ${breakClass(sample.name)}`);
    line.append(el('span', 'break-line'));
    return [el('p', body, 'The end of one part.'), line, el('p', body, 'The start of the next.')];
  }

  /** A note in its frame, headed by its label, with its text in the paragraph style of the style. */
  function noteBody(sample: Sample): HTMLElement {
    const kind = NOTE_KINDS.find((each) => each === sample.name) ?? 'note';
    const resolved =
      stylesheet === undefined ? undefined : resolveNoteStyle(stylesheet, kind, sample.name);
    const note = el('aside', noteClass(sample.name));
    note.append(
      el(
        'p',
        paragraphClass(resolved?.paragraphStyle ?? ('body' as StyleName)),
        'The pumps stand still while the filters are changed.',
      ),
    );
    return note;
  }

  /** A cell in the style, between two of the default table, so that what the style adds is seen. */
  function cellBody(sample: Sample): HTMLElement {
    const table = el('table', tableClass(RESERVED_TABLE_STYLE));
    const paragraph = paragraphClass(cellStyleOf(RESERVED_TABLE_STYLE));
    const row = el('tr');
    for (const [text, look] of [
      ['Before', undefined],
      [sample.label ?? sample.name, cellClass(sample.name)],
      ['After', undefined],
    ] as const) {
      const cell = el('td', look);
      cell.append(el('p', paragraph, text));
      row.append(cell);
    }
    const body = el('tbody');
    body.append(row);
    table.append(body);
    return table;
  }

  function tableBody(sample: Sample): HTMLElement {
    const cellStyle = cellStyleOf(sample.name);
    const table = el('table', tableClass(sample.name));
    const body = el('tbody');
    TABLE_ROWS.forEach((cells, index) => {
      const row = el('tr');
      if (index === 1) {
        // A group row above the first rows (ADR 0184), to see its look and to choose it.
        const group = el('td', GROUP_ROW_CLASS);
        group.setAttribute('colspan', String(cells.length));
        group.append(el('p', paragraphClass(cellStyle), 'Along the river'));
        const above = el('tr');
        above.append(group);
        body.append(above);
      }
      for (const text of cells) {
        const footer = index === TABLE_ROWS.length - 1 ? FOOTER_ROW_CLASS : undefined;
        const cell = el(index === 0 ? 'th' : 'td', footer);
        cell.append(el('p', paragraphClass(cellStyle), text));
        row.append(cell);
      }
      body.append(row);
    });
    table.append(body);
    return table;
  }

  /** The cell style of a table style, through its bases, else body. */
  function cellStyleOf(name: string): StyleName {
    const resolved =
      stylesheet === undefined ? undefined : resolveTableStyle(stylesheet, name as StyleName);
    return resolved?.cellStyle ?? ('body' as StyleName);
  }

  /** The buttons under a sample table: its parts, and the cell text, which is the cell style. */
  function partButtons(sample: Sample, isSelected: boolean): HTMLElement {
    const bar = el('div', 'table-parts');
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', `Parts of ${sample.label ?? sample.name}`);
    for (const [part, title] of TABLE_PARTS) {
      const button = el('button', undefined, title);
      button.type = 'button';
      button.dataset['part'] = part;
      button.dataset['key'] = `${keyOf(sample.kind, sample.name)}#${part}`;
      button.setAttribute('aria-pressed', String(isSelected && part === selectedPart));
      button.addEventListener('click', () => {
        choose(sample, part);
      });
      bar.append(button);
    }
    const cellStyle = cellStyleOf(sample.name);
    const cellText = el('button', 'cell-text', 'Cell text');
    cellText.type = 'button';
    cellText.dataset['part'] = 'cell-text';
    cellText.dataset['key'] = `${keyOf(sample.kind, sample.name)}#cell-text`;
    cellText.title = `Select the cell style, ${cellStyle}`;
    cellText.addEventListener('click', () => {
      selectStyle('paragraph-style', cellStyle, true);
    });
    bar.append(cellText);
    return bar;
  }

  function choose(sample: Sample, part: TablePart = 'table'): void {
    selectedKey = keyOf(sample.kind, sample.name);
    selectedPart = part;
    draw();
    options.select(sample);
  }

  function sampleElement(sample: Sample): HTMLElement[] {
    const key = keyOf(sample.kind, sample.name);
    const item = el('div', 'sample');
    item.dataset['key'] = key;
    item.tabIndex = 0;
    item.setAttribute('role', 'button');
    const isSelected = key === selectedKey;
    item.setAttribute('aria-pressed', String(isSelected));
    item.classList.toggle('selected', isSelected);

    const label = el('div', 'sample-name');
    label.append(el('b', undefined, sample.label ?? sample.name));
    if (sample.label !== undefined) label.append(' ', el('span', 'style-name', sample.name));
    const about = [
      ...(sample.builtIn ? ['built in'] : []),
      ...(sample.basedOn !== undefined ? [`based on ${sample.basedOn}`] : []),
    ];
    if (about.length > 0) label.append(el('span', 'about', about.join(' · ')));
    item.setAttribute(
      'aria-label',
      [
        sample.label ?? sample.name,
        ...(sample.label !== undefined ? [sample.name] : []),
        ...about,
      ].join(', '),
    );

    const body = el('div', `sample-body ${SCOPE_CLASS}`);
    body.append(
      ...(sample.kind === 'break-style'
        ? breakBody(sample)
        : [
            sample.kind === 'table-style'
              ? tableBody(sample)
              : sample.kind === 'character-style'
                ? characterBody(sample)
                : sample.kind === 'note-style'
                  ? noteBody(sample)
                  : sample.kind === 'cell-style'
                    ? cellBody(sample)
                    : paragraphBody(sample),
          ]),
    );
    item.append(label, body);

    item.addEventListener('click', (event) => {
      choose(
        sample,
        sample.kind === 'table-style' && body.contains(event.target as Node)
          ? partAt(event.target, event.clientX, event.clientY)
          : 'table',
      );
    });
    item.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      choose(sample);
    });
    if (sample.kind !== 'table-style') return [item];
    if (isSelected) item.dataset['part'] = selectedPart;
    return [item, partButtons(sample, isSelected)];
  }

  /** The style a new one of the group is based on: its first style, built in or not. */
  function baseFor(group: SampleGroup, kind: StyleKind): string | undefined {
    if (kind === 'character-style' || kind === 'break-style' || kind === 'cell-style') {
      return undefined;
    }
    const first = all.find(
      (sample) => sample.group === group && sample.kind === kind && !sample.builtIn,
    );
    return first?.name ?? (kind === 'paragraph-style' ? 'body' : 'table');
  }

  function draw(): void {
    const focused =
      document.activeElement instanceof HTMLElement && root.contains(document.activeElement)
        ? document.activeElement.dataset['key']
        : undefined;
    const sections: HTMLElement[] = [];
    for (const { id, title, kind } of SAMPLE_GROUPS) {
      const members = all.filter((sample) => sample.group === id);
      const shown = members.filter((sample) => matches(sample, find));
      // An empty group is left out, apart from Character and Cell styles, so that New style can be
      // reached.
      const kept = id === 'characters' || id === 'cells';
      if (shown.length === 0 && (find !== '' || members.length > 0 || !kept)) continue;
      const open = !collapsed.has(id) || find !== '';
      const section = el('section', 'sample-group');
      section.dataset['group'] = id;
      const head = el('div', 'group-head');
      const toggle = el('button', 'group-toggle');
      toggle.type = 'button';
      toggle.setAttribute('aria-expanded', String(open));
      toggle.append(`${open ? '▾' : '▸'} ${title} `, el('span', 'count', String(shown.length)));
      toggle.addEventListener('click', () => {
        if (collapsed.has(id)) collapsed.delete(id);
        else collapsed.add(id);
        options.keepCollapsed([...collapsed]);
        draw();
      });
      const add = el('button', 'new-style', 'New style');
      add.type = 'button';
      add.title = `New style in ${title}`;
      add.addEventListener('click', () => {
        if (stylesheet === undefined) return;
        collapsed.delete(id);
        addingGroup = id;
        addForm.open(kind, stylesheet, baseFor(id, kind));
        draw();
        addForm.element.querySelector('input')?.focus();
      });
      head.append(toggle);
      // A document offers the five built-in kinds of note, so a new style could not be chosen
      // there (B-553); kinds of one's own are B-559.
      if (kind !== 'note-style') head.append(add);
      section.append(head);
      if (addingGroup === id && addForm.openFor() === kind) section.append(addForm.element);
      if (open) {
        const list = el('div', 'group-samples');
        list.append(...shown.flatMap(sampleElement));
        if (id === 'tables' && find === '' && stylesheet !== undefined) {
          list.append(
            ...recordFieldsCard(stylesheet, options.send, (style, name) => {
              selectStyle(style, name, true);
            }),
          );
        }
        section.append(list);
      }
      sections.push(section);
    }
    if (sections.length === 0) {
      sections.push(el('p', 'samples-empty', `No style matches “${find}”.`));
    }
    root.replaceChildren(...sections);
    if (focused !== undefined) {
      root.querySelector<HTMLElement>(`[data-key="${CSS.escape(focused)}"]`)?.focus();
    }
  }

  function reveal(): void {
    if (selectedKey === undefined) return;
    root
      .querySelector<HTMLElement>(`[data-key="${CSS.escape(selectedKey)}"]`)
      ?.scrollIntoView({ block: 'center' });
  }

  function selectStyle(kind: StyleKind, name: string, scroll: boolean, part?: TablePart): void {
    const sample = all.find((each) => each.kind === kind && each.name === name);
    if (sample === undefined) return;
    selectedKey = keyOf(kind, name);
    selectedPart = part ?? 'table';
    collapsed.delete(sample.group);
    draw();
    if (scroll) reveal();
    options.select(sample);
  }

  return {
    show(next) {
      stylesheet = next;
      all = samplesOf(next);
      addForm.update(next);
      if (addForm.openFor() === undefined) addingGroup = undefined;
      const had = selectedKey;
      if (selected() === undefined) selectedKey = undefined;
      draw();
      if (had !== undefined && selectedKey === undefined) options.select(undefined);
    },
    setTexts(next) {
      texts = next;
      draw();
    },
    setCameFrom(name, text) {
      cameFrom = { name, text };
      draw();
    },
    setFind(text) {
      find = text;
      draw();
    },
    select: selectStyle,
    clearSelection() {
      const was = selected();
      selectedKey = undefined;
      draw();
      if (was !== undefined) {
        root
          .querySelector<HTMLElement>(`[data-group="${was.group}"]`)
          ?.scrollIntoView({ block: 'start' });
      }
      options.select(undefined);
    },
    selected,
    selectedPart: () => (selected()?.kind === 'table-style' ? selectedPart : undefined),
  };
}

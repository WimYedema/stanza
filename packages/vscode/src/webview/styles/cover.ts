import {
  COVER_ALIGNMENTS,
  coverGrid,
  entriesGrid,
  gridRows,
  coverEntries,
  type CellRange,
  type Cover,
  type CoverEntry,
  type CoverLayoutRow,
  type PageMargins,
  type PageTemplate,
  type Stylesheet,
} from '@stanza/core';
import { COVER_PRESETS, coverSource, entriesSource } from '@stanza/format';
import type { NewColor, StylesWebviewMessage } from '../../shared/styles-protocol.js';
import {
  el,
  option,
  redrawKeepingFocus,
  simpleRow as row,
  simpleSection as section,
} from '../shared/dom.js';
import {
  button,
  confirmBox,
  entriesBox,
  heightText,
  itemButtons,
  moved,
  parseHeight,
  removed,
  replaced,
  without,
  type EntriesContext,
} from './entries.js';
import { backgroundPicker, withNewColor } from './background.js';
import { applyCells, gridPanel, markArea, type CellAction } from './grid.js';
import { measures } from './measure.js';
import { numberFrom } from '../shared/style-properties.js';

export { heightText, parseHeight } from './entries.js';

/**
 * The cover and the title block of a page template in the Pages panel (ADR 0091). The panel keeps
 * a model of both, draws it, and after every change writes the whole cover or title block back to
 * the host as YAML, which it applies as one edit. Text that the panel edits is kept as it is written
 * in the stylesheet, as one text part, so that `slotSource` writes it unchanged and the stylesheet
 * reads its tokens.
 */

const SIDES = ['top', 'right', 'bottom', 'left'] as const;
const SIDE_KEYS = { top: 'topPt', right: 'rightPt', bottom: 'bottomPt', left: 'leftPt' } as const;

type Kind = 'none' | 'list' | 'rows' | 'grid';

export interface CoverEditor {
  readonly element: HTMLElement;
  /** Draws the cover and title block of a template, unless they are what is drawn already. */
  update(name: string, template: PageTemplate, stylesheet: Stylesheet): void;
  /** The paths of the images of the project, to choose from. */
  setImages(paths: readonly string[]): void;
  /** Draws again from the stylesheet, after a change was refused. */
  reset(): void;
  /** Applies what the preview asks for cells of a grid cover (ADR 0096). */
  cells(range: CellRange, action: CellAction): void;
  /** Marks an area of a grid cover, which the preview selected. */
  selectArea(name: string | undefined): void;
  /** Shows the cover for the cover page, or the title block for the body pages (ADR 0096). */
  showPart(part: 'cover' | 'body'): void;
}

/**
 * What a change of the kind of a cover loses, said to the person before it is made, or nothing
 * when it keeps everything: rows become a grid and back, and a list becomes rows or one area.
 */
export function coverLoss(cover: Cover | undefined, to: string): string | undefined {
  if (cover === undefined || cover.kind === to) return undefined;
  const entries = coverEntries(cover).length;
  const counted = (count: number, one: string, many: string): string =>
    `${String(count)} ${count === 1 ? one : many}`;
  if (to === 'none') {
    if (cover.kind === 'list' && entries === 0) return undefined;
    return `No cover removes the cover with its ${counted(entries, 'entry', 'entries')}.`;
  }
  if (to === 'list' && cover.kind === 'rows') {
    return `A list keeps the entries, but not the heights, alignment and backgrounds of the ${counted(cover.rows.length, 'row', 'rows')}, nor the margins of the cover.`;
  }
  if (to === 'list' && cover.kind === 'grid') {
    const areas = Object.keys(cover.area).length;
    return `A list keeps the entries, but not the columns and rows, nor the places, alignment and backgrounds of the ${counted(areas, 'area', 'areas')}.`;
  }
  return undefined;
}

export function createCoverEditor(
  send: (message: StylesWebviewMessage) => void,
  /** Tells the preview which area of a grid cover is selected. */
  selected: (name: string | undefined) => void = () => undefined,
): CoverEditor {
  const element = el('div', 'cover-editor');
  const status = el('p', 'status');
  status.setAttribute('role', 'status');
  const coverRoot = el('div');
  const titleRoot = el('div');
  const list = el('datalist');
  list.id = 'cover-images';
  const coverSection = section(
    'Cover',
    el(
      'p',
      'hint',
      'A list from the top, rows from top to bottom, or a grid of areas. Heights are points, shares such as 2fr, or empty to grow with the content. Values the program fills in are links, such as [](keimeno:title).',
    ),
    coverRoot,
  );
  const titleSection = section(
    'Title block',
    el('p', 'hint', 'Written at the top of the first page of the body, before its text.'),
    titleRoot,
  );
  element.append(status, list, coverSection, titleSection);

  let images: readonly string[] = [];
  /** The area of a grid cover that is selected in the panel and the preview. */
  let selectedArea: string | undefined;
  /** What the preset applied last shows, said under the choice of presets. */
  let presetNote: string | undefined;
  let current:
    | {
        readonly name: string;
        readonly template: PageTemplate;
        /** The stylesheet as the host sent it, and with a color that was just asked for. */
        readonly given: Stylesheet;
        stylesheet: Stylesheet;
        cover: Cover | undefined;
        titleBlock: readonly CoverEntry[] | undefined;
      }
    | undefined;
  /** What is drawn, so that the text the host sends back after an edit does not draw it again. */
  let drawnKey: string | undefined;
  let drawnFor: string | undefined;

  const keyOf = (
    cover: Cover | undefined,
    titleBlock: readonly CoverEntry[] | undefined,
    stylesheet: Stylesheet,
  ) =>
    JSON.stringify([
      // The list of colors shows the theme, so a change of a color draws the panel again.
      [...stylesheet.tokens.colors],
      cover === undefined ? null : coverSource(cover),
      titleBlock === undefined ? null : entriesSource(titleBlock),
    ]);

  const context = (): EntriesContext => ({
    stylesheet: current?.stylesheet ?? ({} as Stylesheet),
    images,
    listId: list.id,
  });

  function writeCover(cover: Cover | undefined, redraw: boolean, color?: NewColor): void {
    if (current === undefined) return;
    status.textContent = '';
    current.cover = cover;
    if (color !== undefined) current.stylesheet = withNewColor(current.stylesheet, color);
    drawnKey = keyOf(current.cover, current.titleBlock, current.stylesheet);
    send({
      type: 'set-block',
      path: ['page-templates', current.name, 'cover'],
      source: cover === undefined ? null : coverSource(cover),
      ...(color === undefined ? {} : { color }),
    });
    // Every field holds the model it was drawn with, so the panel is drawn again after a change.
    if (redraw) draw();
    else redrawKeepingFocus(element, draw);
  }

  function writeTitleBlock(entries: readonly CoverEntry[] | undefined, redraw: boolean): void {
    if (current === undefined) return;
    status.textContent = '';
    current.titleBlock = entries;
    drawnKey = keyOf(current.cover, current.titleBlock, current.stylesheet);
    send({
      type: 'set-block',
      path: ['page-templates', current.name, 'title-block'],
      source: entries === undefined ? null : entriesSource(entries),
    });
    if (redraw) draw();
    else redrawKeepingFocus(element, draw);
  }

  /** A change of the list of entries redraws only when entries were added, moved or removed. */
  const sameShape = (a: readonly CoverEntry[], b: readonly CoverEntry[]): boolean =>
    a.length === b.length &&
    a.every(
      (entry, index) =>
        entry.kind === b[index]?.kind &&
        (entry.kind !== 'table' || entry.rows.length === (b[index] as typeof entry).rows.length),
    );

  /** The margins of a cover of rows or a grid; empty takes the margin of the page. */
  function marginBox(cover: Cover & { kind: 'rows' | 'grid' }): HTMLElement {
    const template = current?.template;
    const margins = SIDES.map((side) => {
      const input = el('input');
      input.type = 'number';
      input.step = 'any';
      input.min = '0';
      input.placeholder = template === undefined ? '' : String(template.margins[SIDE_KEYS[side]]);
      measures(input, { target: 'cover', what: 'margin', side });
      const own = cover.margins?.[SIDE_KEYS[side]];
      input.value = own === undefined ? '' : String(own);
      input.addEventListener('change', () => {
        const value = numberFrom(input.value);
        if (value === undefined) return;
        const key = SIDE_KEYS[side];
        const others: Partial<PageMargins> = without({ ...cover.margins }, key);
        const next: Partial<PageMargins> = value === null ? others : { ...others, [key]: value };
        const rest = without(cover, 'margins');
        writeCover(
          (Object.keys(next).length === 0 ? rest : { ...rest, margins: next }) as Cover,
          false,
        );
      });
      return row(side.charAt(0).toUpperCase() + side.slice(1), input, el('span', 'unit', 'pt'));
    });
    // A picture that fills the page behind the cover, stretched to it (ADR 0097).
    const background = el('input');
    background.type = 'text';
    background.setAttribute('list', list.id);
    background.placeholder = 'none';
    background.value = cover.backgroundImage ?? '';
    background.addEventListener('change', () => {
      const path = background.value.trim();
      const rest = without(cover, 'backgroundImage');
      writeCover((path === '' ? rest : { ...rest, backgroundImage: path }) as Cover, false);
    });
    const box = el('div', 'cover-margins');
    box.append(
      el('p', 'hint', 'Margins of the cover; empty takes the margin of the page.'),
      ...margins,
      row('Background image', background),
      el(
        'p',
        'hint',
        'A PNG or JPEG behind the whole cover page, stretched to it: make it in the proportions of the page.',
      ),
    );
    return box;
  }

  function drawRows(cover: Cover & { kind: 'rows' }): HTMLElement[] {
    const setRows = (rows: readonly CoverLayoutRow[], redraw: boolean, color?: NewColor): void => {
      writeCover({ ...cover, rows }, redraw, color);
    };
    const rowBoxes = cover.rows.map((layoutRow, index) => {
      const box = el('div', 'cover-row-box');
      const head = el('div', 'cover-head');
      head.append(
        el('span', 'cover-kind', `Row ${String(index + 1)}`),
        itemButtons('row', (action) => {
          if (action === 'remove') setRows(removed(cover.rows, index), true);
          else setRows(moved(cover.rows, index, action === 'up' ? -1 : 1), true);
        }),
      );
      const height = el('input');
      height.type = 'text';
      height.value = heightText(layoutRow.height);
      height.placeholder = 'grows';
      measures(height, { target: 'cover', what: 'row', index });
      height.addEventListener('change', () => {
        const parsed = parseHeight(height.value);
        if (parsed === undefined) {
          status.textContent = `"${height.value}" is not a height: write points such as 100, a share such as 2fr, or nothing.`;
          return;
        }
        setRows(replaced(cover.rows, index, { ...layoutRow, height: parsed }), false);
      });
      const valign = el('select');
      valign.append(...COVER_ALIGNMENTS.map((value) => option(value, value)));
      valign.value = layoutRow.valign;
      valign.addEventListener('change', () => {
        const chosen = COVER_ALIGNMENTS.find((value) => value === valign.value) ?? 'top';
        setRows(replaced(cover.rows, index, { ...layoutRow, valign: chosen }), false);
      });
      const background = backgroundPicker({
        stylesheet: () => current?.stylesheet,
        template: current?.name ?? '',
        area: 'cover',
        suggestion: `Cover row ${String(index + 1)} background`,
        value: layoutRow.background,
        send,
        set: (value, color) => {
          const rest = without(layoutRow, 'background');
          setRows(
            replaced(
              cover.rows,
              index,
              value === undefined ? rest : { ...rest, background: value },
            ),
            false,
            color,
          );
        },
      });
      box.append(
        head,
        row('Height', height),
        row('Align', valign),
        row('Background', background),
        entriesBox(layoutRow.content, context(), (content) => {
          setRows(
            replaced(cover.rows, index, { ...layoutRow, content }),
            !sameShape(layoutRow.content, content),
          );
        }),
      );
      return box;
    });
    const addRow = button('Add a row', 'Add a row at the bottom of the cover', () => {
      const grows = cover.rows.some((existing) => existing.height.kind === 'share');
      setRows(
        [
          ...cover.rows,
          {
            height: grows ? { kind: 'share', fr: 1 } : { kind: 'auto' },
            valign: 'top',
            content: [],
          },
        ],
        true,
      );
    });
    return [marginBox(cover), ...rowBoxes, addRow];
  }

  function draw(): void {
    if (current === undefined) return;
    const cover = current.cover;
    const kind: Kind = cover === undefined ? 'none' : cover.kind;
    const select = el('select');
    select.append(
      option('none', 'No cover'),
      option('list', 'A list from the top'),
      option('rows', 'Rows'),
      option('grid', 'A grid of areas'),
    );
    select.value = kind;
    const changeKind = (to: string): void => {
      const entries = cover === undefined ? [] : coverEntries(cover);
      const laid = cover?.kind === 'rows' || cover?.kind === 'grid' ? cover : undefined;
      // The margins and the background image stay with rows and grids (ADR 0097).
      const withMargins = {
        ...(laid?.margins !== undefined ? { margins: laid.margins } : {}),
        ...(laid?.backgroundImage !== undefined ? { backgroundImage: laid.backgroundImage } : {}),
      };
      if (to === 'none') writeCover(undefined, true);
      else if (to === 'list') writeCover({ kind: 'list', entries }, true);
      else if (to === 'grid') {
        // Rows keep their places as a grid of one column; anything else becomes one area.
        const grid = cover?.kind === 'rows' ? coverGrid(cover) : entriesGrid(entries);
        writeCover({ ...grid, ...withMargins }, true);
      } else if (cover?.kind === 'grid') {
        const rows = gridRows(cover);
        if (rows === undefined) {
          select.value = 'grid';
          status.textContent =
            'Only a grid of one column, without an area across rows, can become rows; make it a list, or change the grid first.';
          return;
        }
        writeCover({ kind: 'rows', ...withMargins, rows }, true);
      } else {
        writeCover(
          {
            kind: 'rows',
            ...withMargins,
            rows: [{ height: { kind: 'auto' }, valign: 'top', content: entries }],
          },
          true,
        );
      }
    };
    const confirmSlot = el('div');
    select.addEventListener('change', () => {
      const to = select.value;
      const loss = coverLoss(cover, to);
      if (loss === undefined) {
        changeKind(to);
        return;
      }
      // A change that loses what was made is asked first, in the panel (ADR 0096).
      select.value = kind;
      confirmSlot.replaceChildren(
        confirmBox(
          loss,
          'Change',
          () => {
            confirmSlot.replaceChildren();
            select.value = to;
            changeKind(to);
          },
          () => {
            confirmSlot.replaceChildren();
          },
        ),
      );
    });
    const parts: HTMLElement[] = [row('Kind', select), confirmSlot, ...presetParts(cover)];
    if (cover?.kind === 'list') {
      parts.push(
        entriesBox(cover.entries, context(), (entries) => {
          writeCover({ kind: 'list', entries }, !sameShape(cover.entries, entries));
        }),
      );
    } else if (cover?.kind === 'rows') {
      parts.push(...drawRows(cover));
    } else if (cover?.kind === 'grid') {
      parts.push(
        marginBox(cover),
        ...gridPanel(cover, {
          target: 'cover',
          entries: context(),
          selected: selectedArea,
          template: current.name,
          send,
          write: (grid, redraw, color) => {
            writeCover(grid, redraw, color);
          },
          refuse: (message) => {
            status.textContent = message;
          },
          select: (name) => {
            selectedArea = name;
            markArea(coverRoot, name);
            selected(name);
          },
        }),
      );
    }
    coverRoot.replaceChildren(...parts);
    drawTitleBlock();
  }

  /**
   * The choice of a preset to start the cover from (ADR 0100). The host writes it, with the styles
   * and colors it uses that the stylesheet lacks; a cover there is is replaced after a question.
   */
  function presetParts(cover: Cover | undefined): HTMLElement[] {
    const choice = el('select');
    choice.title = 'Start the cover from a preset, which you then change';
    choice.append(
      option('', 'Choose a preset…'),
      ...COVER_PRESETS.map((preset) => option(preset.id, preset.label)),
    );
    const about = el('p', 'hint');
    about.hidden = presetNote === undefined;
    about.textContent = presetNote ?? '';
    const slot = el('div');
    const apply = (id: string): void => {
      if (current === undefined) return;
      const preset = COVER_PRESETS.find((candidate) => candidate.id === id);
      status.textContent = '';
      send({ type: 'apply-preset', template: current.name, preset: id });
      // The panel is drawn again with the new cover, so the note is kept with the editor.
      presetNote =
        preset === undefined || preset.fields.length === 0
          ? undefined
          : `${preset.description} It shows the fields ${preset.fields.join(', ')}: declare them in the project file (metadata-fields) to fill them.`;
      about.hidden = presetNote === undefined;
      about.textContent = presetNote ?? '';
    };
    choice.addEventListener('change', () => {
      const id = choice.value;
      choice.value = '';
      const preset = COVER_PRESETS.find((candidate) => candidate.id === id);
      if (preset === undefined) return;
      if (cover === undefined) {
        apply(id);
        return;
      }
      slot.replaceChildren(
        confirmBox(
          `"${preset.label}" replaces the cover. ${preset.description} Styles and colors of the same names that the stylesheet has are kept; the others are added.`,
          'Replace',
          () => {
            slot.replaceChildren();
            apply(id);
          },
          () => {
            slot.replaceChildren();
          },
        ),
      );
    });
    return [row('Start from', choice), slot, about];
  }

  function drawTitleBlock(): void {
    if (current === undefined) return;
    const titleBlock = current.titleBlock;
    const toggle = el('select');
    toggle.append(option('none', 'No title block'), option('entries', 'A title block'));
    toggle.value = titleBlock === undefined ? 'none' : 'entries';
    toggle.addEventListener('change', () => {
      writeTitleBlock(toggle.value === 'none' ? undefined : (titleBlock ?? []), true);
    });
    // A template with no title matter shows the title nowhere (ADR 0144): offer the title block of
    // a new project, with the styles it uses.
    const add =
      titleBlock === undefined && current.cover === undefined
        ? [
            el(
              'p',
              'hint',
              'Documents on this template show their title nowhere on the page. Add title block writes the title and the authors at the top of the first page.',
            ),
            button('Add title block', 'Write a title block with the title and the authors', () => {
              if (current === undefined) return;
              status.textContent = '';
              send({ type: 'add-title-block', template: current.name });
            }),
          ]
        : [];
    titleRoot.replaceChildren(
      row('Kind', toggle),
      ...add,
      ...(titleBlock === undefined
        ? []
        : [
            entriesBox(titleBlock, context(), (entries) => {
              writeTitleBlock(entries, !sameShape(titleBlock, entries));
            }),
          ]),
    );
  }

  return {
    element,
    update(name, template, stylesheet) {
      const key = keyOf(template.cover, template.titleBlock, stylesheet);
      const same = current?.name === name && key === drawnKey;
      current = {
        name,
        template,
        given: stylesheet,
        stylesheet,
        cover: template.cover,
        titleBlock: template.titleBlock,
      };
      if (same) return;
      // A change of a color, such as from this panel, keeps the cursor where it is.
      const redrawn = drawnFor === name;
      drawnKey = key;
      drawnFor = name;
      if (redrawn) redrawKeepingFocus(element, draw);
      else draw();
    },
    setImages(paths) {
      images = paths;
      list.replaceChildren(...paths.map((path) => option(path, path)));
    },
    cells(range, action) {
      const cover = current?.cover;
      if (cover?.kind !== 'grid') return;
      const edit = applyCells(cover, range, action);
      if (!edit.ok) {
        status.textContent = edit.message;
        return;
      }
      selectedArea = edit.select;
      writeCover(edit.grid, true);
      selected(selectedArea);
    },
    showPart(part) {
      coverSection.hidden = part !== 'cover';
      titleSection.hidden = part !== 'body';
    },
    selectArea(name) {
      selectedArea = name;
      markArea(coverRoot, name);
    },
    reset() {
      drawnKey = undefined;
      if (current !== undefined) {
        current.stylesheet = current.given;
        drawnKey = keyOf(current.template.cover, current.template.titleBlock, current.given);
        current.cover = current.template.cover;
        current.titleBlock = current.template.titleBlock;
        draw();
      }
    },
  };
}

/** Shows a message on the panel, as a refused change does elsewhere. */
export function refuseCover(editor: CoverEditor, message: string): void {
  const status = editor.element.querySelector('.status');
  if (status !== null) status.textContent = message;
  editor.reset();
}

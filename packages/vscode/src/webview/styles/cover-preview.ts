import {
  PAGE_SIZES,
  coverEntries,
  gridEntries,
  type CellRange,
  type CoverEntry,
  type CoverGrid,
  type DocumentMeta,
  type PageTemplate,
  type SlotPart,
  type Stylesheet,
} from '@stanza/core';
import { SCOPE_CLASS } from '@stanza/css';
import { drawBand, drawCover, drawTitleBlock, entryOfElement } from '../shared/sheet.js';
import { GRID_HINT, attachOverlay } from './grid-overlay.js';
import { drawMeasure, type Measure } from './measure.js';
import type { CellAction, GridTarget } from './grid.js';
import type { PagePart } from './families.js';

/**
 * The preview of the cover and title block of a page template in the style editor (ADR 0091): the
 * cover on a sheet of its own, and the top of the first page with the title block, as the document
 * editor draws them (item 222), filled with sample metadata. A grid of the cover, header or footer
 * is drawn with its cells and areas, to edit it (ADR 0096). The Title part shows the cover page and
 * the first page side by side, or one under the other when there is no room, and offers a cover
 * where there is none (ADR 0207); the Pages part shows a page with its header and footer.
 */

export interface CoverPreviewElements {
  /** Holds the sheets; hidden when the template has nothing to show. */
  readonly root: HTMLElement;
  readonly cover: HTMLElement;
  readonly first: HTMLElement;
  /** In the place of the cover of a layout that has none: offers to add one. */
  readonly noCover?: HTMLElement;
  /** Holds the cover, or what is in its place, with its title. */
  readonly coverColumn?: HTMLElement;
  readonly titleBlock: HTMLElement;
  /** The header and the footer, on the first page at their distances from the edges. */
  readonly header?: HTMLElement;
  readonly footer?: HTMLElement;
  /** Where the actions for dragged cells are offered. */
  readonly bar?: HTMLElement;
}

const el = (tag: string, className: string, text: string): HTMLElement => {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
};

const pt = (value: number): string => `${String(Math.round(value * 1000) / 1000)}pt`;

/** Where Word puts a header and a footer from the edge of the page without a distance: 1.25 cm. */
const BAND_DISTANCE_PT = 35.4;

/** The space around and between two pages side by side, in pixels. */
const PAGES_ROOM_PX = 84;
/** Two pages smaller than this are put one under the other. */
const SMALLEST_ZOOM = 0.45;

/** What the section field shows in a sample header or footer. */
const SAMPLE_SECTION = '1 Introduction';

/** The fields that the entries show, each with its name as its sample value. */
function fieldsOf(entries: readonly CoverEntry[]): Record<string, string> {
  const fields: Record<string, string> = {};
  const visit = (parts: readonly SlotPart[]): void => {
    for (const part of parts) if (part.kind === 'field') fields[part.name] = `‹${part.name}›`;
  };
  for (const entry of entries) {
    if (entry.kind === 'paragraph') visit(entry.text);
    if (entry.kind === 'table') for (const row of entry.rows) visit(row.value);
  }
  return fields;
}

/** Sample metadata for a template: the title, authors and classification, and the field names. */
export function sampleMeta(template: PageTemplate): DocumentMeta {
  const bands = [template.header?.grid, template.footer?.grid].flatMap((grid) =>
    grid === undefined ? [] : gridEntries(grid),
  );
  const entries = [
    ...(template.cover === undefined ? [] : coverEntries(template.cover)),
    ...(template.titleBlock ?? []),
    ...bands,
  ];
  return {
    title: 'Title of the document',
    authors: ['First Author', 'Second Author'],
    classification: 'Internal',
    fields: fieldsOf(entries),
  };
}

/** A line of text on a page: an entry by its place in the panel, or a slot of a header or footer. */
export interface PageLine {
  readonly target: 'cover' | 'title-block' | 'header' | 'footer';
  readonly index: number;
}

const SLOT_CLASSES = ['slot-left', 'slot-center', 'slot-right'];
/** A press that moves further than this is a drag, not a click. */
const DRAG_PX = 4;

export interface GridHandlers {
  /** A line was clicked, to find it in the panel. */
  line?(line: PageLine): void;
  cells(target: GridTarget, range: CellRange, action: CellAction): void;
  select(target: GridTarget, name: string | undefined): void;
  /** Adds a cover page to a layout without one. */
  addCover(): void;
}

export interface CoverPreview {
  /**
   * Draws the cover and title block of a template, or hides the preview for none; with a part, only
   * the cover and the first page, or only a page with its header and footer.
   */
  show(template: PageTemplate | undefined, stylesheet: Stylesheet, part?: PagePart): void;
  setImages(images: ReadonlyMap<string, string>): void;
  /** Draws grids with their cells, and tells `handlers` what is done with them (ADR 0096). */
  setEditing(handlers: GridHandlers): void;
  /** Marks the selected area of a grid. */
  select(target: GridTarget, name: string | undefined): void;
  /** Marks the line whose text is edited in the panel, or none. */
  mark(line: PageLine | undefined): void;
  /** Shows with an arrow what the field with the cursor sizes, or nothing. */
  measure(measure: Measure | undefined): void;
}

export function createCoverPreview(elements: CoverPreviewElements): CoverPreview {
  const scoped = [elements.cover, elements.titleBlock, elements.header, elements.footer];
  for (const element of scoped) element?.classList.add(SCOPE_CLASS);
  let images: ReadonlyMap<string, string> = new Map();
  let last:
    { template: PageTemplate | undefined; stylesheet: Stylesheet; part?: PagePart } | undefined;
  let handlers: GridHandlers | undefined;
  let measured: Measure | undefined;
  let marked: PageLine | undefined;

  /** The entries of a part of the page in the order of the panel. */
  function entriesOf(target: PageLine['target']): readonly CoverEntry[] {
    const template = last?.template;
    if (template === undefined) return [];
    if (target === 'title-block') return template.titleBlock ?? [];
    if (target === 'cover') {
      const { cover } = template;
      return cover === undefined
        ? []
        : cover.kind === 'grid'
          ? gridEntries(cover)
          : coverEntries(cover);
    }
    const grid = template[target]?.grid;
    return grid === undefined ? [] : gridEntries(grid);
  }
  const lineRoots = (): readonly (readonly [PageLine['target'], HTMLElement | undefined])[] => [
    ['cover', elements.cover],
    ['title-block', elements.titleBlock],
    ['header', elements.header],
    ['footer', elements.footer],
  ];

  function lineOf(element: Element): PageLine | undefined {
    for (const [target, root] of lineRoots()) {
      if (root?.contains(element) !== true) continue;
      for (let at: Element | null = element; at !== null && at !== root; at = at.parentElement) {
        const entry = entryOfElement(at);
        const classes = at.classList;
        const index =
          entry === undefined
            ? SLOT_CLASSES.findIndex((name) => classes.contains(name))
            : entriesOf(target).indexOf(entry);
        if (index >= 0) return { target, index };
      }
    }
    return undefined;
  }

  function drawMark(): void {
    for (const old of elements.root.querySelectorAll('.line-marked')) {
      old.classList.remove('line-marked');
    }
    if (marked === undefined) return;
    const { target, index } = marked;
    const root = lineRoots().find(([name]) => name === target)?.[1];
    const entry = entriesOf(target)[index];
    const found =
      root?.querySelector('.slots') != null
        ? root.querySelector(`.${SLOT_CLASSES[index] ?? ''}`)
        : [...(root?.querySelectorAll('*') ?? [])].find(
            (each) => entry !== undefined && entryOfElement(each) === entry,
          );
    found?.classList.add('line-marked');
  }

  let pressed: { readonly x: number; readonly y: number } | undefined;
  elements.root.addEventListener(
    'mousedown',
    ({ clientX, clientY }) => {
      pressed = { x: clientX, y: clientY };
    },
    true,
  );
  elements.root.addEventListener('click', ({ clientX, clientY, target }) => {
    const moved = pressed === undefined ? 0 : Math.hypot(clientX - pressed.x, clientY - pressed.y);
    if (moved > DRAG_PX || !(target instanceof Element)) return;
    // The cells of a grid lie over its lines while it is edited.
    const under =
      'elementsFromPoint' in document ? document.elementsFromPoint(clientX, clientY) : [];
    for (const element of [target, ...under]) {
      const line = lineOf(element);
      if (line === undefined) continue;
      handlers?.line?.(line);
      return;
    }
  });
  const sheets = () => ({
    cover: elements.cover,
    body: elements.first,
    ...(elements.header !== undefined ? { header: elements.header } : {}),
    ...(elements.footer !== undefined ? { footer: elements.footer } : {}),
  });
  const selected: Record<GridTarget, string | undefined> = {
    cover: undefined,
    header: undefined,
    footer: undefined,
  };

  /** What the bar says while a grid is shown and no cells are selected. */
  function showHint(): void {
    const { bar } = elements;
    if (bar === undefined) return;
    const grids = (
      elements.root.hidden ? [] : [...elements.root.querySelectorAll('.cover-grid.editing')]
    ).filter((grid) => grid.closest('[hidden]') === null);
    bar.hidden = grids.length === 0;
    if (bar.childElementCount === 0) {
      bar.append(el('span', 'hint', GRID_HINT));
    }
  }

  /** Puts the cells of a grid over its drawing, while the grids are edited. */
  function overlay(root: HTMLElement, target: GridTarget, grid: CoverGrid): void {
    const layout = root.querySelector<HTMLElement>('.cover-grid');
    const { bar } = elements;
    if (layout === null || handlers === undefined || bar === undefined) return;
    const edit = handlers;
    attachOverlay(layout, grid, selected[target], bar, {
      cells: (range, action) => {
        edit.cells(target, range, action);
      },
      select: (name) => {
        selected[target] = name;
        edit.select(target, name);
      },
    });
  }

  /** A header or footer, its slots or its grid, at its distance from the edge of the page. */
  function drawBandOf(
    root: HTMLElement | undefined,
    target: 'header' | 'footer',
    template: PageTemplate,
    stylesheet: Stylesheet,
    meta: DocumentMeta,
  ): void {
    if (root === undefined) return;
    const spec = template[target];
    const { widthPt } = PAGE_SIZES[template.size];
    const { margins } = template;
    drawBand(root, spec, meta, SAMPLE_SECTION, {
      widthPt: widthPt - margins.leftPt - margins.rightPt,
      stylesheet,
      images,
      editing: handlers !== undefined,
    });
    if (root.hidden) return;
    const margin = target === 'header' ? margins.topPt : margins.bottomPt;
    const distance = spec?.distancePt ?? Math.min(BAND_DISTANCE_PT, margin / 2);
    root.style.position = 'absolute';
    root.style.left = pt(margins.leftPt);
    root.style.right = pt(margins.rightPt);
    root.style.setProperty(target === 'header' ? 'top' : 'bottom', pt(distance));
    if (spec?.grid !== undefined) overlay(root, target, spec.grid);
  }

  /** Makes two pages fit side by side, or one under the other in a narrow window. */
  function fit(): void {
    const { root } = elements;
    const template = last?.template;
    const room = root.clientWidth - PAGES_ROOM_PX;
    if (last?.part !== 'title' || template === undefined || room <= 0) {
      root.style.removeProperty('--page-zoom');
      root.classList.remove('stacked');
      return;
    }
    const page = (PAGE_SIZES[template.size].widthPt * 96) / 72;
    const beside = room / (2 * page);
    const stacked = beside < SMALLEST_ZOOM;
    root.classList.toggle('stacked', stacked);
    const zoom = Math.min(1, stacked ? room / page : beside);
    root.style.setProperty('--page-zoom', String(Math.floor(zoom * 1000) / 1000));
  }
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => {
      fit();
    }).observe(elements.root);
  }
  if (elements.noCover !== undefined) {
    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'primary';
    add.textContent = 'Add a cover page';
    add.addEventListener('click', () => {
      handlers?.addCover();
    });
    elements.noCover.append(el('p', '', 'This layout has no cover page.'), add);
  }

  function draw(): void {
    const template = last?.template;
    if (elements.bar !== undefined) elements.bar.replaceChildren();
    if (last === undefined || template === undefined) {
      elements.root.hidden = true;
      return;
    }
    const meta = sampleMeta(template);
    const { part } = last;
    const { widthPt, heightPt } = PAGE_SIZES[template.size];
    const { margins } = template;
    for (const sheet of [elements.cover, elements.first]) {
      sheet.style.width = pt(widthPt);
      sheet.style.boxSizing = 'border-box';
      sheet.style.position = 'relative';
    }
    elements.cover.style.minHeight = pt(heightPt);
    // A page is shown whole while the layout is edited; else only its top, with the title block.
    elements.first.style.minHeight = part === undefined ? '' : pt(heightPt);
    elements.first.style.padding = `${pt(margins.topPt)} ${pt(margins.rightPt)} ${part === undefined ? '24pt' : pt(margins.bottomPt)} ${pt(margins.leftPt)}`;
    drawCover(elements.cover, template, meta, last.stylesheet, images, handlers !== undefined);
    // A cover of rows has its own margins; a list has those of the page.
    if (elements.cover.style.padding === '') {
      elements.cover.style.padding = [
        margins.topPt,
        margins.rightPt,
        margins.bottomPt,
        margins.leftPt,
      ]
        .map(pt)
        .join(' ');
    }
    if (template.cover?.kind === 'grid') overlay(elements.cover, 'cover', template.cover);
    drawTitleBlock(elements.titleBlock, template, meta, last.stylesheet, images);
    const bands = part === 'pages';
    if (bands) {
      drawBandOf(elements.header, 'header', template, last.stylesheet, meta);
      drawBandOf(elements.footer, 'footer', template, last.stylesheet, meta);
    } else {
      for (const band of [elements.header, elements.footer]) {
        if (band !== undefined) band.hidden = true;
      }
    }
    elements.first.hidden = part === undefined && elements.titleBlock.hidden;
    if (bands) elements.cover.hidden = true;
    const { noCover, coverColumn } = elements;
    if (noCover !== undefined) {
      noCover.hidden = part !== 'title' || !elements.cover.hidden;
      noCover.style.width = pt(widthPt);
      noCover.style.minHeight = pt(heightPt);
    }
    if (coverColumn !== undefined) coverColumn.hidden = bands;
    elements.root.classList.toggle('two-pages', part === 'title');
    elements.root.hidden = elements.cover.hidden && elements.first.hidden;
    fit();
    showHint();
    drawMeasure(sheets(), measured);
    drawMark();
  }

  return {
    show(template, stylesheet, part) {
      last = { template, stylesheet, ...(part !== undefined ? { part } : {}) };
      draw();
    },
    setImages(next) {
      images = next;
      draw();
    },
    setEditing(next) {
      handlers = next;
      draw();
    },
    mark(next) {
      marked = next;
      drawMark();
    },
    measure(next) {
      measured = next;
      drawMeasure(sheets(), measured);
    },
    select(target, name) {
      selected[target] = name;
      const root =
        target === 'cover'
          ? elements.cover
          : target === 'header'
            ? elements.header
            : elements.footer;
      for (const frame of root?.querySelectorAll<HTMLElement>('.grid-frame') ?? []) {
        frame.classList.toggle('selected', frame.dataset['area'] === name);
      }
    },
  };
}

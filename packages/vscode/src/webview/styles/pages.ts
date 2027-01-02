import {
  DEFAULT_PAGE_TEMPLATE_NAME,
  SLOT_TOKENS,
  type Diagnostic,
  type PageSize,
  type PageTemplate,
  type Stylesheet,
} from '@stanza/core';
import { slotSource } from '@stanza/format';
import type {
  LayoutsView,
  NewProperty,
  ProjectProperties,
  StylesWebviewMessage,
  Value,
} from '../../shared/styles-protocol.js';
import type { CoverPreview, PageLine } from './cover-preview.js';
import { createCoverEditor, refuseCover } from './cover.js';
import { confirmBox } from './entries.js';
import { checksBox, drawOwnChecks } from './own-checks.js';
import { measures, parseMeasure } from './measure.js';
import { createBandGridEditor, type BandGridEditor } from './grid.js';
import { el, option, putCaret, simpleRow as row, simpleSection as section } from '../shared/dom.js';
import type { Entry, PagePart } from './families.js';
import { createLayoutTools } from './layout-tools.js';
import { createValueField, type PageValues } from './value-field.js';
import { numberFrom } from '../shared/style-properties.js';

/**
 * The panel of a page layout, a page template in the stylesheet (ADR 0051). The Page layout tab
 * lists its two parts (ADR 0207): Title, with the cover and the title block, and Pages, with the
 * size, the margins, the header and the footer. The layout itself is chosen at the top of the panel.
 * Changes go to the host as edits of the text of the stylesheet.
 */

const SIZES: readonly PageSize[] = ['A4', 'Letter'];
const SIDES = ['top', 'right', 'bottom', 'left'] as const;
const SLOTS = ['left', 'center', 'right'] as const;
const BANDS = ['header', 'footer'] as const;

export interface PagePanelOptions {
  readonly root: HTMLElement;
  readonly send: (message: StylesWebviewMessage) => void;
  /** Where the cover and title block of the template are drawn, if anywhere. */
  readonly preview?: CoverPreview;
}

export interface PagePanel {
  /**
   * Shows the panel of a part of the page layout, or hides it for anything else, and says whether
   * it is shown. Of the checks of the stylesheet it shows those of the layout (ADR 0144).
   */
  show(entry: Entry | undefined, stylesheet: Stylesheet, checks?: readonly Diagnostic[]): boolean;
  /** The layout of the document the style editor was opened from, which it starts on. */
  setDocumentLayout(name: string, document?: string): void;
  /** Chooses a layout to show, such as one a token is used in (ADR 0107). */
  choose(name: string): void;
  /** A change was refused: says why, and shows the stylesheet as it is. */
  refused(message: string): void;
  /** The properties that the project declares, for the texts of the pages (ADR 0206). */
  setProperties(properties: ProjectProperties): void;
  /** Which documents use which layout (ADR 0217). */
  setLayouts(layouts: LayoutsView): void;
  /** The images of the project as data URLs by path, to choose from and to show. */
  setImages(images: ReadonlyMap<string, string>): void;
}

const titleOf = (key: string): string => key.charAt(0).toUpperCase() + key.slice(1);

export function createPagePanel({ root, send: post, preview }: PagePanelOptions): PagePanel {
  /** The properties of the project as the host gave them, and with one that was just asked for. */
  let given: ProjectProperties | undefined;
  let known: ProjectProperties | undefined;
  /** The property that the change in hand shows first, which goes along with it (ADR 0206). */
  let added: NewProperty | undefined;
  const send = (message: StylesWebviewMessage): void => {
    post(
      added !== undefined && (message.type === 'set' || message.type === 'set-block')
        ? { ...message, property: added }
        : message,
    );
  };
  const values: PageValues = {
    properties: () => known,
    declare: (property) => {
      status.textContent = '';
      send({ type: 'declare-property', property });
    },
    adding: (property, change) => {
      known = { listed: true, fields: [...(known?.fields ?? []), property] };
      added = property;
      try {
        change();
      } finally {
        added = undefined;
      }
    },
  };
  const covers = createCoverEditor(
    send,
    (name) => {
      preview?.select('cover', name);
    },
    values,
  );
  const status = el('p', 'status');
  status.setAttribute('role', 'status');
  let imagePaths: readonly string[] = [];
  const bandGrids: Record<(typeof BANDS)[number], BandGridEditor> = {
    header: createBandGridEditor('header', bandOptions('header')),
    footer: createBandGridEditor('footer', bandOptions('footer')),
  };
  function bandOptions(band: (typeof BANDS)[number]): Parameters<typeof createBandGridEditor>[1] {
    return {
      send,
      images: () => imagePaths,
      values,
      listId: 'cover-images',
      refuse: (message) => {
        status.textContent = message;
      },
      selected: (name) => {
        preview?.select(band, name);
      },
    };
  }
  preview?.setEditing({
    cells(target, range, action) {
      status.textContent = '';
      if (target === 'cover') covers.cells(range, action);
      else bandGrids[target].cells(range, action);
    },
    select(target, name) {
      if (target === 'cover') covers.selectArea(name);
      else bandGrids[target].selectArea(name);
    },
    addCover() {
      covers.addCover();
    },
    line: showLine,
  });
  let current:
    { readonly name: string; readonly part: PagePart; readonly stylesheet: Stylesheet } | undefined;
  /** The layout chosen in the panel, and that of the document the editor was opened from. */
  let chosen: string | undefined;
  /** Which documents use which layout, once the host has read the project (ADR 0217). */
  let layouts: LayoutsView | undefined;
  let fromDocument: { readonly name: string; readonly document: string } | undefined;

  /** The layout to show: the one chosen, or the document's, or the default, or the first. */
  const layoutOf = (stylesheet: Stylesheet): string | undefined => {
    const names = [...stylesheet.pageTemplates.keys()] as string[];
    return [chosen, fromDocument?.name, DEFAULT_PAGE_TEMPLATE_NAME, names[0]].find(
      (name) => name !== undefined && names.includes(name),
    );
  };

  const layout = el('select');
  layout.title = 'The page layout a document uses is named by page-template in its front matter';
  layout.addEventListener('change', () => {
    chosen = layout.value;
    if (current !== undefined) show(current.part, current.stylesheet);
  });
  const layoutName = el('span', 'layout-name');
  const layoutNote = el('p', 'hint');
  const layoutBox = el('div', 'layout-box');
  const tools = createLayoutTools({
    send: post,
    made: (name) => {
      chosen = name;
      if (current !== undefined) show(current.part, current.stylesheet);
    },
  });
  layoutBox.append(row('Layout', layout, layoutName), layoutNote, tools.element);
  let checks: readonly Diagnostic[] = [];
  const ownChecks = checksBox();
  const updates: ((template: PageTemplate, stylesheet: Stylesheet) => void)[] = [];

  const commit = (keys: readonly string[], value: Value | null): void => {
    if (current === undefined) return;
    status.textContent = '';
    const path = ['page-templates', current.name, ...keys];
    send(value === null ? { type: 'unset', path } : { type: 'set', path, value });
  };

  const size = el('select');
  size.append(...SIZES.map((value) => option(value, value)));
  size.addEventListener('change', () => {
    commit(['size'], size.value);
  });
  updates.push((template) => {
    size.value = template.size;
  });

  const margins = SIDES.map((side) => {
    const input = el('input');
    input.type = 'number';
    input.step = 'any';
    input.min = '0';
    input.addEventListener('change', () => {
      const value = numberFrom(input.value);
      if (value !== undefined) commit(['margins', side], value);
    });
    measures(input, { target: 'body', what: 'margin', side });
    updates.push((template) => {
      input.value = String(template.margins[`${side}Pt`]);
    });
    return row(titleOf(side), input, el('span', 'unit', 'pt'));
  });

  const bandSections = BANDS.map((band) => {
    const style = el('select');
    style.addEventListener('change', () => {
      commit([band, 'style'], style.value === '' ? null : style.value);
    });
    updates.push((template, stylesheet) => {
      const own = template[band]?.style;
      style.replaceChildren(
        option('', '(body)'),
        ...[...stylesheet.paragraphStyles.keys()].map((name) => option(name, name)),
      );
      style.value = own ?? '';
    });

    const slotRows = SLOTS.map((slot, index) => {
      const field = createValueField({
        title: `${titleOf(band)}, ${slot}`,
        parts: [],
        tokens: SLOT_TOKENS,
        values,
        change: (parts) => {
          commit([band, slot], parts.length === 0 ? null : slotSource(parts));
        },
      });
      updates.push((template) => {
        field.show(template[band]?.[slot] ?? []);
      });
      const line = row(titleOf(slot), field.node);
      line.classList.add('slot');
      line.dataset['band'] = band;
      line.dataset['slot'] = String(index);
      return line;
    });

    // The distance from the edge of the page (ADR 0095); empty takes the default of 1.25 cm.
    const distance = el('input');
    distance.type = 'number';
    distance.step = 'any';
    distance.min = '0';
    distance.placeholder = '35.4';
    measures(distance, { target: band, what: 'distance' });
    distance.addEventListener('change', () => {
      const value = numberFrom(distance.value);
      if (value === undefined) return;
      commit([band, 'distance'], value);
    });
    updates.push((template) => {
      const own = template[band]?.distancePt;
      distance.value = own === undefined ? '' : String(own);
    });

    // Three slots, or a grid of areas with a logo or several lines (ADR 0095, ADR 0096).
    const kind = el('select');
    kind.append(option('slots', 'Three slots'), option('grid', 'A grid of areas'));
    const confirmSlot = el('div');
    kind.addEventListener('change', () => {
      status.textContent = '';
      const grid = currentTemplate()?.[band]?.grid;
      if (kind.value === 'slots' && grid !== undefined) {
        // Slots cannot hold the areas of a grid, so this is asked first (ADR 0096).
        kind.value = 'grid';
        const areas = Object.keys(grid.area).length;
        confirmSlot.replaceChildren(
          confirmBox(
            `Three slots start empty: the ${String(areas)} ${areas === 1 ? 'area' : 'areas'} of the grid and their entries are removed.`,
            'Change',
            () => {
              confirmSlot.replaceChildren();
              bandGrids[band].setKind('slots');
            },
            () => {
              confirmSlot.replaceChildren();
            },
          ),
        );
        return;
      }
      bandGrids[band].setKind(kind.value === 'grid' ? 'grid' : 'slots');
    });
    const gridNote = el(
      'p',
      'hint',
      'Alignment comes from the paragraph styles of the entries. Drag across the cells of the band on the page in the preview to make areas.',
    );
    const hint = el(
      'p',
      'hint',
      'Insert puts in a value that the program fills in. Empty all three slots to leave the line blank.',
    );
    updates.push((template) => {
      const isGrid = template[band]?.grid !== undefined;
      kind.value = isGrid ? 'grid' : 'slots';
      gridNote.hidden = !isGrid;
      hint.hidden = isGrid;
      for (const slotRow of slotRows) slotRow.hidden = isGrid;
    });

    return section(
      titleOf(band),
      row('Kind', kind),
      confirmSlot,
      hint,
      gridNote,
      row('Style', style),
      row('Distance', distance, el('span', 'unit', 'pt')),
      ...slotRows,
      bandGrids[band].element,
    );
  });

  const bodySections = [
    section('Page', row('Size', size)),
    section('Margins', ...margins),
    ...bandSections,
  ];
  root.append(status, layoutBox, ownChecks, ...bodySections, covers.element);

  /** The texts of a part of the page, in order: the slots of a line, or the entries. */
  const linesOf = (target: PageLine['target']): HTMLElement[] => {
    const slots = [...root.querySelectorAll<HTMLElement>(`[data-band="${target}"]`)];
    return slots.length > 0 && slots.every((slot) => !slot.hidden)
      ? slots
      : [...root.querySelectorAll<HTMLElement>(`[data-lines="${target}"] .cover-entry`)];
  };
  const TARGETS = ['cover', 'title-block', 'header', 'footer'] as const;

  /** Goes to the text of a line that was clicked in the preview (ADR 0206). */
  function showLine({ target, index }: PageLine): void {
    const line = linesOf(target)[index];
    if (line === undefined) return;
    for (let at = line.parentElement; at !== null && at !== root; at = at.parentElement) {
      if (at instanceof HTMLDetailsElement) at.open = true;
    }
    const field =
      line.querySelector<HTMLElement>('.value-text') ?? line.querySelector<HTMLElement>('input');
    field?.focus({ preventScroll: true });
    if (field?.isContentEditable === true) putCaret(field, Number.POSITIVE_INFINITY);
    // A test document may have no scrolling.
    if ('scrollIntoView' in line) line.scrollIntoView({ block: 'nearest' });
  }

  root.addEventListener('focusin', ({ target: field }) => {
    if (!(field instanceof HTMLElement)) return;
    const found = TARGETS.flatMap((target) => {
      const index = linesOf(target).findIndex((line) => line.contains(field));
      return index < 0 ? [] : [{ target, index }];
    });
    preview?.mark(found[0]);
  });

  // While the cursor is in a field that sizes something, the preview shows what (ADR 0096).
  root.addEventListener('focusin', (event) => {
    const field =
      event.target instanceof HTMLElement ? event.target.closest('[data-measure]') : null;
    preview?.measure(
      field instanceof HTMLElement ? parseMeasure(field.dataset['measure']) : undefined,
    );
  });
  root.addEventListener('focusout', (event) => {
    const next = event.relatedTarget;
    if (!(next instanceof Node) || !root.contains(next)) {
      preview?.measure(undefined);
      preview?.mark(undefined);
    }
  });

  /** The picker of layouts, or the name of the only one, and what it is used by. */
  function drawLayouts(stylesheet: Stylesheet, name: string): void {
    const names = [...stylesheet.pageTemplates.keys()] as string[];
    const label = (each: string): string =>
      each === (layouts?.fallback ?? DEFAULT_PAGE_TEMPLATE_NAME) ? `${each} (default)` : each;
    layout.replaceChildren(...names.map((each) => option(each, label(each))));
    layout.value = name;
    layout.hidden = names.length < 2;
    layoutName.textContent = names.length < 2 ? label(name) : '';
    const count = layouts?.used[name] ?? 0;
    layoutNote.textContent = [
      'These settings shape every document that uses this layout.',
      ...(layouts !== undefined && count === 0
        ? ['No document uses it yet.']
        : fromDocument?.name === name
          ? [
              count > 1
                ? `${String(count)} documents use it, also ${fromDocument.document}.`
                : `${fromDocument.document} uses it.`,
            ]
          : count > 0
            ? [count === 1 ? '1 document uses it.' : `${String(count)} documents use it.`]
            : []),
    ].join(' ');
  }

  function show(part: PagePart, stylesheet: Stylesheet): void {
    const name = layoutOf(stylesheet);
    if (name === undefined) return;
    current = { name, part, stylesheet };
    drawLayouts(stylesheet, name);
    tools.update(stylesheet, name);
    // A new layout that was just made is shown at once, by the call that chose it.
    if (current.name !== name) return;
    for (const body of bodySections) body.hidden = part !== 'pages';
    covers.element.hidden = part !== 'title';
    update();
  }

  function currentTemplate(): PageTemplate | undefined {
    return [...(current?.stylesheet.pageTemplates ?? [])].find(
      ([name]) => name === current?.name,
    )?.[1];
  }

  function update(): void {
    const template = currentTemplate();
    if (current === undefined || template === undefined) return;
    for (const apply of updates) apply(template, current.stylesheet);
    // Title asks where the title shows and says it in its own words, so the check is not repeated.
    const shown =
      current.part === 'title' ? checks.filter(({ code }) => code !== 'no-title-matter') : checks;
    drawOwnChecks(ownChecks, `page-templates.${current.name}`, shown);
    covers.update(current.name, template, current.stylesheet);
    for (const band of BANDS) bandGrids[band].update(current.name, template, current.stylesheet);
    preview?.show(template, current.stylesheet, current.part);
  }

  return {
    show(entry, stylesheet, looks = []) {
      checks = looks;
      if (entry?.kind !== 'page-part') {
        current = undefined;
        root.hidden = true;
        preview?.show(undefined, stylesheet);
        return false;
      }
      root.hidden = false;
      show(entry.name === 'title' ? 'title' : 'pages', stylesheet);
      return true;
    },
    setDocumentLayout(name, document) {
      if (document === undefined) chosen = name;
      else {
        fromDocument = { name, document };
        chosen = undefined;
      }
      if (current !== undefined) show(current.part, current.stylesheet);
    },
    choose(name) {
      chosen = name;
      if (current !== undefined) show(current.part, current.stylesheet);
    },
    setProperties(properties) {
      given = properties;
      known = properties;
      if (current !== undefined) update();
    },
    setLayouts(view) {
      layouts = view;
      tools.setLayouts(view);
      if (current !== undefined) drawLayouts(current.stylesheet, current.name);
    },
    refused(message) {
      known = given;
      status.textContent = tools.refused(message) ? '' : message;
      update();
      refuseCover(covers, message);
      for (const band of BANDS) bandGrids[band].reset();
    },
    setImages(images) {
      imagePaths = [...images.keys()];
      covers.setImages(imagePaths);
      preview?.setImages(images);
    },
  };
}

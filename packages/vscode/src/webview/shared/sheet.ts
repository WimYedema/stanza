import {
  BODY_STYLE,
  BUILT_IN_PAGE_TEMPLATE,
  PAGE_SIZES,
  PAGE_TEMPLATE_FIELD,
  RESERVED_TABLE_STYLE,
  applyDefaults,
  coverAreaHeightPt,
  coverAreaWidthPt,
  coverColumnWidthsPt,
  coverGrid,
  coverMargins,
  coverRowHeightsPt,
  fillCover,
  fillGrid,
  fillEntries,
  numberHeadings,
  placeAreas,
  resolvePageTemplate,
  resolveTableStyle,
  slotValue,
  inlineText,
  type Block,
  type CoverAlignment,
  type CoverEntry,
  type CoverGrid,
  type CoverItem,
  type Document,
  type DocumentMeta,
  type FilledArea,
  type HeaderFooter,
  type PageTemplate,
  type ProjectDefaults,
  type SlotPart,
  type Stylesheet,
  labelColumn,
  coverLabels,
} from '@stanza/core';
import { paragraphClass, tableClass, TEXT_WIDTH_VARIABLE, labelWidthCss } from '@stanza/css';

/**
 * The paper look of the editor (ADR 0028): the page of the selected template around the text, with
 * its header and footer in the margins, the cover as a sheet of its own with its rows, margins and
 * images (ADR 0089, item 222), and the title block above the text (ADR 0090). It is a view of the
 * template and the metadata. Nothing here is part of the document, and there is no pagination.
 */

/** Where Word puts a header and a footer from the edge of the page: 1.25 cm (ADR 0016). */
const BAND_DISTANCE_PT = 35.4;

/** The class that the CSS of the stylesheet is scoped to, so that its rules reach the parts here. */
const SCOPE = 'stanza-document';

export interface SheetInput {
  readonly stylesheet: Stylesheet;
  readonly defaults: ProjectDefaults;
  readonly document: Document;
  /**
   * The images of the covers and title blocks as data URLs, by their path in the project. An
   * image that is not here is shown as a placeholder with its path.
   */
  readonly images?: ReadonlyMap<string, string>;
  /** The version and the date the build would give, from Git (ADR 0153). */
  readonly build?: BuildValuesView;
}

/** The version from Git and the date of the commit, as the stylesheet writes dates (ADR 0153). */
export interface BuildValuesView {
  readonly version?: string;
  readonly date?: string;
}

/**
 * The metadata with the values a build would give: the version of the front matter before the one
 * from Git, as the build has it (ADR 0153).
 */
export function withBuild(meta: DocumentMeta, build: BuildValuesView | undefined): DocumentMeta {
  if (build === undefined) return meta;
  const own = meta.fields['version'];
  const version = typeof own === 'string' ? own : build.version;
  const values = {
    ...(version !== undefined ? { version } : {}),
    ...(build.date !== undefined ? { date: build.date } : {}),
  };
  return Object.keys(values).length === 0 ? meta : { ...meta, build: values };
}

/**
 * Draws the parts of an entry of the cover or the title block into its element, for the document
 * editor, where the tokens that name a property of the document are fields (ADR 0143). `drawn`
 * runs after each drawing, so that a field that had the focus gets it back.
 */
export interface EntryFields {
  draw(parts: readonly SlotPart[], meta: DocumentMeta, into: HTMLElement): void;
  drawn(): void;
}

export interface SheetElements {
  readonly cover: HTMLElement;
  /** The title block above the text (ADR 0090): from the template, not part of the document. */
  readonly titleBlock?: HTMLElement;
  readonly header: HTMLElement;
  readonly footer: HTMLElement;
  /** The nonce of the content security policy, for the style element of the page geometry. */
  readonly nonce?: string;
  /** Fields for the tokens of the cover and the title block (ADR 0143), in the document editor. */
  readonly fields?: EntryFields;
}

export interface Sheet {
  /** Draws the sheet again with what changed. Nothing is drawn before all three parts are known. */
  update(patch: Partial<SheetInput>): void;
}

const number = (value: number): string => String(Math.round(value * 1000) / 1000);
const pt = (value: number): string => (value === 0 ? '0' : `${number(value)}pt`);

/** The rules of the size of the sheet and of the places of the header and the footer. */
export function sheetCss(template: PageTemplate): string {
  const { widthPt, heightPt } = PAGE_SIZES[template.size];
  const { topPt, rightPt, bottomPt, leftPt } = template.margins;
  // The distance of the template (ADR 0095), or 1.25 cm while the margin has room for it.
  const band = (margin: number, distance: number | undefined): string =>
    pt(distance ?? Math.min(BAND_DISTANCE_PT, margin / 2));
  return `#desk.paper .sheet {
  width: ${pt(widthPt)};
  min-height: ${pt(heightPt)};
  padding: ${pt(topPt)} ${pt(rightPt)} ${pt(bottomPt)} ${pt(leftPt)};
  ${TEXT_WIDTH_VARIABLE}: ${pt(widthPt - leftPt - rightPt)};
  --stanza-margin-left: ${pt(leftPt)};
  --stanza-margin-right: ${pt(rightPt)};
}
#desk.paper .band { left: ${pt(leftPt)}; right: ${pt(rightPt)}; }
#desk.paper #header { top: ${band(topPt, template.header?.distancePt)}; }
#desk.paper #footer { bottom: ${band(bottomPt, template.footer?.distancePt)}; }
`;
}

/** The template of the document, or the default one when the document names none that exists. */
export function templateOf(stylesheet: Stylesheet, meta: DocumentMeta): PageTemplate {
  const name = meta.fields[PAGE_TEMPLATE_FIELD];
  const chosen = typeof name === 'string' ? resolvePageTemplate(stylesheet, name) : undefined;
  return chosen ?? resolvePageTemplate(stylesheet) ?? BUILT_IN_PAGE_TEMPLATE;
}

/** The first level 1 heading, with its number, which is what `section` shows. */
export function sectionOf(document: Document, stylesheet: Stylesheet): string | undefined {
  const index = document.blocks.findIndex((block) => block.type === 'heading' && block.level === 1);
  const block = document.blocks[index];
  if (block?.type !== 'heading') return undefined;
  const text = block.content.map(inlineText).join('');
  const label = numberHeadings(document, stylesheet).labels[index];
  return label === undefined ? text : `${label} ${text}`;
}

const isEmpty = (parts: readonly SlotPart[]): boolean =>
  parts.every((part) => part.kind === 'text' && part.text === '');

/** Page numbers are Word fields, so here they only show the label that Word shows until it updates. */
const PAGE_FIELDS: readonly string[] = ['page', 'pages'];

function slotNodes(
  parts: readonly SlotPart[],
  meta: DocumentMeta,
  section: string | undefined,
): Node[] {
  return parts.map((part): Node => {
    if (part.kind === 'text') return document.createTextNode(part.text);
    const span = document.createElement('span');
    if (part.kind === 'token' && PAGE_FIELDS.includes(part.token)) {
      span.className = 'field';
      span.title = 'Word fills in the page number. Here is only its placeholder.';
      span.textContent = part.label;
      return span;
    }
    const value =
      part.kind === 'token' && part.token === 'section' ? section : slotValue(part, meta);
    span.textContent = value ?? part.label;
    return span;
  });
}

/**
 * The line of a header or a footer, in the three slots, or its grid, or nothing when it is empty.
 * While the grid is edited in the style editor, it is drawn even when empty (ADR 0096).
 */
export function drawBand(
  root: HTMLElement,
  spec: HeaderFooter | undefined,
  meta: DocumentMeta,
  section: string | undefined,
  grid: {
    readonly widthPt: number;
    readonly stylesheet: Stylesheet;
    readonly images: ReadonlyMap<string, string>;
    readonly editing?: boolean;
  },
): void {
  root.replaceChildren();
  if (spec?.grid !== undefined) {
    // Its page fields show their labels, as the slots do.
    const layout = drawGrid(
      spec.grid,
      grid.widthPt,
      0,
      meta,
      grid.stylesheet,
      grid.images,
      grid.editing,
    );
    root.hidden = layout === undefined;
    if (layout !== undefined) root.append(layout);
    return;
  }
  root.hidden =
    spec === undefined || (isEmpty(spec.left) && isEmpty(spec.center) && isEmpty(spec.right));
  if (spec === undefined || root.hidden) return;
  const line = document.createElement('div');
  line.className = `slots ${paragraphClass(spec.style ?? BODY_STYLE)}`;
  for (const [name, parts] of [
    ['left', spec.left],
    ['center', spec.center],
    ['right', spec.right],
  ] as const) {
    const slot = document.createElement('span');
    slot.className = `slot-${name}`;
    slot.append(...slotNodes(parts, meta, section));
    line.append(slot);
  }
  root.append(line);
}

const textOf = (block: Block): string =>
  block.type === 'paragraph' ? block.content.map(inlineText).join('') : '';

/** A paragraph or a table of a cover, with the classes of its styles, as the editor writes them. */
function blockElement(
  block: Block,
  stylesheet: Stylesheet,
  entry?: Exclude<CoverEntry, { kind: 'image' }>,
  fields?: { readonly fields: EntryFields; readonly meta: DocumentMeta },
): HTMLElement | undefined {
  if (block.type === 'paragraph') {
    const paragraph = document.createElement('p');
    paragraph.className = paragraphClass(block.style ?? BODY_STYLE);
    if (fields !== undefined && entry?.kind === 'paragraph') {
      fields.fields.draw(entry.text, fields.meta, paragraph);
    } else paragraph.textContent = textOf(block);
    return paragraph;
  }
  if (block.type !== 'table') return undefined;
  const style = block.style ?? RESERVED_TABLE_STYLE;
  const cellStyle = resolveTableStyle(stylesheet, style)?.cellStyle;
  const table = document.createElement('table');
  table.className = tableClass(style);
  const body = table.createTBody();
  for (const [index, row] of block.rows.entries()) {
    const tr = body.insertRow();
    // With fields, the rows are those of the entry, all of them (ADR 0143).
    const source = fields !== undefined && entry?.kind === 'table' ? entry.rows[index] : undefined;
    if (source !== undefined && fields !== undefined) {
      const label = tr.insertCell();
      label.className = paragraphClass(cellStyle ?? BODY_STYLE);
      label.textContent = source.label;
      const value = tr.insertCell();
      value.className = paragraphClass(cellStyle ?? BODY_STYLE);
      fields.fields.draw(source.value, fields.meta, value);
      continue;
    }
    for (const cell of row) {
      const td = tr.insertCell();
      td.className = paragraphClass(cellStyle ?? BODY_STYLE);
      td.textContent = cell.blocks
        .flatMap((cellBlock) => (cellBlock.type === 'paragraph' ? [textOf(cellBlock)] : []))
        .join(' ');
    }
  }
  const label = body.rows[0]?.cells[0];
  if (label !== undefined) {
    label.style.boxSizing = 'border-box';
    label.style.width = labelWidthCss(labelColumn(stylesheet, style, coverLabels(block), false));
  }
  return table;
}

/**
 * An image in a paragraph of its style, as wide as asked or as it is, and never wider than its
 * place, with its aspect ratio kept, as Word shows it. One that the host did not send is a
 * placeholder that names its path.
 */
function imageElement(
  item: CoverItem & { kind: 'image' },
  images: ReadonlyMap<string, string>,
): HTMLElement {
  const { image } = item;
  const paragraph = document.createElement('p');
  paragraph.className = paragraphClass(image.style ?? BODY_STYLE);
  const source = images.get(image.path);
  if (source === undefined) {
    const missing = document.createElement('span');
    missing.className = 'image-missing';
    missing.textContent = `[${image.path}]`;
    missing.title = 'The image is not in the project, or is not a PNG or JPEG file.';
    paragraph.append(missing);
    return paragraph;
  }
  const picture = document.createElement('img');
  picture.src = source;
  picture.alt = '';
  if (image.widthPt !== undefined) picture.style.width = pt(image.widthPt);
  picture.style.maxWidth = '100%';
  picture.style.height = 'auto';
  paragraph.append(picture);
  return paragraph;
}

/** The entries of the stylesheet that the drawn paragraphs, tables and images are of. */
const drawnEntries = new WeakMap<Element, CoverEntry>();

/** The entry of the stylesheet that an element draws, for the style editor (ADR 0206). */
export const entryOfElement = (element: Element): CoverEntry | undefined =>
  drawnEntries.get(element);

function itemElements(
  items: readonly CoverItem[],
  stylesheet: Stylesheet,
  images: ReadonlyMap<string, string>,
  fields?: { readonly fields: EntryFields; readonly meta: DocumentMeta },
): HTMLElement[] {
  return items.flatMap((item) => {
    const element =
      item.kind === 'image'
        ? imageElement(item, images)
        : blockElement(item.block, stylesheet, item.entry, fields);
    if (element === undefined) return [];
    const entry = item.kind === 'image' ? item.image : item.entry;
    if (entry !== undefined) drawnEntries.set(element, entry);
    return [element];
  });
}

const JUSTIFY: Readonly<Record<CoverAlignment, string>> = {
  top: 'flex-start',
  center: 'center',
  bottom: 'flex-end',
};

/**
 * The cover on its sheet. A list is drawn from the top. Rows get the heights that the export
 * writes, their alignment, and the margins of the cover; content that does not fit its row is cut
 * off, as in Word.
 */
export function drawCover(
  root: HTMLElement,
  template: PageTemplate,
  meta: DocumentMeta,
  stylesheet: Stylesheet,
  images: ReadonlyMap<string, string>,
  /** Draws a grid even when it is empty, for the style editor (ADR 0096). */
  editing = false,
  /** Fields for its tokens, in the document editor (ADR 0143). */
  fields?: EntryFields,
): void {
  root.replaceChildren();
  root.style.padding = '';
  root.style.backgroundImage = '';
  root.style.backgroundSize = '';
  const cover = template.cover;
  root.hidden = true;
  if (cover === undefined) return;
  // The background image is stretched to the page, as in Word (ADR 0097); a missing one shows none.
  const background =
    cover.kind === 'list' || cover.backgroundImage === undefined
      ? undefined
      : images.get(cover.backgroundImage);
  if (background !== undefined) {
    root.style.backgroundImage = `url("${background}")`;
    root.style.backgroundSize = '100% 100%';
  }
  const options = { keepEmpty: fields !== undefined };
  const withFields = fields === undefined ? undefined : { fields, meta };
  if (cover.kind === 'list') {
    const rows = fillCover(cover, meta, options);
    root.hidden = rows === undefined;
    root.append(
      ...itemElements(
        (rows ?? []).flatMap((row) => row.items),
        stylesheet,
        images,
        withFields,
      ),
    );
    return;
  }
  const layout = drawGrid(
    coverGrid(cover),
    coverAreaWidthPt(template),
    coverAreaHeightPt(template),
    meta,
    stylesheet,
    images,
    editing,
    fields,
  );
  root.hidden = layout === undefined;
  if (layout === undefined) return;
  const margins = coverMargins(template);
  root.style.padding = [margins.topPt, margins.rightPt, margins.bottomPt, margins.leftPt]
    .map(pt)
    .join(' ');
  root.append(layout);
}

/** The least height of a row that grows, while a grid is edited, so that its cells can be reached. */
const EDITING_ROW_PT = 14;

/**
 * A grid with the widths and heights of the export (ADR 0092), filled with the metadata, or nothing
 * when no area has an entry. While it is edited (ADR 0096) it is drawn even when empty, and a row
 * that grows is at least one line high.
 */
export function drawGrid(
  grid: CoverGrid,
  widthPt: number,
  heightPt: number,
  meta: DocumentMeta,
  stylesheet: Stylesheet,
  images: ReadonlyMap<string, string>,
  editing = false,
  fields?: EntryFields,
): HTMLElement | undefined {
  const filled = fillGrid(grid, meta, { keepEmpty: fields !== undefined });
  const areas =
    filled ??
    (editing
      ? placeAreas(grid.areas, grid.columns.length).areas.map((placed) => ({
          ...placed,
          valign: grid.area[placed.name]?.valign ?? 'top',
          items: [],
        }))
      : undefined);
  if (areas === undefined) return undefined;
  return gridElement(
    areas,
    coverColumnWidthsPt(grid.columns, widthPt),
    coverRowHeightsPt(grid.rows, heightPt),
    stylesheet,
    images,
    editing ? EDITING_ROW_PT : undefined,
    fields === undefined ? undefined : { fields, meta },
  );
}

/** A grid as a CSS grid with the widths and heights of the export (ADR 0092). */
function gridElement(
  areas: readonly FilledArea[],
  widths: readonly number[],
  heights: readonly (number | undefined)[],
  stylesheet: Stylesheet,
  images: ReadonlyMap<string, string>,
  /** The least height of a row that grows, if any. */
  leastRowPt?: number,
  fields?: { readonly fields: EntryFields; readonly meta: DocumentMeta },
): HTMLElement {
  const layout = document.createElement('div');
  layout.className = 'cover-grid';
  layout.style.display = 'grid';
  layout.style.setProperty('grid-template-columns', widths.map(pt).join(' '));
  const grows = leastRowPt === undefined ? 'auto' : `minmax(${pt(leastRowPt)}, auto)`;
  layout.style.setProperty(
    'grid-template-rows',
    heights.map((height) => (height === undefined ? grows : pt(height))).join(' '),
  );
  for (const area of areas) {
    const element = document.createElement('div');
    element.className = 'cover-area';
    element.dataset['area'] = area.name;
    element.dataset['row'] = String(area.row + 1);
    element.dataset['column'] = String(area.column + 1);
    element.style.setProperty('grid-row', `${String(area.row + 1)} / span ${String(area.rowSpan)}`);
    element.style.setProperty(
      'grid-column',
      `${String(area.column + 1)} / span ${String(area.columnSpan)}`,
    );
    const areaPt = widths
      .slice(area.column, area.column + area.columnSpan)
      .reduce((sum, width) => sum + width, 0);
    element.style.setProperty(TEXT_WIDTH_VARIABLE, pt(areaPt));
    const spanned = heights.slice(area.row, area.row + area.rowSpan);
    if (spanned.every((height) => height !== undefined)) {
      element.style.height = pt(spanned.reduce<number>((sum, height) => sum + height, 0));
      element.style.overflow = 'hidden';
    }
    element.style.display = 'flex';
    element.style.flexDirection = 'column';
    element.style.justifyContent = JUSTIFY[area.valign];
    const background = area.background;
    const fill =
      background === undefined
        ? undefined
        : background.kind === 'hex'
          ? background.hex
          : stylesheet.tokens.colors.get(background.name);
    if (fill !== undefined) element.style.backgroundColor = fill;
    element.append(...itemElements(area.items, stylesheet, images, fields));
    layout.append(element);
  }
  return layout;
}

/** The title block above the text (ADR 0090), or nothing when no entry is left. */
export function drawTitleBlock(
  root: HTMLElement,
  template: PageTemplate,
  meta: DocumentMeta,
  stylesheet: Stylesheet,
  images: ReadonlyMap<string, string>,
  fields?: EntryFields,
): void {
  const items = fillEntries(template.titleBlock ?? [], meta, { keepEmpty: fields !== undefined });
  root.replaceChildren(
    ...itemElements(items, stylesheet, images, fields === undefined ? undefined : { fields, meta }),
  );
  root.hidden = items.length === 0;
}

export function createSheet(elements: SheetElements): Sheet {
  const style = document.createElement('style');
  if (elements.nonce !== undefined) style.setAttribute('nonce', elements.nonce);
  document.head.append(style);
  const roots = [elements.cover, elements.titleBlock, elements.header, elements.footer];
  for (const root of roots) root?.classList.add(SCOPE);

  let state: Partial<SheetInput> = {};
  return {
    update(patch) {
      state = { ...state, ...patch };
      const { stylesheet, defaults, document: current } = state;
      const images = state.images ?? new Map<string, string>();
      if (stylesheet === undefined || defaults === undefined || current === undefined) return;
      const meta = withBuild(applyDefaults({ defaults }, current.meta), state.build);
      const template = templateOf(stylesheet, meta);
      const css = sheetCss(template);
      if (style.textContent !== css) style.textContent = css;
      const section = sectionOf(current, stylesheet);
      const bands = {
        widthPt:
          PAGE_SIZES[template.size].widthPt - template.margins.leftPt - template.margins.rightPt,
        stylesheet,
        images,
      };
      drawBand(elements.header, template.header, meta, section, bands);
      drawBand(elements.footer, template.footer, meta, section, bands);
      drawCover(elements.cover, template, meta, stylesheet, images, false, elements.fields);
      if (elements.titleBlock !== undefined) {
        drawTitleBlock(elements.titleBlock, template, meta, stylesheet, images, elements.fields);
      }
      elements.fields?.drawn();
    },
  };
}

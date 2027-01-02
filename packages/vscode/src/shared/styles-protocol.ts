import { isReason, type DroppedImage, type Reason } from './common-protocol.js';
import { isVariantMark, parseImages, type VariantMark } from './protocol.js';

/**
 * The messages between the extension host and the webview of the style editor (ADR 0036). Both
 * directions are plain data, and what the webview sends is untrusted, so the host checks it.
 */

export type StylesHostMessage =
  /** Starts the editor with the text of the stylesheet. */
  | { readonly type: 'init'; readonly text: string }
  /** The stylesheet changed, in the editor of its text or on disk. */
  | { readonly type: 'text'; readonly text: string }
  /** A change that the webview asked for was not made, and why. */
  | { readonly type: 'edit-refused'; readonly message: string }
  /**
   * Selects a style; with a mark, its cell in the marks grid (ADR 0107). With a text, the sample of
   * the style shows it: the block the person came from in the document editor.
   */
  | {
      readonly type: 'select-style';
      readonly kind: StyleKind;
      readonly name: string;
      readonly mark?: VariantMark;
      readonly text?: string;
    }
  /** The properties of documents that the project declares, to put in the text of pages (ADR 0206). */
  | { readonly type: 'properties'; readonly properties: ProjectProperties }
  /**
   * The document editor the style editor was opened from, by its file name, for Back to document
   * (ADR 0107); none when it was opened another way or that editor was closed.
   */
  | { readonly type: 'origin'; readonly document?: string }
  /** Every use of a style in the documents of the project, for the Uses in project view. */
  | {
      readonly type: 'uses';
      readonly kind: StyleKind;
      readonly name: string;
      readonly uses: readonly UseView[];
    }
  /** The page layout of the document the editor was opened from, and its file name (ADR 0096). */
  | {
      readonly type: 'document-layout';
      readonly name: string;
      /** Absent for a layout that no document has led to, such as one just imported. */
      readonly document?: string;
      /** Opens the Title part of the layout, as Edit layout of a document asks (ADR 0207). */
      readonly open?: boolean;
    }
  /** Which documents of the project use which page layout (ADR 0217). */
  | { readonly type: 'layouts'; readonly layouts: LayoutsView }
  /** The file is not the stylesheet of a project, and why. */
  | { readonly type: 'refused'; readonly title: string; readonly reasons: readonly Reason[] }
  /**
   * The text the samples show (ADR 0107): the first use of each paragraph style, and of each
   * character style a run with some of the text around it, from the documents of the project.
   */
  | {
      readonly type: 'samples';
      readonly paragraphStyles: Readonly<Record<string, string>>;
      readonly characterStyles: Readonly<Record<string, CharacterSample>>;
    }
  /** How much the documents of the project use each style, by kind and name (ADR 0107). */
  | {
      readonly type: 'usage';
      readonly usage: Readonly<Record<StyleKind, Readonly<Record<string, StyleUseCount>>>>;
      /** The values of choices that have each cell style (ADR 0181), in words, by its name. */
      readonly cellValues: Readonly<Record<string, readonly string[]>>;
    }
  /** How many changes the stylesheet has against its saved version; 0 when it is saved. */
  | { readonly type: 'changes'; readonly count: number }
  /** The levels the project sets for checks in `keimeno.yaml` (ADR 0110), for the look checks (B-383). */
  | { readonly type: 'check-levels'; readonly levels: Readonly<Record<string, CheckLevel>> }
  /**
   * The PNG and JPEG files of the project as data URLs, by path, to choose an image of a cover or a
   * title block and to show it in the preview (ADR 0091).
   */
  | {
      readonly type: 'images';
      readonly images: Readonly<Record<string, string>>;
      /** The images that failed the check, left out; the others are shown. */
      readonly dropped?: readonly DroppedImage[];
    };

/** A value that can be written on one line in a stylesheet (`YamlValue` of the format package). */
export type Value =
  string | number | boolean | readonly string[] | { readonly [key: string]: Value };

/** A color to add to the theme: its name there, and its value as `#RRGGBB`. */
export interface NewColor {
  readonly name: string;
  readonly hex: string;
}

/** Which documents use which page layout, by the name of the layout (ADR 0217). */
export interface LayoutsView {
  /** The layout of a document that names none. */
  readonly fallback: string;
  /** How many documents use a layout, also as the default. */
  readonly used: Readonly<Record<string, number>>;
  /** How many documents name a layout themselves. */
  readonly named: Readonly<Record<string, number>>;
  /** Why a layout cannot be removed, for those that cannot. */
  readonly stays: Readonly<Record<string, string>>;
}

/** A property of every document, to declare in the project: its name there, and its label. */
export interface NewProperty {
  readonly name: string;
  readonly label: string;
}

/** The properties of documents that the project declares, as the style editor offers them. */
export interface ProjectProperties {
  /** Whether the project has a list of properties; without one, any property can be used. */
  readonly listed: boolean;
  readonly fields: readonly NewProperty[];
}

/** How much a style is used: by blocks of its own, in how many documents, and through styles based on it. */
export interface StyleUseCount {
  readonly blocks: number;
  readonly documents: number;
  readonly inherited: number;
}

/** One use of a style, as the Uses in project view lists it (ADR 0107). */
export interface UseView {
  /** The document, relative to the project root. */
  readonly file: string;
  /** The top-level block of the document that holds the use, to open the document at. */
  readonly block: number;
  /** By a block that names the style, by default, or through a style based on it. */
  readonly kind: 'direct' | 'default' | 'inherited';
  /** For an inherited use, the style based on this one that the block uses. */
  readonly via?: string;
  /** The text of the block, on one line. */
  readonly text: string;
}

/** A run in a character style, with a little of the text around it. */
export interface CharacterSample {
  readonly before: string;
  readonly run: string;
  readonly after: string;
}

export type StylesWebviewMessage =
  | { readonly type: 'ready' }
  | { readonly type: 'open-as-text' }
  /** Shows the changes of the stylesheet against its saved version, in VS Code's diff. */
  | { readonly type: 'diff' }
  /** Sets the property at a path of the stylesheet, such as `paragraph-styles`, `body`, `size`. */
  | {
      readonly type: 'set';
      readonly path: readonly string[];
      readonly value: Value;
      /** A color that the value names, added to the theme in the same change (ADR 0205). */
      readonly color?: NewColor;
      /** A property that the value shows, declared in the project with the change (ADR 0206). */
      readonly property?: NewProperty;
    }
  | { readonly type: 'unset'; readonly path: readonly string[] }
  /**
   * Writes the value at a path as a block of YAML lines, or removes it for null: the cover or the
   * title block of a page template, written by the panel as a whole (ADR 0091).
   */
  | {
      readonly type: 'set-block';
      readonly path: readonly string[];
      readonly source: string | null;
      /** A color that the block names, added to the theme in the same change (ADR 0205). */
      readonly color?: NewColor;
      /** A property that the block shows, declared in the project with the change (ADR 0206). */
      readonly property?: NewProperty;
    }
  /** Adds a page layout as a copy of another (ADR 0217). */
  | { readonly type: 'add-layout'; readonly name: string; readonly from: string }
  /** Gives a page layout another name, also in the documents and the project file that name it. */
  | { readonly type: 'rename-layout'; readonly name: string; readonly to: string }
  /** Removes a page layout that nothing uses. */
  | { readonly type: 'remove-layout'; readonly name: string }
  /** Asks for a Word template, and adds its cover as a page layout (B-527). */
  | { readonly type: 'import-cover' }
  /** Declares a property that the stylesheet shows already (ADR 0206). */
  | { readonly type: 'declare-property'; readonly property: NewProperty }
  /** Makes a cover preset the cover of a page template, with what it uses (ADR 0100). */
  | { readonly type: 'apply-preset'; readonly template: string; readonly preset: string }
  /**
   * Says where the title of a page template shows, on a cover, above the text, both or neither: what
   * is not there yet is added and what is not asked for is removed, in one edit (ADR 0207).
   */
  | {
      readonly type: 'place-title';
      readonly template: string;
      readonly cover: boolean;
      readonly titleBlock: boolean;
    }
  /** Adds an empty style, based on another of its kind or on none (ADR 0053). */
  | {
      readonly type: 'add-style';
      readonly kind: StyleKind;
      readonly name: string;
      readonly basedOn?: string;
    }
  /** Deletes a style, if nothing uses it and nothing refers to it (ADR 0053). */
  | { readonly type: 'delete-style'; readonly kind: StyleKind; readonly name: string }
  /** Returns to the document editor the style editor was opened from (ADR 0107). */
  | { readonly type: 'back-to-document' }
  /** Asks for the uses of a style, for the Uses in project view. */
  | { readonly type: 'request-uses'; readonly kind: StyleKind; readonly name: string }
  /** Opens a document of the project at a top-level block. */
  | { readonly type: 'open-use'; readonly file: string; readonly block: number };

export type StyleKind =
  | 'paragraph-style'
  | 'character-style'
  | 'table-style'
  | 'break-style'
  | 'note-style'
  | 'cell-style';

const STYLE_KINDS: readonly unknown[] = [
  'paragraph-style',
  'character-style',
  'table-style',
  'break-style',
  'note-style',
  'cell-style',
];

/** A level of a check in `keimeno.yaml` (ADR 0110), as core has it. */
export type CheckLevel = 'error' | 'warning' | 'info' | 'off';

const isCheckLevel = (value: unknown): value is CheckLevel =>
  value === 'error' || value === 'warning' || value === 'info' || value === 'off';

export const isStyleKind = (value: unknown): value is StyleKind => STYLE_KINDS.includes(value);

const isName = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= 200;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** What a path or a value of a message may be, whatever the page sends. */
const MAX_PATH_LENGTH = 8;
const MAX_TEXT_LENGTH = 500;
const MAX_ITEMS = 20;
const MAX_DEPTH = 3;
/** A cover written out is longer than a value, but not by much. */
const MAX_BLOCK_LENGTH = 100_000;

function isPath(value: unknown): value is readonly string[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.length <= MAX_PATH_LENGTH &&
    value.every((key) => typeof key === 'string' && key.length > 0 && key.length <= 200)
  );
}

const isNewColor = (value: unknown): value is NewColor =>
  isRecord(value) &&
  isName(value['name']) &&
  typeof value['hex'] === 'string' &&
  /^#[0-9A-F]{6}$/.test(value['hex']);

const isCounts = (value: unknown): value is Readonly<Record<string, number>> =>
  isRecord(value) && Object.values(value).every((count) => typeof count === 'number');

const isTexts = (value: unknown): value is Readonly<Record<string, string>> =>
  isRecord(value) && Object.values(value).every((text) => typeof text === 'string');

const isNewProperty = (value: unknown): value is NewProperty =>
  isRecord(value) &&
  typeof value['name'] === 'string' &&
  value['name'].length <= MAX_TEXT_LENGTH &&
  /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(value['name']) &&
  typeof value['label'] === 'string' &&
  value['label'].trim() !== '' &&
  value['label'].length <= MAX_TEXT_LENGTH;

const propertyOf = ({ name, label }: NewProperty): NewProperty => ({ name, label });

/** A message with its new color and property, or undefined when one is not what it should be. */
function withAdded<T extends StylesWebviewMessage>(
  message: T,
  { color, property }: Record<string, unknown>,
): (T & { readonly color?: NewColor; readonly property?: NewProperty }) | undefined {
  if (color !== undefined && !isNewColor(color)) return undefined;
  if (property !== undefined && !isNewProperty(property)) return undefined;
  return {
    ...message,
    ...(color === undefined ? {} : { color: { name: color.name, hex: color.hex } }),
    ...(property === undefined ? {} : { property: propertyOf(property) }),
  };
}

function isValue(value: unknown, depth = 0): value is Value {
  if (typeof value === 'string') return value.length <= MAX_TEXT_LENGTH;
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value === 'boolean') return true;
  if (Array.isArray(value)) {
    return (
      value.length <= MAX_ITEMS &&
      value.every((item) => typeof item === 'string' && item.length <= MAX_TEXT_LENGTH)
    );
  }
  if (!isRecord(value) || depth >= MAX_DEPTH) return false;
  const entries = Object.entries(value);
  return entries.length <= MAX_ITEMS && entries.every(([, inner]) => isValue(inner, depth + 1));
}

/** The message from the webview, or undefined for anything else. */
export function parseStylesWebviewMessage(value: unknown): StylesWebviewMessage | undefined {
  if (!isRecord(value)) return undefined;
  switch (value['type']) {
    case 'ready':
    case 'import-cover':
    case 'open-as-text':
    case 'diff':
    case 'back-to-document':
      return { type: value['type'] };
    case 'request-uses': {
      const { kind, name } = value;
      return isStyleKind(kind) && isName(name) ? { type: 'request-uses', kind, name } : undefined;
    }
    case 'open-use': {
      const { file, block } = value;
      return isDocumentPath(file) && isCount(block) ? { type: 'open-use', file, block } : undefined;
    }
    case 'set': {
      const { path, value: inner } = value;
      return isPath(path) && isValue(inner)
        ? withAdded({ type: 'set', path, value: inner }, value)
        : undefined;
    }
    case 'unset':
      return isPath(value['path']) ? { type: 'unset', path: value['path'] } : undefined;
    case 'set-block': {
      const { path, source } = value;
      if (!isPath(path)) return undefined;
      if (source === null) return { type: 'set-block', path, source };
      return typeof source === 'string' && source.length <= MAX_BLOCK_LENGTH
        ? withAdded({ type: 'set-block', path, source }, value)
        : undefined;
    }
    case 'add-layout': {
      const { name, from } = value;
      return isName(name) && isName(from) ? { type: 'add-layout', name, from } : undefined;
    }
    case 'rename-layout': {
      const { name, to } = value;
      return isName(name) && isName(to) ? { type: 'rename-layout', name, to } : undefined;
    }
    case 'remove-layout': {
      const { name } = value;
      return isName(name) ? { type: 'remove-layout', name } : undefined;
    }
    case 'declare-property': {
      const { property } = value;
      return isNewProperty(property)
        ? { type: 'declare-property', property: propertyOf(property) }
        : undefined;
    }
    case 'apply-preset': {
      const { template, preset } = value;
      return isName(template) && isName(preset)
        ? { type: 'apply-preset', template, preset }
        : undefined;
    }
    case 'place-title': {
      const { template, cover, titleBlock } = value;
      return isName(template) && typeof cover === 'boolean' && typeof titleBlock === 'boolean'
        ? { type: 'place-title', template, cover, titleBlock }
        : undefined;
    }
    case 'add-style': {
      const { kind, name, basedOn } = value;
      if (!isStyleKind(kind) || !isName(name)) return undefined;
      if (basedOn === undefined) return { type: 'add-style', kind, name };
      return isName(basedOn) ? { type: 'add-style', kind, name, basedOn } : undefined;
    }
    case 'delete-style': {
      const { kind, name } = value;
      return isStyleKind(kind) && isName(name) ? { type: 'delete-style', kind, name } : undefined;
    }
    default:
      return undefined;
  }
}

/** A document of the project by its path from the root: never absolute, never out of the root. */
export const isDocumentPath = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.length <= 500 &&
  value.endsWith('.k.md') &&
  !value.startsWith('/') &&
  !value.includes('\\') &&
  !/^[a-z]:/i.test(value) &&
  value.split('/').every((part) => part !== '' && part !== '.' && part !== '..');

const USE_KINDS: readonly unknown[] = ['direct', 'default', 'inherited'];

const isUseView = (value: unknown): value is UseView =>
  isRecord(value) &&
  isDocumentPath(value['file']) &&
  isCount(value['block']) &&
  USE_KINDS.includes(value['kind']) &&
  (value['via'] === undefined || isName(value['via'])) &&
  isSampleText(value['text']);

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;

const isUseCount = (value: unknown): value is StyleUseCount =>
  isRecord(value) &&
  isCount(value['blocks']) &&
  isCount(value['documents']) &&
  isCount(value['inherited']);

const isSampleText = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= MAX_TEXT_LENGTH;

const isTextList = (value: unknown): value is readonly string[] =>
  Array.isArray(value) && value.every((each) => typeof each === 'string');

const isCharacterSample = (value: unknown): value is CharacterSample =>
  isRecord(value) &&
  isSampleText(value['before']) &&
  isSampleText(value['run']) &&
  isSampleText(value['after']);

/** The message from the host, or undefined for anything else, such as a message of a page. */
export function parseStylesHostMessage(value: unknown): StylesHostMessage | undefined {
  if (!isRecord(value)) return undefined;
  switch (value['type']) {
    case 'init':
    case 'text': {
      const text = value['text'];
      return typeof text === 'string' ? { type: value['type'], text } : undefined;
    }
    case 'refused': {
      const { title, reasons } = value;
      if (typeof title !== 'string' || !Array.isArray(reasons) || !reasons.every(isReason)) {
        return undefined;
      }
      return { type: 'refused', title, reasons };
    }
    case 'edit-refused': {
      const message = value['message'];
      return typeof message === 'string' ? { type: 'edit-refused', message } : undefined;
    }
    case 'select-style': {
      const { kind, name, mark, text } = value;
      if (!isStyleKind(kind) || !isName(name)) return undefined;
      if (mark !== undefined && !isVariantMark(mark)) return undefined;
      if (text !== undefined && !isSampleText(text)) return undefined;
      return {
        type: 'select-style',
        kind,
        name,
        ...(mark === undefined ? {} : { mark }),
        ...(text === undefined ? {} : { text }),
      };
    }
    case 'origin': {
      const document = value['document'];
      if (document === undefined) return { type: 'origin' };
      return typeof document === 'string' && document.length <= 500
        ? { type: 'origin', document }
        : undefined;
    }
    case 'uses': {
      const { kind, name, uses } = value;
      if (!isStyleKind(kind) || !isName(name) || !Array.isArray(uses)) return undefined;
      return uses.every(isUseView) ? { type: 'uses', kind, name, uses } : undefined;
    }
    case 'properties': {
      const { properties } = value;
      if (!isRecord(properties)) return undefined;
      const { listed, fields } = properties;
      return typeof listed === 'boolean' && Array.isArray(fields) && fields.every(isNewProperty)
        ? { type: 'properties', properties: { listed, fields: fields.map(propertyOf) } }
        : undefined;
    }
    case 'layouts': {
      const { layouts } = value;
      if (!isRecord(layouts) || typeof layouts['fallback'] !== 'string') return undefined;
      const { fallback, used, named, stays } = layouts;
      return isCounts(used) && isCounts(named) && isTexts(stays)
        ? { type: 'layouts', layouts: { fallback, used, named, stays } }
        : undefined;
    }
    case 'document-layout': {
      const { name, document, open } = value;
      if (!isName(name) || (document !== undefined && typeof document !== 'string')) {
        return undefined;
      }
      return {
        type: 'document-layout',
        name,
        ...(document === undefined ? {} : { document }),
        ...(open === true ? { open } : {}),
      };
    }
    case 'samples': {
      const { paragraphStyles, characterStyles } = value;
      if (!isRecord(paragraphStyles) || !isRecord(characterStyles)) return undefined;
      const texts = Object.entries(paragraphStyles);
      const runs = Object.entries(characterStyles);
      if (!texts.every(([, text]) => isSampleText(text))) return undefined;
      if (!runs.every(([, run]) => isCharacterSample(run))) return undefined;
      return {
        type: 'samples',
        paragraphStyles: Object.fromEntries(texts) as Record<string, string>,
        characterStyles: Object.fromEntries(runs) as Record<string, CharacterSample>,
      };
    }
    case 'usage': {
      const usage = value['usage'];
      const cellValues = value['cellValues'];
      if (!isRecord(usage) || !isRecord(cellValues)) return undefined;
      if (!Object.values(cellValues).every(isTextList)) return undefined;
      const kinds = STYLE_KINDS.map((kind) => [kind, usage[kind as string]] as const);
      if (
        !kinds.every(([, counts]) => isRecord(counts) && Object.values(counts).every(isUseCount))
      ) {
        return undefined;
      }
      return {
        type: 'usage',
        usage: Object.fromEntries(kinds) as Record<StyleKind, Record<string, StyleUseCount>>,
        cellValues: cellValues as Record<string, readonly string[]>,
      };
    }
    case 'check-levels': {
      const levels = value['levels'];
      return isRecord(levels) && Object.values(levels).every(isCheckLevel)
        ? { type: 'check-levels', levels: levels as Record<string, CheckLevel> }
        : undefined;
    }
    case 'changes': {
      const count = value['count'];
      return typeof count === 'number' && Number.isInteger(count) && count >= 0
        ? { type: 'changes', count }
        : undefined;
    }
    case 'images': {
      const parsed = parseImages(value['images']);
      if (parsed === undefined) return undefined;
      return {
        type: 'images',
        images: parsed.images,
        ...(parsed.dropped.length > 0 ? { dropped: parsed.dropped } : {}),
      };
    }
    default:
      return undefined;
  }
}

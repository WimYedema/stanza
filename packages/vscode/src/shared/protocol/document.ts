/**
 * What the document editor's webview is told of its document and project, and the choices it sends:
 * defaults, fields, diagnostics, zoom, sections and figures.
 */
import { isRecord, isStringList } from './checks.js';

/** The marks a paragraph style offers as variants (`VARIANT_MARKS` of core). */
export const VARIANT_MARKS = ['strong', 'emphasis', 'code', 'link'] as const;
export type VariantMark = (typeof VARIANT_MARKS)[number];
export const isVariantMark = (value: unknown): value is VariantMark =>
  VARIANT_MARKS.includes(value as VariantMark);

/** What a command does to the sections of the document editor (ADR 0125). */
export const SECTION_ACTIONS = ['collapse', 'expand', 'collapse-all', 'expand-all'] as const;
export type SectionActionView = (typeof SECTION_ACTIONS)[number];

/** The defaults of a project (`ProjectDefaults` of core, which this file may not import). */
export interface Defaults {
  readonly classification?: string;
  readonly authors?: readonly string[];
  readonly pageTemplate?: string;
}

export interface MetadataField {
  readonly name: string;
  readonly type: 'string' | 'list';
  readonly required: boolean;
  readonly label?: string;
}

/** Why the editor will not take a file, with the line (starting at 1) when there is one. */
export interface Reason {
  readonly message: string;
  readonly line?: number;
}

/** What the checks of the project say about a block of this document (ADR 0057). */
export interface InlineDiagnostic {
  readonly severity: 'error' | 'warning' | 'info';
  readonly code: string;
  readonly message: string;
  /** The path of the block, such as `blocks[2].items[0]`. */
  readonly path?: string;
  readonly nodeId?: string;
  /** The quick fix that VS Code's Problems panel offers for it, when it is one of a document. */
  readonly fix?: InlineFix;
}

/** The quick fixes that a diagnostic of a document can offer in the Problems tab (item 255). */
export type InlineFix =
  | { readonly kind: 'declare-variant'; readonly style: string; readonly mark: string }
  | { readonly kind: 'reference-path'; readonly href: string; readonly replacement: string };

/** The zoom of the page: a step in percent, or the width of the pane (ADR 0106). */
export type ZoomSettingView = number | 'fit';
/** What the status bar asks of the zoom: a setting, or a step in or out. */
export type ZoomRequestView = ZoomSettingView | 'in' | 'out';

/** The steps of the zoom, in percent. */
export const ZOOM_PERCENTS: readonly number[] = [50, 75, 100, 125, 150, 200];

export const isZoomSetting = (value: unknown): value is ZoomSettingView =>
  value === 'fit' || (typeof value === 'number' && ZOOM_PERCENTS.includes(value));

/** What an image is picked for: a new figure, or in place of the image of the selected one. */
/** The families of style that a command applies by name (ADR 0168). */
export type StyleFamilyView = 'paragraph' | 'character';
export const isStyleFamily = (value: unknown): value is StyleFamilyView =>
  value === 'paragraph' || value === 'character';
/** A style as the commands list it: its name, and its label in the stylesheet. */
export interface StyleChoiceView {
  readonly name: string;
  readonly label: string;
}
/** The styles of the stylesheet that Apply Style… and Apply Character Style… list (ADR 0168). */
export interface StylesShownView {
  readonly paragraph: readonly StyleChoiceView[];
  readonly character: readonly StyleChoiceView[];
}
const isStyleChoice = (value: unknown): value is StyleChoiceView =>
  isRecord(value) && typeof value['name'] === 'string' && typeof value['label'] === 'string';
/** The styles a webview says it shows, or undefined for anything else. */
export function parseStylesShown(value: unknown): StylesShownView | undefined {
  if (!isRecord(value)) return undefined;
  const { paragraph, character } = value;
  if (!Array.isArray(paragraph) || !Array.isArray(character)) return undefined;
  if (!paragraph.every(isStyleChoice) || !character.every(isStyleChoice)) return undefined;
  return { paragraph, character };
}

export type FigurePurpose = 'insert' | 'replace';

export const isFigurePurpose = (value: unknown): value is FigurePurpose =>
  value === 'insert' || value === 'replace';

/** A document larger than this is not a document of this tool. */
export const MAX_TEXT_LENGTH = 20_000_000;

export function isReason(value: unknown): value is Reason {
  return (
    isRecord(value) &&
    typeof value['message'] === 'string' &&
    (value['line'] === undefined || typeof value['line'] === 'number')
  );
}

export function parseInlineDiagnostic(value: unknown): InlineDiagnostic | undefined {
  if (!isRecord(value)) return undefined;
  const { severity, code, message, path, nodeId } = value;
  if (severity !== 'error' && severity !== 'warning' && severity !== 'info') return undefined;
  if (typeof code !== 'string' || typeof message !== 'string') return undefined;
  if (path !== undefined && typeof path !== 'string') return undefined;
  if (nodeId !== undefined && typeof nodeId !== 'string') return undefined;
  const fix = parseInlineFix(value['fix']);
  if (fix === 'invalid') return undefined;
  return {
    severity,
    code,
    message,
    ...(path !== undefined ? { path } : {}),
    ...(nodeId !== undefined ? { nodeId } : {}),
    ...(fix !== undefined ? { fix } : {}),
  };
}

function parseInlineFix(value: unknown): InlineFix | undefined | 'invalid' {
  if (value === undefined) return undefined;
  if (!isRecord(value)) return 'invalid';
  const { kind, style, mark, href, replacement } = value;
  if (kind === 'declare-variant' && typeof style === 'string' && typeof mark === 'string') {
    return { kind, style, mark };
  }
  if (kind === 'reference-path' && typeof href === 'string' && typeof replacement === 'string') {
    return { kind, href, replacement };
  }
  return 'invalid';
}

/** The defaults of a project, or undefined when they are not of that shape. */
export function parseDefaults(value: unknown): Defaults | undefined {
  if (!isRecord(value)) return undefined;
  const { classification, authors, pageTemplate } = value;
  if (classification !== undefined && typeof classification !== 'string') return undefined;
  if (authors !== undefined && !isStringList(authors)) return undefined;
  if (pageTemplate !== undefined && typeof pageTemplate !== 'string') return undefined;
  return {
    ...(classification !== undefined ? { classification } : {}),
    ...(authors !== undefined ? { authors } : {}),
    ...(pageTemplate !== undefined ? { pageTemplate } : {}),
  };
}

export function parseMetadataFields(value: unknown): readonly MetadataField[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const result: MetadataField[] = [];
  const names = new Set<string>();
  for (const field of value as unknown[]) {
    if (!isRecord(field)) return undefined;
    const { name, type, required, label } = field;
    if (typeof name !== 'string' || !/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(name)) return undefined;
    if (names.has(name) || (type !== 'string' && type !== 'list')) return undefined;
    if (typeof required !== 'boolean' || (label !== undefined && typeof label !== 'string'))
      return undefined;
    names.add(name);
    result.push({ name, type, required, ...(label !== undefined ? { label } : {}) });
  }
  return result;
}

export function parseLinkSchemes(value: unknown): Readonly<Record<string, string>> | undefined {
  if (!isRecord(value)) return undefined;
  const entries: [string, string][] = [];
  for (const [name, template] of Object.entries(value)) {
    if (typeof template !== 'string') return undefined;
    entries.push([name, template]);
  }
  return Object.fromEntries(entries);
}

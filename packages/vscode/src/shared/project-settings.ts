/**
 * What the view Project of the data editor shows (ADR 0215) and the changes it asks for: the
 * settings of `keimeno.yaml` that are one value, the properties of every document and the link
 * shortcuts. Each change from the webview is checked here before the host acts on it.
 */

export const PROJECT_SETTINGS = [
  'title',
  'stylesheet',
  'authors',
  'classification',
  'page-template',
  'review-folder',
  'review-protection',
] as const;
export type ProjectSettingId = (typeof PROJECT_SETTINGS)[number];

/** A property of every document as it is declared, and as the inspector proposes it. */
export interface PropertyDraft {
  readonly name: string;
  readonly label: string;
  readonly type: 'string' | 'list';
  readonly required: boolean;
}

export interface PropertyView extends PropertyDraft {
  /** How many documents have a value of their own. */
  readonly documents: number;
}

/** A link scheme (ADR 0098): `name://ID` stands for the address with the ID in place of `{id}`. */
export interface LinkDraft {
  readonly name: string;
  readonly address: string;
}

export interface ProjectView {
  readonly title?: string;
  readonly stylesheet: string;
  /** The stylesheets that can be chosen, the one of the project among them. */
  readonly stylesheets: readonly string[];
  readonly authors: readonly string[];
  readonly classification?: string;
  readonly pageTemplate?: string;
  readonly pageTemplates: readonly string[];
  readonly reviewFolder?: string;
  /** Reviewers can only comment, in Word on their computer (ADR 0085). */
  readonly commentsOnly: boolean;
  readonly properties: readonly PropertyView[];
  /** The project declares its properties, so that others are a problem. */
  readonly declares: boolean;
  readonly links: readonly LinkDraft[];
  readonly documents: number;
  /** What else the file holds, which is not edited here. */
  readonly checks: number;
  readonly ordered: boolean;
}

/**
 * A change of the project. A setting without a value is removed. A property or a link without
 * `name` is a new one, and without `draft` it is removed.
 */
export type ProjectChange =
  | {
      readonly kind: 'setting';
      readonly setting: ProjectSettingId;
      readonly value?: string | readonly string[];
    }
  | { readonly kind: 'property'; readonly name?: string; readonly draft?: PropertyDraft }
  | { readonly kind: 'link'; readonly name?: string; readonly draft?: LinkDraft };

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const word = (value: unknown): value is string => typeof value === 'string' && value !== '';

export function parseProjectSetting(value: unknown): ProjectSettingId | undefined {
  return PROJECT_SETTINGS.find((setting) => setting === value);
}

export function parseProjectChange(raw: unknown): ProjectChange | undefined {
  if (!isObject(raw)) return undefined;
  const { kind, value, name, draft } = raw;
  if (kind === 'setting') {
    const setting = parseProjectSetting(raw['setting']);
    if (setting === undefined) return undefined;
    if (value === undefined) return { kind, setting };
    const words = Array.isArray(value) && value.length > 0 && value.every(word) ? value : undefined;
    const given = setting === 'authors' ? words : word(value) ? value : undefined;
    return given === undefined ? undefined : { kind, setting, value: given };
  }
  if (kind !== 'property' && kind !== 'link') return undefined;
  if (name !== undefined && !word(name)) return undefined;
  const named = name === undefined ? {} : { name };
  // Nothing to remove and nothing to add.
  if (draft === undefined) return name === undefined ? undefined : { kind, name };
  if (!isObject(draft) || !word(draft['name'])) return undefined;
  if (kind === 'link') {
    const { address } = draft;
    return typeof address === 'string'
      ? { kind, ...named, draft: { name: draft['name'], address } }
      : undefined;
  }
  const { label, type, required } = draft;
  if (typeof label !== 'string' || (type !== 'string' && type !== 'list')) return undefined;
  return {
    kind,
    ...named,
    draft: { name: draft['name'], label, type, required: required === true },
  };
}

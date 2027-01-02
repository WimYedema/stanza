import {
  DEFAULT_PAGE_TEMPLATE_NAME,
  PAGE_TEMPLATE_FIELD,
  applyDefaults,
  type ProjectSettings,
} from '@stanza/core';
import type { LoadedDocument } from './load.js';

/**
 * Which documents of a project use which page layout, a page template of the stylesheet, to rename
 * a layout with what names it and to remove only one that nothing uses (ADR 0217).
 */
export interface LayoutUses {
  /** The layout of a document that names none. */
  readonly fallback: string;
  /** The paths of the documents that name a layout themselves, by its name. */
  readonly named: ReadonlyMap<string, readonly string[]>;
  /** The paths of the documents that use a layout, by its name, also as the default. */
  readonly used: ReadonlyMap<string, readonly string[]>;
}

export function layoutUses(
  settings: Pick<ProjectSettings, 'defaults'>,
  documents: readonly Pick<LoadedDocument, 'path' | 'document'>[],
): LayoutUses {
  const named = new Map<string, string[]>();
  const used = new Map<string, string[]>();
  const add = (to: Map<string, string[]>, name: string, path: string): void => {
    to.set(name, [...(to.get(name) ?? []), path]);
  };
  for (const { path, document } of documents) {
    const own = document.meta.fields[PAGE_TEMPLATE_FIELD];
    if (typeof own === 'string') add(named, own, path);
    const name = applyDefaults(settings, document.meta).fields[PAGE_TEMPLATE_FIELD];
    add(used, typeof name === 'string' ? name : DEFAULT_PAGE_TEMPLATE_NAME, path);
  }
  return {
    fallback: settings.defaults.pageTemplate ?? DEFAULT_PAGE_TEMPLATE_NAME,
    named,
    used,
  };
}

const MAX_FILES = 5;

/** Some paths in a sentence: `a.k.md, b.k.md and 3 more`. */
export function pathList(paths: readonly string[]): string {
  const shown = paths.slice(0, MAX_FILES).join(', ');
  return paths.length > MAX_FILES ? `${shown} and ${String(paths.length - MAX_FILES)} more` : shown;
}

/** Why a layout of these cannot be removed, as a sentence, or undefined when nothing needs it. */
export function layoutRemovalBlocker(
  uses: LayoutUses,
  name: string,
  layouts: { readonly size: number },
): string | undefined {
  const documents = uses.used.get(name) ?? [];
  if (documents.length > 0) {
    return `These documents use the layout ${name}: ${pathList(documents)}. Give them another layout first.`;
  }
  if (uses.fallback === name) {
    return `The layout ${name} is the default, for a document that names no layout.`;
  }
  return layouts.size === 1 ? `The layout ${name} is the only one of the project.` : undefined;
}

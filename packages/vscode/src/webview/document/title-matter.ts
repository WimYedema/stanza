import { slotValue, type DocumentMeta, type FieldDeclaration, type SlotPart } from '@stanza/core';
import type { EntryFields } from '../shared/sheet.js';

/**
 * Title matter written on the page (ADR 0143): in the cover and the title block of the document
 * editor, each token that names a property of the document is a field the author types into. An
 * empty field shows the property's label; a value the build sets is drawn and cannot be typed. A
 * field is written when the cursor leaves it, as one change of the front matter, and Escape puts
 * back what it had. Tab goes to the next field, and Enter, Tab or Down from the last to the body.
 */

/** The property a field writes: `title`, `authors`, `classification` or `field:<name>`. */
export type PropertyKey = 'title' | 'authors' | 'classification' | `field:${string}`;

export interface TitleMatterHost {
  /** The declarations of the project's fields, for their labels and whether they hold a list. */
  readonly fields: () => ReadonlyMap<string, FieldDeclaration> | undefined;
  /** Whether the document can be edited now. */
  readonly editable: () => boolean;
  /** Writes a property, as the Properties tab does (ADR 0080). */
  readonly write: (key: PropertyKey, value: string) => void;
  /** Puts the cursor at the start of the body. */
  readonly toBody: () => void;
}

/** The fields of the cover and the title block, drawn by the sheet. */
export interface TitleMatterFields extends EntryFields {
  /** Lets the fields be typed into, or not, as the document can be edited now. */
  refresh(): void;
}

/** A field of the title matter, as drawn. */
export const FIELD_CLASS = 'title-field';
/** A value the build sets, drawn and not typed into. */
export const FIXED_CLASS = 'title-field-fixed';

const BUILT_IN_LABELS: Readonly<Record<string, string>> = {
  title: 'Title',
  authors: 'Authors',
  classification: 'Classification',
};

/** What sets a token that is not typed into, for its title. */
const SET_BY: Readonly<Record<string, string>> = {
  version: 'The version is set by the build, from the tags of Git, unless the document gives one.',
  date: 'The date is set by the build: the date of the commit, or the one it is given.',
  page: 'The page number is set by Word.',
  pages: 'The number of pages is set by Word.',
  section: 'The section is the first level 1 heading of the document.',
};

/** The property a part names, or undefined for one the author does not type. */
export function propertyOf(part: Exclude<SlotPart, { kind: 'text' }>): PropertyKey | undefined {
  if (part.kind === 'field') return `field:${part.name}`;
  return part.token === 'title' || part.token === 'authors' || part.token === 'classification'
    ? part.token
    : undefined;
}

/** The label of a property, its placeholder when it is empty. */
export function labelOf(
  key: PropertyKey,
  fields: ReadonlyMap<string, FieldDeclaration> | undefined,
): string {
  if (!key.startsWith('field:')) return BUILT_IN_LABELS[key] ?? key;
  const name = key.slice('field:'.length);
  const label = fields?.get(name)?.label;
  return label ?? `${name.charAt(0).toUpperCase()}${name.slice(1)}`.replace(/-/g, ' ');
}

/** The new metadata with a property set from what was typed; an empty value removes it. */
export function withProperty(
  meta: DocumentMeta,
  key: PropertyKey,
  typed: string,
  fields: ReadonlyMap<string, FieldDeclaration> | undefined,
): DocumentMeta {
  const value = typed.trim();
  const list = (): readonly string[] =>
    value
      .split(',')
      .map((part) => part.trim())
      .filter((part) => part !== '');
  // The metadata without a key, as the Properties tab writes it.
  const without = <T extends object>(object: T, name: string): T =>
    Object.fromEntries(Object.entries(object).filter(([each]) => each !== name)) as T;
  switch (key) {
    case 'title':
      return value === '' ? without(meta, 'title') : { ...meta, title: value };
    case 'authors': {
      const authors = list();
      return authors.length === 0 ? without(meta, 'authors') : { ...meta, authors };
    }
    case 'classification':
      return value === '' ? without(meta, 'classification') : { ...meta, classification: value };
    default: {
      const name = key.slice('field:'.length);
      const others = without(meta.fields, name);
      if (value === '') return { ...meta, fields: others };
      const many = fields?.get(name)?.type === 'list' || Array.isArray(meta.fields[name]);
      return { ...meta, fields: { ...others, [name]: many ? list() : value } };
    }
  }
}

/** A field that had the focus, to give it back after the sheet is drawn again. */
interface Focus {
  readonly key: PropertyKey;
  /** Which of the fields of the property, in the order of the page. */
  readonly index: number;
  /** The value it had when the cursor came in, which Escape puts back. */
  readonly original: string;
  /** What is typed, which a drawing must not lose before it is written. */
  readonly typed: string;
}

export function createTitleMatterFields(
  host: TitleMatterHost,
  root: Document = document,
): TitleMatterFields {
  let focus: Focus | undefined;
  /** Set while Escape or a move takes the cursor away, so that leaving does not write. */
  let skipWrite = false;

  const all = (): HTMLElement[] => [...root.querySelectorAll<HTMLElement>(`.${FIELD_CLASS}`)];
  const ofKey = (key: PropertyKey): HTMLElement[] =>
    all().filter((field) => field.dataset['property'] === key);

  const place = (field: HTMLElement, atEnd: boolean): void => {
    field.focus();
    const selection = root.getSelection();
    if (selection === null) return;
    const range = root.createRange();
    range.selectNodeContents(field);
    range.collapse(!atEnd);
    selection.removeAllRanges();
    selection.addRange(range);
  };

  /** Writes a field's value when it changed, then forgets it. */
  const leave = (field: HTMLElement): void => {
    const key = field.dataset['property'] as PropertyKey | undefined;
    const typed = field.textContent;
    const original = focus?.original ?? field.dataset['value'] ?? '';
    if (key !== undefined && !skipWrite && typed.trim() !== original.trim() && host.editable()) {
      host.write(key, typed);
    }
  };

  const move = (field: HTMLElement, step: 1 | -1): void => {
    const fields = all();
    const next = fields[fields.indexOf(field) + step];
    if (next !== undefined) {
      place(next, true);
      return;
    }
    if (step === 1) {
      leave(field);
      skipWrite = true;
      field.blur();
      skipWrite = false;
      focus = undefined;
      host.toBody();
    }
  };

  const field = (part: Exclude<SlotPart, { kind: 'text' }>, meta: DocumentMeta): HTMLElement => {
    const key = propertyOf(part);
    const span = document.createElement('span');
    if (key === undefined) {
      span.className = FIXED_CLASS;
      span.textContent = slotValue(part, meta) ?? part.label;
      span.title = part.kind === 'token' ? (SET_BY[part.token] ?? '') : '';
      return span;
    }
    const value = slotValue(part, meta) ?? '';
    const label = labelOf(key, host.fields());
    span.className = FIELD_CLASS;
    span.dataset['property'] = key;
    span.dataset['value'] = value;
    span.dataset['placeholder'] = label;
    span.setAttribute('role', 'textbox');
    span.setAttribute('aria-label', label);
    span.setAttribute('contenteditable', host.editable() ? 'plaintext-only' : 'false');
    span.tabIndex = 0;
    span.spellcheck = key === 'title';
    span.title = `${label}: type to change it. Tab goes to the next field, Escape puts it back.`;
    span.textContent = value;

    span.addEventListener('focus', () => {
      const index = ofKey(key).indexOf(span);
      if (focus?.key !== key || focus.index !== index) {
        focus = { key, index, original: value, typed: span.textContent };
      }
    });
    span.addEventListener('input', () => {
      const typed = span.textContent;
      if (focus !== undefined) focus = { ...focus, typed };
      // A property shown twice is one value: the others follow what is typed.
      for (const other of ofKey(key)) if (other !== span) other.textContent = typed;
    });
    span.addEventListener('keydown', (event) => {
      switch (event.key) {
        case 'Escape': {
          event.preventDefault();
          const original = focus?.original ?? value;
          for (const each of ofKey(key)) each.textContent = original;
          skipWrite = true;
          span.blur();
          skipWrite = false;
          focus = undefined;
          return;
        }
        case 'Enter':
          event.preventDefault();
          move(span, 1);
          return;
        case 'Tab':
          event.preventDefault();
          move(span, event.shiftKey ? -1 : 1);
          return;
        case 'ArrowDown':
          if (all().at(-1) === span) {
            event.preventDefault();
            move(span, 1);
          }
          return;
        default:
          return;
      }
    });
    span.addEventListener('blur', (event) => {
      leave(span);
      const next = event.relatedTarget;
      if (!(next instanceof HTMLElement && next.classList.contains(FIELD_CLASS))) focus = undefined;
    });
    // A click in a field types there; it does not choose the document (item 257).
    span.addEventListener('click', (event) => {
      event.stopPropagation();
    });
    return span;
  };

  return {
    refresh() {
      // The sheet is drawn before the project is ready, so the fields follow when it can be edited.
      const editable = host.editable() ? 'plaintext-only' : 'false';
      for (const each of all()) each.setAttribute('contenteditable', editable);
    },
    draw(parts, meta, into) {
      into.replaceChildren(
        ...parts.map((part) =>
          part.kind === 'text' ? document.createTextNode(part.text) : field(part, meta),
        ),
      );
    },
    drawn() {
      // The field that had the focus was drawn again: it gets the focus back, with what was typed.
      if (focus === undefined) return;
      const active = root.activeElement;
      if (active instanceof HTMLElement && active.classList.contains(FIELD_CLASS)) return;
      const again = ofKey(focus.key)[focus.index];
      if (again === undefined) {
        focus = undefined;
        return;
      }
      const { typed } = focus;
      if (again.textContent !== typed) {
        for (const each of ofKey(focus.key)) each.textContent = typed;
      }
      place(again, true);
    },
  };
}

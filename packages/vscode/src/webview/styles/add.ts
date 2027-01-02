import {
  breakStyles,
  isStyleName,
  noteStyles,
  type StyleName,
  type Stylesheet,
} from '@stanza/core';
import type { StyleKind, StylesWebviewMessage } from '../../shared/styles-protocol.js';
import { el, option } from '../shared/dom.js';

/**
 * The form for a new style (ADR 0053), which New style opens in a group of the Styles view (ADR
 * 0107): a name and the style it is based on. A style is never renamed, since documents refer to it
 * by name.
 */

const WORD_OF: Record<StyleKind, string> = {
  'paragraph-style': 'paragraph',
  'character-style': 'character',
  'table-style': 'table',
  'break-style': 'break',
  'note-style': 'note',
  'cell-style': 'cell',
};

/** The styles of a kind; the break and note styles with the built-in one, which a new one can be based on. */
export function stylesOf(stylesheet: Stylesheet, kind: StyleKind): ReadonlyMap<StyleName, unknown> {
  switch (kind) {
    case 'paragraph-style':
      return stylesheet.paragraphStyles;
    case 'character-style':
      return stylesheet.characterStyles;
    case 'table-style':
      return stylesheet.tableStyles;
    case 'break-style':
      return breakStyles(stylesheet);
    case 'note-style':
      return noteStyles(stylesheet);
    case 'cell-style':
      return stylesheet.cellStyles ?? new Map();
  }
}

export interface AddFormOptions {
  readonly send: (message: StylesWebviewMessage) => void;
  /** Called when a style was asked for, so that it can be selected once it is in the stylesheet. */
  readonly added: (kind: StyleKind, name: string) => void;
}

export interface AddForm {
  /** The form, which `open` puts in a group. */
  readonly element: HTMLElement;
  /**
   * Opens the form for a kind of style, with the styles it can be based on and the one chosen
   * first, or undefined for none.
   */
  open(kind: StyleKind, stylesheet: Stylesheet, base: string | undefined): void;
  /** The kind it is open for, or undefined when it is closed. */
  openFor(): StyleKind | undefined;
  close(): void;
  /** The stylesheet changed: keeps the choices, and closes the form once the new style is there. */
  update(stylesheet: Stylesheet): void;
  /** A change was refused: says why, if it was the asking for a style. */
  refused(message: string): void;
}

export function createAddForm({ send, added }: AddFormOptions): AddForm {
  const element = el('form', 'add-style');
  element.setAttribute('aria-label', 'New style');
  const status = el('p', 'status');
  status.setAttribute('role', 'status');
  const name = el('input');
  name.type = 'text';
  name.placeholder = 'a-name-like-this';
  name.setAttribute('aria-label', 'Name of the new style');
  const base = el('select');
  base.setAttribute('aria-label', 'Based on');
  const add = el('button', undefined, 'Add style');
  add.type = 'submit';
  const cancel = el('button', undefined, 'Cancel');
  cancel.type = 'button';
  const baseLabel = el('label', 'base', 'Based on ');
  baseLabel.append(base);
  element.append(name, baseLabel, add, cancel, status);
  element.hidden = true;

  let current: { readonly kind: StyleKind; readonly stylesheet: Stylesheet } | undefined;
  let pending: string | undefined;

  const fill = (stylesheet: Stylesheet, kind: StyleKind, chosen: string | undefined): void => {
    const names = [...stylesOf(stylesheet, kind).keys()];
    base.replaceChildren(option('', '(none)'), ...names.map((each) => option(each, each)));
    base.value = chosen !== undefined && names.some((each) => each === chosen) ? chosen : '';
  };

  const close = (): void => {
    element.hidden = true;
    current = undefined;
    status.textContent = '';
  };

  element.addEventListener('submit', (event) => {
    event.preventDefault();
    if (current === undefined) return;
    const { kind, stylesheet } = current;
    const chosen = name.value.trim();
    if (!isStyleName(chosen)) {
      status.textContent =
        'Write a name in small letters, digits and hyphens, such as note or warning-note.';
      return;
    }
    if (stylesOf(stylesheet, kind).has(chosen)) {
      status.textContent = `There is a ${WORD_OF[kind]} style ${chosen} already.`;
      return;
    }
    status.textContent = '';
    pending = chosen;
    added(kind, chosen);
    send({
      type: 'add-style',
      kind,
      name: chosen,
      ...(base.value === '' ? {} : { basedOn: base.value }),
    });
  });
  cancel.addEventListener('click', close);
  element.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') close();
  });

  return {
    element,
    open(kind, stylesheet, chosen) {
      current = { kind, stylesheet };
      fill(stylesheet, kind, chosen);
      name.value = '';
      status.textContent = '';
      element.hidden = false;
      name.focus();
    },
    openFor: () => current?.kind,
    close,
    update(stylesheet) {
      if (pending !== undefined && current !== undefined) {
        if (stylesOf(stylesheet, current.kind).has(pending as never)) {
          pending = undefined;
          name.value = '';
          close();
          return;
        }
      }
      if (current === undefined) return;
      const kept = base.value;
      current = { kind: current.kind, stylesheet };
      fill(stylesheet, current.kind, kept === '' ? undefined : kept);
    },
    refused(message) {
      if (pending === undefined) return;
      pending = undefined;
      status.textContent = message;
    },
  };
}

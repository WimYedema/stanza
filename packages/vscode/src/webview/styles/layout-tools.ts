import { isStyleName, type Stylesheet } from '@stanza/core';
import type { LayoutsView, StylesWebviewMessage } from '../../shared/styles-protocol.js';
import { nameFrom } from './color-form.js';
import { button, confirmBox } from './entries.js';
import { el, option } from '../shared/dom.js';

/**
 * The buttons under the picker of page layouts, which add, rename and remove one (ADR 0217) or import one (B-527), with
 * the small form or the question that each opens in the panel. The host does the work, since a
 * name is also in the documents and the project file.
 */

export interface LayoutTools {
  readonly element: HTMLElement;
  /** The layout shown changed, or the stylesheet did. */
  update(stylesheet: Stylesheet, name: string): void;
  /** Which documents use which layout, once the host has read them. */
  setLayouts(layouts: LayoutsView): void;
  /** A change was refused: says why in the form, when it was the one asked for, and says so. */
  refused(message: string): boolean;
}

export interface LayoutToolsOptions {
  readonly send: (message: StylesWebviewMessage) => void;
  /** Called when a layout has the name asked for, to show it. */
  readonly made: (name: string) => void;
}

const documents = (count: number): string =>
  count === 1 ? '1 document' : `${String(count)} documents`;

/** What a new name changes besides the stylesheet, so that the author sees it first. */
export function renameReach(layouts: LayoutsView | undefined, name: string): string {
  if (layouts === undefined) return 'The documents that name this layout change with it.';
  const count = layouts.named[name] ?? 0;
  const parts = [
    ...(count > 0 ? [documents(count)] : []),
    ...(layouts.fallback === name ? ['the default in keimeno.yaml'] : []),
  ];
  if (parts.length === 0) return 'No document names this layout.';
  const one = parts.length === 1 && (count === 1 || count === 0);
  const text = parts.join(' and ');
  return `${text.charAt(0).toUpperCase()}${text.slice(1)} ${one ? 'changes' : 'change'} with it. All files that change are saved.`;
}

/** Asks the host for a Word template whose cover becomes a page layout (B-527). */
export const importButton = (click: () => void): HTMLButtonElement =>
  button(
    'Import from Word…',
    'Add a page layout with the cover of a Word template or document',
    click,
  );

export function createLayoutTools({ send, made }: LayoutToolsOptions): LayoutTools {
  const element = el('div', 'layout-tools');
  const place = el('div', 'layout-place');
  let layouts: LayoutsView | undefined;
  let shown: { readonly stylesheet: Stylesheet; readonly name: string } | undefined;
  /** The name asked for, until the stylesheet has it or the host refuses it. */
  let pending: string | undefined;
  /** Says why in the form that is open. */
  let say: ((message: string) => void) | undefined;
  /** The button that opened the form, which has the focus again after it. */
  let opener: HTMLElement | undefined;

  const has = (name: string): boolean =>
    ([...(shown?.stylesheet.pageTemplates.keys() ?? [])] as string[]).includes(name);

  const close = (back?: HTMLElement): void => {
    place.replaceChildren();
    say = undefined;
    back?.focus();
  };

  /** A form with a name, and what it does with one that is right. */
  const openForm = (options: {
    readonly title: string;
    readonly action: string;
    readonly value: string;
    readonly note?: string;
    readonly rest?: readonly HTMLElement[];
    readonly back: HTMLElement;
    readonly run: (name: string) => void;
  }): void => {
    const form = el('form', 'layout-form');
    form.setAttribute('aria-label', options.title);
    const name = el('input');
    name.type = 'text';
    name.value = options.value;
    name.placeholder = 'Name';
    name.setAttribute('aria-label', 'Name of the layout');
    const status = el('p', 'status');
    status.setAttribute('role', 'status');
    const submit = el('button', undefined, options.action);
    submit.type = 'submit';
    const cancel = button('Cancel', 'Close without a change', () => {
      close(options.back);
    });
    const label = el('label', undefined, 'Name ');
    label.append(name);
    form.append(
      label,
      ...(options.rest ?? []),
      ...(options.note === undefined ? [] : [el('p', 'hint', options.note)]),
      submit,
      cancel,
      status,
    );
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const typed = nameFrom(name.value, 'layout');
      if (typed === undefined || !isStyleName(typed)) {
        status.textContent = 'Write a name, such as letter or report.';
        return;
      }
      if (typed === options.value) {
        close(options.back);
        return;
      }
      if (has(typed)) {
        status.textContent = `There is a layout ${typed} already.`;
        return;
      }
      status.textContent = '';
      pending = typed;
      options.run(typed);
    });
    form.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      close(options.back);
    });
    place.replaceChildren(form);
    opener = options.back;
    say = (message) => {
      status.textContent = message;
    };
    name.focus();
    name.select();
  };

  const add = button('New\u2026', 'Add a page layout as a copy of one', () => {
    if (shown === undefined) return;
    const from = el('select');
    from.append(...[...shown.stylesheet.pageTemplates.keys()].map((each) => option(each, each)));
    from.value = shown.name;
    const label = el('label', undefined, 'Start from ');
    label.append(from);
    openForm({
      title: 'New layout',
      action: 'Add layout',
      value: '',
      rest: [label],
      back: add,
      run: (name) => {
        send({ type: 'add-layout', name, from: from.value });
      },
    });
  });
  const rename = button('Rename\u2026', 'Give this page layout another name', () => {
    if (shown === undefined) return;
    const { name } = shown;
    openForm({
      title: `Rename ${name}`,
      action: 'Rename',
      value: name,
      note: renameReach(layouts, name),
      back: rename,
      run: (to) => {
        send({ type: 'rename-layout', name, to });
      },
    });
  });
  const remove = button('Remove\u2026', 'Remove this page layout', () => {
    if (shown === undefined) return;
    const { name } = shown;
    const reason = layouts?.stays[name];
    if (reason !== undefined) {
      const why = el('p', 'hint', reason);
      why.setAttribute('role', 'status');
      place.replaceChildren(why);
      say = undefined;
      return;
    }
    place.replaceChildren(
      confirmBox(
        `Remove the layout ${name}? No document uses it.`,
        'Remove',
        () => {
          close(add);
          send({ type: 'remove-layout', name });
        },
        () => {
          close(remove);
        },
      ),
    );
    say = undefined;
  });
  const bar = el('div', 'layout-actions');
  const bring = importButton(() => {
    close();
    send({ type: 'import-cover' });
  });
  bar.append(add, bring, rename, remove);
  element.append(bar, place);

  return {
    element,
    update(stylesheet, name) {
      const moved = shown !== undefined && shown.name !== name;
      shown = { stylesheet, name };
      if (pending !== undefined && has(pending)) {
        const wanted = pending;
        pending = undefined;
        close(opener);
        made(wanted);
        return;
      }
      // A form or a question is about the layout that was shown.
      if (moved && pending === undefined) close();
    },
    setLayouts(given) {
      layouts = given;
    },
    refused(message) {
      if (pending === undefined || say === undefined) return false;
      pending = undefined;
      say(message);
      return true;
    },
  };
}

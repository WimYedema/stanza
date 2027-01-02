import { el } from '../shared/dom.js';

/**
 * The form for a color of the theme (ADR 0205): a color, by the chooser or its hex code, and for a
 * new one a name, typed as people write it. The list of colors of a property and the Theme view
 * open the same form.
 */

const HEX = /^#?([0-9a-f]{6})$/i;

/** A typed color as the stylesheet writes it, `#2E75B6`, or undefined for anything else. */
export function hexFrom(text: string): string | undefined {
  const digits = HEX.exec(text.trim())?.[1];
  return digits === undefined ? undefined : `#${digits.toUpperCase()}`;
}

/**
 * The name in the stylesheet of what a person typed: "Warning background" is
 * `warning-background`. Undefined for a text with no letter or digit in it. A name that starts with a
 * digit gets `prefix` before it.
 */
export function nameFrom(text: string, prefix = 'color'): string | undefined {
  const words = text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  if (words === '') return undefined;
  return /^[a-z]/.test(words) ? words : `${prefix}-${words}`;
}

/** The name, or the first of `name-2`, `name-3` that is not taken. */
export function freeName(name: string, taken: { has(name: string): boolean }): string {
  let free = name;
  for (let count = 2; taken.has(free); count += 1) free = `${name}-${String(count)}`;
  return free;
}

/** A button of the form, with what it does with the color and, for a new one, its name. */
export interface ColorFormAction {
  readonly text: string;
  readonly run: (hex: string, name: string) => void;
}

export interface ColorFormOptions {
  readonly title: string;
  /** The color it starts with. */
  readonly hex: string;
  /** The name it suggests; without one the form has no name, for a color that is changed. */
  readonly name?: string;
  /** The names of the theme that a new color cannot have. */
  readonly taken: { has(name: string): boolean };
  /** What a change reaches, said above the buttons. */
  readonly reach?: string;
  /** The first is done by Enter too. */
  readonly actions: readonly [ColorFormAction, ...ColorFormAction[]];
  readonly cancel: () => void;
}

export interface ColorForm {
  readonly element: HTMLFormElement;
  /** Puts the cursor in the first field. */
  focus(): void;
  /** Says why the color was refused. */
  refused(message: string): void;
}

export function createColorForm(options: ColorFormOptions): ColorForm {
  const element = el('form', 'color-form');
  element.setAttribute('aria-label', options.title);
  const chooser = el('input');
  chooser.type = 'color';
  chooser.value = (hexFrom(options.hex) ?? '#CCCCCC').toLowerCase();
  chooser.setAttribute('aria-label', 'Color');
  const code = el('input', 'color-code');
  code.type = 'text';
  code.value = chooser.value.toUpperCase();
  code.setAttribute('aria-label', 'Hex code');
  const name = el('input', 'color-name');
  name.type = 'text';
  name.value = options.name ?? '';
  name.setAttribute('aria-label', 'Name');
  const saved = el('p', 'hint color-saved');
  const status = el('p', 'status');
  status.setAttribute('role', 'status');

  const line = (title: string, ...fields: HTMLElement[]): HTMLElement => {
    const node = el('div', 'color-line');
    node.append(el('span', undefined, title), ...fields);
    return node;
  };
  const key = (): string | undefined => {
    const typed = nameFrom(name.value);
    return typed === undefined ? undefined : freeName(typed, options.taken);
  };
  const showKey = (): void => {
    const written = key();
    saved.textContent =
      written === undefined
        ? ''
        : `Saved in the theme as ${written}, so that other styles can use it too.`;
  };
  chooser.addEventListener('input', () => {
    code.value = chooser.value.toUpperCase();
  });
  code.addEventListener('input', () => {
    const hex = hexFrom(code.value);
    if (hex !== undefined) chooser.value = hex.toLowerCase();
  });
  name.addEventListener('input', showKey);

  const run = (action: ColorFormAction): void => {
    const hex = hexFrom(code.value);
    if (hex === undefined) {
      status.textContent = 'Write a color as # and six digits or letters a to f, such as #2E75B6.';
      code.focus();
      return;
    }
    const written = options.name === undefined ? '' : key();
    if (written === undefined) {
      status.textContent = 'Give the color a name, such as Warning background.';
      name.focus();
      return;
    }
    status.textContent = '';
    action.run(hex, written);
  };
  const [first, ...others] = options.actions;
  const submit = el('button', 'primary', first.text);
  submit.type = 'submit';
  const buttons = el('div', 'color-buttons');
  buttons.append(
    submit,
    ...others.map((action) => {
      const button = el('button', undefined, action.text);
      button.type = 'button';
      button.addEventListener('click', () => {
        run(action);
      });
      return button;
    }),
  );
  const cancel = el('button', undefined, 'Cancel');
  cancel.type = 'button';
  cancel.addEventListener('click', options.cancel);
  buttons.append(cancel);
  element.addEventListener('submit', (event) => {
    event.preventDefault();
    run(first);
  });
  element.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    options.cancel();
  });

  element.append(el('h3', undefined, options.title), line('Color', chooser, code));
  if (options.name !== undefined) {
    element.append(line('Name', name), saved);
    showKey();
  }
  if (options.reach !== undefined) element.append(el('p', 'color-reach', options.reach));
  element.append(buttons, status);
  return {
    element,
    focus() {
      chooser.focus();
    },
    refused(message) {
      status.textContent = message;
    },
  };
}

import { HARDCODED_FIELD_NAMES, SLOT_TOKENS, defaultLabel, type SlotPart } from '@stanza/core';
import { slotParts, slotSource } from '@stanza/format';
import type { NewProperty, ProjectProperties } from '../../shared/styles-protocol.js';
import { caretIn, el, putCaret, unitsOf } from '../shared/dom.js';
import { nameFrom } from './color-form.js';
import { listKeys } from './list-keys.js';

/**
 * A line of text of a page (ADR 0206): text typed as anywhere, with the values that the program
 * fills in as labels in it, such as Title or Page number. Insert lists the values in plain words,
 * with the properties that the project declares, and New property declares one. The stylesheet keeps
 * a value as a link, and a text that is not changed is not written again.
 */

export type SlotToken = (typeof SLOT_TOKENS)[number];

/** The values in plain words, in the order of the list. */
const TOKEN_LABELS: Readonly<Record<SlotToken, string>> = {
  title: 'Title',
  authors: 'Authors',
  date: 'Date',
  version: 'Version',
  classification: 'Classification',
  page: 'Page number',
  pages: 'Number of pages',
  section: 'Current section',
};
const TOKEN_ORDER = Object.keys(TOKEN_LABELS) as SlotToken[];

/** The text that stands in for a Word field, where the number is not known. */
const STAND_INS: Partial<Record<SlotToken, string>> = { page: '1', pages: '1' };

/** What a text of a page knows of the project, and how it declares a property there. */
export interface PageValues {
  /** The properties of the project, or undefined while they are not known. */
  readonly properties: () => ProjectProperties | undefined;
  readonly declare: (property: NewProperty) => void;
  /** Makes a change that shows a new property, which is declared with it. */
  readonly adding: (property: NewProperty, change: () => void) => void;
}

/** A panel without a project: the values of every document only. */
export const NO_VALUES: PageValues = {
  properties: () => undefined,
  declare: () => undefined,
  adding: (_, change) => {
    change();
  },
};

export interface ValueFieldOptions {
  /** The name of the text, for a screen reader. */
  readonly title: string;
  readonly parts: readonly SlotPart[];
  readonly tokens: readonly SlotToken[];
  readonly values: PageValues;
  readonly change: (parts: readonly SlotPart[]) => void;
}

export interface ValueField {
  readonly node: HTMLElement;
  /** Shows a text, as the stylesheet has it. */
  show(parts: readonly SlotPart[]): void;
}

type Value = Exclude<SlotPart, { kind: 'text' }>;

const declaredLabel = (values: PageValues, name: string): string | undefined =>
  values.properties()?.fields.find((field) => field.name === name)?.label;

/** The name of a value in the text and in the list. */
function valueLabel(part: Value, values: PageValues): string {
  return part.kind === 'token'
    ? TOKEN_LABELS[part.token]
    : (declaredLabel(values, part.name) ?? defaultLabel(part.name).replaceAll('-', ' '));
}

/** Whether a text shows a property that the project has a list for and that is not in it. */
const isUndeclared = (part: Value, values: PageValues): boolean =>
  part.kind === 'field' &&
  values.properties()?.listed === true &&
  declaredLabel(values, part.name) === undefined &&
  part.name !== 'version' &&
  !HARDCODED_FIELD_NAMES.includes(part.name);

const lengthOf = (part: SlotPart): number => (part.kind === 'text' ? part.text.length : 1);

/** The parts of a text between two places, where a value is one long, as the cursor sees it. */
function between(parts: readonly SlotPart[], from: number, to: number): SlotPart[] {
  const found: SlotPart[] = [];
  let at = 0;
  for (const part of parts) {
    const end = at + lengthOf(part);
    if (part.kind === 'text') {
      const text = part.text.slice(Math.max(from - at, 0), Math.max(to - at, 0));
      if (text !== '') found.push({ kind: 'text', text });
    } else if (at >= from && end <= to) found.push(part);
    at = end;
  }
  return found;
}

const wholeLength = (parts: readonly SlotPart[]): number =>
  parts.reduce((sum, part) => sum + lengthOf(part), 0);

export function createValueField(options: ValueFieldOptions): ValueField {
  const { values } = options;
  const node = el('span', 'value-field');
  const text = el('span', 'value-text');
  text.setAttribute('contenteditable', 'true');
  text.setAttribute('role', 'textbox');
  text.setAttribute('aria-label', options.title);
  text.spellcheck = false;
  text.tabIndex = 0;
  const insert = el('button', 'value-insert', 'Insert');
  insert.type = 'button';
  insert.title = 'Insert a value that the program fills in';
  insert.setAttribute('aria-haspopup', 'listbox');
  insert.setAttribute('aria-expanded', 'false');
  const pop = el('div', 'color-pop');
  const notes = el('span', 'value-notes');
  node.append(text, insert, pop, notes);

  /** The text as the stylesheet has it, or as it was last written. */
  let written = slotSource(options.parts);
  /** Where the cursor was when the text lost the focus, for what the list inserts. */
  let caret: readonly [number, number] | undefined;
  let mode: 'closed' | 'list' | 'form' = 'closed';

  /** The text as it is in the field now: a label holds the link that it stands for. */
  const read = (): SlotPart[] =>
    slotParts(
      [...text.childNodes]
        .map((child) =>
          child instanceof HTMLElement && child.dataset['value'] !== undefined
            ? child.dataset['value']
            : (child.textContent ?? ''),
        )
        .join('')
        .replaceAll(/[\n\r]+/g, ' '),
    );

  function chip(part: Value): HTMLElement {
    const label = valueLabel(part, values);
    const made = el('span', 'value', label);
    made.setAttribute('contenteditable', 'false');
    made.setAttribute('role', 'img');
    made.setAttribute('aria-label', `${label}, filled in`);
    made.dataset['value'] = slotSource([part]);
    const undeclared = isUndeclared(part, values);
    made.classList.toggle('undeclared', undeclared);
    made.title = undeclared
      ? 'The project does not declare this property'
      : 'The program fills this in. Click it for what shows when it is empty (Alt+Down).';
    return made;
  }

  /** Draws the text, with the cursor where it was when it is in the text. */
  function draw(
    parts: readonly SlotPart[],
    at = document.activeElement === text ? caretIn(text)?.[1] : undefined,
  ): void {
    text.replaceChildren(
      ...parts.map((part) =>
        part.kind === 'text' ? document.createTextNode(part.text) : chip(part),
      ),
    );
    if (at !== undefined) putCaret(text, at);
    drawNotes(parts);
  }

  /** Says which values the project does not declare, each once, with a button that declares it. */
  function drawNotes(parts: readonly SlotPart[]): void {
    const names = new Set(
      parts.flatMap((part) =>
        part.kind === 'field' && isUndeclared(part, values) ? [part.name] : [],
      ),
    );
    notes.replaceChildren(
      ...[...names].map((name) => {
        const label = defaultLabel(name).replaceAll('-', ' ');
        const note = el('span', 'value-note', `The project does not declare ${label}. `);
        const declare = el('button', 'value-declare', 'Declare it');
        declare.type = 'button';
        declare.title = `Add ${label} to the properties in keimeno.yaml, so that each document has a field for it`;
        declare.addEventListener('click', () => {
          text.focus();
          commit();
          values.declare({ name, label });
        });
        note.append(declare);
        return note;
      }),
    );
  }

  /** Writes the text when it is another than the stylesheet has. */
  function commit(): void {
    const parts = read();
    const source = slotSource(parts);
    if (source === written) return;
    written = source;
    options.change(parts);
  }

  /** Puts parts in the place of what is between two places, with the cursor after them. */
  function replace(from: number, to: number, parts: readonly SlotPart[]): void {
    const now = read();
    const next = [
      ...between(now, 0, from),
      ...parts,
      ...between(now, to, Number.POSITIVE_INFINITY),
    ];
    text.focus();
    draw(slotParts(slotSource(next)), from + wholeLength(parts));
  }

  const outside = (event: Event): void => {
    if (mode === 'list' && !(event.target instanceof Node && node.contains(event.target))) close();
  };

  function open(next: 'list' | 'form', ...content: HTMLElement[]): void {
    if (mode === 'closed') document.addEventListener('pointerdown', outside, true);
    mode = next;
    insert.setAttribute('aria-expanded', 'true');
    pop.replaceChildren(...content);
  }

  function close(focus?: HTMLElement): void {
    if (mode === 'closed') return;
    mode = 'closed';
    document.removeEventListener('pointerdown', outside, true);
    insert.setAttribute('aria-expanded', 'false');
    focus?.focus();
    pop.replaceChildren();
  }

  function insertValue(part: Value, property?: NewProperty): void {
    const end = wholeLength(read());
    const [from, to] = caret ?? [end, end];
    close(text);
    const change = (): void => {
      replace(Math.min(from, end), Math.min(to, end), [part]);
      commit();
    };
    if (property === undefined) change();
    else values.adding(property, change);
  }

  function openList(): void {
    const option = (label: string, part: Value): HTMLElement => {
      const made = el('button', 'color-option', label);
      made.type = 'button';
      made.tabIndex = -1;
      made.setAttribute('role', 'option');
      made.setAttribute('aria-selected', 'false');
      made.addEventListener('click', () => {
        insertValue(part);
      });
      return made;
    };
    const list = el('div', 'color-list');
    list.setAttribute('role', 'listbox');
    list.setAttribute('aria-label', 'Values that the program fills in');
    list.append(
      ...TOKEN_ORDER.filter((token) => options.tokens.includes(token)).map((token) =>
        option(TOKEN_LABELS[token], { kind: 'token', token, label: STAND_INS[token] ?? '' }),
      ),
    );
    const properties = values.properties();
    if (properties !== undefined && properties.fields.length > 0) {
      const group = el('div', 'color-group');
      group.setAttribute('role', 'group');
      group.setAttribute('aria-label', 'Properties of the project');
      const heading = el('div', 'color-heading', 'Properties of the project');
      heading.setAttribute('aria-hidden', 'true');
      group.append(
        heading,
        ...properties.fields.map(({ name, label }) =>
          option(label, { kind: 'field', name, label: '' }),
        ),
      );
      list.append(group);
    }
    const actions = el('div', 'color-actions');
    if (properties !== undefined) {
      const add = el('button', 'color-action', 'New property…');
      add.type = 'button';
      add.tabIndex = -1;
      add.addEventListener('click', () => {
        openPropertyForm(properties);
      });
      actions.append(add);
    }
    open('list', list, ...(actions.childElementCount > 0 ? [actions] : []));
    entries()[0]?.focus();
  }

  const entries = (): HTMLElement[] => [
    ...pop.querySelectorAll<HTMLElement>('.color-option, .color-action'),
  ];

  /** A small form in the place of the list, with one field. */
  function openForm(form: {
    readonly title: string;
    readonly field: string;
    readonly value: string;
    readonly hint: (typed: string) => string;
    readonly submit: string;
    /** Does what the form is for, or says why it cannot. */
    readonly run: (typed: string) => string | undefined;
    readonly others?: readonly HTMLElement[];
  }): void {
    const element = el('form', 'color-form');
    element.setAttribute('aria-label', form.title);
    const input = el('input');
    input.type = 'text';
    input.value = form.value;
    input.setAttribute('aria-label', form.field);
    const line = el('div', 'value-line');
    line.append(el('span', undefined, form.field), input);
    const hint = el('p', 'hint', form.hint(form.value));
    input.addEventListener('input', () => {
      hint.textContent = form.hint(input.value);
    });
    const status = el('p', 'status');
    status.setAttribute('role', 'status');
    const submit = el('button', 'primary', form.submit);
    submit.type = 'submit';
    const cancel = el('button', undefined, 'Cancel');
    cancel.type = 'button';
    cancel.addEventListener('click', () => {
      close(text);
    });
    const buttons = el('div', 'color-buttons');
    buttons.append(submit, ...(form.others ?? []), cancel);
    element.append(el('h3', undefined, form.title), line, hint, buttons, status);
    element.addEventListener('submit', (event) => {
      event.preventDefault();
      const refused = form.run(input.value);
      if (refused === undefined) return;
      status.textContent = refused;
      input.focus();
    });
    element.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      close(text);
    });
    open('form', element);
    input.focus();
    input.select();
  }

  function openPropertyForm(properties: ProjectProperties): void {
    const first = properties.listed
      ? ''
      : ' The project has no list of properties yet. With this one it gets a list, and a property of a document that is not in it is then reported.';
    openForm({
      title: 'New property',
      field: 'Name',
      value: '',
      hint: (typed) => {
        const name = nameFrom(typed, 'property');
        return `${name === undefined ? 'Saved in keimeno.yaml' : `Saved in keimeno.yaml as ${name}`}, and each document has a field for it.${first}`;
      },
      submit: 'Add and insert',
      run: (typed) => {
        const label = typed.trim();
        const name = nameFrom(label, 'property');
        if (name === undefined) return 'Give the property a name, such as Client.';
        if (name in TOKEN_LABELS || properties.fields.some((field) => field.name === name)) {
          return `${label} is there already. Cancel, and insert it from the list.`;
        }
        if (HARDCODED_FIELD_NAMES.includes(name)) {
          return `Keimeno uses the name ${name} itself. Give the property another name.`;
        }
        insertValue({ kind: 'field', name, label: '' }, { name, label });
        return undefined;
      },
    });
  }

  /** What shows in the place of a value that is empty, and the way to take the value out. */
  function openValue(made: HTMLElement): void {
    const at = [...text.childNodes].indexOf(made);
    const [part] = slotParts(made.dataset['value'] ?? '');
    if (part === undefined || part.kind === 'text') return;
    const before = [...text.childNodes]
      .slice(0, at)
      .reduce((sum, child) => sum + unitsOf(child), 0);
    const takeOut = el('button', undefined, 'Take out');
    takeOut.type = 'button';
    takeOut.addEventListener('click', () => {
      close(text);
      replace(before, before + 1, []);
      commit();
    });
    const isPage = part.kind === 'token' && STAND_INS[part.token] !== undefined;
    openForm({
      title: valueLabel(part, values),
      field: isPage ? 'Until Word counts, show' : 'When it is empty, show',
      value: part.label,
      hint: () =>
        isPage
          ? 'Word fills in the number when it opens the document.'
          : 'For a document that has no value for it. Without a text here, nothing shows.',
      submit: 'Done',
      run: (typed) => {
        close(text);
        // A bracket would end the link that the stylesheet keeps.
        replace(before, before + 1, [{ ...part, label: typed.replaceAll(/[[\]]/g, '').trim() }]);
        commit();
        return undefined;
      },
      others: [takeOut],
    });
  }

  insert.addEventListener('click', () => {
    if (mode === 'list') close();
    else openList();
  });
  insert.addEventListener('keydown', (event) => {
    if (mode !== 'closed' || event.key !== 'ArrowDown') return;
    event.preventDefault();
    openList();
  });
  pop.addEventListener('keydown', (event) => {
    if (mode !== 'list') return;
    listKeys(event, entries(), () => {
      close(insert);
    });
  });

  text.addEventListener('beforeinput', (event) => {
    // One line of plain text: no line breaks, and no bold or italic.
    if (/^(format|insertParagraph|insertLineBreak)/.test(event.inputType)) event.preventDefault();
  });
  text.addEventListener('input', () => {
    const parts = read();
    const labels = text.querySelectorAll('.value').length;
    // A link that was pasted or typed becomes a label.
    if (parts.filter((part) => part.kind !== 'text').length !== labels) {
      const at = caretIn(text)?.[1];
      // What is after the cursor stays after it.
      const after = between(readAll(), at ?? 0, Number.POSITIVE_INFINITY);
      const left = wholeLength(slotParts(slotSource(after)));
      draw(parts, at === undefined ? undefined : wholeLength(parts) - left);
    } else drawNotes(parts);
  });
  /** The text with its links still as text, which is how the cursor counts it. */
  const readAll = (): SlotPart[] =>
    [...text.childNodes].flatMap((child): SlotPart[] =>
      child instanceof HTMLElement && child.dataset['value'] !== undefined
        ? slotParts(child.dataset['value'])
        : [{ kind: 'text', text: child.textContent ?? '' }],
    );
  text.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.isComposing) {
      event.preventDefault();
      commit();
      return;
    }
    if (event.key === 'ArrowDown' && event.altKey) {
      // The value before the cursor, or else the one after it.
      const at = caretIn(text)?.[0] ?? 0;
      let from = 0;
      let after: HTMLElement | undefined;
      let prior: HTMLElement | undefined;
      for (const child of text.childNodes) {
        const to = from + unitsOf(child);
        if (child instanceof HTMLElement && child.classList.contains('value')) {
          if (to === at) prior = child;
          if (from === at) after = child;
        }
        from = to;
      }
      const found = prior ?? after;
      if (found === undefined) return;
      event.preventDefault();
      openValue(found);
    }
  });
  text.addEventListener('click', ({ target }) => {
    const made = target instanceof Element ? target.closest<HTMLElement>('.value') : null;
    if (made !== null) openValue(made);
  });

  const copied = (event: ClipboardEvent): readonly [number, number] | undefined => {
    const range = caretIn(text);
    if (range === undefined || range[0] === range[1] || event.clipboardData === null)
      return undefined;
    event.preventDefault();
    event.clipboardData.setData('text/plain', slotSource(between(read(), ...range)));
    return range;
  };
  text.addEventListener('copy', copied);
  text.addEventListener('cut', (event) => {
    const range = copied(event);
    if (range !== undefined) replace(...range, []);
  });
  text.addEventListener('paste', (event) => {
    event.preventDefault();
    const pasted = (event.clipboardData?.getData('text/plain') ?? '').replaceAll(
      /\s*[\n\r]+\s*/g,
      ' ',
    );
    const end = wholeLength(read());
    if (pasted !== '') replace(...(caretIn(text) ?? [end, end]), slotParts(pasted));
  });
  text.addEventListener('drop', (event) => {
    event.preventDefault();
  });

  text.addEventListener('focusout', () => {
    caret = caretIn(text) ?? caret;
  });
  node.addEventListener('focusout', ({ relatedTarget }) => {
    if (relatedTarget instanceof Node) {
      if (node.contains(relatedTarget)) return;
      // The panel may be drawn again, which keeps the focus once it has moved on.
      setTimeout(commit, 0);
    } else commit();
  });

  draw(options.parts);
  return {
    node,
    show(parts) {
      written = slotSource(parts);
      draw(parts);
    },
  };
}

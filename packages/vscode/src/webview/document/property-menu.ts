/**
 * The list at the + of the properties of a section (ADR 0204): the properties of its type that the
 * section does not have, and New property…; and what a name typed for a new property makes.
 */
import { RECORD_TITLE_FIELD, type RecordType } from '@stanza/core';
import type { NewPropertyRequest, PropertyMenuRequest } from '@stanza/editor';
import { nameOf } from '@stanza/format';
import { menuPosition } from './column-menu.js';

/** The longest name of a property, which fits in the messages to the host. */
const MAX_LABEL_LENGTH = 100;

/**
 * The field that a name typed for a property is in its type: one the type has, by its label or its
 * name, or a new one of text, with the record types that have it; or why it cannot be one.
 */
export function newPropertyOf(
  recordTypes: readonly RecordType[],
  { recordType, label, place }: NewPropertyRequest,
):
  | { readonly field: string; readonly recordTypes?: readonly RecordType[] }
  | { readonly refused: string } {
  const type = recordTypes.find((each) => each.name === recordType);
  if (type === undefined) return { refused: `The project has no type ${recordType}.` };
  const name = nameOf(label);
  if (name === '') return { refused: 'Give the property a name with a letter from A to Z.' };
  if (label.length > MAX_LABEL_LENGTH) {
    return {
      refused: `Give the property a name of at most ${String(MAX_LABEL_LENGTH)} characters.`,
    };
  }
  if (name === RECORD_TITLE_FIELD) {
    return { refused: 'The heading gives each section its title already.' };
  }
  const has =
    type.fields.find((field) => field.label.toLowerCase() === label.toLowerCase()) ??
    type.fields.find((field) => field.name === name);
  if (has !== undefined) return { field: has.name };
  const fields = [...type.fields];
  fields.splice(place, 0, { name, label, type: { kind: 'text' }, required: false });
  return {
    field: name,
    recordTypes: recordTypes.map((each) => (each === type ? { ...type, fields } : each)),
  };
}

export interface PropertyMenu {
  open(request: PropertyMenuRequest): void;
}

/** The menu, in `root`; `back` gives the focus back to the editor. */
export function createPropertyMenu(root: HTMLElement, back: () => void): PropertyMenu {
  root.setAttribute('role', 'menu');
  root.setAttribute('aria-label', 'Add a property');

  const close = (): void => {
    root.hidden = true;
    root.replaceChildren();
  };

  const item = (text: string, title: string, run: () => void): HTMLButtonElement => {
    const made = document.createElement('button');
    made.type = 'button';
    made.setAttribute('role', 'menuitem');
    made.title = title;
    made.append(text);
    made.addEventListener('click', () => {
      close();
      run();
    });
    return made;
  };

  root.addEventListener('keydown', (event) => {
    const buttons = [...root.querySelectorAll('button')];
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const to = {
      ArrowDown: (at + 1) % buttons.length,
      ArrowUp: (at - 1 + buttons.length) % buttons.length,
      Home: 0,
      End: buttons.length - 1,
    }[event.key];
    if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault();
      close();
      back();
    } else if (to !== undefined) {
      event.preventDefault();
      buttons[to]?.focus();
    }
  });
  root.addEventListener('focusout', (event) => {
    if (!(event.relatedTarget instanceof Node && root.contains(event.relatedTarget))) close();
  });

  return {
    open({ anchor, missing, fill, add }) {
      const items = missing.map(({ label, required }, index) => {
        const made = item(label, required ? `${label} is required.` : `Fill in ${label}.`, () => {
          fill(index);
        });
        if (required) {
          const mark = document.createElement('span');
          mark.className = 'required';
          mark.textContent = 'required';
          made.append(mark);
        }
        return made;
      });
      const own = item(
        'New property…',
        'Name a property that every section of this type gets',
        add,
      );
      root.replaceChildren(
        ...items,
        ...(items.length > 0 ? [document.createElement('hr')] : []),
        own,
      );
      root.hidden = false;
      const at = menuPosition(
        anchor.getBoundingClientRect(),
        { width: root.offsetWidth, height: root.offsetHeight },
        { width: window.innerWidth, height: window.innerHeight },
      );
      root.style.left = `${String(at.left)}px`;
      root.style.top = `${String(at.top)}px`;
      root.querySelector('button')?.focus();
    },
  };
}

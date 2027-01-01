import { NOTE_LABELS, type NoteSuggestions } from '@stanza/editor';

/**
 * The list that typing `> ` at the start of a paragraph opens (ADR 0157): the five kinds of note,
 * Note first, under the typed marker, in the look of the list of numbers. It never takes the
 * focus: the editor keeps the typing and the keys, so typing on closes it, and a click on a kind
 * makes the note.
 */

export interface NoteList {
  show(suggestions: NoteSuggestions | undefined): void;
}

/** The gap between the typed marker and the list, in pixels. */
const GAP_PX = 4;

export function createNoteList(root: HTMLElement, accept: (index: number) => void): NoteList {
  root.setAttribute('role', 'listbox');
  root.setAttribute('aria-label', 'Kinds of note');
  const list = document.createElement('ul');
  const hint = document.createElement('p');
  hint.className = 'hint';
  hint.textContent = 'Enter makes a note of this kind; type on or press Escape to keep "> ".';
  root.replaceChildren(list, hint);

  return {
    show(suggestions) {
      if (suggestions === undefined) {
        root.hidden = true;
        return;
      }
      list.replaceChildren(
        ...suggestions.kinds.map((kind, index) => {
          const item = document.createElement('li');
          item.setAttribute('role', 'option');
          item.setAttribute('aria-selected', String(index === suggestions.highlighted));
          item.textContent = NOTE_LABELS[kind] ?? kind;
          // The editor keeps the focus and the cursor.
          item.addEventListener('mousedown', (event) => {
            event.preventDefault();
          });
          item.addEventListener('click', () => {
            accept(index);
          });
          return item;
        }),
      );
      if (suggestions.at !== undefined) {
        root.style.left = `${String(Math.round(suggestions.at.left))}px`;
        root.style.top = `${String(Math.round(suggestions.at.bottom + GAP_PX))}px`;
      }
      root.hidden = false;
    },
  };
}

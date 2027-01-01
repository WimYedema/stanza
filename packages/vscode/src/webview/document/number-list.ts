import type { NumberSuggestions } from '@stanza/editor';

/**
 * The list that typing "Figure ", "Table ", "Chapter " or "Section " opens (items 220, 248): the
 * numbered figures, tables or headings of the document with their text, under the typed word, in the look of the list of references.
 * It never takes the focus: the editor keeps the typing and the keys, and a click on an entry
 * inserts the reference to it.
 */

export interface NumberList {
  show(suggestions: NumberSuggestions | undefined): void;
}

/** The gap between the typed word and the list, in pixels. */
const GAP_PX = 4;

export function createNumberList(root: HTMLElement, accept: (index: number) => void): NumberList {
  root.setAttribute('role', 'listbox');
  root.setAttribute('aria-label', 'References to numbered figures, tables and headings');
  const list = document.createElement('ul');
  const hint = document.createElement('p');
  hint.className = 'hint';
  root.replaceChildren(list, hint);

  return {
    show(suggestions) {
      if (suggestions === undefined) {
        root.hidden = true;
        return;
      }
      const { candidates, highlighted } = suggestions;
      list.replaceChildren(
        ...candidates.map((candidate, index) => {
          const item = document.createElement('li');
          item.setAttribute('role', 'option');
          item.setAttribute('aria-selected', String(index === highlighted));
          item.textContent =
            candidate.caption === ''
              ? candidate.number
              : `${candidate.number}: ${candidate.caption}`;
          item.title = item.textContent;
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
      hint.textContent =
        highlighted === undefined
          ? 'Type its number or use the arrows; Escape keeps what you typed.'
          : 'Enter or Tab makes the reference; Escape keeps what you typed.';
      if (suggestions.at !== undefined) {
        root.style.left = `${String(Math.round(suggestions.at.left))}px`;
        root.style.top = `${String(Math.round(suggestions.at.bottom + GAP_PX))}px`;
      }
      root.hidden = false;
    },
  };
}

import { el } from '../shared/dom.js';

/**
 * The list beside what is selected, in each view of the data editor, folds from its own header
 * into a strip on the left (ADR 0116): a "‹" at its top right folds it, and the strip, with "›"
 * and the name of the list, opens it again. `view` is the view as drawn, whose first part is the
 * list (`.set-list` or `.type-list`).
 */
export function foldList(
  view: HTMLElement,
  name: string,
  folded: boolean,
  toggle: () => void,
): HTMLElement {
  const list = view.querySelector<HTMLElement>(':scope > .set-list, :scope > .type-list');
  if (list === null) return view;
  if (folded) {
    const strip = el('button', 'list-strip');
    strip.type = 'button';
    strip.title = `Show the list of ${name.toLowerCase()}`;
    strip.setAttribute('aria-label', strip.title);
    strip.setAttribute('aria-expanded', 'false');
    strip.append(el('span', undefined, '›'), el('span', 'name', name));
    strip.addEventListener('click', toggle);
    list.replaceWith(strip);
    view.classList.add('list-folded');
    return view;
  }
  const fold = el('button', 'list-fold', '‹');
  fold.type = 'button';
  fold.title = `Fold the list of ${name.toLowerCase()}`;
  fold.setAttribute('aria-label', fold.title);
  fold.setAttribute('aria-expanded', 'true');
  fold.addEventListener('click', toggle);
  list.prepend(fold);
  return view;
}

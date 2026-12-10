/**
 * A click on what is around the text of the document webview chooses the document (item 257): the
 * desk around the sheet, as in other design tools, and the cover, title block, header and footer,
 * which show its properties. A drag that started in the text and ended outside it chooses nothing.
 */

/** The parts of the page around the text that show the document's fields. */
const FIELDS = ['cover', 'title-block', 'header', 'footer'];
const AROUND_TEXT = FIELDS.map((id) => `#${id}`).join(', ');

/** Whether a click hits the background around the sheet, the fields around the text, or neither. */
const isAroundText = (target: EventTarget | null): 'background' | 'fields' | undefined => {
  if (!(target instanceof Element)) return undefined;
  if (target.closest('button, a, input, select, textarea, #editor, #markers') !== null) {
    return undefined;
  }
  if (target.closest(AROUND_TEXT) !== null) return 'fields';
  return target.id === 'desk' || target.id === 'sheets' ? 'background' : undefined;
};

/**
 * Listens for clicks around the text on `desk`; `show` shows the document's properties, with the
 * focus on its title when the click was on its fields.
 */
export function chooseDocumentAroundText(
  desk: HTMLElement,
  element: (id: string) => HTMLElement,
  show: (title: boolean) => void,
): void {
  let downAroundText = false;
  desk.addEventListener('mousedown', (event) => {
    downAroundText = isAroundText(event.target) !== undefined;
  });
  desk.addEventListener('click', (event) => {
    const where = isAroundText(event.target);
    if (!downAroundText || where === undefined) return;
    show(where === 'fields');
  });
  for (const id of FIELDS) element(id).title = 'Click to show the properties of the document';
}

/** Small helpers for building the panels of the style editor. Only text is written, never markup. */

export const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] => {
  const element = document.createElement(tag);
  if (className !== undefined) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
};

export function option(value: string, text: string): HTMLOptionElement {
  const created = el('option', undefined, text);
  created.value = value;
  return created;
}

/** An open group with a title, for the panels that are not built from the list of properties. */
export function simpleSection(title: string, ...parts: HTMLElement[]): HTMLElement {
  const node = el('section');
  const group = el('details');
  group.open = true;
  group.append(el('summary', undefined, title), ...parts);
  node.append(group);
  return node;
}

/** A title and the controls that go with it. */
export function simpleRow(title: string, ...controls: HTMLElement[]): HTMLElement {
  const node = el('div', 'row');
  const control = el('span', 'control');
  control.append(...controls);
  node.append(el('label', 'title', title), control);
  return node;
}

/** How far a child of a one-line editable text takes the cursor: a label in the text is one. */
export const unitsOf = (child: ChildNode): number =>
  child instanceof Text ? child.data.length : child instanceof HTMLBRElement ? 0 : 1;

/** The selection in a one-line editable text, as places from its start; undefined when elsewhere. */
export function caretIn(text: HTMLElement): readonly [number, number] | undefined {
  const selection = text.ownerDocument.getSelection();
  if (selection === null || selection.rangeCount === 0) return undefined;
  const range = selection.getRangeAt(0);
  const placeOf = (node: Node, offset: number): number | undefined => {
    if (!text.contains(node)) return undefined;
    const children = [...text.childNodes];
    const index = node === text ? offset : children.findIndex((child) => child.contains(node));
    const before = children.slice(0, index).reduce((sum, child) => sum + unitsOf(child), 0);
    return node instanceof Text && node.parentNode === text ? before + offset : before;
  };
  const from = placeOf(range.startContainer, range.startOffset);
  const to = placeOf(range.endContainer, range.endOffset);
  return from === undefined || to === undefined ? undefined : [from, to];
}

/** Puts the cursor at a place of a one-line editable text, as {@link caretIn} counts it. */
export function putCaret(text: HTMLElement, place: number): void {
  const range = text.ownerDocument.createRange();
  let left = place;
  range.selectNodeContents(text);
  range.collapse(false);
  for (const child of text.childNodes) {
    if (child instanceof Text && left <= child.data.length) {
      range.setStart(child, left);
      break;
    }
    if (left === 0) {
      range.setStartBefore(child);
      break;
    }
    left -= unitsOf(child);
  }
  range.collapse(true);
  const selection = text.ownerDocument.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

/**
 * Draws a part of a panel again, and puts the focus back on the field at the same place in it, so
 * that every field holds the model as it is now and the person can go on where they were. An
 * editable text gets its cursor back too. A button that comes and goes with a remark is not counted.
 */
export function redrawKeepingFocus(root: HTMLElement, draw: () => void): void {
  const fields = (): HTMLElement[] => [
    ...root.querySelectorAll<HTMLElement>(
      'input, select, textarea, button:not(.value-declare), [contenteditable="true"]',
    ),
  ];
  const active = root.ownerDocument.activeElement;
  const index = active instanceof HTMLElement ? fields().indexOf(active) : -1;
  const caret =
    active instanceof HTMLElement && active.matches('[contenteditable="true"]')
      ? caretIn(active)
      : undefined;
  draw();
  if (index < 0) return;
  const field = fields()[index];
  field?.focus();
  if (field !== undefined && caret !== undefined) putCaret(field, caret[1]);
}

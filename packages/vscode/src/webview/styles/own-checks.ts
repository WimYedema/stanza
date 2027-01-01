/**
 * The checks of what the inspector of the style editor shows (ADR 0130, B-383): a style, or a page
 * template (ADR 0144, B-480), each check as a line with its code and the property to set.
 */
import type { Diagnostic } from '@stanza/core';
import { el } from '../shared/dom.js';

/** An empty box for the checks, hidden until it has some. */
export function checksBox(): HTMLElement {
  const box = el('div', 'style-checks');
  box.hidden = true;
  return box;
}

/** Draws in the box the checks whose path is at `prefix`, with the property each one names. */
export function drawOwnChecks(box: HTMLElement, prefix: string, all: readonly Diagnostic[]): void {
  const own = all.filter(
    (each) => each.path === prefix || each.path?.startsWith(`${prefix}.`) === true,
  );
  box.hidden = own.length === 0;
  box.classList.toggle(
    'error',
    own.some((each) => each.severity === 'error'),
  );
  box.replaceChildren(
    ...own.map((each) => {
      const property = each.path === undefined ? '' : each.path.slice(prefix.length + 1);
      const line = el('p', `style-check ${each.severity}`);
      line.append(
        el('span', 'style-check-code', each.code),
        ' ',
        ...(each.severity === 'error' ? [el('strong', undefined, 'Error:'), ' '] : []),
        el('span', undefined, each.message),
      );
      if (property !== '') line.append(' ', el('span', 'muted', `Set ${property}.`));
      return line;
    }),
  );
}

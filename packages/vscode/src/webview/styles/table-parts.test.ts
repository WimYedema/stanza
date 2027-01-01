// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { partAt, partTitle } from './table-parts.js';

function table(): HTMLTableElement {
  const made = document.createElement('table');
  made.innerHTML = '<tbody><tr><th><p>Pump</p></th></tr><tr><td><p>North</p></td></tr></tbody>';
  document.body.append(made);
  return made;
}

const boxed = (node: Element, left: number, top: number, width: number, height: number): void => {
  node.getBoundingClientRect = () =>
    ({ left, top, width, height, right: left + width, bottom: top + height }) as DOMRect;
};

describe('the part of a sample table at a click (ADR 0107)', () => {
  it('is the header row in a header cell and the banded rows in a body cell', () => {
    const made = table();
    expect(partAt(made.querySelector('th p'), 0, 0)).toBe('header-row');
    expect(partAt(made.querySelector('td'), 0, 0)).toBe('banded-rows');
  });

  it('is the borders near the edge of a cell, or on the table between cells', () => {
    const made = table();
    const cell = made.querySelector('td');
    if (cell === null) throw new Error('No cell.');
    boxed(cell, 100, 100, 80, 30);
    expect(partAt(cell, 140, 115)).toBe('banded-rows');
    expect(partAt(cell, 102, 115)).toBe('borders');
    expect(partAt(cell, 140, 128)).toBe('borders');
    expect(partAt(made, 0, 0)).toBe('borders');
  });

  it('is the table anywhere else', () => {
    expect(partAt(document.body, 0, 0)).toBe('table');
    expect(partAt(null, 0, 0)).toBe('table');
    expect(partTitle('banded-rows')).toBe('Banded rows');
  });
});

// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_VARIANTS, parseStylesheet } from '@stanza/format';
import { withBuiltInStyles, type StyleName, type VariantMark } from '@stanza/core';
import type { StylesWebviewMessage } from '../../shared/styles-protocol.js';
import { createGapPanel, type GapPanel } from './mark-gap.js';
import { gridRows, type GridCell } from './marks-grid.js';

const stylesheet = withBuiltInStyles(
  parseStylesheet(`keimeno-format: 1
paragraph-styles:
  body:
    variants:
      strong: { bold: true }
  note:
    label: Note
    based-on: body
  warning:
    based-on: note
  heading-1:
    variants:
      strong: false
`).stylesheet,
);
const rows = gridRows(stylesheet);
const cellOf = (style: string, mark: VariantMark): GridCell => {
  const found = rows.find((row) => row.name === style)?.cells.find((each) => each.mark === mark);
  if (found === undefined) throw new Error(`No cell ${style} ${mark}.`);
  return found;
};

let root: HTMLElement;
let panel: GapPanel;
const send = vi.fn<(message: StylesWebviewMessage) => void>();
const selectStyle = vi.fn<(name: StyleName) => void>();
const nextGap = vi.fn<() => boolean>(() => false);
const applied = vi.fn<(style: StyleName, mark: VariantMark, withChanges: boolean) => void>();

const button = (text: string): HTMLButtonElement => {
  const found = [...root.querySelectorAll('button')].find((b) => b.textContent === text);
  if (found === undefined) throw new Error(`No button ${text}.`);
  return found;
};
const choose = (text: string): void => {
  const label = [...root.querySelectorAll('label')].find((l) => l.textContent.includes(text));
  const input = label?.querySelector('input');
  if (input === null || input === undefined) throw new Error(`No choice ${text}.`);
  input.checked = true;
  input.dispatchEvent(new Event('change'));
};

beforeEach(() => {
  root = document.createElement('div');
  document.body.append(root);
  for (const fn of [send, selectStyle, nextGap, applied]) fn.mockClear();
  panel = createGapPanel({ root, send, selectStyle, nextGap, applied });
});
afterEach(() => {
  document.body.replaceChildren();
});

describe('the inspector of a gap (ADR 0107)', () => {
  it('is shown only for a gap', () => {
    expect(panel.show(cellOf('note', 'strong'), rows, stylesheet)).toBe(false);
    expect(root.hidden).toBe(true);
    expect(panel.show(cellOf('heading-1', 'strong'), rows, stylesheet)).toBe(false);
    expect(panel.show(cellOf('note', 'code'), rows, stylesheet)).toBe(true);
    expect(root.hidden).toBe(false);
  });

  it('has the breadcrumb of the family, the style and the mark', () => {
    panel.show(cellOf('note', 'code'), rows, stylesheet);
    expect(root.querySelector('.breadcrumb')?.textContent).toBe('Paragraph styles › Note › Code');
    button('Note').click();
    expect(selectStyle).toHaveBeenCalledWith('note');
  });

  it('declares the mark with its usual look in this style by default', () => {
    panel.show(cellOf('note', 'link'), rows, stylesheet);
    button('Apply').click();
    expect(send).toHaveBeenCalledWith({
      type: 'set',
      path: ['paragraph-styles', 'note', 'variants', 'link'],
      value: DEFAULT_VARIANTS.link,
    });
    expect(applied).toHaveBeenCalledWith('note', 'link', false);
  });

  it('leaves the mark off on purpose with false', () => {
    panel.show(cellOf('note', 'emphasis'), rows, stylesheet);
    choose('Leave it off');
    expect(root.querySelector('.gap-preview .stanza-m-emphasis')?.getAttribute('style')).toBeNull();
    button('Apply').click();
    expect(send).toHaveBeenCalledWith({
      type: 'set',
      path: ['paragraph-styles', 'note', 'variants', 'emphasis'],
      value: false,
    });
  });

  it('declares it with changes, to open its properties', () => {
    panel.show(cellOf('note', 'emphasis'), rows, stylesheet);
    choose('Declare it with changes');
    expect(
      (root.querySelector('.gap-preview .stanza-m-emphasis') as HTMLElement).style.fontStyle,
    ).toBe('italic');
    button('Apply').click();
    expect(applied).toHaveBeenCalledWith('note', 'emphasis', true);
  });

  it('writes it where the gap starts when asked, naming the styles it reaches', () => {
    panel.show(cellOf('warning', 'code'), rows, stylesheet);
    const where = root.querySelector('.gap-where')?.textContent ?? '';
    expect(where).toContain('In warning only');
    // body starts the chain; note, warning and the built-in styles based on body have the gap too.
    const sharing = rows.filter(
      (row) =>
        row.name !== 'body' &&
        row.cells.some(
          (each) =>
            each.mark === 'code' &&
            each.state.state === 'undeclared' &&
            each.state.start === 'body',
        ),
    ).length;
    expect(sharing).toBeGreaterThanOrEqual(2);
    expect(where).toContain(
      `In body, and the ${String(sharing)} styles based on it that say nothing about code`,
    );
    choose('In body');
    button('Apply').click();
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ path: ['paragraph-styles', 'body', 'variants', 'code'] }),
    );
    expect(applied).toHaveBeenCalledWith('body', 'code', false);
  });

  it('asks nothing about where for a style that starts its own chain', () => {
    panel.show(cellOf('body', 'code'), rows, stylesheet);
    expect(root.querySelector('.gap-where')).toBeNull();
  });

  it('goes to the next gap, and says when there is none', () => {
    panel.show(cellOf('note', 'code'), rows, stylesheet);
    button('Next gap').click();
    expect(nextGap).toHaveBeenCalled();
    expect(root.querySelector('.gap-actions [role="status"]')?.textContent).toBe('No other gaps.');
  });
});

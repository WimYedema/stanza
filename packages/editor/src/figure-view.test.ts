// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FIGURE_STYLE, type Document } from '@stanza/core';
import { parseDocument, parseStylesheet, serializeDocument } from '@stanza/format';
import { paragraphClass } from '@stanza/css';
import { createStanzaEditor, type StanzaEditor } from './editor.js';
import { FIGURE_HALF_CLASS, FIGURE_IMAGE_CLASS, FIGURE_MISSING_CLASS } from './figure-view.js';
import { FIGURE_CLASS } from './schema.js';

const stylesheet = parseStylesheet(
  readFileSync(
    join(
      dirname(fileURLToPath(import.meta.url)),
      '../../../fixtures/example-project/styles/default.yaml',
    ),
    'utf8',
  ),
).stylesheet;

const SOURCE = [
  '---',
  'stanza-format: 2',
  '---',
  '',
  'Before.',
  '',
  '<!-- stanza: #k7m2q9x4zb size="half" -->',
  '![Three tanks](../assets/pump.png)',
  '',
  '<!-- stanza: #b2c3d4e5f6 decorative="true" -->',
  '![](../assets/rule.png)',
  '',
].join('\n');

const URL_OF_PUMP = 'data:image/png;base64,iVBORw0KGgo=';

function documentOf(source: string): Document {
  const parsed = parseDocument(source);
  expect(parsed.diagnostics).toEqual([]);
  return parsed.document;
}

let element: HTMLElement;
let editor: StanzaEditor | undefined;

beforeEach(() => {
  element = document.createElement('div');
  document.body.append(element);
});

afterEach(() => {
  editor?.destroy();
  editor = undefined;
  element.remove();
});

const open = (images?: ReadonlyMap<string, string>): StanzaEditor => {
  editor = createStanzaEditor({
    element,
    stylesheet,
    document: documentOf(SOURCE),
    ...(images !== undefined ? { figureImages: images } : {}),
  });
  return editor;
};

const figures = (): HTMLElement[] => [...element.querySelectorAll<HTMLElement>(`.${FIGURE_CLASS}`)];

describe('a figure in the editor (ADR 0102)', () => {
  it('keeps the figure as it is, through the editor and back', () => {
    const api = open();
    const { document: back, diagnostics } = api.getDocument();
    expect(diagnostics).toEqual([]);
    expect(serializeDocument(back ?? { meta: { fields: {} }, blocks: [] })).toBe(SOURCE);
  });

  it('draws the image the host gave, at its size, with the class of the figure style', () => {
    open(new Map([['../assets/pump.png', URL_OF_PUMP]]));
    const [half, decorative] = figures();
    const image = half?.querySelector<HTMLImageElement>(`.${FIGURE_IMAGE_CLASS}`);
    expect(image?.getAttribute('src')).toBe(URL_OF_PUMP);
    expect(image?.alt).toBe('Three tanks');
    expect(half?.classList.contains(FIGURE_HALF_CLASS)).toBe(true);
    expect(half?.classList.contains(paragraphClass(FIGURE_STYLE))).toBe(true);
    expect(decorative?.classList.contains(FIGURE_HALF_CLASS)).toBe(false);
  });

  it('shows the path and the alt text when there is no image, and the image once it comes', () => {
    const api = open();
    const [first] = figures();
    expect(first?.querySelector(`.${FIGURE_MISSING_CLASS}`)?.textContent).toBe(
      'Image "../assets/pump.png" not shown: Three tanks',
    );
    api.setFigureImages(new Map([['../assets/pump.png', URL_OF_PUMP]]));
    expect(figures()[0]?.querySelector(`.${FIGURE_IMAGE_CLASS}`)?.getAttribute('src')).toBe(
      URL_OF_PUMP,
    );
  });

  it('writes the CSS of the built-in figure style when the stylesheet has none', () => {
    open();
    const css = element.querySelector('style')?.textContent ?? '';
    expect(css).toContain(`.${paragraphClass(FIGURE_STYLE)}`);
    expect(css).toContain('text-align: center');
  });
});

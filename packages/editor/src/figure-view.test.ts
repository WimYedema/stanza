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
  'keimeno-format: 2',
  '---',
  '',
  'Before.',
  '',
  '<!-- keimeno: #k7m2q9x4zb size="half" -->',
  '![Three tanks](../assets/pump.png)',
  '',
  '<!-- keimeno: #b2c3d4e5f6 decorative="true" -->',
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

describe('the panel under a diagram (item 268)', () => {
  const DIAGRAM = [
    '---',
    'keimeno-format: 2',
    '---',
    '',
    '<!-- keimeno: #p4c8w2m7ra alt="From A to B" -->',
    '```mermaid',
    'flowchart LR',
    '  A --> B',
    '```',
    '',
  ].join('\n');
  const URL_OF_DRAWING = 'data:image/svg+xml;base64,PHN2Zy8+';

  it('is shown under the drawing, stays there as the drawing changes, and goes', () => {
    editor = createStanzaEditor({ element, stylesheet, document: documentOf(DIAGRAM) });
    const panel = document.createElement('div');
    const input = document.createElement('textarea');
    panel.append(input);
    editor.setDiagramPanel({ id: 'p4c8w2m7ra', element: panel });
    const [diagram] = figures();
    expect(diagram?.firstElementChild?.classList.contains(FIGURE_MISSING_CLASS)).toBe(true);
    expect(diagram?.lastElementChild).toBe(panel);
    input.focus();
    editor.setFigureImages(new Map([['mermaid:p4c8w2m7ra', URL_OF_DRAWING]]));
    expect(diagram?.firstElementChild?.getAttribute('src')).toBe(URL_OF_DRAWING);
    expect(diagram?.lastElementChild).toBe(panel);
    // The panel was never taken out, so it keeps the focus.
    expect(document.activeElement).toBe(input);
    editor.setDiagramPanel(undefined);
    expect(diagram?.children).toHaveLength(1);
    expect(panel.isConnected).toBe(false);
  });
});

describe('the position of a block by its ID', () => {
  it('is where the block starts, and undefined for an ID no block has', () => {
    const api = open();
    const pos = api.positionOf('b2c3d4e5f6');
    expect(pos).toBeDefined();
    api.selectAt(pos ?? 0);
    expect(api.getContext().figure?.id).toBe('b2c3d4e5f6');
    expect(api.positionOf('zzzzzzzzzz')).toBeUndefined();
  });
});

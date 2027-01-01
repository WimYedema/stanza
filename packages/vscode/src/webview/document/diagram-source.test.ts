// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStanzaEditor, type StanzaEditor } from '@stanza/editor';
import { parseDocument, parseStylesheet } from '@stanza/format';
import type { DiagramError, DrawnDiagram } from './diagram-drawer.js';
import { createDiagramSource, describeError, type DiagramSource } from './diagram-source.js';

const stylesheet = parseStylesheet(
  readFileSync(
    join(
      dirname(fileURLToPath(import.meta.url)),
      '../../../../../fixtures/example-project/styles/default.yaml',
    ),
    'utf8',
  ).replaceAll('\r\n', '\n'),
).stylesheet;

const SOURCE = 'flowchart LR\n  A --> B';
const TEXT = `---
keimeno-format: 2
---

Before.

<!-- keimeno: #p4c8w2m7ra alt="From A to B" -->
\`\`\`mermaid
${SOURCE}
\`\`\`
`;

const DRAWN: DrawnDiagram = { svg: '<svg viewBox="0 0 10 10"></svg>', widthPx: 10, heightPx: 10 };

let editor: StanzaEditor;
let source: DiagramSource;
let answer: DrawnDiagram | DiagramError = DRAWN;
const draw = vi.fn<(id: string, text: string) => Promise<DrawnDiagram | DiagramError>>(() =>
  Promise.resolve(answer),
);
const preview = vi.fn<(id: string, drawn: DrawnDiagram | undefined) => void>();
const store = vi.fn<(id: string, text: string) => void>();
const answered = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  const element = document.createElement('div');
  document.body.append(element);
  editor = createStanzaEditor({ element, stylesheet, document: parseDocument(TEXT).document });
  answer = DRAWN;
  for (const fn of [draw, preview, store, answered]) fn.mockClear();
  source = createDiagramSource({ editor: () => editor, draw, preview, store, answered });
});
afterEach(() => {
  vi.useRealTimers();
  editor.destroy();
  document.body.replaceChildren();
});

const panel = (): HTMLElement | null => document.querySelector('.stanza-figure .diagram-source');
const field = (): HTMLTextAreaElement => panel()?.querySelector('textarea') as HTMLTextAreaElement;
const type = async (text: string): Promise<void> => {
  field().value = text;
  field().dispatchEvent(new Event('input'));
  await vi.runAllTimersAsync();
};
const button = (text: string): HTMLButtonElement =>
  [...(panel()?.querySelectorAll('button') ?? [])].find(
    (b) => b.textContent === text,
  ) as HTMLButtonElement;

describe('the source of a diagram under its drawing (item 268)', () => {
  it('opens under the drawing with the source, and draws it', async () => {
    source.open('p4c8w2m7ra', SOURCE);
    await vi.runAllTimersAsync();
    expect(field().value).toBe(SOURCE);
    expect(document.activeElement).toBe(field());
    expect(source.editing()).toBe('p4c8w2m7ra');
    expect(preview).toHaveBeenLastCalledWith('p4c8w2m7ra', DRAWN);
  });

  it('draws again after a pause in the typing, and keeps the last good drawing on an error', async () => {
    source.open('p4c8w2m7ra', SOURCE);
    await vi.runAllTimersAsync();
    preview.mockClear();
    answer = { error: 'Parse error on line 2:\n...A -->\n----^\nExpecting NODE', line: 2 };
    await type('flowchart LR\n  A -->');
    expect(draw).toHaveBeenLastCalledWith('p4c8w2m7ra', 'flowchart LR\n  A -->');
    expect(panel()?.querySelector('.diagram-problem')?.textContent).toBe('Line 2: Expecting NODE');
    expect(preview).not.toHaveBeenCalled();
    answer = DRAWN;
    await type('flowchart LR\n  A --> C');
    expect(preview).toHaveBeenLastCalledWith('p4c8w2m7ra', DRAWN);
    expect(panel()?.querySelector('.diagram-problem')?.textContent).toBe('');
  });

  it('says what the document check will say of a source that Mermaid draws', async () => {
    source.open('p4c8w2m7ra', SOURCE);
    await type(`%%{init: {}}%%\n${SOURCE}`);
    expect(panel()?.querySelector('.diagram-problem')?.textContent).toContain(
      'Line 1: A diagram may not set its own configuration',
    );
  });

  it('says nothing of colours that the diagram sets itself (ADR 0122)', async () => {
    source.open('p4c8w2m7ra', SOURCE);
    await type(`${SOURCE}\n  style A fill:#f00`);
    expect(panel()?.querySelector('.diagram-problem')?.textContent).toBe('');
  });

  it('puts the source in the document on Done, and has the pictures stored', async () => {
    source.open('p4c8w2m7ra', SOURCE);
    await type('flowchart TD\n  A --> C\n\n');
    button('Done').click();
    expect(panel()).toBeNull();
    expect(source.editing()).toBeUndefined();
    expect(editor.getContext().figure?.mermaid).toBe('flowchart TD\n  A --> C');
    expect(store).toHaveBeenCalledWith('p4c8w2m7ra', 'flowchart TD\n  A --> C');
  });

  it('leaves the diagram as it was on Escape, and shows its stored picture again', async () => {
    source.open('p4c8w2m7ra', SOURCE);
    await type('flowchart TD');
    field().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(panel()).toBeNull();
    expect(editor.getContext().figure?.mermaid).toBe(SOURCE);
    expect(store).not.toHaveBeenCalled();
    expect(preview).toHaveBeenLastCalledWith('p4c8w2m7ra', undefined);
  });

  it('closes on Ctrl+Enter as on Done', async () => {
    source.open('p4c8w2m7ra', SOURCE);
    await type('flowchart TD');
    field().dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true }),
    );
    expect(editor.getContext().figure?.mermaid).toBe('flowchart TD');
  });
});

describe('the message of an error of Mermaid', () => {
  it('is what a parse error expected, after the line of the source', () => {
    expect(
      describeError({
        error: "Parse error on line 2:\n...LR  A -->\n----------^\nExpecting 'AMP', got 'EOF'",
        line: 2,
      }),
    ).toBe("Line 2: Expecting 'AMP', got 'EOF'");
  });

  it('is the first line of another error', () => {
    expect(describeError({ error: 'No diagram type detected.\nmore' })).toBe(
      'No diagram type detected.',
    );
  });
});

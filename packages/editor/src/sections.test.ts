// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseDocument, parseStylesheet, serializeDocument } from '@stanza/format';
import { BREAK_CLASS } from '@stanza/css';
import { EDITOR_CHROME_CSS, createStanzaEditor, type StanzaEditor } from './editor.js';
import {
  COLLAPSED_CLASS,
  NOT_SEARCHED,
  SECTION_CONTROL_CLASS,
  SECTION_COUNT_CLASS,
} from './sections.js';

const stylesheet = parseStylesheet(
  readFileSync(
    join(
      dirname(fileURLToPath(import.meta.url)),
      '../../../fixtures/example-project/styles/default.yaml',
    ),
    'utf8',
  ),
).stylesheet;

const TEXT = `---
keimeno-format: 1
title: "T"
---

<!-- keimeno: #aaaaaaaaaa -->
# Intro

Before.

<!-- keimeno: #bbbbbbbbbb -->
# Design

First.

<!-- keimeno: #cccccccccc -->
## Storage

Kept.

<!-- keimeno: #dddddddddd -->
# End

Last.
`;

let element: HTMLElement;
let editor: StanzaEditor;
const changed = vi.fn<(ids: readonly string[]) => void>();

beforeEach(() => {
  element = document.createElement('div');
  document.body.append(element);
  changed.mockClear();
  editor = createStanzaEditor({
    element,
    stylesheet,
    document: parseDocument(TEXT).document,
    onCollapsedSections: changed,
  });
});
afterEach(() => {
  editor.destroy();
  document.body.replaceChildren();
});

const hiddenTexts = (): string[] =>
  [...element.querySelectorAll(`.${COLLAPSED_CLASS}`)].map((node) => node.textContent);

describe('collapsed sections (ADR 0125, item 328)', () => {
  it('hides a section under its heading, up to the next heading of its level, and counts it', () => {
    // Blocks: 0 Intro, 1 Before., 2 Design, 3 First., 4 Storage, 5 Kept., 6 End, 7 Last.
    editor.setPosition({ block: 5, offset: 0 });
    editor.sections('collapse');
    expect(editor.getCollapsedSections()).toEqual(['cccccccccc']);
    expect(hiddenTexts()).toEqual(['Kept.']);
    editor.setPosition({ block: 3, offset: 0 });
    editor.sections('collapse');
    expect(editor.getCollapsedSections()).toEqual(['bbbbbbbbbb', 'cccccccccc']);
    // The hidden heading keeps its number, which the editor draws.
    expect(hiddenTexts()).toEqual(['First.', '2.1Storage', 'Kept.']);
    expect(element.querySelector(`.${SECTION_COUNT_CLASS}`)?.textContent).toBe('· 3 blocks');
    expect(changed).toHaveBeenLastCalledWith(['bbbbbbbbbb', 'cccccccccc']);
  });

  it('hides a break in a collapsed section, over the display its style gives it (B-386)', () => {
    editor.setDocument(
      parseDocument(TEXT.replace('First.\n', 'First.\n\n***\n\nSecond.\n')).document,
    );
    editor.setPosition({ block: 2, offset: 0 });
    editor.sections('collapse');
    const drawn = element.querySelector(`.${BREAK_CLASS}`);
    expect(drawn?.classList.contains(COLLAPSED_CLASS)).toBe(true);
    // The style of a break sets display with the same weight, so the hidden rule must win.
    expect(EDITOR_CHROME_CSS).toMatch(
      new RegExp(`\\.${COLLAPSED_CLASS} \\{\\s*display: none !important;`),
    );
  });

  it('moves a cursor that would be hidden to the heading', () => {
    editor.setPosition({ block: 5, offset: 0 });
    editor.sections('collapse');
    expect(editor.getPosition().block).toBe(4);
  });

  it('opens a section when the cursor goes into it', () => {
    editor.sections('collapse-all');
    expect(editor.getCollapsedSections()).toEqual([
      'aaaaaaaaaa',
      'bbbbbbbbbb',
      'cccccccccc',
      'dddddddddd',
    ]);
    // Into the heading Storage: Design opens, and Storage stays collapsed.
    editor.setPosition({ block: 4, offset: 0 });
    expect(editor.getCollapsedSections()).toEqual(['aaaaaaaaaa', 'cccccccccc', 'dddddddddd']);
  });

  it('says on its control that find does not search collapsed text (ADR 0125)', () => {
    editor.setCollapsedSections(['dddddddddd']);
    const closed = element.querySelector<HTMLElement>(`.${SECTION_CONTROL_CLASS}.closed`);
    expect(closed?.title).toContain(NOT_SEARCHED);
  });

  it('expands with the control, and all at once', () => {
    editor.setCollapsedSections(['aaaaaaaaaa', 'dddddddddd']);
    const closed = element.querySelector(`.${SECTION_CONTROL_CLASS}.closed`);
    closed?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    expect(editor.getCollapsedSections()).toEqual(['dddddddddd']);
    editor.sections('expand-all');
    expect(editor.getCollapsedSections()).toEqual([]);
    expect(hiddenTexts()).toEqual([]);
  });

  it('writes nothing into the document', () => {
    const before = serializeDocument(editor.getDocument().document ?? parseDocument(TEXT).document);
    editor.sections('collapse-all');
    expect(serializeDocument(editor.getDocument().document ?? parseDocument(TEXT).document)).toBe(
      before,
    );
  });

  it('keeps a section collapsed while the text around it changes', () => {
    editor.setCollapsedSections(['cccccccccc']);
    editor.setPosition({ block: 1, offset: 0 });
    expect(editor.run({ type: 'set-heading', level: 2 })).toEqual({ ok: true });
    expect(editor.getCollapsedSections()).toEqual(['cccccccccc']);
    expect(hiddenTexts()).toEqual(['Kept.']);
  });
});

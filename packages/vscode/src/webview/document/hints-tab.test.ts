// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStanzaEditor, type EditorHint, type StanzaEditor } from '@stanza/editor';
import { parseDocument, parseStylesheet } from '@stanza/format';
import { createHintsTab, type HintsTab } from './hints-tab.js';

/** The Hints tab (ADR 0152). */

const stylesheet = parseStylesheet(
  readFileSync(
    join(
      dirname(fileURLToPath(import.meta.url)),
      '../../../../../fixtures/example-project/styles/default.yaml',
    ),
    'utf8',
  ),
).stylesheet;

const TEXT = `---
keimeno-format: 1
---

<!-- keimeno: #k7m2q9x4zb -->
# Findings

**Water damage**

Text.

**Fire risk**
`;

let root: HTMLElement;
let element: HTMLElement;
let editor: StanzaEditor;
let tab: HintsTab;
let dismissed: string[];
const flush = vi.fn();
const count = vi.fn();
const hidden = vi.fn();
const marked = vi.fn();
const seen = vi.fn();
let visible = true;

beforeEach(() => {
  root = document.createElement('div');
  element = document.createElement('div');
  document.body.append(root, element);
  dismissed = [];
  flush.mockClear();
  count.mockClear();
  hidden.mockClear();
  marked.mockClear();
  seen.mockClear();
  visible = true;
  editor = createStanzaEditor({ element, stylesheet, document: parseDocument(TEXT).document });
  editor.setEditable(true);
  tab = createHintsTab(root, {
    editor: () => editor,
    use: (hint: EditorHint) => {
      editor.useHint(hint);
    },
    dismiss: (hint: EditorHint) => {
      editor.dismissHint(hint);
      dismissed.push(hint.key);
    },
    restore: (key: string) => {
      dismissed = dismissed.filter((each) => each !== key);
      editor.setDismissedHints(dismissed);
    },
    flush,
    say: () => undefined,
    count,
    hidden,
    visible: () => visible,
    marked,
    seen,
  });
  tab.refresh();
});
afterEach(() => {
  editor.destroy();
  document.body.replaceChildren();
});

const texts = (selector: string): string[] =>
  [...root.querySelectorAll(selector)].map((node) => node.textContent);
const click = (text: string): void => {
  const found = [...root.querySelectorAll('button')].find((button) => button.textContent === text);
  if (found === undefined) throw new Error(`No button ${text}.`);
  found.click();
};
const headings = (): number =>
  (editor.getDocument().document?.blocks ?? []).filter((block) => block.type === 'heading').length;

describe('the Hints tab (ADR 0152)', () => {
  it('lists every hint of the document by kind, with a count, though nothing was touched', () => {
    expect(texts('h2')).toEqual(['Headings (2)']);
    expect(texts('.hint-place')).toEqual(['Water damage', 'Fire risk']);
    expect(count).toHaveBeenLastCalledWith(2);
    expect(hidden).toHaveBeenLastCalledWith(false);
  });

  it('applies a kind all at once, as one change, and hides when none are left', () => {
    click('Apply all');
    expect(headings()).toBe(3);
    // One change for the host, so that one Undo takes it back.
    expect(flush).toHaveBeenCalledTimes(2);
    expect(count).toHaveBeenLastCalledWith(0);
    expect(hidden).toHaveBeenLastCalledWith(true);
  });

  it('dismisses one, lists it under Show dismissed, and restores it', () => {
    const [first] = [...root.querySelectorAll('.hint-entry')];
    [...(first?.querySelectorAll('button') ?? [])]
      .find((b) => b.textContent === 'Dismiss')
      ?.click();
    expect(texts('.hint-place')).toEqual(['Fire risk']);
    expect(count).toHaveBeenLastCalledWith(1);
    click('Show dismissed (1)');
    expect(texts('.dismissed .hint-place')).toEqual(['Water damage']);
    click('Restore');
    expect(texts('.hint-place')).toEqual(['Water damage', 'Fire risk']);
  });

  it('dismisses a kind all at once', () => {
    click('Dismiss all');
    expect(dismissed).toHaveLength(2);
    expect(count).toHaveBeenLastCalledWith(0);
    expect(texts('.hint-place')).toEqual([]);
  });
});

describe('what is new since the last version (ADR 0152)', () => {
  it('marks the tab, says it once when it is shown, and tells the host', () => {
    visible = false;
    tab.news('0.7.0', ['bold-line-heading']);
    expect(marked).toHaveBeenLastCalledWith(true);
    expect(seen).not.toHaveBeenCalled();
    visible = true;
    tab.refresh();
    expect(root.querySelector('.hint-news')?.textContent).toBe(
      'New in 0.7.0: Headings (2). These hints are for what was written before they came.',
    );
    expect(marked).toHaveBeenLastCalledWith(false);
    expect(seen).toHaveBeenCalledTimes(1);
    tab.refresh();
    expect(seen).toHaveBeenCalledTimes(1);
  });

  it('says nothing, and is done at once, when no hint of the new kinds is in the document', () => {
    tab.news('0.7.0', ['table-data']);
    expect(root.querySelector('.hint-news')).toBeNull();
    expect(seen).toHaveBeenCalledTimes(1);
    expect(marked).toHaveBeenLastCalledWith(false);
  });
});

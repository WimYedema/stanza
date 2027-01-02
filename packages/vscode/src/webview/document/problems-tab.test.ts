// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Diagnostic } from '@stanza/core';
import { createStanzaEditor, type StanzaEditor } from '@stanza/editor';
import { parseDocument, parseStylesheet } from '@stanza/format';
import type { InlineFix } from '../../shared/protocol.js';
import { createProblemsTab, fixTitle, type ProblemsTab } from './problems-tab.js';

const stylesheet = parseStylesheet(
  readFileSync(
    join(
      dirname(fileURLToPath(import.meta.url)),
      '../../../../../fixtures/example-project/styles/default.yaml',
    ),
    'utf8',
  ).replaceAll('\r\n', '\n'),
).stylesheet;

const TEXT = `---
keimeno-format: 2
title: "Harbour"
---

<!-- keimeno: #k7m2q9x4zb -->
# Design

First paragraph.

Second paragraph.
`;

const atHeading: Diagnostic = {
  severity: 'warning',
  code: 'heading-text',
  message: 'The heading says little.',
  nodeId: 'k7m2q9x4zb' as never,
};
const atSecond: Diagnostic = {
  severity: 'error',
  code: 'mark-not-allowed',
  message: 'The style "body" does not allow strong.',
  path: 'blocks[2]',
};
const atMeta: Diagnostic = { severity: 'warning', code: 'meta', message: 'No authors.' };

let root: HTMLElement;
let editor: StanzaEditor;
let tab: ProblemsTab;
let fixes: Map<Diagnostic, InlineFix>;
const host = {
  declareVariant: vi.fn(),
  fixReferencePath: vi.fn(),
  count: vi.fn(),
};

beforeEach(() => {
  root = document.createElement('div');
  const element = document.createElement('div');
  document.body.append(root, element);
  editor = createStanzaEditor({ element, stylesheet, document: parseDocument(TEXT).document });
  fixes = new Map([[atSecond, { kind: 'declare-variant', style: 'body', mark: 'strong' }]]);
  for (const fn of Object.values(host)) fn.mockClear();
  tab = createProblemsTab(root, {
    ...host,
    editor: () => editor,
    fixOf: (diagnostic) => fixes.get(diagnostic),
    visible: () => true,
  });
});
afterEach(() => {
  editor.destroy();
  document.body.replaceChildren();
});

const headings = (): string[] => [...root.querySelectorAll('h2')].map((h) => h.textContent);
const texts = (): string[] =>
  [...root.querySelectorAll('.problem-link, .problem-text')].map((b) => b.textContent);

describe('the Problems tab (ADR 0105, item 255)', () => {
  it('lists the problems in the order of the document, those without a block last, with the count', () => {
    editor.setDiagnostics([atMeta, atSecond, atHeading]);
    editor.setPosition({ block: 1, offset: 0 });
    tab.refresh();
    expect(host.count).toHaveBeenLastCalledWith(3);
    expect(headings()).toEqual(['In the document (3)']);
    expect(texts()).toEqual([
      'Warning: The heading says little.',
      'Error: The style "body" does not allow strong.',
      'Warning: No authors.',
    ]);
  });

  it('shows each level with its own icon and word (ADR 0110)', () => {
    const info: Diagnostic = { severity: 'info', code: 'stale-baseline', message: 'Stale.' };
    editor.setDiagnostics([atSecond, atMeta, info]);
    tab.refresh();
    expect(texts()).toEqual([
      'Error: The style "body" does not allow strong.',
      'Warning: No authors.',
      'Information: Stale.',
    ]);
    const icons = [...root.querySelectorAll('.problem-icon')];
    expect(new Set(icons.map((icon) => icon.textContent)).size).toBe(3);
    expect(icons.every((icon) => icon.getAttribute('aria-hidden') === 'true')).toBe(true);
    expect([...root.querySelectorAll('li')].map((li) => li.className)).toEqual([
      'error',
      'warning',
      'info',
    ]);
  });

  it('puts the problems at the selection first', () => {
    editor.setDiagnostics([atHeading, atSecond]);
    editor.setPosition({ block: 2, offset: 1 });
    tab.refresh();
    expect(headings()).toEqual(['At the selection (1)', 'Elsewhere (1)']);
    expect(texts()[0]).toBe('Error: The style "body" does not allow strong.');
  });

  it('goes to the block of a problem', () => {
    editor.setDiagnostics([atSecond]);
    editor.setPosition({ block: 0, offset: 0 });
    tab.refresh();
    (root.querySelector('.problem-link') as HTMLButtonElement).click();
    expect(editor.getPosition().block).toBe(2);
  });

  it('offers the quick fixes of the Problems panel', () => {
    fixes.set(atHeading, { kind: 'reference-path', href: 'old.md', replacement: 'new.md' });
    editor.setDiagnostics([atHeading, atSecond]);
    tab.refresh();
    const fixButtons = [...root.querySelectorAll<HTMLButtonElement>('.problem-fix')];
    expect(fixButtons.map((b) => b.textContent)).toEqual([
      'Update reference path to "new.md"',
      'Allow strong in the style "body"',
    ]);
    fixButtons[0]?.click();
    expect(host.fixReferencePath).toHaveBeenCalledWith('old.md');
    fixButtons[1]?.click();
    expect(host.declareVariant).toHaveBeenCalledWith('body', 'strong');
  });

  it('says when there is nothing to report, and counts nothing', () => {
    tab.refresh();
    expect(root.textContent).toBe('No problems in this document.');
    expect(host.count).toHaveBeenLastCalledWith(0);
  });

  it('names its fixes as the Problems panel does', () => {
    expect(fixTitle({ kind: 'declare-variant', style: 'note', mark: 'code' })).toBe(
      'Allow code in the style "note"',
    );
  });
});

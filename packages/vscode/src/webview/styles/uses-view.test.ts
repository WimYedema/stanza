// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StyleKind, UseView } from '../../shared/styles-protocol.js';
import { createUsesView, useKindText, type UsesView } from './uses-view.js';

let root: HTMLElement;
let view: UsesView;
const request = vi.fn<(kind: StyleKind, name: string) => void>();
const open = vi.fn<(file: string, block: number) => void>();

const USES: UseView[] = [
  { file: 'documents/a.stanza.md', block: 2, kind: 'direct', text: 'Note: the pump is tested.' },
  { file: 'documents/a.stanza.md', block: 5, kind: 'inherited', via: 'warning', text: 'Stop' },
  { file: 'documents/b.stanza.md', block: 0, kind: 'default', text: '' },
];

beforeEach(() => {
  root = document.createElement('div');
  document.body.append(root);
  request.mockClear();
  open.mockClear();
  view = createUsesView({ root, request, open });
});
afterEach(() => {
  document.body.replaceChildren();
});

describe('the Uses in project view (ADR 0107)', () => {
  it('asks for a style when none is selected', () => {
    expect(root.textContent).toBe(
      'Select a style in the Styles view to see where the project uses it.',
    );
  });

  it('asks the host for the uses of a style once, and shows them by document', () => {
    view.setStyle({ kind: 'paragraph-style', name: 'note', title: 'Note' });
    view.setStyle({ kind: 'paragraph-style', name: 'note', title: 'Note' });
    expect(request).toHaveBeenCalledOnce();
    expect(request).toHaveBeenLastCalledWith('paragraph-style', 'note');
    expect(root.textContent).toContain('Looking through the documents');
    view.setUses('paragraph-style', 'note', USES);
    expect(root.querySelector('h2')?.textContent).toBe('Uses of Note');
    expect(root.querySelector('.uses-summary')?.textContent).toBe('3 uses in 2 documents.');
    expect([...root.querySelectorAll('h3')].map((h) => h.textContent)).toEqual([
      'documents/a.stanza.md',
      'documents/b.stanza.md',
    ]);
    expect([...root.querySelectorAll('.use-link')].map((link) => link.textContent)).toEqual([
      'Note: the pump is tested.named',
      'Stopthrough warning',
      '(no text)by default',
    ]);
  });

  it('opens the document at the block of a use', () => {
    view.setStyle({ kind: 'paragraph-style', name: 'note', title: 'Note' });
    view.setUses('paragraph-style', 'note', USES);
    root.querySelectorAll<HTMLButtonElement>('.use-link')[1]?.click();
    expect(open).toHaveBeenLastCalledWith('documents/a.stanza.md', 5);
  });

  it('leaves the uses of another style, and says when nothing uses one', () => {
    view.setStyle({ kind: 'table-style', name: 'table-grid', title: 'table-grid' });
    view.setUses('paragraph-style', 'note', USES);
    expect(root.querySelectorAll('.use-link')).toHaveLength(0);
    view.setUses('table-style', 'table-grid', []);
    expect(root.textContent).toContain('No document uses the table style table-grid.');
  });

  it('names each kind of use', () => {
    const use: UseView = { file: 'a.stanza.md', block: 0, kind: 'default', text: '' };
    expect(useKindText(use)).toBe('by default');
    expect(useKindText({ ...use, kind: 'inherited' })).toBe('through a style based on it');
  });
});

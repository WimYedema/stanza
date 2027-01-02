// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import type { InReviewView, WebviewMessage } from '../../shared/protocol.js';
import { createReviewDocuments } from './review-documents.js';

const LIST: readonly InReviewView[] = [
  {
    path: 'documents/one.k.md',
    title: 'One',
    state: { kind: 'unpulled', comments: 2, savedAt: '2026-11-24 17:37' },
  },
  { path: 'documents/two.k.md', title: 'Two', state: { kind: 'gone' } },
  { title: 'broken.docx', state: { kind: 'unreadable', message: 'Not a Word file.' } },
];

function part() {
  const sent: WebviewMessage[] = [];
  const made = createReviewDocuments((message) => sent.push(message));
  document.body.replaceChildren(made.element);
  const element = made.element as HTMLDetailsElement;
  const open = (): void => {
    element.open = true;
    element.dispatchEvent(new Event('toggle'));
  };
  const named = (text: string): HTMLButtonElement => {
    const found = [...element.querySelectorAll('button')].find((b) => b.textContent === text);
    if (found === undefined) throw new Error(`No button ${text}.`);
    return found;
  };
  const rows = (): (string | null)[] =>
    [...element.querySelectorAll('li')].map((row) =>
      [...row.children].map((child) => child.textContent).join(' | '),
    );
  return { made, element, sent, open, named, rows };
}

describe('the documents in review (ADR 0211)', () => {
  it('are there once the project has a folder, and read when they are opened first', () => {
    const { made, element, sent, open } = part();
    expect(element.hidden).toBe(true);
    made.setAvailable(true);
    expect(element.hidden).toBe(false);
    expect(sent).toEqual([]);
    open();
    open();
    expect(sent).toEqual([{ type: 'review-action', action: 'list' }]);
  });

  it('show where each stands, open one, and take one that is gone off the list', () => {
    const { made, element, sent, named, rows } = part();
    made.show({ type: 'review-documents', documents: LIST, foreign: 1 });
    expect(rows()).toEqual([
      'One | ● 2 new comments',
      'Two | File is gone | Remove',
      'broken.docx | Could not be read',
    ]);
    expect(element.querySelector('summary')?.textContent).toBe('Documents in review 3');
    expect(element.textContent).toContain('also has 1 Word file that is not from this project.');
    named('One').click();
    named('Remove').click();
    expect(sent).toEqual([
      { type: 'review-document', path: 'documents/one.k.md', action: 'open' },
      { type: 'review-document', path: 'documents/two.k.md', action: 'forget' },
    ]);
  });

  it('get the comments of all, and say what was found', () => {
    const { made, element, sent, named, rows } = part();
    made.show({ type: 'review-documents', documents: LIST.slice(0, 1), foreign: 0 });
    named('Get comments of all documents').click();
    expect(sent).toEqual([{ type: 'review-action', action: 'get-all' }]);
    expect(named('Getting comments…').disabled).toBe(true);
    made.show({
      type: 'review-documents',
      documents: [
        {
          path: 'documents/one.k.md',
          title: 'One',
          state: { kind: 'got', comments: 2, changes: 1 },
        },
      ],
      foreign: 0,
      summary: '2 new comments in 1 document.',
    });
    made.done();
    expect(rows()).toEqual(['One | 2 comments added']);
    expect(element.querySelector('[role=status]')?.textContent).toBe(
      '2 new comments in 1 document.',
    );
    expect(named('Get comments of all documents').disabled).toBe(false);
  });
});

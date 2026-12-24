// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import type { RecordFormView } from '../../shared/protocol.js';
import { recordForm, recordFormSaid } from './record-form.js';

/** The form of Turn into sections… and Turn into a table… (ADR 0179). */

const PLAN: RecordFormView = {
  into: 'sections',
  id: 'tt00000001',
  titles: [
    { name: 'name', label: 'Name' },
    { name: 'measure', label: 'Measure' },
  ],
  bodies: [
    { name: 'name', label: 'Name' },
    { name: 'measure', label: 'Measure' },
  ],
  bodyOptional: true,
  title: 'name',
  body: 'measure',
  records: 5,
  references: 1,
  others: [
    { path: 'documents/a.stanza.md', count: 2 },
    { path: 'documents/b.stanza.md', count: 1 },
  ],
  label: 'Risk',
  set: 'risk-sections',
  leaves: 'risk',
  heading: 'Risks',
  added: true,
  moved: 2,
  richer: 'measure',
};

const drawn = (plan: RecordFormView | undefined) => {
  const host = { choose: vi.fn(), change: vi.fn(), cancel: vi.fn() };
  const root = document.createElement('div');
  root.append(...recordForm(plan?.into ?? 'sections', plan, host));
  const select = (label: string): HTMLSelectElement => {
    const found = root.querySelector<HTMLSelectElement>(`[aria-label="${label}"]`);
    if (found === null) throw new Error(`No ${label}.`);
    return found;
  };
  const choose = (label: string, value: string): void => {
    select(label).value = value;
    select(label).dispatchEvent(new Event('change'));
  };
  const go = root.querySelector('button');
  return { host, root, select, choose, go };
};

describe('the form', () => {
  it('says what changes, in which documents', () => {
    expect(recordFormSaid(PLAN)).toEqual([
      'The table becomes the heading "Risks" with a section for each of its 5 rows. What follows the table comes before that heading.',
      'Measure becomes "Text with paragraphs" in the type Risk, which is saved.',
      '1 reference here follows.',
      '3 references follow in documents/a.stanza.md and documents/b.stanza.md, which are saved.',
      'They become a set of their own, "risk sections": a view of "risk" does not show them any more.',
    ]);
    expect(
      recordFormSaid({ into: 'table', id: 'aa00000001', records: 1, references: 0, others: [] }),
    ).toEqual(['The section becomes one table here.']);
    expect(
      recordFormSaid({ into: 'sections', id: 'aa00000001', records: 3, heading: 'Risks' }),
    ).toEqual(['Each of the 3 rows becomes a section under "Risks".']);
  });

  it('asks for the columns again, one of them not both', () => {
    const { choose, host, select } = drawn(PLAN);
    expect([...select('Text under it').options].map((each) => each.text)).toEqual([
      'None',
      'Measure',
    ]);
    choose('Text under it', '');
    expect(host.choose).toHaveBeenLastCalledWith({ title: 'name' });
    choose('Heading', 'measure');
    expect(host.choose).toHaveBeenLastCalledWith({ title: 'measure' });
  });

  it('changes with the columns shown', () => {
    const { go, host } = drawn(PLAN);
    expect(go?.textContent).toBe('Turn into sections');
    go?.click();
    expect(host.change).toHaveBeenCalledWith({ title: 'name', body: 'measure' });
  });

  it('shows what is in the way, and stops there', () => {
    const { go, root } = drawn({
      into: 'table',
      id: 'aa00000001',
      refused: '"Late" has more text than one paragraph, which is too much for a cell.',
    });
    expect(root.querySelector('.error')?.textContent).toContain('"Late" has more text');
    expect(go?.textContent).toBe('Cancel');
  });

  it('waits for the host, and closes with Escape', () => {
    const { host, root } = drawn(undefined);
    expect(root.textContent).toContain('Reading the project…');
    root.firstElementChild?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(host.cancel).toHaveBeenCalled();
  });
});

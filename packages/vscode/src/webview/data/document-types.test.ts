// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DataModel, DocumentTypeView, SectionDraft } from '../../shared/data-protocol.js';
import {
  contentChoices,
  sameSectionDraft,
  sectionDraftOf,
  sectionInspector,
  type SectionActions,
} from './section-inspector.js';
import {
  contentText,
  documentTypesView,
  shownDocumentType,
  type TypesActions,
} from './types-view.js';

const NOTE: DocumentTypeView = {
  name: 'note',
  record: 'note',
  key: 'number',
  sequence: 'N-00',
  nextKey: 'N-03',
  fileName: '{number}-{title}',
  example: 'N-03-a-new-document.stanza.md',
  documents: 2,
  sections: [
    {
      heading: 'Context',
      level: 2,
      required: true,
      content: [{ kind: 'text' }],
      breaks: [
        {
          path: 'N-02.stanza.md',
          source: { path: 'N-02.stanza.md', nodeId: 'cd00000001' },
          problems: ['The section "Context" holds paragraphs and lists, not a code block.'],
          state: 'shown',
        },
      ],
    },
    {
      heading: 'Details',
      level: 3,
      required: false,
      content: [{ kind: 'typed-table', recordType: 'action' }],
      breaks: [],
    },
    {
      heading: 'Outcome',
      level: 2,
      required: true,
      breaks: [
        {
          path: 'N-02.stanza.md',
          source: { path: 'N-02.stanza.md' },
          problems: ['A document of the type note has the section "Outcome".'],
          state: 'accepted',
        },
      ],
    },
  ],
};

const MODEL: DataModel = {
  sets: [],
  recordTypes: [],
  documentTypes: [NOTE, { ...NOTE, name: 'memo', sections: [], documents: 0 }],
  documentTypeNames: ['note', 'memo'],
  problemCount: { shown: 0, accepted: 0 },
};

const spies = {
  selectRecordType: vi.fn(),
  selectDocumentType: vi.fn(),
  selectSection: vi.fn(),
  selectSet: vi.fn(),
  selectField: vi.fn(),
  moveField: vi.fn(),
  addField: vi.fn(),
  open: vi.fn(),
};
const act: TypesActions = spies;

const sectionSpies = { change: vi.fn(), keep: vi.fn(), cancel: vi.fn(), open: vi.fn() };
const sectionAct: SectionActions = sectionSpies;

let root: HTMLElement;
beforeEach(() => {
  root = document.createElement('div');
  document.body.append(root);
  for (const spy of [...Object.values(spies), ...Object.values(sectionSpies)]) spy.mockClear();
});
afterEach(() => {
  document.body.replaceChildren();
});

const byText = (text: string): HTMLButtonElement => {
  const found = [...root.querySelectorAll('button')].find((each) => each.textContent === text);
  if (found === undefined) throw new Error(`No button "${text}".`);
  return found;
};
const control = (name: string): HTMLInputElement => {
  const found = root.querySelector<HTMLInputElement>(`[data-control="${name}"]`);
  if (found === null) throw new Error(`No control "${name}".`);
  return found;
};
const section = (index: number) => {
  const found = NOTE.sections[index];
  if (found === undefined) throw new Error(`No section ${String(index)}.`);
  return found;
};
const lastDraft = (): SectionDraft | null =>
  sectionSpies.change.mock.lastCall?.[0] as SectionDraft | null;

describe('documentTypesView', () => {
  it('shows the record type, key with the next number, file name with an example', () => {
    root.append(documentTypesView(MODEL, '', 'note', undefined, act));
    const about = [...root.querySelectorAll('.about-type dd')].map((each) => each.textContent);
    expect(about).toEqual([
      'note',
      'number, sequence N-00, next N-03',
      '{number}-{title} e.g. N-03-a-new-document.stanza.md',
      '2 documents have the type',
    ]);
    byText('note').click();
    expect(spies.selectRecordType).toHaveBeenCalledWith('note');
  });

  it('shows the sections in order between dashed lines, with what breaks them', () => {
    root.append(documentTypesView(MODEL, '', 'note', 1, act));
    const list = root.querySelector('ol.sections');
    expect([...(list?.children ?? [])].map((each) => each.className || 'section')).toEqual([
      'other-sections',
      'section',
      'other-sections',
      'section',
      'other-sections',
      'section',
      'other-sections',
    ]);
    const items = [...root.querySelectorAll<HTMLButtonElement>('.section-item')];
    expect(items.map((item) => item.querySelector('.about')?.textContent)).toEqual([
      'level 2 · required · holds paragraphs and lists',
      'level 3 · optional · holds tables of action',
      'level 2 · required · holds anything',
    ]);
    // A problem the baseline accepts is not counted in the centre.
    expect(items.map((item) => item.querySelector('.badge')?.textContent ?? '')).toEqual([
      '1 document breaks it',
      '',
      '',
    ]);
    expect(items.map((item) => item.getAttribute('aria-selected'))).toEqual([
      'false',
      'true',
      'false',
    ]);
    items[2]?.click();
    expect(spies.selectSection).toHaveBeenCalledWith('note', 2);
  });

  it('says a type without sections allows any, and finds by section', () => {
    root.append(documentTypesView(MODEL, '', 'memo', undefined, act));
    expect(root.textContent).toContain('Any: the type names no sections.');
    expect(shownDocumentType(MODEL, 'outcome', undefined)?.name).toBe('note');
    expect(shownDocumentType(MODEL, '', 'nothing')?.name).toBe('note');
  });

  it('says what a section may hold', () => {
    expect(contentText(undefined)).toBe('anything');
    expect(
      contentText([{ kind: 'code' }, { kind: 'figure' }, { kind: 'form', recordType: 'note' }]),
    ).toBe('code blocks, figures, forms of note');
  });
});

describe('sectionInspector', () => {
  const draw = (
    index: number,
    draft?: SectionDraft | null,
    effect?: Parameters<typeof sectionInspector>[3],
  ): void => {
    root.replaceChildren(sectionInspector(NOTE, index, draft, effect, ['action'], sectionAct));
  };

  it('edits the heading, level and required as a draft of the rule', () => {
    draw(0);
    expect(root.querySelector('.breadcrumb')?.textContent).toBe('Document types › note › Context');
    const heading = control('Heading');
    heading.value = 'Background';
    heading.dispatchEvent(new Event('change'));
    expect(lastDraft()).toEqual({ ...sectionDraftOf(section(0)), heading: 'Background' });
    // An empty heading keeps the one it has.
    heading.value = ' ';
    heading.dispatchEvent(new Event('change'));
    expect(lastDraft()?.heading).toBe('Context');
    const level = control('Level');
    level.value = '3';
    level.dispatchEvent(new Event('change'));
    expect(lastDraft()?.level).toBe(3);
    control('Required').click();
    expect(lastDraft()?.required).toBe(false);
  });

  it('edits what the section may hold: anything, or the kinds checked', () => {
    draw(2);
    const anything = control('Anything');
    expect(anything.checked).toBe(true);
    expect(root.querySelector('.content-choices')).toBeNull();
    anything.click();
    expect(lastDraft()?.content).toEqual([{ kind: 'text' }]);

    draw(0);
    expect(control('Paragraphs and lists').checked).toBe(true);
    control('Forms of action').click();
    expect(lastDraft()?.content).toEqual([
      { kind: 'text' },
      { kind: 'form', recordType: 'action' },
    ]);
    // Unchecking the last kind leaves a section that holds anything.
    control('Paragraphs and lists').click();
    expect(lastDraft()).toEqual({ heading: 'Context', level: 2, required: true });
  });

  it('lists the documents that break the rule, with the accepted ones marked', () => {
    draw(0);
    root.querySelector<HTMLButtonElement>('.breaks .link')?.click();
    expect(sectionSpies.open).toHaveBeenCalledWith({
      path: 'N-02.stanza.md',
      nodeId: 'cd00000001',
    });
    draw(2);
    expect(root.querySelector('.breaks li')?.className).toBe('problem accepted');
    expect(root.textContent).toContain('Accepted by the baseline.');
    draw(1);
    expect(root.textContent).toContain('2 documents of the type fit it.');
  });

  it('shows what a change does before it is kept, and keeps or cancels it', () => {
    const draft = { ...sectionDraftOf(section(1)), required: true };
    draw(1, draft);
    expect(root.textContent).toContain('Working out what it does…');
    expect(byText('Keep the change').disabled).toBe(true);
    draw(1, draft, {
      breaks: [{ path: 'N-01.stanza.md', problems: ['It has no Details.'] }],
      fits: ['N-02.stanza.md'],
    });
    expect([...root.querySelectorAll('.effect > li')].map((each) => each.textContent)).toEqual([
      '1 document would no longer fitN-01.stanza.md: It has no Details.',
      '1 document would come to fitN-02.stanza.md',
    ]);
    byText('Keep the change').click();
    expect(sectionSpies.keep).toHaveBeenCalled();
    byText('Cancel').click();
    expect(sectionSpies.cancel).toHaveBeenCalled();
    draw(1, draft, { breaks: [], fits: [], refused: 'It would be invalid.' });
    expect(byText('Keep the change').disabled).toBe(true);
    expect(root.querySelector('.error')?.textContent).toBe('It would be invalid.');
  });

  it('removes a section after showing what it does', () => {
    draw(1);
    byText('Remove section').click();
    expect(lastDraft()).toBeNull();
    draw(1, null, { breaks: [], fits: [] });
    expect(root.textContent).toContain('The section "Details" is removed when the change is kept.');
    expect(root.textContent).toContain('No document changes.');
  });
});

describe('section drafts', () => {
  it('compares a draft with the rule', () => {
    const context = section(0);
    expect(sameSectionDraft(context, sectionDraftOf(context))).toBe(true);
    expect(sameSectionDraft(context, { ...sectionDraftOf(context), level: 3 })).toBe(false);
    expect(sameSectionDraft(context, null)).toBe(false);
  });

  it('offers the kinds of block, then a table and a form of each type, then others', () => {
    expect(
      contentChoices(['action'], [{ kind: 'typed-table', recordType: 'gone' }]).map(
        (each) => each.label,
      ),
    ).toEqual([
      'Paragraphs and lists',
      'Tables',
      'Code blocks',
      'Figures',
      'Tables of action',
      'Forms of action',
      'Tables of gone',
    ]);
  });
});

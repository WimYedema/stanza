import type {
  DocumentTypeView,
  SectionChange,
  SectionContentView,
  SectionDraft,
  SectionEffectView,
  SectionView,
  SourcePlace,
} from '../../shared/data-protocol.js';
import { el, option } from '../shared/dom.js';
import { button, link } from './sets-view.js';

/**
 * The inspector of a section of a document type (ADR 0114): its heading, level, whether it is
 * required and what it may hold; the documents of the type that break its rule; and, for a change
 * that is not kept yet, what it does to those documents, with Keep and Cancel. As with a field,
 * the change is a draft until it is kept.
 */

export interface SectionActions {
  /** A new draft of the section's rule, or `null` to remove the section from the type. */
  readonly change: (draft: SectionDraft | null) => void;
  readonly keep: () => void;
  readonly cancel: () => void;
  readonly open: (source: SourcePlace) => void;
}

/** The rule as it is, as a draft. */
export function sectionDraftOf(section: SectionView): SectionDraft {
  return {
    heading: section.heading,
    level: section.level,
    required: section.required,
    ...(section.content !== undefined ? { content: section.content } : {}),
  };
}

/** True when the draft says the same as the section's rule. */
export function sameSectionDraft(section: SectionView, draft: SectionDraft | null): boolean {
  return draft !== null && JSON.stringify(sectionDraftOf(section)) === JSON.stringify(draft);
}

const contentKey = (content: SectionContentView): string =>
  content.kind === 'typed-table' || content.kind === 'form'
    ? `${content.kind}:${content.recordType}`
    : content.kind;

/**
 * What a section can be said to hold, in the order the inspector offers it: the kinds of block,
 * then a table and a form of each record type, then what the rule has that is none of these.
 */
export function contentChoices(
  types: readonly string[],
  current: readonly SectionContentView[] | undefined,
): readonly { readonly content: SectionContentView; readonly label: string }[] {
  const choices: { content: SectionContentView; label: string }[] = [
    { content: { kind: 'text' }, label: 'Paragraphs and lists' },
    { content: { kind: 'table' }, label: 'Tables' },
    { content: { kind: 'code' }, label: 'Code blocks' },
    { content: { kind: 'figure' }, label: 'Figures' },
    ...types.flatMap((recordType) => [
      { content: { kind: 'typed-table', recordType } as const, label: `Tables of ${recordType}` },
      { content: { kind: 'form', recordType } as const, label: `Forms of ${recordType}` },
    ]),
  ];
  const known = new Set(choices.map((choice) => contentKey(choice.content)));
  for (const content of current ?? []) {
    if (known.has(contentKey(content))) continue;
    known.add(contentKey(content));
    const recordType = 'recordType' in content ? content.recordType : '';
    choices.push({
      content,
      label: `${content.kind === 'form' ? 'Forms' : 'Tables'} of ${recordType}`,
    });
  }
  return choices;
}

function checkbox(label: string, checked: boolean, set: (value: boolean) => void): HTMLElement {
  const box = el('input');
  box.type = 'checkbox';
  box.checked = checked;
  box.dataset['control'] = label;
  box.addEventListener('change', () => {
    set(box.checked);
  });
  const wrap = el('label', 'check');
  wrap.append(box, label);
  return wrap;
}

/** What the section may hold: anything, or the kinds checked. */
function contentControls(
  draft: SectionDraft,
  types: readonly string[],
  change: (content: readonly SectionContentView[] | undefined) => void,
): HTMLElement[] {
  const parts: HTMLElement[] = [el('h2', undefined, 'May hold')];
  parts.push(
    checkbox('Anything', draft.content === undefined, (anything) => {
      // A rule starts from paragraphs and lists, the content most sections have.
      change(anything ? undefined : [{ kind: 'text' }]);
    }),
  );
  if (draft.content === undefined) return parts;
  const held = new Set(draft.content.map(contentKey));
  const choices = contentChoices(types, draft.content);
  const list = el('div', 'content-choices');
  for (const choice of choices) {
    const key = contentKey(choice.content);
    list.append(
      checkbox(choice.label, held.has(key), (checked) => {
        const next = new Set(held);
        if (checked) next.add(key);
        else next.delete(key);
        const content = choices
          .filter((each) => next.has(contentKey(each.content)))
          .map((each) => each.content);
        // A rule that allows nothing is not one: without a kind checked, anything goes.
        change(content.length === 0 ? undefined : content);
      }),
    );
  }
  parts.push(list);
  return parts;
}

const plural = (count: number, one: string, more: string): string =>
  `${String(count)} ${count === 1 ? one : more}`;

/** The documents of the type that break the section's rule now. */
function breaksSection(type: DocumentTypeView, section: SectionView, actions: SectionActions) {
  const parts: HTMLElement[] = [el('h2', undefined, 'Documents that break it')];
  if (section.breaks.length === 0) {
    parts.push(
      el(
        'p',
        'muted',
        type.documents === 0
          ? 'No document has the type.'
          : `${plural(type.documents, 'document of the type fits', 'documents of the type fit')} it.`,
      ),
    );
    return parts;
  }
  const list = el('ul', 'breaks');
  for (const each of section.breaks) {
    const item = el('li', `problem${each.state === 'shown' ? '' : ' accepted'}`);
    const name = link(each.path, 'Open the document at the section', () => {
      actions.open(each.source);
    });
    item.append(name, el('span', 'message muted', each.problems.join(' ')));
    if (each.state !== 'shown') {
      item.append(
        el(
          'span',
          'muted',
          each.state === 'accepted' ? 'Accepted by the baseline.' : 'Suppressed in the document.',
        ),
      );
    }
    list.append(item);
  }
  parts.push(list);
  return parts;
}

/** What the change does to the documents of the type. */
export function sectionEffectSection(
  effect: SectionEffectView | undefined,
  actions: Pick<SectionActions, 'open'>,
  /** What is said when no document gets or loses a problem. */
  nothing = 'No document changes.',
): HTMLElement[] {
  const parts: HTMLElement[] = [el('h2', undefined, 'What this change does')];
  if (effect === undefined) {
    parts.push(el('p', 'muted', 'Working out what it does…'));
    return parts;
  }
  if (effect.refused !== undefined) return [...parts, el('p', 'error', effect.refused)];
  const list = el('ul', 'effect');
  if (effect.breaks.length > 0) {
    const item = el('li');
    item.append(
      el(
        'b',
        undefined,
        `${plural(effect.breaks.length, 'document', 'documents')} would no longer fit`,
      ),
    );
    const documents = el('ul', 'records-broken');
    for (const each of effect.breaks) {
      const line = el('li');
      line.append(
        link(each.path, 'Open the document', () => {
          actions.open({ path: each.path });
        }),
        el('span', 'muted', `: ${each.problems.join(' ')}`),
      );
      documents.append(line);
    }
    item.append(documents);
    list.append(item);
  }
  if (effect.fits.length > 0) {
    const item = el('li');
    item.append(
      el(
        'span',
        undefined,
        `${plural(effect.fits.length, 'document', 'documents')} would come to fit`,
      ),
    );
    const documents = el('ul', 'records-broken');
    for (const path of effect.fits) {
      const line = el('li');
      line.append(
        link(path, 'Open the document', () => {
          actions.open({ path });
        }),
      );
      documents.append(line);
    }
    item.append(documents);
    list.append(item);
  }
  if (list.childElementCount === 0) {
    parts.push(el('p', 'muted', nothing));
  } else {
    parts.push(
      list,
      el(
        'p',
        'muted',
        'Documents that no longer fit show as problems once it is kept, until they are changed or the baseline accepts them.',
      ),
    );
  }
  return parts;
}

/**
 * The inspector of the section at `index` of a document type. `pending` is the change that is not
 * kept yet: the rule as proposed, the section removed, or moved; undefined when nothing is
 * changed. `types` are the names of the record types, whose tables and forms a section can hold.
 */
export function sectionInspector(
  type: DocumentTypeView,
  index: number,
  pending: SectionChange | undefined,
  effect: SectionEffectView | undefined,
  types: readonly string[],
  actions: SectionActions,
): HTMLElement {
  const section = type.sections[index];
  const root = el('div', 'section-inspector');
  if (section === undefined) return root;
  root.append(el('p', 'breadcrumb', `Document types › ${type.name} › ${section.heading}`));
  const changed = pending !== undefined;
  const current = pending?.kind === 'set' ? pending.draft : sectionDraftOf(section);
  if (pending?.kind === 'remove') {
    root.append(
      el('p', undefined, `The section "${section.heading}" is removed when the change is kept.`),
    );
  } else if (pending?.kind === 'move') {
    root.append(
      el(
        'p',
        undefined,
        `The section "${section.heading}" moves from place ${String(index + 1)} to ${String(pending.to + 1)} of ${String(type.sections.length)} when the change is kept.`,
      ),
    );
  } else {
    const change = (next: SectionDraft): void => {
      actions.change(next);
    };
    const form = el('div', 'field-form');
    const heading = el('input');
    heading.value = current.heading;
    heading.placeholder = section.heading;
    heading.dataset['control'] = 'Heading';
    heading.addEventListener('change', () => {
      const text = heading.value.trim();
      change({ ...current, heading: text === '' ? section.heading : text });
    });
    const headingLabel = el('label', undefined, 'Heading');
    headingLabel.append(heading);
    const level = el('select');
    level.setAttribute('aria-label', 'Level');
    level.dataset['control'] = 'Level';
    for (let each = 1; each <= 6; each += 1) level.append(option(String(each), String(each)));
    level.value = String(current.level);
    level.addEventListener('change', () => {
      change({ ...current, level: Number(level.value) });
    });
    const levelLabel = el('label', undefined, 'Level');
    levelLabel.append(level);
    form.append(
      headingLabel,
      levelLabel,
      checkbox('Required', current.required, (required) => {
        change({ ...current, required });
      }),
      ...contentControls(current, types, (content) => {
        const { heading: text, level: at, required } = current;
        change({
          heading: text,
          level: at,
          required,
          ...(content !== undefined ? { content } : {}),
        });
      }),
    );
    root.append(form);
  }

  root.append(...breaksSection(type, section, actions));

  if (changed) {
    root.append(...sectionEffectSection(effect, actions));
    const keep = button('Keep the change', 'Write the change to keimeno.yaml', actions.keep);
    keep.disabled = effect === undefined || effect.refused !== undefined;
    const row = el('div', 'actions');
    row.append(keep, button('Cancel', 'Leave the section as it is', actions.cancel));
    root.append(row);
  } else {
    const row = el('div', 'actions');
    row.append(
      button(
        'Remove section',
        'Remove the section from the type, after showing what it does',
        () => {
          actions.change(null);
        },
      ),
    );
    root.append(row);
  }
  return root;
}

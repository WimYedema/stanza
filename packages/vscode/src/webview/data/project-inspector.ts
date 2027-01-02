import type { SectionEffectView, SourcePlace } from '../../shared/data-protocol.js';
import type {
  LinkDraft,
  ProjectChange,
  ProjectView,
  PropertyDraft,
} from '../../shared/project-settings.js';
import { el, option } from '../shared/dom.js';
import { TYPE_NAMES, type ProjectRow } from './project-view.js';
import { sectionEffectSection } from './section-inspector.js';
import { button, link } from './sets-view.js';

/**
 * The inspector of the view Project (ADR 0215): the property or link shortcut that is selected, or
 * a new one, as a form, and for a change that is not kept yet what it does to the documents, with
 * Keep and Cancel. A choice of another stylesheet is shown here too before it is kept.
 */

export interface ProjectInspectorActions {
  /** A new draft of what is selected, or `null` to remove it. */
  readonly change: (draft: PropertyDraft | LinkDraft | null) => void;
  readonly keep: () => void;
  readonly cancel: () => void;
  readonly open: (source: SourcePlace) => void;
  /** Escape: back to the row in the centre. */
  readonly back: () => void;
}

/** The name that goes with a label: "Cost centre" is `cost-centre`. */
export const nameFromLabel = (label: string): string =>
  label
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^[^a-z]+|-+$/g, '');

const NEW_PROPERTY: PropertyDraft = { name: '', label: '', type: 'string', required: false };
const NEW_LINK: LinkDraft = { name: '', address: '' };

/** The property or link shortcut of a row as it is in the project; undefined when it is gone. */
export function draftOf(
  project: ProjectView,
  row: ProjectRow,
): PropertyDraft | LinkDraft | undefined {
  if (row.kind === 'link') {
    return row.name === undefined ? NEW_LINK : project.links.find((l) => l.name === row.name);
  }
  if (row.name === undefined) return NEW_PROPERTY;
  const found = project.properties.find((each) => each.name === row.name);
  if (found === undefined) return undefined;
  const { name, label, type, required } = found;
  return { name, label, type, required };
}

/** Whether a draft says enough to ask what it does. */
export const isComplete = (draft: PropertyDraft | LinkDraft): boolean =>
  draft.name !== '' && ('address' in draft ? draft.address !== '' : true);

function field(
  label: string,
  value: string,
  set: (text: string) => void,
  hint?: string,
): { readonly root: HTMLElement; readonly input: HTMLInputElement } {
  const input = el('input');
  input.value = value;
  input.dataset['control'] = label;
  input.spellcheck = false;
  input.addEventListener('input', () => {
    set(input.value);
  });
  const root = el('label', undefined, label);
  root.append(input);
  if (hint !== undefined) root.append(el('small', 'muted', hint));
  return { root, input };
}

function propertyForm(
  start: PropertyDraft,
  isNew: boolean,
  change: (draft: PropertyDraft) => void,
): HTMLElement {
  let draft = start;
  const set = (next: Partial<PropertyDraft>): void => {
    draft = { ...draft, ...next };
    change(draft);
  };
  const name = field(
    'Name in the files',
    draft.name,
    (text) => {
      set({ name: text.trim() });
    },
    'Small letters, digits and hyphens. Documents have the property under this name.',
  );
  const label = field('Label', draft.label, (text) => {
    // The name follows the label of a new property until it is given one of its own.
    const follows = isNew && draft.name === nameFromLabel(draft.label);
    if (follows) name.input.value = nameFromLabel(text);
    set({ label: text, ...(follows ? { name: nameFromLabel(text) } : {}) });
  });
  const type = el('select');
  type.dataset['control'] = 'Type';
  type.append(option('string', TYPE_NAMES.string), option('list', TYPE_NAMES.list));
  type.value = draft.type;
  type.addEventListener('change', () => {
    set({ type: type.value === 'list' ? 'list' : 'string' });
  });
  const typeLabel = el('label', undefined, 'Type');
  typeLabel.append(type);
  const required = el('input');
  required.type = 'checkbox';
  required.checked = draft.required;
  required.dataset['control'] = 'Required';
  required.addEventListener('change', () => {
    set({ required: required.checked });
  });
  const requiredLabel = el('label', 'check');
  requiredLabel.append(required, el('span', undefined, 'Required'));
  const form = el('div', 'field-form');
  form.append(label.root, name.root, typeLabel, requiredLabel);
  return form;
}

function linkForm(start: LinkDraft, change: (draft: LinkDraft) => void): HTMLElement {
  let draft = start;
  const set = (next: Partial<LinkDraft>): void => {
    draft = { ...draft, ...next };
    change(draft);
  };
  const form = el('div', 'field-form');
  form.append(
    field(
      'Name',
      draft.name,
      (text) => {
        set({ name: text.trim() });
      },
      'What stands before the colon in a link, such as jira in jira://ABC-1.',
    ).root,
    field(
      'Address',
      draft.address,
      (text) => {
        set({ address: text.trim() });
      },
      'With {id} where the rest of the link goes, such as https://example.com/browse/{id}.',
    ).root,
  );
  return form;
}

/** What a change that waits does, with Keep and Cancel. Drawn again when the effect is known. */
export function outcome(
  pending: ProjectChange | undefined,
  effect: SectionEffectView | undefined,
  actions: ProjectInspectorActions,
): HTMLElement[] {
  if (pending === undefined) return [];
  const incomplete =
    pending.kind !== 'setting' && pending.draft !== undefined && !isComplete(pending.draft);
  const keep = button('Keep the change', 'Write the change to keimeno.yaml', actions.keep);
  keep.classList.add('primary');
  keep.disabled = incomplete || effect === undefined || effect.refused !== undefined;
  const row = el('div', 'actions');
  row.append(keep, button('Cancel', 'Leave the project as it is', actions.cancel));
  const shown = incomplete
    ? [
        el(
          'p',
          'muted',
          pending.kind === 'link' ? 'Give it a name and an address.' : 'Give it a name.',
        ),
      ]
    : sectionEffectSection(effect, actions, 'No document gets a problem by it.');
  return [...shown, row];
}

/** The inspector of the row, or of the stylesheet that waits to be kept. */
export function projectInspector(
  project: ProjectView,
  row: ProjectRow | undefined,
  pending: ProjectChange | undefined,
  effect: SectionEffectView | undefined,
  actions: ProjectInspectorActions,
): HTMLElement {
  const root = el('div', 'project-inspector');
  const result = el('div', 'outcome');
  result.append(...outcome(pending, effect, actions));
  root.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') actions.back();
  });
  if (pending?.kind === 'setting') {
    root.append(
      el('p', 'breadcrumb', 'Project › Stylesheet'),
      el('p', undefined, `The project uses ${String(pending.value)} when the change is kept.`),
      result,
    );
    return root;
  }
  const current = row === undefined ? undefined : draftOf(project, row);
  if (row === undefined || current === undefined) {
    return el('p', 'inspector-empty', 'Select a property or a link shortcut to edit it here.');
  }
  const property = row.kind === 'property';
  const title = 'label' in current ? current.label : current.name;
  const shownTitle =
    row.name === undefined ? (property ? 'New property' : 'New link shortcut') : title;
  root.append(
    el(
      'p',
      'breadcrumb',
      `${property ? 'Properties of every document' : 'Link shortcuts'} › ${shownTitle}`,
    ),
  );
  if (pending !== undefined && pending.draft === undefined) {
    const text = property
      ? `The property "${title}" is removed when the change is kept. Documents that have it keep their value.`
      : `The link shortcut "${title}" is removed when the change is kept.`;
    root.append(el('p', undefined, text), result);
    return root;
  }
  const draft = pending?.draft ?? current;
  root.append(
    'address' in draft
      ? linkForm(draft, actions.change)
      : propertyForm(draft, row.name === undefined, actions.change),
    result,
  );
  if (row.name !== undefined) {
    const text = property ? 'Remove this property…' : 'Remove this link shortcut…';
    root.append(
      link(text, 'Remove it from the project, after showing what that does', () => {
        actions.change(null);
      }),
    );
  }
  return root;
}

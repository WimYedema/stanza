/**
 * How the sections under a heading get properties, in the Properties tab (ADR 0177): + New
 * property, a form for one property that sets up the rest, and Set up properties…, the same with
 * everything to change first. Both say how many sections change and which file is written.
 */
import { RECORD_TITLE_FIELD, type RecordFieldType, type RecordType } from '@stanza/core';
import {
  isPlanName,
  nameOf,
  recordTypeOfSections,
  type PlannedField,
  type SectionDataPlan,
} from '@stanza/format';
import { el, option } from '../shared/dom.js';
import { columnTypeItems } from './column-menu.js';

/** What the forms ask the page to make of the sections. */
export interface SectionSetup {
  readonly name: string;
  readonly fields: readonly PlannedField[];
  /** What the IDs start with, when the sections get them. */
  readonly prefix?: string;
}

/** What is typed in the form of + New property, kept while the tab is drawn again. */
export interface PropertyDraft {
  label: string;
  /** The index of the type in the list; undefined while the author has not chosen one. */
  type?: number;
  choices: string;
}

export interface PropertyFormHost {
  readonly recordTypes: readonly RecordType[];
  /** Makes the sections records, and puts the cursor in the property `added` of this section. */
  readonly add: (setup: SectionSetup, added: string) => void;
  readonly cancel: () => void;
}

const button = (text: string, title: string, run: () => void): HTMLButtonElement => {
  const made = el('button', undefined, text);
  made.type = 'button';
  made.title = title;
  made.addEventListener('click', run);
  return made;
};

const row = (term: string, ...controls: HTMLElement[]): HTMLElement => {
  const line = el('div', 'inspector-row');
  line.append(el('span', 'term', term), ...controls);
  return line;
};

const input = (label: string, value: string): HTMLInputElement => {
  const made = el('input');
  made.type = 'text';
  made.setAttribute('aria-label', label);
  made.value = value;
  return made;
};

/** "The section under "X"", "The 4 sections under "X"". */
const sectionsOf = (plan: SectionDataPlan): string =>
  `${plan.sections === 1 ? 'section' : `${String(plan.sections)} sections`} under "${plan.title}"`;

/** A check box with its words beside it, which a click on them changes too. */
function checkLabel(box: HTMLInputElement, words: string): HTMLElement {
  const label = el('label', 'value');
  label.append(box, ` ${words}`);
  return label;
}

/** The types a property can have, a choice as one entry whose values are typed. */
function typeItems(recordTypes: readonly RecordType[]) {
  const items = columnTypeItems([], recordTypes);
  const several = items.findIndex((item) => item.type.kind === 'list');
  const choice = { label: 'Choice', type: { kind: 'choice', values: [] } as const };
  return [...items.slice(0, several), choice, ...items.slice(several)];
}

/** The name of a type in the words of the editor. */
const typeWord = (type: RecordFieldType, items: ReturnType<typeof typeItems>): string =>
  items[typeIndex(type, items)]?.label ?? 'Text';

/** The entry of the list for a type; that of Choice for any choice. */
function typeIndex(type: RecordFieldType, items: ReturnType<typeof typeItems>): number {
  const at = items.findIndex((item) =>
    type.kind === 'choice'
      ? item.type.kind === 'choice'
      : JSON.stringify(item.type) === JSON.stringify(type),
  );
  return at < 0 ? 0 : at;
}

const choicesOf = (text: string): readonly string[] => [
  ...new Set(
    text
      .split(',')
      .map((each) => each.trim())
      .filter((each) => each !== ''),
  ),
];

const withType = (field: PlannedField, type: RecordFieldType, choices: string): PlannedField => ({
  ...field,
  type: type.kind === 'choice' ? { kind: 'choice', values: choicesOf(choices) } : type,
});

const NO_CHOICES = 'Write the choices, with a comma between them.';

/** What a heading with sections that start with another kind of list is told before the click. */
function otherLists(plan: SectionDataPlan): HTMLElement[] {
  const [first, ...more] = plan.otherLists;
  if (first === undefined) return [];
  const which =
    more.length === 0
      ? `"${first}" starts with a list that is no property. Its`
      : `"${first}" and ${String(more.length)} more start with a list that is no property. Their`;
  return [el('p', 'muted', `${which} lines will be shown as problems to put right.`)];
}

/** What is written, said before the click (ADR 0127). */
const writes = (name: string): string =>
  `Writes the type ${name} to types/${name}.yaml and saves it.`;

const idsSaid = (plan: SectionDataPlan, prefix: string | undefined): string =>
  prefix === undefined
    ? ''
    : ` Sections of "${plan.title}" without an ID get the next ${prefix} one.`;

/**
 * The form of + New property: a name and a type, for the section at the cursor and those beside
 * it. A name that lines under the headings have already is that property, with the type guessed.
 */
export function newPropertyForm(
  plan: SectionDataPlan,
  draft: PropertyDraft,
  host: PropertyFormHost,
): HTMLElement[] {
  const items = typeItems(host.recordTypes);
  const name = input('Name of the property', draft.label);
  const type = el('select');
  type.setAttribute('aria-label', 'Type of the property');
  items.forEach((item, index) => {
    type.append(option(String(index), item.label));
  });
  const choices = input('Choices, with a comma between them', draft.choices);
  const choicesRow = row('Choices', choices);
  const problem = el('p', 'error');
  problem.setAttribute('role', 'status');
  const found = (): PlannedField | undefined =>
    plan.fields.find((field) => field.name === nameOf(draft.label));
  const chosen = (): number => draft.type ?? typeIndex(found()?.type ?? { kind: 'text' }, items);
  const property = (): PlannedField | string => {
    const label = draft.label.trim();
    const wanted = nameOf(label);
    if (wanted === '') return 'Give the property a name.';
    if (wanted === RECORD_TITLE_FIELD) return 'The heading gives each section its title already.';
    const made = withType(
      { name: wanted, label: found()?.label ?? label, type: { kind: 'text' }, required: false },
      items[chosen()]?.type ?? { kind: 'text' },
      draft.choices,
    );
    return made.type.kind === 'choice' && made.type.values.length === 0 ? NO_CHOICES : made;
  };
  const add = (): void => {
    const made = property();
    if (typeof made === 'string') return;
    const beside = plan.fields.some((field) => field.name === made.name);
    host.add(
      {
        name: plan.name,
        fields: beside
          ? plan.fields.map((field) => (field.name === made.name ? made : field))
          : [...plan.fields, made],
        ...(plan.prefix !== undefined ? { prefix: plan.prefix } : {}),
      },
      made.name,
    );
  };
  const go = button('Add property', `Give the ${sectionsOf(plan)} this property`, add);
  const others = el('p', 'muted');
  const refresh = (): void => {
    const at = chosen();
    type.value = String(at);
    const isChoice = items[at]?.type.kind === 'choice';
    choicesRow.hidden = !isChoice;
    const made = property();
    go.disabled = typeof made === 'string';
    // An empty form is not wrong yet; its button says the same.
    problem.textContent = typeof made === 'string' && draft.label !== '' ? made : '';
    problem.hidden = problem.textContent === '';
    const rest = plan.fields.filter((field) => field.name !== nameOf(draft.label));
    others.hidden = rest.length === 0;
    others.textContent = `Found in ${String(plan.listed)} of them, and set up too: ${rest
      .map((field) => `${field.label} (${typeWord(field.type, items)})`)
      .join(', ')}.`;
  };
  name.addEventListener('input', () => {
    draft.label = name.value;
    const known = found()?.type;
    if (known?.kind === 'choice') {
      draft.choices = known.values.join(', ');
      choices.value = draft.choices;
    }
    refresh();
  });
  type.addEventListener('change', () => {
    draft.type = Number(type.value);
    refresh();
  });
  choices.addEventListener('input', () => {
    draft.choices = choices.value;
    refresh();
  });
  const said = el(
    'p',
    'muted',
    `The ${sectionsOf(plan)} ${plan.sections === 1 ? 'gets' : 'get'} this property. ${writes(plan.name)}${idsSaid(plan, plan.prefix)}`,
  );
  said.setAttribute('role', 'status');
  const actions = el('div', 'inspector-actions');
  actions.append(go, button('Cancel', 'Close this form', host.cancel));
  const form = el('div', 'inspector-new-property');
  form.append(row('Name', name), row('Type', type), choicesRow, problem, said, others);
  form.append(...otherLists(plan), actions);
  form.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      // The tab's own Escape goes to the text, which is one step further.
      event.preventDefault();
      event.stopPropagation();
      host.cancel();
    } else if (event.key === 'Enter' && !(event.target instanceof HTMLButtonElement)) {
      event.preventDefault();
      add();
    }
  });
  refresh();
  return [form];
}

export interface SectionSetupHost {
  readonly recordTypes: readonly RecordType[];
  readonly make: (setup: SectionSetup) => void;
  /** Makes the sections records of a type that the project has. */
  readonly use: (recordType: string) => void;
}

/**
 * Set up properties…: the plan with the name, each property's type and whether it is required, and
 * the IDs to change first; or a type of the project that has the properties found, chosen when
 * there is one.
 */
export function sectionSetUp(plan: SectionDataPlan, host: SectionSetupHost): HTMLElement[] {
  const items = typeItems(host.recordTypes);
  const existing = recordTypeOfSections(plan, host.recordTypes);
  let { name } = plan;
  const fields = plan.fields.map((field) => ({
    field,
    choices: field.type.kind === 'choice' ? field.type.values.join(', ') : '',
  }));
  const nameInput = input('Name of the type', name);
  const problem = el('p', 'error');
  problem.setAttribute('role', 'status');
  const said = el('p', 'muted');
  const ids = el('input');
  ids.type = 'checkbox';
  ids.checked = plan.prefix !== undefined;
  ids.setAttribute('aria-label', 'Give each section an ID');
  const prefix = input(
    'What the IDs start with',
    plan.prefix ?? `${(plan.name.charAt(0) || 'R').toUpperCase()}-`,
  );
  const prefixRow = row('IDs start with', prefix);
  const wrong = (): string | undefined => {
    if (!isPlanName(name)) return 'The name is lowercase words joined by hyphens.';
    if (ids.checked && !/^[A-Za-z]{1,20}-?$/.test(prefix.value.trim())) {
      return 'An ID starts with letters and an optional hyphen, such as REQ-.';
    }
    const empty = fields.find(
      ({ field }) => field.type.kind === 'choice' && field.type.values.length === 0,
    );
    return empty === undefined ? undefined : `${empty.field.label}: ${NO_CHOICES.toLowerCase()}`;
  };
  const go = button('Set up properties', `Give the ${sectionsOf(plan)} these properties`, () => {
    if (wrong() !== undefined) return;
    host.make({
      name,
      fields: fields.map(({ field }) => field),
      ...(ids.checked ? { prefix: prefix.value.trim() } : {}),
    });
  });
  const refresh = (): void => {
    const bad = wrong();
    problem.textContent = bad ?? '';
    problem.hidden = bad === undefined;
    go.disabled = bad !== undefined;
    prefixRow.hidden = !ids.checked;
    said.textContent = writes(name);
  };
  nameInput.addEventListener('input', () => {
    name = nameInput.value.trim();
    refresh();
  });
  ids.addEventListener('change', refresh);
  prefix.addEventListener('input', refresh);
  const properties = fields.flatMap((each) => {
    const { label } = each.field;
    const type = el('select');
    type.setAttribute('aria-label', `Type of ${label}`);
    items.forEach((item, index) => {
      type.append(option(String(index), item.label));
    });
    type.value = String(typeIndex(each.field.type, items));
    const choices = input(`Choices of ${label}, with a comma between them`, each.choices);
    const choicesRow = row('Choices', choices);
    const required = el('input');
    required.type = 'checkbox';
    required.setAttribute('aria-label', `${label} is required`);
    const change = (): void => {
      const chosen = items[Number(type.value)]?.type ?? { kind: 'text' };
      each.field = {
        ...withType(each.field, chosen, choices.value),
        required: required.checked,
      };
      choicesRow.hidden = chosen.kind !== 'choice';
      refresh();
    };
    for (const control of [type, required]) control.addEventListener('change', change);
    choices.addEventListener('input', change);
    choicesRow.hidden = each.field.type.kind !== 'choice';
    return [row(label, type), row('', checkLabel(required, 'Required')), choicesRow];
  });
  const actions = el('div', 'inspector-actions');
  actions.append(go);
  refresh();
  const intro = el(
    'p',
    'muted',
    `Say what the ${sectionsOf(plan)} ${plan.sections === 1 ? 'holds' : 'hold'}.`,
  );
  const none =
    plan.fields.length > 0
      ? []
      : [el('p', 'muted', 'No section has properties yet. Add them later with + New property.')];
  const fresh = el('div');
  fresh.append(
    row('Name', nameInput),
    ...properties,
    ...none,
    row('IDs', checkLabel(ids, 'Give each section an ID')),
    prefixRow,
  );
  fresh.append(problem, said, actions);
  const lists = otherLists(plan);
  if (existing === undefined) return [intro, fresh, ...lists];
  const each = el('select');
  each.setAttribute('aria-label', 'Each section is a');
  each.append(option(existing.name, existing.label), option('', 'New type'));
  const use = el('div');
  const useActions = el('div', 'inspector-actions');
  useActions.append(
    button(
      `Use the properties of ${existing.label}`,
      `Give the ${sectionsOf(plan)} its properties`,
      () => {
        host.use(existing.name);
      },
    ),
  );
  use.append(
    el(
      'p',
      'muted',
      `Their properties are those of ${existing.label}, which the project has. Only this document changes.`,
    ),
    useActions,
  );
  const choose = (): void => {
    use.hidden = each.value === '';
    fresh.hidden = !use.hidden;
  };
  each.addEventListener('change', choose);
  choose();
  return [intro, row('Each section is a', each), use, fresh, ...lists];
}

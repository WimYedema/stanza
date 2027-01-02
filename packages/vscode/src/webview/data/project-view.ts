import type { ProjectSettingId, ProjectView } from '../../shared/project-settings.js';
import { el, option } from '../shared/dom.js';
import { button, link } from './sets-view.js';

/**
 * The view Project of the data editor (ADR 0215): the settings of the project that are one value,
 * edited where they stand, and the properties of every document and the link shortcuts as rows,
 * which are selected here and edited in the inspector.
 */

/** A row of the view: a property or a link shortcut. Without a name it is one being made. */
export interface ProjectRow {
  readonly kind: 'property' | 'link';
  readonly name?: string;
}

/** What is typed in the field of a setting and not in the file yet. */
export interface TypedSetting {
  readonly text: string;
  /** What the file had when it was typed. */
  readonly base: string;
  /** Why it was not written. */
  readonly refused?: string;
  /** It was sent to the host, which has not answered yet. */
  readonly sent?: true;
}

export interface ProjectActions {
  readonly type: (setting: ProjectSettingId, text: string) => void;
  /** The field of a text was left, so what is in it is written. */
  readonly leave: (setting: ProjectSettingId) => void;
  readonly choose: (setting: ProjectSettingId, value: string) => void;
  readonly select: (row: ProjectRow) => void;
  readonly editStyles: () => void;
  readonly openAsText: () => void;
}

export const TYPE_NAMES = { string: 'Text', list: 'Multiple values' } as const;

/** The value of a setting as its field shows it; the authors are one on each line. */
export function settingText(project: ProjectView, setting: ProjectSettingId): string {
  switch (setting) {
    case 'title':
      return project.title ?? '';
    case 'stylesheet':
      return project.stylesheet;
    case 'authors':
      return project.authors.join('\n');
    case 'classification':
      return project.classification ?? '';
    case 'page-template':
      return project.pageTemplate ?? '';
    case 'review-folder':
      return project.reviewFolder ?? '';
    case 'review-protection':
      return project.commentsOnly ? 'comments' : '';
  }
}

/** What stands under a field: why its text was not written, or that the file has another by now. */
export function noteOf(
  typed: TypedSetting | undefined,
  now: string,
): { readonly text: string; readonly error: boolean } | undefined {
  if (typed?.refused !== undefined) return { text: typed.refused, error: true };
  if (typed === undefined || typed.base === now) return undefined;
  const value = now === '' ? 'nothing' : `"${now.replaceAll('\n', ', ')}"`;
  return { text: `The value changed while you typed: the project now has ${value}.`, error: false };
}

/** Puts the note under the field of a setting, or takes it away, and leaves the field alone. */
export function showNote(
  root: HTMLElement,
  setting: ProjectSettingId,
  typed: TypedSetting | undefined,
  now: string,
): void {
  const note = root.querySelector<HTMLElement>(`#note-${setting}`);
  const field = root.querySelector<HTMLElement>(`[data-control="${setting}"]`);
  if (note === null || field === null) return;
  const shown = noteOf(typed, now);
  note.hidden = shown === undefined;
  note.className = shown?.error === true ? 'error' : 'muted';
  note.textContent = shown?.text ?? '';
  field.setAttribute('aria-invalid', String(shown?.error === true));
}

/** A part of the view: a group named by its heading. */
function part(title: string, ...children: HTMLElement[]): HTMLElement {
  const root = el('section', 'project-part');
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', title);
  root.append(el('h2', undefined, title), ...children);
  return root;
}

/** The label of a setting, its control, and the place for a note under it. */
function row(setting: ProjectSettingId, label: string, ...controls: HTMLElement[]): HTMLElement {
  const root = el('div', 'project-row');
  const name = el('label', undefined, label);
  name.htmlFor = `setting-${setting}`;
  const value = el('div', 'project-value');
  const note = el('p');
  note.id = `note-${setting}`;
  note.hidden = true;
  note.setAttribute('role', 'status');
  value.append(...controls, note);
  root.append(name, value);
  return root;
}

function control<T extends HTMLElement>(made: T, setting: ProjectSettingId): T {
  made.id = `setting-${setting}`;
  made.dataset['control'] = setting;
  made.setAttribute('aria-describedby', `note-${setting}`);
  return made;
}

function table(
  title: string,
  kind: ProjectRow['kind'],
  heads: readonly string[],
  rows: readonly { readonly name: string; readonly cells: readonly string[] }[],
  selected: ProjectRow | undefined,
  select: (row: ProjectRow) => void,
): HTMLElement {
  const made = el('table', 'fields');
  made.setAttribute('aria-label', title);
  const head = el('tr');
  head.append(...heads.map((each) => el('th', undefined, each)));
  const thead = el('thead');
  thead.append(head);
  const body = el('tbody');
  const chosen = selected?.kind === kind ? selected.name : undefined;
  const entry = rows.some(({ name }) => name === chosen) ? chosen : rows[0]?.name;
  for (const { name, cells } of rows) {
    const line = el('tr');
    line.dataset['control'] = `${kind}:${name}`;
    line.setAttribute('aria-selected', String(name === chosen));
    // Tab goes to one row, and the arrows to the others.
    line.tabIndex = name === entry ? 0 : -1;
    line.append(...cells.map((text) => Object.assign(el('td', undefined, text), { title: text })));
    line.addEventListener('click', () => {
      select({ kind, name });
    });
    line.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        select({ kind, name });
      }
      const next =
        event.key === 'ArrowDown'
          ? line.nextElementSibling
          : event.key === 'ArrowUp'
            ? line.previousElementSibling
            : null;
      if (!(next instanceof HTMLElement)) return;
      event.preventDefault();
      line.tabIndex = -1;
      next.tabIndex = 0;
      next.focus();
    });
    body.append(line);
  }
  made.append(thead, body);
  const scroll = el('div', 'record-scroll');
  scroll.append(made);
  const wrap = el('div', 'records');
  wrap.append(scroll);
  return wrap;
}

/** What the file holds besides, which has its own place or only the text. */
function besides(project: ProjectView): string {
  const more = [
    ...(project.ordered ? ['the order of the documents (in the Stanza view)'] : []),
    ...(project.checks > 0
      ? [`the levels of ${String(project.checks)} ${project.checks === 1 ? 'check' : 'checks'}`]
      : []),
  ];
  return more.length === 0 ? '' : `Also in keimeno.yaml: ${more.join(' and ')}. `;
}

/**
 * The view. `typed` holds what is typed and not written; `stylesheet` is the one that is chosen and
 * waits to be kept.
 */
export function projectView(
  project: ProjectView,
  typed: ReadonlyMap<ProjectSettingId, TypedSetting>,
  selected: ProjectRow | undefined,
  stylesheet: string | undefined,
  actions: ProjectActions,
): HTMLElement {
  const text = (
    setting: ProjectSettingId,
    label: string,
    empty: string,
    field: HTMLInputElement | HTMLTextAreaElement = el('input'),
  ): HTMLElement => {
    control(field, setting);
    field.placeholder = empty;
    field.value = typed.get(setting)?.text ?? settingText(project, setting);
    field.spellcheck = false;
    field.addEventListener('input', () => {
      actions.type(setting, field.value);
    });
    field.addEventListener('focusout', () => {
      actions.leave(setting);
    });
    if (field instanceof HTMLInputElement) {
      field.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') actions.leave(setting);
      });
    }
    return row(setting, label, field);
  };
  const choice = (
    setting: ProjectSettingId,
    value: string,
    options: readonly (readonly [string, string])[],
  ): HTMLSelectElement => {
    const field = control(el('select'), setting);
    field.append(...options.map(([id, name]) => option(id, name)));
    field.value = value;
    field.addEventListener('change', () => {
      actions.choose(setting, field.value);
    });
    return field;
  };

  const authors = el('textarea');
  authors.rows = Math.max(1, project.authors.length);
  const layout = project.pageTemplate;
  const layouts = [
    ...new Set([...(layout === undefined ? [] : [layout]), ...project.pageTemplates]),
  ];

  const reviewers = el('div', 'project-value');
  reviewers.setAttribute('role', 'radiogroup');
  reviewers.setAttribute('aria-label', 'Reviewers');
  for (const [value, name] of [
    ['', 'can comment in Word and in the browser, and can also change the text'],
    ['comments', 'can only comment, in Word on their computer'],
  ] as const) {
    const radio = el('input');
    radio.type = 'radio';
    radio.name = 'review-protection';
    radio.value = value;
    radio.checked = project.commentsOnly === (value === 'comments');
    // The one that is chosen has the name of the setting, for the focus.
    radio.dataset['control'] = radio.checked ? 'review-protection' : 'review-protection-other';
    radio.addEventListener('change', () => {
      if (radio.checked) actions.choose('review-protection', value);
    });
    const label = el('label', 'check');
    label.append(radio, el('span', undefined, name));
    reviewers.append(label);
  }
  const reviewersRow = el('div', 'project-row');
  reviewersRow.append(el('span', undefined, 'Reviewers'), reviewers);

  const { properties, links } = project;
  const last = el('p', 'muted', besides(project));
  last.append(link('Open as text', 'Open keimeno.yaml in the text editor', actions.openAsText));

  const root = el('div', 'project-view');
  root.append(
    part(
      'Project',
      text('title', 'Title', 'None'),
      row(
        'stylesheet',
        'Stylesheet',
        choice(
          'stylesheet',
          stylesheet ?? project.stylesheet,
          project.stylesheets.map((path) => [path, path]),
        ),
        link('Edit styles', 'Open the style editor of this stylesheet', actions.editStyles),
      ),
    ),
    part(
      'For every document',
      el('p', 'muted', 'A document uses these unless it has its own.'),
      text('authors', 'Authors', 'None. Write one name on each line.', authors),
      text('classification', 'Classification', 'None'),
      row(
        'page-template',
        'Page layout',
        choice('page-template', layout ?? '', [
          ['', 'The default of the stylesheet'],
          ...layouts.map((name) => [name, name] as const),
        ]),
      ),
    ),
    part('Review', text('review-folder', 'SharePoint link', 'None'), reviewersRow),
    part(
      'Properties of every document',
      properties.length === 0
        ? el('p', 'muted', 'Add a property that every document can have, such as a department.')
        : table(
            'Properties of every document',
            'property',
            ['Label', 'Type', 'Required', 'Used in'],
            properties.map((each) => ({
              name: each.name,
              cells: [
                each.label,
                TYPE_NAMES[each.type],
                each.required ? 'Yes' : 'No',
                `${String(each.documents)} of ${String(project.documents)}`,
              ],
            })),
            selected,
            actions.select,
          ),
      button('+ New property', 'Describe a new property in the inspector', () => {
        actions.select({ kind: 'property' });
      }),
    ),
    part(
      'Link shortcuts',
      links.length === 0
        ? el(
            'p',
            'muted',
            'Add a short way to link to another system, such as jira://ABC-1 for an issue.',
          )
        : table(
            'Link shortcuts',
            'link',
            ['Name', 'Address'],
            links.map(({ name, address }) => ({ name, cells: [name, address] })),
            selected,
            actions.select,
          ),
      button('+ New link shortcut', 'Describe a new link shortcut in the inspector', () => {
        actions.select({ kind: 'link' });
      }),
    ),
    last,
  );
  for (const [setting, each] of typed) showNote(root, setting, each, settingText(project, setting));
  return root;
}

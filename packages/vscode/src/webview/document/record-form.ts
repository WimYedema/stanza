/**
 * The form of Turn into sections… and Turn into a table… in the Properties tab (ADR 0179): which
 * columns are the heading and the text, and what will change, as the host has planned it.
 */
import type { RecordFormRequest, RecordFormView } from '../../shared/protocol.js';
import { el, option } from '../shared/dom.js';
import { setLabel } from './data-sections.js';

/** What the tab asks of the page: the plans come from the host, which reads every document. */
export interface RecordForms {
  /** What the table or heading can become; undefined for any other block. */
  into(id: string): RecordFormRequest['into'] | undefined;
  /** Asks what would change; the tab is drawn again when the answer is there. */
  ask(request: RecordFormRequest): void;
  /** The last answer about this table or heading. */
  planned(id: string): RecordFormView | undefined;
  change(request: RecordFormRequest): void;
}

/** The columns chosen, as a request has them; none for a table. */
export type ColumnsChosen = Pick<RecordFormRequest, 'title' | 'body'>;

export interface RecordFormHost {
  readonly choose: (columns: ColumnsChosen) => void;
  readonly change: (columns: ColumnsChosen) => void;
  readonly cancel: () => void;
}

const plural = (count: number, one: string, many: string): string =>
  count === 1 ? one : many.replace('#', String(count));

const joined = (names: readonly string[]): string =>
  names.length < 2
    ? (names[0] ?? '')
    : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1] ?? ''}`;

/** What will change, a sentence or two for each thing. */
export function recordFormSaid(plan: RecordFormView): readonly string[] {
  const { records = 0, references = 0, others = [], leaves } = plan;
  const said: string[] = [];
  if (plan.into === 'table') {
    said.push(plural(records, 'The section becomes', 'The # sections become') + ' one table here.');
  } else if (plan.added === true) {
    said.push(
      `The table becomes the heading "${plan.heading ?? ''}" with ${plural(records, 'a section for its row', 'a section for each of its # rows')}.${
        (plan.moved ?? 0) > 0 ? ' What follows the table comes before that heading.' : ''
      }`,
    );
  } else {
    said.push(
      `${plural(records, 'The row becomes a section', 'Each of the # rows becomes a section')} under "${plan.heading ?? ''}".`,
    );
  }
  const richer = plan.bodies?.find((field) => field.name === plan.richer);
  if (richer !== undefined) {
    said.push(
      `${richer.label} becomes "Text with paragraphs" in the type ${plan.label ?? ''}, which is saved.`,
    );
  }
  const elsewhere = others.reduce((sum, each) => sum + each.count, 0);
  if (references > 0) {
    said.push(plural(references, '1 reference here follows.', '# references here follow.'));
  }
  if (elsewhere > 0) {
    said.push(
      `${plural(elsewhere, '1 reference follows', '# references follow')} in ${joined(others.map((each) => each.path))}, which ${others.length === 1 ? 'is' : 'are'} saved.`,
    );
  }
  if (leaves !== undefined) {
    said.push(
      `They become a set of their own, "${setLabel(plan.set ?? '')}": a view of "${setLabel(leaves)}" does not show them any more.`,
    );
  }
  return said;
}

/** The form; without a plan yet, that the project is being read. */
export function recordForm(
  into: RecordFormRequest['into'],
  plan: RecordFormView | undefined,
  host: RecordFormHost,
): HTMLElement[] {
  const form = el('div', 'inspector-record-form');
  const cancel = el('button', undefined, 'Cancel');
  cancel.type = 'button';
  cancel.addEventListener('click', host.cancel);
  const actions = el('div', 'inspector-actions');
  form.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    // The tab's own Escape goes to the text, which is one step further.
    event.preventDefault();
    event.stopPropagation();
    host.cancel();
  });
  const status = el('div');
  status.setAttribute('role', 'status');
  if (plan === undefined) {
    status.append(el('p', 'muted', 'Reading the project…'));
    actions.append(cancel);
    form.append(status, actions);
    return [form];
  }
  const chosen = (): ColumnsChosen =>
    plan.title === undefined
      ? {}
      : { title: plan.title, ...(plan.body !== undefined ? { body: plan.body } : {}) };
  const { titles = [], bodies = [] } = plan;
  if (titles.length > 0) {
    const select = (
      term: string,
      fields: readonly { readonly name: string; readonly label: string }[],
      value: string | undefined,
      choose: (name: string) => ColumnsChosen,
    ): HTMLElement => {
      const list = el('select');
      list.setAttribute('aria-label', term);
      for (const field of fields) list.append(option(field.name, field.label));
      list.value = value ?? '';
      list.addEventListener('change', () => {
        host.choose(choose(list.value));
      });
      const row = el('div', 'inspector-row');
      row.append(el('span', 'term', term), list);
      return row;
    };
    form.append(
      select('Heading', titles, plan.title, (title) => ({
        title,
        // One column is not both.
        ...(plan.body !== undefined && plan.body !== title ? { body: plan.body } : {}),
      })),
      select(
        'Text under it',
        [
          ...(plan.bodyOptional === true ? [{ name: '', label: 'None' }] : []),
          ...bodies.filter((field) => field.name !== plan.title),
        ],
        plan.body,
        (body) => ({
          ...(plan.title !== undefined ? { title: plan.title } : {}),
          ...(body !== '' ? { body } : {}),
        }),
      ),
    );
  }
  if (plan.refused !== undefined) status.append(el('p', 'error', plan.refused));
  else status.append(...recordFormSaid(plan).map((line) => el('p', 'muted', line)));
  const go = el(
    'button',
    undefined,
    into === 'sections' ? 'Turn into sections' : 'Turn into a table',
  );
  go.type = 'button';
  go.addEventListener('click', () => {
    host.change(chosen());
  });
  // What is in the way is said in its place.
  actions.append(...(plan.refused === undefined ? [go] : []), cancel);
  form.append(status, actions);
  return [form];
}

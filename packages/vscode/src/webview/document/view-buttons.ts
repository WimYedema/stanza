import type { PathLevel } from '@stanza/editor';
import { readViewBlock } from '@stanza/format';
import type { DataSetView } from '../../shared/protocol.js';
import { setLabel } from './data-sections.js';
import type { ViewAction, ViewButton } from './toolbar.js';
import { filterValues, type ViewFormHost } from './view-form.js';

/**
 * What the buttons of the top bar do for the selected view (ADR 0200): Unlock or Lock, the places
 * of its columns, filter and sort in the Properties tab, and its data in the data editor. A button
 * that cannot be used says why.
 */
export interface ViewButtonsHost {
  /** The view that is selected, as a level of the path. */
  readonly level: PathLevel | undefined;
  /** The catalogued sets of the project, by name. */
  readonly sets: ReadonlyMap<string, DataSetView>;
  readonly lock: (id: string) => ViewFormHost['lock'];
  /** Shows the Properties tab with the focus on the first control that matches. */
  readonly show: (selector: string) => void;
  readonly openData: (set: string) => void;
}

/** Where each part of a view is in its form. */
const PLACES = {
  columns: { title: 'Choose the columns', selector: '.inspector-view-fields input' },
  filter: { title: 'Choose which rows to show', selector: '.inspector-view-filter input' },
  sort: {
    title: 'Choose the order of the rows',
    selector: '.inspector-view-sort :is(select, button)',
  },
} as const;

export function viewAction(button: ViewButton, host: ViewButtonsHost): ViewAction | undefined {
  const { level } = host;
  if (level?.view === undefined) return undefined;
  const off = (title: string): ViewAction => ({ title, off: true, run: () => undefined });
  const name = readViewBlock(level.view.text).view?.data;
  if (name === undefined) return off('The YAML of this table cannot be read');
  const set = host.sets.get(name);
  if (set === undefined) return off(`The project has no list ${name}`);
  if (button === 'lock') {
    // A block without an ID is named by its YAML, as where it is drawn.
    const lock = host.lock(level.id ?? level.view.text);
    if (lock === undefined) return off('This table is not drawn yet');
    return {
      label: lock.unlocked ? 'Lock' : 'Unlock',
      title: lock.title,
      off: lock.off,
      run: lock.toggle,
    };
  }
  if (button === 'data') {
    return {
      title: `Open ${setLabel(name)} in the data editor`,
      off: false,
      run: () => {
        host.openData(name);
      },
    };
  }
  if (button === 'filter' && !set.type.fields.some((each) => filterValues(each) !== undefined)) {
    return off('No column has a list of values, or yes and no, to choose rows by');
  }
  const { title, selector } = PLACES[button];
  return {
    title: `${title}, in the Properties tab`,
    off: false,
    run: () => {
      host.show(selector);
    },
  };
}

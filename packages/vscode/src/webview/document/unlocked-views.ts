import { KEY_FIELD_NAME, isEmptyValue, readFieldValue, viewColumns } from '@stanza/core';
import type { ShownRecordName } from '@stanza/core';
import {
  VIEW_LOCK_CLASS,
  VIEW_UNLOCKED_CLASS,
  type ViewByHand,
  type ViewSurroundings,
} from '@stanza/editor';
import { readViewBlock } from '@stanza/format';
import type {
  DataPlaceView,
  DataSetView,
  RecordFieldView,
  RecordSourceView,
  RecordValueOutcome,
  RecordValueView,
  WebviewMessage,
} from '../../shared/protocol.js';
import { el } from '../shared/dom.js';
import { fieldControl, fieldProblem, type FieldControl } from '../shared/field-control.js';
import { setLabel } from './data-sections.js';
import type { ViewFormHost } from './view-form.js';
import type { HeldRows } from './views.js';

/**
 * Changing the data of a view on the page (ADR 0191): a view is locked until the author unlocks it,
 * and then its cells open with the control of their field, and each value goes to the host, which
 * writes it where its record is. Which views are unlocked is state of the editor alone; the file
 * says nothing of it. A row stays in its place till the view is locked.
 */
export interface UnlockedViewsHost {
  /** The catalogued sets of the project, by name. */
  readonly sets: () => ReadonlyMap<string, DataSetView>;
  /** Every set, for the keys that a reference can name. */
  readonly allSets: () => readonly DataSetView[];
  /** Whether a record is in this document, whose own undo then takes a change back. */
  readonly isOwn: (source: RecordSourceView) => boolean;
  readonly editable: () => boolean;
  readonly send: (message: WebviewMessage) => void;
  /** Says something to a screen reader alone. */
  readonly heard: (text: string) => void;
  readonly say: (text: string) => void;
  /** Says something with a button that does something about it. */
  readonly offer: (text: string, label: string, title: string, act: () => void) => void;
  /** Gives the focus back to the editor. */
  readonly back: () => void;
  /** A view was unlocked or locked. */
  readonly changed: () => void;
}

/** A cell by what it shows, which stays when the table is drawn again. */
type Place = { readonly record: string; readonly field: string } | { readonly group: number };

/** A cell of the table that the keys go to; a merged cell is in each of the rows it spans. */
interface Slot {
  readonly cell: HTMLTableCellElement;
  readonly place: Place;
  /** The record it shows, or the first one of a group. */
  readonly record: ShownRecordName;
  /** Why it cannot be changed here; the field when it can. */
  readonly field: RecordFieldView | string;
}

/** A value changed in the view, with what takes it back. */
interface Change {
  readonly record: ShownRecordName;
  readonly field: RecordFieldView;
  /** The value as it was written before, and as it was read. */
  readonly was: RecordValueView;
  readonly read: RecordValueView;
  readonly value: RecordValueView;
  readonly own: boolean;
}

interface OpenCell {
  readonly place: Place;
  readonly record: ShownRecordName;
  readonly field: RecordFieldView;
  readonly control: FieldControl;
  /** What the control had when it was opened, and the value of the record then. */
  readonly initial: RecordValueView;
  readonly seen: RecordValueView;
  problem?: string;
}

/** A change on its way to the host. */
interface Sent {
  readonly session: Session;
  readonly kind: 'do' | 'undo' | 'redo';
  readonly change: Omit<Change, 'own'>;
  /** The cell it was typed in, which opens again when it is refused. */
  readonly from?: OpenCell;
}

interface Note {
  readonly text: string;
  /** The record that Open shows. */
  readonly record?: ShownRecordName;
  readonly undo?: true;
}

/** An unlocked view, for as long as it is. */
interface Session {
  readonly set: string;
  /** The YAML whose rows are held. */
  text: string;
  held: readonly ShownRecordName[];
  /** The records that were changed in it. */
  readonly touched: Set<string>;
  slots: readonly (readonly Slot[])[];
  active?: Place;
  /** The column the arrow keys go up and down in, through the row above a group. */
  column: number;
  open?: OpenCell;
  note?: Note;
  done: Change[];
  undone: Change[];
  /** Whether the focus is in it, also while the table is drawn again. */
  focused: boolean;
  places?: readonly DataPlaceView[];
  listed: boolean;
  /** Undo or redo asked for while a change was on its way. */
  readonly waiting: ('undo' | 'redo')[];
}

const isBeside = (a: Place, b: Place): boolean =>
  'group' in a
    ? 'group' in b && a.group === b.group
    : 'record' in b && a.record === b.record && a.field === b.field;

const same = (a: RecordValueView, b: RecordValueView): boolean =>
  JSON.stringify([a].flat().filter((item) => item !== '')) ===
  JSON.stringify([b].flat().filter((item) => item !== ''));

/** The file of a path, for a line that names it. */
const fileOf = (path: string): string => path.split('/').at(-1) ?? path;

/** Keeps a key from VS Code, which takes those that come through to the window. */
function take(event: KeyboardEvent): void {
  event.preventDefault();
  event.stopPropagation();
}

function button(text: string, title: string, run: () => void): HTMLButtonElement {
  const made = el('button', undefined, text);
  made.type = 'button';
  made.title = title;
  // The focus stays where it is, and the editor does not take the click as one in its text.
  made.addEventListener('mousedown', (event) => {
    event.preventDefault();
  });
  made.addEventListener('click', run);
  return made;
}

/** The keys that more than one record has, which name none of them. */
const sharedKeys = new WeakMap<DataSetView, ReadonlySet<string>>();
function shared(set: DataSetView): ReadonlySet<string> {
  const known = sharedKeys.get(set);
  if (known !== undefined) return known;
  const once = new Set<string>();
  const more = new Set<string>();
  for (const { key } of set.records) {
    if (key === undefined) continue;
    if (once.has(key)) more.add(key);
    once.add(key);
  }
  sharedKeys.set(set, more);
  return more;
}

/** What names a record: its key, or its place when it has none of its own. */
const idOf = (set: DataSetView, { key, place }: ShownRecordName): string =>
  key === undefined || shared(set).has(key) ? `#${String(place)}` : `=${key}`;

/** Why the data of a set cannot be changed in Stanza, when it cannot. */
function foreignReason({ foreign }: DataSetView): string | undefined {
  if (foreign === undefined) return undefined;
  return foreign.file === undefined
    ? 'These come from Git, so they cannot be changed here.'
    : `These come from ${fileOf(foreign.file)}, which another tool writes.`;
}

export class UnlockedViews {
  /** The views on the page as last drawn, by the name of their block. */
  private readonly views = new Map<string, ViewByHand>();
  private readonly sessions = new Map<string, Session>();
  private readonly sent = new Map<number, Sent>();
  private requests = 0;

  constructor(private readonly host: UnlockedViewsHost) {}

  /** Another document is shown: every view is locked. */
  clear(): void {
    this.views.clear();
    this.sessions.clear();
    this.sent.clear();
  }

  /** Whether the focus is in an unlocked view. */
  hasFocus(): boolean {
    return [...this.sessions.values()].some((session) => session.focused);
  }

  /** The rows that stay in their places, for the drawing of the view. */
  heldRows(id: string, text: string): HeldRows | undefined {
    const session = this.sessions.get(id);
    const set = session === undefined ? undefined : this.host.sets().get(session.set);
    if (session === undefined || set === undefined || session.text !== text) return undefined;
    return { records: session.held, changed: (record) => session.touched.has(idOf(set, record)) };
  }

  /** The button of the inspector for the view of a block. */
  lockOf(id: string): ViewFormHost['lock'] {
    const view = this.views.get(id);
    const set = view === undefined ? undefined : this.host.sets().get(view.drawn.data ?? '');
    if (set === undefined) return undefined;
    const reason = foreignReason(set);
    return {
      unlocked: this.sessions.has(id),
      title: reason ?? this.lockTitle(id, set),
      off: reason !== undefined || !this.host.editable(),
      toggle: () => {
        this.toggle(id);
      },
    };
  }

  /** Unlocks or locks the view of a block, and says whether there is one. */
  toggle(id: string | undefined): boolean {
    const view = id === undefined ? undefined : this.views.get(id);
    const set = view === undefined ? undefined : this.host.sets().get(view.drawn.data ?? '');
    if (id === undefined || view === undefined || set === undefined) return false;
    if (this.sessions.has(id)) this.lock(id);
    else this.unlock(id, set);
    return true;
  }

  /** Text was typed on a selected view: it changes nothing, and the author reads what would. */
  typedOn(id: string): void {
    const view = this.views.get(id);
    const set = view === undefined ? undefined : this.host.sets().get(view.drawn.data ?? '');
    if (set === undefined) return;
    if (this.sessions.has(id)) {
      this.focus(id);
      return;
    }
    const reason = foreignReason(set);
    const shows = `This table shows ${setLabel(set.name)}.`;
    if (reason !== undefined) this.host.say(`${shows} ${reason}`);
    else {
      this.host.offer(
        `${shows} Unlock it to change them here.`,
        'Unlock',
        this.lockTitle(id, set),
        () => {
          if (!this.sessions.has(id)) this.toggle(id);
        },
      );
    }
  }

  /** Takes the places that show a set, for the line above each unlocked view of it. */
  found(message: {
    readonly set: string;
    readonly view?: string;
    readonly places: readonly DataPlaceView[];
  }): void {
    for (const [id, session] of this.sessions) {
      if (session.set !== message.set || this.blockId(id) !== message.view) continue;
      const first = session.places === undefined;
      session.places = message.places;
      this.redraw(id);
      if (first) this.host.heard(`Unlocked. ${this.aboutPlaces(session)}`);
    }
  }

  /** Takes what came of a change; the data it left is drawn already. */
  answered(request: number, result: RecordValueOutcome): void {
    const sent = this.sent.get(request);
    this.sent.delete(request);
    if (sent === undefined) return;
    const { session, kind, change } = sent;
    const id = [...this.sessions].find(([, each]) => each === session)?.[0];
    const what = `${change.field.label} of ${this.nameOf(session.set, change.record)}`;
    if (result.outcome === 'changed') {
      const undone = kind === 'undo';
      const made: Change = {
        ...change,
        // What the first change found stays what undo gives back.
        was: kind === 'do' ? result.was : change.was,
        own: result.own,
      };
      (undone ? session.undone : session.done).push(made);
      if (kind === 'do') session.undone = [];
      const where = result.own ? 'this document' : fileOf(result.path);
      const unsaved = result.own || result.saved ? '' : ' Not saved yet: it has other changes.';
      this.note(id, session, {
        text: `${undone ? `Undone: ${what}.` : `Changed ${what} in ${where}.`}${unsaved}`,
        record: change.record,
        ...(undone || result.own ? {} : { undo: true }),
      });
    } else {
      const label = this.host.sets().get(session.set)?.type.label ?? 'record';
      const text =
        result.stale !== true
          ? result.message
          : kind === 'do'
            ? `This ${label} has changed since the table was drawn.`
            : `${what} was changed again elsewhere, so it was not ${kind === 'undo' ? 'undone' : 'made again'}.`;
      if (kind !== 'do' && result.stale !== true) {
        // Nothing was written, so it can be tried again.
        (kind === 'undo' ? session.done : session.undone).push({ ...change, own: false });
      }
      if (sent.from !== undefined && result.stale !== true && session.open === undefined) {
        session.open = { ...sent.from, problem: text };
        session.active = sent.from.place;
      }
      if (id === undefined) this.host.say(text);
      else this.note(id, session, { text, record: change.record });
    }
    const next = id === undefined ? undefined : session.waiting.shift();
    if (id !== undefined && next !== undefined) this.takeBack(id, session, next);
  }

  /** What stands around the table of a view, and what its cells do when it is unlocked. */
  controls(view: ViewByHand): ViewSurroundings {
    const { id, drawn, root } = view;
    this.views.set(id, view);
    const set = this.host.sets().get(drawn.data ?? '');
    let session = this.sessions.get(id);
    if (session !== undefined && (set?.name !== session.set || set.foreign !== undefined)) {
      this.sessions.delete(id);
      session = undefined;
    }
    root.classList.toggle(VIEW_UNLOCKED_CLASS, session !== undefined);
    if (set === undefined) return {};
    if (session === undefined) {
      const bar = el('div', 'stanza-view-locked');
      bar.contentEditable = 'false';
      bar.append(this.lockButton(id, set, view.editable));
      return { above: bar };
    }

    session.text = view.shown;
    session.held =
      drawn.record === undefined
        ? drawn.rows.flatMap(({ record }) => record ?? [])
        : [drawn.record];
    session.slots = this.slotsOf(view, set);
    this.wire(view, set, session);
    const above = this.bar(id, set, session, view.editable);
    const below = this.below(set, session, id);
    for (const line of [above, ...below]) {
      line.addEventListener('keydown', (event) => {
        this.historyKey(id, session, event);
      });
    }
    return { above, below };
  }

  private lockTitle(id: string, set: DataSetView): string {
    return this.sessions.has(id)
      ? 'Stop changing the data from this table, and draw it anew'
      : `Change the ${setLabel(set.name)} from this table`;
  }

  private lockButton(id: string, set: DataSetView, editable: boolean): HTMLButtonElement {
    const reason = foreignReason(set);
    const made = button(
      this.sessions.has(id) ? 'Lock' : 'Unlock',
      reason ?? this.lockTitle(id, set),
      () => {
        this.toggle(id);
      },
    );
    made.classList.add(VIEW_LOCK_CLASS);
    // It is not disabled, since a disabled button shows no tooltip to the keyboard.
    if (reason !== undefined) made.setAttribute('aria-disabled', 'true');
    else made.disabled = !editable;
    return made;
  }

  /** The ID of the block, or none when it is named by its YAML. */
  private blockId(id: string): string | undefined {
    return id === this.views.get(id)?.saved ? undefined : id;
  }

  private unlock(id: string, set: DataSetView): void {
    const reason = foreignReason(set);
    if (reason !== undefined) {
      this.host.say(reason);
      return;
    }
    if (!this.host.editable()) return;
    const view = this.views.get(id);
    this.sessions.set(id, {
      set: set.name,
      text: '',
      held: [],
      touched: new Set(),
      slots: [],
      column: 0,
      done: [],
      undone: [],
      focused: false,
      listed: false,
      waiting: [],
    });
    view?.select();
    this.redraw(id);
    this.focus(id);
    const block = this.blockId(id);
    this.host.send({
      type: 'find-data-places',
      set: set.name,
      ...(block !== undefined ? { view: block } : {}),
    });
    this.host.changed();
  }

  /** Locks a view and draws it anew, unless a cell holds a value that does not fit. */
  private lock(id: string): void {
    const session = this.sessions.get(id);
    if (session === undefined) return;
    if (!this.commit(id, session)) {
      this.restore(id);
      return;
    }
    this.sessions.delete(id);
    this.redraw(id);
    if (session.focused) {
      this.views.get(id)?.select();
      this.host.back();
    }
    this.host.heard('Locked.');
    this.host.changed();
  }

  private redraw(id: string): void {
    this.views.get(id)?.redraw();
  }

  private note(id: string | undefined, session: Session, note: Note): void {
    session.note = note;
    this.host.heard(note.text);
    if (id === undefined) return;
    this.redraw(id);
    this.restore(id);
  }

  /** The record of a set as it is now. */
  private recordOf(
    set: DataSetView,
    record: ShownRecordName,
  ): DataSetView['records'][number] | undefined {
    const { key, place } = record;
    if (key !== undefined && !shared(set).has(key)) {
      return set.records.find((each) => each.key === key);
    }
    const at = set.records[place - 1];
    return at?.key === key ? at : undefined;
  }

  /** What a message calls a record: its key when it has a field for one, or else what it shows. */
  private nameOf(name: string, record: ShownRecordName): string {
    const set = this.host.sets().get(name);
    if (set?.type.key !== undefined && record.key !== undefined) return record.key;
    const values = set === undefined ? undefined : this.recordOf(set, record)?.values;
    const shown = values?.[set?.type.shows ?? 'title'];
    return typeof shown === 'string' && shown !== '' ? shown : `row ${String(record.place)}`;
  }

  /** The cells of the table in rows and columns. */
  private slotsOf({ drawn, rows, groups, shown }: ViewByHand, set: DataSetView): Slot[][] {
    const { view } = readViewBlock(shown);
    if (view === undefined) return [];
    const fields = viewColumns(view, set.type).map((name) => this.changeable(name, set));
    const names = viewColumns(view, set.type);
    const slot = (
      cell: HTMLTableCellElement | undefined,
      record: ShownRecordName,
      index: number,
    ): Slot[] => {
      const name = names[index];
      const field = fields[index];
      return cell === undefined || name === undefined || field === undefined
        ? []
        : [{ cell, record, field, place: { record: idOf(set, record), field: name } }];
    };
    if (drawn.layout === 'key-value') {
      const { record } = drawn;
      if (record === undefined) return [];
      return rows.map(({ cells }, index) => slot(cells[1], record, index));
    }
    const grouped = view.group === undefined ? '' : view.group.field;
    const label = set.type.fields.find((each) => each.name === grouped)?.label ?? grouped;
    const field = `This table is grouped by ${label}. Change it where the ${set.type.label} is.`;
    const made: Slot[][] = [];
    let left = 0;
    let group = -1;
    for (const [place, { cells }] of rows.entries()) {
      const record = drawn.rows[place]?.record;
      if (record === undefined) continue;
      const line = cells.flatMap((cell, index) => slot(cell, record, index));
      if (left === 0 && drawn.group !== undefined) {
        group += 1;
        left = drawn.group.groups[group]?.rows ?? 0;
        const cell = groups[group];
        if (cell !== undefined && drawn.group.as === 'rows') {
          made.push([{ cell, record, field, place: { group } }]);
        }
      }
      left -= 1;
      const beside = drawn.group?.as === 'cells' ? groups[group] : undefined;
      made.push(
        beside === undefined ? line : [{ cell: beside, record, field, place: { group } }, ...line],
      );
    }
    return made;
  }

  /** The field when it can be changed in a cell, or why it cannot. */
  private changeable(name: string, { type }: DataSetView): RecordFieldView | string {
    const field = type.fields.find((each) => each.name === name);
    const where = `where the ${type.label} is`;
    if (field === undefined || name === type.key || name === KEY_FIELD_NAME) {
      return `Change ${field === undefined ? 'a key' : `the ${field.label}`} ${where}, since references use it.`;
    }
    const { type: held } = field;
    if (held.kind === 'rich-text' || (held.kind === 'list' && held.of.kind === 'rich-text')) {
      return `This text has paragraphs. Change it ${where}.`;
    }
    if (field.builtIn === true) return `This is a property of the document. Change it ${where}.`;
    return field;
  }

  private bar(id: string, set: DataSetView, session: Session, editable: boolean): HTMLElement {
    const bar = el('div', 'stanza-view-bar');
    bar.contentEditable = 'false';
    const text = el('span', undefined, `You are changing the ${setLabel(set.name)} themselves.`);
    const { places = [] } = session;
    bar.append(text);
    if (places.length > 0) {
      const count = button(
        `${String(places.length)} other ${places.length === 1 ? 'place' : 'places'}`,
        'Show where else they show',
        () => {
          const { root } = this.views.get(id) ?? {};
          const onIt = count === count.ownerDocument.activeElement;
          session.listed = !session.listed;
          this.redraw(id);
          if (onIt) root?.querySelector<HTMLElement>('[aria-expanded]')?.focus();
          else this.restore(id);
        },
      );
      count.className = 'stanza-view-link';
      count.setAttribute('aria-expanded', String(session.listed));
      const also = el('span', undefined, 'They also show in ');
      also.append(count, '.');
      bar.append(also);
    }
    bar.append(this.lockButton(id, set, editable));
    if (places.length > 0 && session.listed) {
      const list = el('ul');
      for (const place of places) {
        const { kind, path, nodeId, name } = place;
        const what =
          kind === 'reference' ? 'Text' : name === undefined ? 'A table' : `The table "${name}"`;
        const link = button(`${what} in ${path}`, `Open it in ${path}`, () => {
          this.host.send({
            type: 'open-record',
            path,
            ...(nodeId !== undefined ? { nodeId } : {}),
          });
        });
        link.className = 'stanza-view-link';
        const item = el('li');
        item.append(link);
        list.append(item);
      }
      bar.append(list);
    }
    return bar;
  }

  /** The words of the line above the table, for a screen reader. */
  private aboutPlaces({ set, places = [] }: Session): string {
    const about = `You are changing the ${setLabel(set)} themselves.`;
    if (places.length === 0) return about;
    return `${about} They also show in ${String(places.length)} other ${places.length === 1 ? 'place' : 'places'}.`;
  }

  private below(set: DataSetView, session: Session, id: string): HTMLElement[] {
    const { note } = session;
    if (note === undefined) return [];
    const line = el('div', 'stanza-view-by-hand');
    line.contentEditable = 'false';
    line.append(el('span', undefined, note.text));
    if (note.undo === true) {
      line.append(
        button('Undo', 'Take this change back', () => {
          this.takeBack(id, session, 'undo');
        }),
      );
    }
    const source = note.record === undefined ? undefined : this.recordOf(set, note.record)?.source;
    if (source !== undefined) {
      line.append(
        button('Open', `Open it in ${source.path}`, () => {
          this.host.send({ type: 'open-record', ...source });
        }),
      );
    }
    return [line];
  }

  /** Gives the cells of a table that was just drawn their places, their marks and their events. */
  private wire(view: ViewByHand, set: DataSetView, session: Session): void {
    const { id, table, drawn, rows, root } = view;
    table.setAttribute('role', 'grid');
    const slots = session.slots.flat();
    if (session.open !== undefined && this.slotAt(session, session.open.place) === undefined) {
      // Its row is gone, and what was typed has no place to go.
      delete session.open;
      session.note = {
        text: `This ${set.type.label} has changed since the table was drawn.`,
      };
      this.host.heard(session.note.text);
    }
    if (session.active === undefined || this.slotAt(session, session.active) === undefined) {
      const first =
        slots.find(({ field }) => typeof field !== 'string') ??
        slots.find(({ place }) => 'record' in place);
      if (first === undefined) delete session.active;
      else session.active = first.place;
    }
    for (const slot of slots) {
      slot.cell.tabIndex = -1;
      if (typeof slot.field === 'string') slot.cell.setAttribute('aria-readonly', 'true');
    }
    const active = session.active === undefined ? undefined : this.slotAt(session, session.active);
    if (active !== undefined) active.cell.tabIndex = 0;

    for (const { session: from, change } of this.sent.values()) {
      if (from !== session) continue;
      const place = { record: idOf(set, change.record), field: change.field.name };
      const cell = this.slotAt(session, place)?.cell;
      const paragraph = cell?.querySelector('p') ?? cell;
      if (cell === undefined || paragraph == null) continue;
      // Till the data comes, the cell shows what was typed.
      paragraph.textContent = [change.value].flat().join(', ');
      cell.setAttribute('aria-busy', 'true');
    }
    if (session.open !== undefined) this.drawOpen(session, session.open);
    for (const [index, { drift }] of drawn.rows.entries()) {
      const row = rows[index]?.row;
      const first = row?.querySelector('td');
      if (drift === undefined || row === undefined || first == null) continue;
      const mark = el('span', 'stanza-view-drift', drift === 'leaves' ? '×' : '↕');
      mark.title = `${drift === 'leaves' ? 'Leaves this table' : 'Moves'} when you lock it`;
      mark.setAttribute('role', 'img');
      mark.setAttribute('aria-label', mark.title);
      first.classList.add('stanza-view-drifts');
      first.prepend(mark);
    }

    table.addEventListener('mousedown', (event) => {
      this.pressed(id, session, event);
    });
    table.addEventListener('keydown', (event) => {
      this.key(id, session, event);
    });
    table.addEventListener('focusin', () => {
      session.focused = true;
    });
    table.addEventListener('focusout', ({ target }) => {
      setTimeout(() => {
        // The table was drawn again, which gives the focus back itself.
        if (!(target instanceof Node) || !target.isConnected) return;
        if (this.sessions.get(id) !== session) return;
        const now = root.ownerDocument.activeElement;
        session.focused = root.contains(now);
        const cell = session.open && this.slotAt(session, session.open.place)?.cell;
        if (cell !== undefined && !cell.contains(now)) {
          this.commit(id, session);
          this.restore(id);
        }
      }, 0);
    });
    if (session.focused) {
      queueMicrotask(() => {
        this.restore(id);
      });
    }
  }

  private slotAt(session: Session, place: Place): Slot | undefined {
    return session.slots.flat().find((slot) => isBeside(slot.place, place));
  }

  /** Puts the control of the open cell in it, with what is wrong with its value. */
  private drawOpen(session: Session, open: OpenCell): void {
    const cell = this.slotAt(session, open.place)?.cell;
    if (cell === undefined) return;
    const { element } = open.control;
    element.setAttribute('aria-label', open.field.label);
    cell.classList.add('stanza-view-open');
    cell.replaceChildren(element);
    if (open.problem === undefined) {
      element.removeAttribute('aria-invalid');
      return;
    }
    element.setAttribute('aria-invalid', 'true');
    cell.append(el('div', 'stanza-view-unfit', open.problem));
  }

  /** Puts the focus on the cell where it was, or in its control, when it is in this view. */
  private restore(id: string): void {
    const session = this.sessions.get(id);
    if (session?.focused !== true) return;
    const view = this.views.get(id);
    const place = session.open?.place ?? session.active;
    const cell = place === undefined ? undefined : this.slotAt(session, place)?.cell;
    if (view === undefined || cell === undefined) return;
    const now = view.root.ownerDocument.activeElement;
    // On a button of the view it stays there.
    if (view.root.contains(now) && !view.table.contains(now)) return;
    if (session.open !== undefined && cell !== now && cell.contains(now)) return;
    (session.open === undefined ? cell : this.focusable(session.open)).focus();
  }

  private focusable({ control: { element } }: OpenCell): HTMLElement {
    return element.matches('input, select, textarea')
      ? element
      : (element.querySelector<HTMLElement>('input') ?? element);
  }

  /** Goes into the view, to the cell where the author was. */
  private focus(id: string): void {
    const session = this.sessions.get(id);
    if (session?.active === undefined) return;
    session.focused = true;
    this.activate(session, session.active);
    if (session.open !== undefined) this.focusable(session.open).focus();
  }

  private activate(session: Session, place: Place): void {
    for (const { cell } of session.slots.flat()) cell.tabIndex = -1;
    session.active = place;
    const cell = this.slotAt(session, place)?.cell;
    if (cell === undefined) return;
    cell.tabIndex = 0;
    cell.focus();
    session.focused = true;
  }

  private pressed(id: string, session: Session, event: MouseEvent): void {
    if (event.button !== 0 || !(event.target instanceof Element)) return;
    const pressed = event.target.closest('td, th');
    const slot = session.slots.flat().find(({ cell }) => cell === pressed);
    if (slot === undefined) return;
    if (session.open !== undefined && isBeside(session.open.place, slot.place)) return;
    event.preventDefault();
    if (!this.commit(id, session)) {
      this.restore(id);
      return;
    }
    this.views.get(id)?.select();
    this.activate(session, slot.place);
    // The table can be drawn again between two clicks, so a double click is counted here.
    if (event.detail >= 2) this.openCell(id, session);
  }

  /** Opens the cell where the author is, with what was typed on it, or says why it stays shut. */
  private openCell(id: string, session: Session, typed?: string): void {
    const slot = session.active === undefined ? undefined : this.slotAt(session, session.active);
    const set = this.host.sets().get(session.set);
    if (slot === undefined || set === undefined) return;
    const { field, place, record } = slot;
    if (typeof field === 'string') {
      this.note(id, session, { text: field, record });
      return;
    }
    const seen = this.recordOf(set, record)?.values[field.name] ?? '';
    const control = this.controlOf(field, seen);
    session.open = { place, record, field, control, initial: control.read(), seen };
    this.drawOpen(session, session.open);
    const input = this.focusable(session.open);
    if (typed !== undefined) {
      if (input instanceof HTMLSelectElement) {
        const start = typed.toLowerCase();
        const choice = [...input.options].find(({ value }) =>
          typed === '' ? value === '' : value.toLowerCase().startsWith(start),
        );
        if (choice !== undefined) input.value = choice.value;
      } else if (input instanceof HTMLInputElement && input.type !== 'checkbox') {
        input.value = typed;
      }
    }
    input.focus();
    if (typed === undefined && input instanceof HTMLInputElement && input.type !== 'checkbox') {
      input.select();
    }
  }

  private controlOf(field: RecordFieldView, value: RecordValueView): FieldControl {
    const { type } = field;
    const keys =
      type.kind !== 'reference'
        ? []
        : this.host
            .allSets()
            .filter((set) => set.type.name === type.to)
            .flatMap((set) => set.records.flatMap(({ key }) => key ?? []));
    return fieldControl(field, value, [...new Set(keys)]);
  }

  /** Keeps what the open cell has, and says whether it is shut: not when its value does not fit. */
  private commit(id: string, session: Session): boolean {
    const { open } = session;
    const set = this.host.sets().get(session.set);
    if (open === undefined || set === undefined) return true;
    const { field, record, seen } = open;
    const value = open.control.read();
    if (same(value, open.initial)) {
      this.shut(id, session);
      return true;
    }
    const read = isEmptyValue(value) ? undefined : readFieldValue(field.type, value);
    const problem = fieldProblem(field, value)?.message;
    if (problem !== undefined || read?.ok === false) {
      open.problem = problem ?? '';
      this.drawOpen(session, open);
      this.host.heard(open.problem);
      return false;
    }
    const kept: RecordValueView =
      read?.ok === true ? read.value : field.type.kind === 'list' ? [] : '';
    if (!same(kept, seen)) {
      const change = { record, field, was: seen, read: seen, value: kept };
      this.write(session, 'do', change, set, open);
    }
    this.shut(id, session);
    return true;
  }

  private shut(id: string, session: Session): void {
    delete session.open;
    this.redraw(id);
    this.restore(id);
  }

  private write(
    session: Session,
    kind: Sent['kind'],
    change: Omit<Change, 'own'>,
    set: DataSetView,
    from?: OpenCell,
  ): void {
    this.requests += 1;
    const request = this.requests;
    const { record, field, was, read, value } = change;
    this.sent.set(request, { session, kind, change, ...(from !== undefined ? { from } : {}) });
    session.touched.add(idOf(set, record));
    this.host.send({
      type: 'change-record-value',
      change: {
        request,
        set: set.name,
        record: { ...record, of: set.records.length },
        field: field.name,
        value: kind === 'undo' ? was : value,
        seen: kind === 'undo' ? value : read,
        ...(kind === 'undo' ? { undo: true as const } : {}),
      },
    });
  }

  /** Takes the last change made in the view back, or makes the last one taken back again. */
  private takeBack(id: string, session: Session, kind: 'undo' | 'redo'): void {
    const set = this.host.sets().get(session.set);
    if (set === undefined) return;
    if ([...this.sent.values()].some((each) => each.session === session)) {
      session.waiting.push(kind);
      return;
    }
    const change = (kind === 'undo' ? session.done : session.undone).pop();
    if (change === undefined) {
      this.note(id, session, {
        text:
          kind === 'undo'
            ? 'Nothing left to undo in this table.'
            : 'Nothing left to redo in this table.',
      });
      return;
    }
    const { own, ...rest } = change;
    if (!own) this.write(session, kind, rest, set);
  }

  /** Whether undo here is the undo of the document, since the data is in it. */
  private isOfDocument(session: Session, kind: 'undo' | 'redo'): boolean {
    const last = (kind === 'undo' ? session.done : session.undone).at(-1);
    if (last !== undefined) return last.own;
    const records = this.host.sets().get(session.set)?.records ?? [];
    return (
      records.length > 0 &&
      records.every(({ source }) => source !== undefined && this.host.isOwn(source))
    );
  }

  /** Undo and redo in the view, and whether the key was one of them. */
  private historyKey(id: string, session: Session, event: KeyboardEvent): boolean {
    const key = event.key.toLowerCase();
    if ((!event.ctrlKey && !event.metaKey) || event.altKey || (key !== 'z' && key !== 'y')) {
      return false;
    }
    const kind = key === 'y' || event.shiftKey ? 'redo' : 'undo';
    const { open } = session;
    if (open === undefined && this.isOfDocument(session, kind)) {
      // The key goes on to VS Code. What the document takes back can be made again there.
      const change = (kind === 'undo' ? session.done : session.undone).pop();
      if (change !== undefined) (kind === 'undo' ? session.undone : session.done).push(change);
      delete session.note;
      return true;
    }
    take(event);
    if (open === undefined) {
      this.takeBack(id, session, kind);
      return true;
    }
    // In an open cell it brings back what was there.
    const { place, record, field, initial, seen } = open;
    const control = this.controlOf(field, seen);
    session.open = { place, record, field, initial, seen, control };
    this.drawOpen(session, session.open);
    this.focusable(session.open).focus();
    return true;
  }

  private key(id: string, session: Session, event: KeyboardEvent): void {
    if (event.isComposing || this.historyKey(id, session, event)) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const taken = (): void => {
      take(event);
    };
    if (session.open !== undefined) this.keyInOpen(id, session, session.open, event, taken);
    else if (event.target instanceof HTMLTableCellElement) {
      this.keyOnCell(id, session, event, taken);
    }
  }

  private keyInOpen(
    id: string,
    session: Session,
    open: OpenCell,
    event: KeyboardEvent,
    taken: () => void,
  ): void {
    switch (event.key) {
      case 'Enter':
        taken();
        if (!this.commit(id, session)) this.restore(id);
        return;
      case 'Escape':
        taken();
        this.shut(id, session);
        return;
      case 'Tab': {
        const inputs = [...open.control.element.querySelectorAll('input')];
        const at = inputs.findIndex((input) => input === event.target);
        // Between the boxes of a list of choices the browser goes on itself.
        if (at >= 0 && inputs[at + (event.shiftKey ? -1 : 1)] !== undefined) return;
        taken();
        if (!this.commit(id, session)) this.restore(id);
        else this.step(session, event.shiftKey ? -1 : 1);
        return;
      }
    }
  }

  /** Goes to the next or the previous cell in the order of reading, and says whether there is one. */
  private step(session: Session, by: 1 | -1): boolean {
    const { active } = session;
    const cells = [...new Map(session.slots.flat().map((slot) => [slot.cell, slot])).values()];
    const at = cells.findIndex(({ place }) => active !== undefined && isBeside(place, active));
    const next = cells[at + by];
    if (at < 0 || next === undefined) return false;
    this.activate(session, next.place);
    return true;
  }

  private keyOnCell(id: string, session: Session, event: KeyboardEvent, taken: () => void): void {
    const { key } = event;
    const { slots, active } = session;
    if (active === undefined) return;
    const row = slots.findIndex((line) => line.some(({ place }) => isBeside(place, active)));
    const line = slots[row] ?? [];
    const column = line.findIndex(({ place }) => isBeside(place, active));
    if (line.length > 1) session.column = column;
    const go = (slot: Slot | undefined): void => {
      taken();
      if (slot !== undefined) this.activate(session, slot.place);
    };
    /** The cell in this column of the next row that shows something else. */
    const beyond = (by: 1 | -1): Slot | undefined => {
      for (let at = row + by; at >= 0 && at < slots.length; at += by) {
        const to = slots[at] ?? [];
        const slot = to[Math.min(session.column, to.length - 1)];
        if (slot !== undefined && !isBeside(slot.place, active)) return slot;
      }
      return undefined;
    };
    switch (key) {
      case 'ArrowRight':
        go(line[column + 1]);
        return;
      case 'ArrowLeft':
        go(line[column - 1]);
        return;
      case 'ArrowDown':
        go(beyond(1));
        return;
      case 'ArrowUp':
        go(beyond(-1));
        return;
      case 'Home':
        go(line[0]);
        return;
      case 'End':
        go(line.at(-1));
        return;
      case 'Tab':
        // At the ends the browser goes on, to the buttons of the view.
        if (this.step(session, event.shiftKey ? -1 : 1)) taken();
        return;
      case 'Enter':
      case 'F2':
        taken();
        this.openCell(id, session);
        return;
      case 'Delete':
      case 'Backspace':
        taken();
        this.openCell(id, session, '');
        return;
      case 'Escape':
        taken();
        this.views.get(id)?.select();
        session.focused = false;
        this.host.back();
        return;
      default:
        if (!/^.$/u.test(key)) return;
        taken();
        this.openCell(id, session, key);
    }
  }
}

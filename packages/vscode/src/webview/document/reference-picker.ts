import {
  ROWS_PER_GROUP,
  referenceGroups,
  rowTarget,
  suggestReferences,
  type Document,
  type OtherDocumentHeadings,
  type ReferenceGroup,
  type ReferenceSuggestion,
  type RowCandidate,
  type RowSuggestion,
} from '@stanza/core';
import type { CommandResult, EditorCommand, EditorTerm, StanzaEditor } from '@stanza/editor';
import type { PropertyChoice } from './properties.js';

/**
 * The list of the Link button (ADR 0201), which typing `@` opens too (ADR 0071). For Link it also
 * takes a web address, its last line defines the selected text as a term, and with the cursor in a
 * link it shows where that goes and can remove it.
 *
 * What it lists (ADR 0069): the headings of the document, and after them those of
 * the other documents of the project, a group each (ADR 0073, B-125); the best match for the
 * selected text first, to pick one and turn the selection into a reference to it. With nothing
 * selected the reference is inserted at the cursor. It is built from the document in the editor,
 * saved or not, so it needs nothing from the extension host.
 *
 * The rows of the tables of record types are offered too (ADR 0121, item 322), a group per table,
 * by their key and title. Search first: the selected text is the first search, and an exact
 * key comes first; a group shows a few rows and says how many more there are; "action: 02" looks
 * only among the actions.
 *
 * The list has two levels (B-449): each document, and the terms, under a heading of their own; in
 * this document, the headings and each table under a heading of their own, indented under it.
 */

/** A property of this document as the list offers it, with its value. */
type OwnProperty = PropertyChoice & { readonly text: string };

export interface ReferencePickerHost {
  /** The editor, or nothing while there is none. */
  editor(): StanzaEditor | undefined;
  /** Shows what a command answered. A refusal with a fix offers it (ADR 0026). */
  answered(command: EditorCommand, result: CommandResult): void;
  /** The rows of the document's tables of record types that a reference can point at. */
  rows?(document: Document): readonly RowCandidate[];
  /** The headings of the other documents of the project, as the host last sent them (B-125). */
  otherHeadings?(): readonly OtherDocumentHeadings[];
  /** The document with its record headings in the style they are drawn in, for their numbers. */
  styled?(document: Document): Document;
  /** The properties of this document that have a value, a group of their own (ADR 0178). */
  properties?(): readonly OwnProperty[];
  /** The terms of the project, a group of their own (ADR 0158). */
  terms?(): readonly EditorTerm[] | undefined;
  /** Makes the selected text a new term, with its definition to write (ADR 0163). */
  defineTerm?(): void;
}

export interface ReferencePicker {
  /**
   * Shows the list for the selection that the editor has now. With `replaces`, the text that was
   * typed to open it (the `@`, ADR 0071) goes when a heading is chosen, and nothing opens when there
   * is no heading to offer, so that the text is only text.
   */
  open(options?: { readonly replaces?: string }): void;
  close(): void;
}

const INDENT_PX = 12;

type Entry =
  | { readonly kind: 'block'; readonly suggestion: ReferenceSuggestion }
  | { readonly kind: 'row'; readonly suggestion: RowSuggestion }
  | { readonly kind: 'term'; readonly suggestion: TermSuggestion }
  | { readonly kind: 'property'; readonly suggestion: PropertySuggestion }
  | { readonly kind: 'address'; readonly href: string }
  | { readonly kind: 'define' }
  | { readonly kind: 'remove' };

/** The entries that are places in the project, which the search finds. */
type PlaceEntry = Extract<Entry, { readonly suggestion: unknown }>;

/** A property of this document, with how its name or value matched what is typed. */
interface PropertySuggestion extends OwnProperty {
  readonly match?: 'contains';
}

function propertySuggestions(
  properties: readonly OwnProperty[],
  query: string,
): readonly PropertySuggestion[] {
  const wanted = query.replace(/\s+/g, ' ').trim().toLowerCase();
  if (wanted === '') return properties;
  return properties
    .filter((each) => `${each.label} ${each.text}`.toLowerCase().includes(wanted))
    .map((each) => ({ ...each, match: 'contains' as const }));
}

/** A term of the project as the list offers it (ADR 0158), with how it matched what is typed. */
interface TermSuggestion {
  readonly term: EditorTerm;
  readonly target: string;
  readonly match?: 'exact' | 'prefix' | 'contains';
}

const TERM_RANK = { exact: 0, prefix: 1, contains: 2 } as const;

/**
 * The terms that a reference can name, those with a row or block to go to: with something typed,
 * those whose term or another form matches, the best first; with nothing typed, all of them.
 */
export function termSuggestions(
  terms: readonly EditorTerm[],
  query: string,
): readonly TermSuggestion[] {
  const wanted = query.replace(/\s+/g, ' ').trim().toLowerCase();
  const suggestions = terms.flatMap((term): TermSuggestion[] => {
    if (term.target === undefined) return [];
    if (wanted === '') return [{ term, target: term.target }];
    const names = [term.term, ...term.forms].map((name) => name.toLowerCase());
    const match = names.includes(wanted)
      ? 'exact'
      : names.some((name) => name.startsWith(wanted))
        ? 'prefix'
        : names.some((name) => name.includes(wanted))
          ? 'contains'
          : undefined;
    return match === undefined ? [] : [{ term, target: term.target, match }];
  });
  return suggestions.sort(
    (a, b) => TERM_RANK[a.match ?? 'contains'] - TERM_RANK[b.match ?? 'contains'],
  );
}

/**
 * How a row is listed: its key, and its title when it has one; a row with Stanza's own key, which
 * the table does not show, by its title alone (ADR 0145).
 */
const rowText = (row: RowSuggestion): string =>
  row.title === '' ? row.key : row.ownKey === true ? row.title : `${row.key} · ${row.title}`;

/**
 * How a heading, figure or table is listed. A numbered heading shows its number first, "2.3
 * Design", as the page does (item 326); a figure or table has it in its text already.
 */
const blockText = (suggestion: ReferenceSuggestion): string =>
  suggestion.kind === 'heading' && suggestion.number !== undefined
    ? `${suggestion.number} ${suggestion.text}`
    : suggestion.text;

export function createReferencePicker(
  root: HTMLElement,
  host: ReferencePickerHost,
): ReferencePicker {
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'Link');
  const input = document.createElement('input');
  input.type = 'text';
  input.setAttribute('aria-label', 'Where the link goes');
  input.placeholder = 'A web address, or the name of a heading, figure, table or term';
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-expanded', 'true');
  const hint = document.createElement('p');
  hint.className = 'hint';
  const list = document.createElement('ul');
  list.id = 'reference-list';
  list.setAttribute('role', 'listbox');
  input.setAttribute('aria-controls', list.id);
  root.replaceChildren(input, hint, list);

  let headings: Document | undefined;
  let rows: readonly RowCandidate[] = [];
  let others: readonly OtherDocumentHeadings[] = [];
  let terms: readonly EditorTerm[] = [];
  let own: readonly OwnProperty[] = [];
  let selected = '';
  let replaces: string | undefined;
  let shown: readonly Entry[] = [];
  /** The chosen line; -1 when Enter would do nothing. */
  let active = 0;
  /** Where the link at the cursor goes, for Link (ADR 0201). */
  let href: string | undefined;

  function close(refocus: boolean): void {
    if (root.hidden) return;
    root.hidden = true;
    if (refocus) host.editor()?.focus();
  }

  function targetOf(entry: Exclude<PlaceEntry, { kind: 'property' }>): string {
    return entry.kind === 'block' ? entry.suggestion.id : entry.suggestion.target;
  }

  function commandOf(entry: PlaceEntry | Extract<Entry, { kind: 'address' }>): EditorCommand {
    const replacing = replaces !== undefined ? { replaces } : {};
    if (entry.kind === 'address') {
      const inserted = selected === '' && href === undefined ? { text: entry.href } : {};
      return { type: 'set-link', href: entry.href, ...inserted };
    }
    // A link at the cursor keeps its text and goes elsewhere.
    if (href !== undefined && entry.kind !== 'property') {
      return { type: 'set-link', href: `#${targetOf(entry)}` };
    }
    if (entry.kind === 'property') {
      const { property } = entry.suggestion;
      return { type: 'insert-property-reference', property, ...replacing };
    }
    if (entry.kind === 'term') {
      // A use of a term is a reference to its record (ADR 0158), named by the term.
      const { target, term } = entry.suggestion;
      return { type: 'set-reference', id: target, text: term.term, ...replacing };
    }
    if (entry.kind === 'row') {
      // A row is named by its key, which is what is inserted when nothing is selected; a row
      // with Stanza's own key by its title, as the table shows it (ADR 0145).
      const { target, key, title, ownKey } = entry.suggestion;
      const text = ownKey === true && title !== '' ? title : key;
      return { type: 'set-reference', id: target, text, ...replacing };
    }
    const { suggestion } = entry;
    // A figure or table gets a reference whose text Stanza computes, "Figure 3" (ADR 0102), unless
    // other text is selected, which stays (ADR 0201).
    const own = selected !== '' && !(/\d$/.test(selected) && suggestion.text.startsWith(selected));
    return suggestion.kind === 'heading' || own
      ? { type: 'set-reference', id: suggestion.id, text: suggestion.text, ...replacing }
      : {
          type: 'insert-number-reference',
          target: suggestion.id,
          label: suggestion.kind,
          ...replacing,
        };
  }

  function pick(entry: Entry): void {
    const editor = host.editor();
    close(false);
    if (editor === undefined) return;
    if (entry.kind === 'define') {
      host.defineTerm?.();
      return;
    }
    const command: EditorCommand =
      entry.kind === 'remove' ? { type: 'remove-link' } : commandOf(entry);
    host.answered(command, editor.run(command));
    editor.focus();
  }

  function markActive(): void {
    const options = [...list.querySelectorAll('[role="option"]')];
    if (active < 0) input.removeAttribute('aria-activedescendant');
    options.forEach((item, index) => {
      item.setAttribute('aria-selected', String(index === active));
      if (index === active) {
        input.setAttribute('aria-activedescendant', item.id);
        item.scrollIntoView({ block: 'nearest' });
      }
    });
  }

  function groupsNow(): readonly ReferenceGroup[] {
    if (headings === undefined) return [];
    return referenceGroups(
      headings,
      rows,
      input.value,
      host.editor()?.getStylesheet(),
      ROWS_PER_GROUP,
      others,
    );
  }

  function textOf(entry: Entry): string {
    switch (entry.kind) {
      case 'address':
        return entry.href;
      case 'define':
        return `+ Define "${selected}" as a new term…`;
      case 'remove':
        return 'Remove link';
      case 'property':
        return `${entry.suggestion.label}: ${entry.suggestion.text}`;
      case 'term':
        return entry.suggestion.term.term;
      case 'row':
        return rowText(entry.suggestion);
      case 'block':
        return blockText(entry.suggestion);
    }
  }

  /** The place that a link goes to, or its address when it is not a place that is listed. */
  function whereItGoes(link: string): Entry {
    // A place in another document has its file before the ID once the link is formatted.
    const target = /^(?:[^#]*\.stanza\.md)?#(.+)$/.exec(link)?.[1];
    if (target === undefined) return { kind: 'address', href: link };
    const term = termSuggestions(terms, '').find((each) => each.target === target);
    if (term !== undefined) return { kind: 'term', suggestion: term };
    const row = rows.find((each) => rowTarget(each.table, each.key) === target);
    if (row !== undefined) return { kind: 'row', suggestion: { ...row, target } };
    const blocks = [
      ...(headings === undefined
        ? []
        : suggestReferences(headings, '', host.editor()?.getStylesheet())),
      ...others.flatMap((other) => other.headings),
    ];
    const block = blocks.find((each) => each.id === target);
    return block === undefined
      ? { kind: 'address', href: link }
      : { kind: 'block', suggestion: block };
  }

  /** What is typed as an address: one to offer, or why it is not allowed; nothing for a name. */
  function typedAddress(): { readonly href: string } | { readonly refused: string } | undefined {
    const typed = input.value.trim();
    const editor = host.editor();
    if (replaces !== undefined || editor === undefined || typed === '' || /\s/.test(typed)) {
      return undefined;
    }
    const result = editor.check({ type: 'set-link', href: typed, text: typed });
    // Another refusal is about the place of the link, and is shown when the address is chosen.
    if (result.ok || result.reason !== 'invalid-argument') {
      return /^#|^[a-z][a-z0-9+.-]*:|\.stanza\.md/i.test(typed) ? { href: typed } : undefined;
    }
    return /^[a-z][a-z0-9+.-]*:/i.test(typed) ? { refused: result.message } : undefined;
  }

  /** The last line for Link: Remove link in a link, else the one that defines a term. */
  function lastLine(
    index: number,
  ): { readonly item: HTMLElement; readonly entry?: Entry } | undefined {
    if (replaces !== undefined) return undefined;
    const make = (entry: Entry): HTMLElement => {
      const item = option(entry, index, 1);
      item.classList.add('last');
      item.style.removeProperty('padding-left');
      return item;
    };
    if (href !== undefined) return { item: make({ kind: 'remove' }), entry: { kind: 'remove' } };
    if (host.defineTerm === undefined) return undefined;
    const name = selected.toLowerCase();
    const known = terms.some((each) =>
      [each.term, ...each.forms].some((form) => form.toLowerCase() === name),
    );
    if (selected !== '' && known) return undefined;
    const result = host
      .editor()
      ?.check({ type: 'define-term', list: { kind: 'reference', href: '#' } });
    // A refusal that the stylesheet decides stays, to reach its note (ADR 0026).
    const refused =
      selected === ''
        ? 'Select a word to define it as a term'
        : result?.ok === false && result.fix === undefined && result.leftOff === undefined
          ? `Define a new term: ${result.message}`
          : undefined;
    if (refused === undefined) return { item: make({ kind: 'define' }), entry: { kind: 'define' } };
    const item = note('last', refused);
    item.setAttribute('role', 'option');
    item.setAttribute('aria-disabled', 'true');
    return { item };
  }

  function option(entry: Entry, index: number, depth: number): HTMLElement {
    const item = document.createElement('li');
    item.id = `reference-${String(index)}`;
    item.setAttribute('role', 'option');
    const text = textOf(entry);
    item.textContent = text;
    item.title =
      entry.kind === 'term' && entry.suggestion.term.lines.length > 0
        ? `${text}: ${entry.suggestion.term.lines.join(' ')}`
        : text;
    const level = entry.kind === 'block' ? entry.suggestion.level : 1;
    item.style.paddingLeft = `${String((depth + level - 1) * INDENT_PX + 8)}px`;
    // The list must not take the focus from the field.
    item.addEventListener('mousedown', (event) => {
      event.preventDefault();
    });
    item.addEventListener('click', () => {
      pick(entry);
    });
    return item;
  }

  function note(className: string, text: string, depth = 0): HTMLElement {
    const item = document.createElement('li');
    item.setAttribute('role', 'presentation');
    item.className = className;
    item.textContent = text;
    if (depth > 0) item.style.paddingLeft = `${String(depth * INDENT_PX + 8)}px`;
    return item;
  }

  /** The list as Link opens in a link: where it goes now, and Remove link. */
  function drawLink(link: string): void {
    const now = whereItGoes(link);
    input.value = textOf(now);
    const last = lastLine(1);
    shown = [now, ...(last?.entry === undefined ? [] : [last.entry])];
    active = 0;
    hint.textContent =
      'The link at the cursor goes here. Type a name or an address to change where it goes.';
    list.replaceChildren(option(now, 0, 1), ...(last === undefined ? [] : [last.item]));
    markActive();
  }

  function draw(): void {
    const groups = groupsNow();
    const entries: Entry[] = [];
    const items: HTMLElement[] = [];
    const found = termSuggestions(terms, input.value);
    const address = typedAddress();
    if (address !== undefined && 'href' in address) {
      const entry: Entry = { kind: 'address', href: address.href };
      items.push(note('group', 'Web address'), option(entry, 0, 1));
      entries.push(entry);
    }
    // Two levels (B-449): the documents and the terms are named when there is more than this
    // document; in this document, the headings and each table are named when there are tables.
    const elsewhere = groups.some(
      (group) => group.kind === 'blocks' && group.document !== undefined,
    );
    const documents = elsewhere || found.length > 0;
    const tables = groups.some((group) => group.kind === 'rows');
    const top = documents ? 1 : 0;
    let ownNamed = false;
    const termEntries = (): void => {
      if (found.length === 0) return;
      items.push(note('group', 'Terms'));
      for (const suggestion of found.slice(0, ROWS_PER_GROUP)) {
        const entry: Entry = { kind: 'term', suggestion };
        items.push(option(entry, entries.length, 1));
        entries.push(entry);
      }
      const more = found.length - ROWS_PER_GROUP;
      if (more > 0)
        items.push(
          note(
            'more',
            `${more === 1 ? '1 more term' : `${String(more)} more terms`}: type to narrow`,
            1,
          ),
        );
    };
    // The terms come first when one is just what was typed.
    const termsFirst = found[0]?.match === 'exact';
    if (termsFirst) termEntries();
    for (const group of groups) {
      // The rows are all of this document; the headings of another one name it.
      const own = group.kind === 'rows' || group.document === undefined;
      let depth = 1;
      if (!own) items.push(note('group', group.label));
      else {
        if (documents && !ownNamed) items.push(note('group', 'This document'));
        ownNamed = true;
        if (tables) items.push(note(top > 0 ? 'group sub' : 'group', group.label, top));
        depth = top + (tables ? 1 : 0);
      }
      for (const suggestion of group.suggestions) {
        const entry: Entry =
          group.kind === 'rows'
            ? { kind: 'row', suggestion: suggestion as RowSuggestion }
            : { kind: 'block', suggestion: suggestion as ReferenceSuggestion };
        items.push(option(entry, entries.length, depth));
        entries.push(entry);
      }
      if (group.kind === 'rows' && group.more > 0) {
        const more = group.more === 1 ? '1 more row' : `${String(group.more)} more rows`;
        items.push(note('more', `${more}: type to narrow`, depth));
      }
    }
    if (!termsFirst) termEntries();
    // A property is not a place that a link at the cursor can go to.
    const properties = href === undefined ? propertySuggestions(own, input.value) : [];
    if (properties.length > 0) {
      items.push(note('group', 'Properties of this document'));
      for (const suggestion of properties) {
        const entry: Entry = { kind: 'property', suggestion };
        items.push(option(entry, entries.length, 1));
        entries.push(entry);
      }
    }
    const places = entries.length;
    const looking = input.value.trim() !== '';
    const none =
      looking &&
      places > 0 &&
      entries.every((entry) => 'suggestion' in entry && entry.suggestion.match === undefined);
    const last = lastLine(entries.length);
    if (last !== undefined) items.push(last.item);
    if (last?.entry !== undefined) entries.push(last.entry);
    shown = entries;
    // When nothing matches, Enter must not link to whatever is listed first (ADR 0201): it is on
    // the line that defines the term, or nowhere. An empty field takes the link at the cursor off.
    const nowhere = replaces === undefined && (none || places === 0);
    if (href !== undefined && !looking) active = entries.length - 1;
    else if (!nowhere) active = 0;
    else active = last?.entry?.kind === 'define' ? entries.length - 1 : -1;
    if (headings === undefined) hint.textContent = 'The document cannot be read now.';
    else if (address !== undefined && 'refused' in address && (none || places === 0)) {
      hint.textContent = address.refused;
    }
    // When nothing matches everything is listed, so an empty list means there is nothing at all.
    else if (places === 0) hint.textContent = 'This project has no headings to refer to.';
    else if (none) {
      hint.textContent =
        rows.length > 0 || others.length > 0
          ? 'Nothing matches. Everything is listed.'
          : 'No heading matches. All headings are listed.';
    } else if (href !== undefined) hint.textContent = 'The text of the link stays as it is.';
    else if (selected === '')
      hint.textContent = 'Nothing is selected: the link is inserted at the cursor.';
    else hint.textContent = 'The selected text stays as it is.';
    list.replaceChildren(...items);
    markActive();
  }

  input.addEventListener('input', draw);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (shown.length === 0) return;
      const from = active < 0 && event.key === 'ArrowUp' ? 0 : active;
      active = (from + (event.key === 'ArrowDown' ? 1 : shown.length - 1)) % shown.length;
      markActive();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const chosen = shown[active];
      if (chosen !== undefined) pick(chosen);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      close(true);
    }
  });
  root.addEventListener('focusout', (event) => {
    if (!(event.relatedTarget instanceof Node && root.contains(event.relatedTarget))) close(false);
  });

  return {
    open(options) {
      const editor = host.editor();
      if (editor === undefined) return;
      const now = editor.getDocument().document;
      headings = now && (host.styled?.(now) ?? now);
      terms = host.terms?.() ?? [];
      // The rows of the list of terms are offered as terms, not as rows (ADR 0158).
      const targets = new Set(terms.flatMap((term) => term.target ?? []));
      rows = (headings === undefined ? [] : (host.rows?.(headings) ?? [])).filter(
        (row) => !targets.has(`${row.table}/${encodeURIComponent(row.key)}`),
      );
      own = host.properties?.() ?? [];
      others = (host.otherHeadings?.() ?? []).filter((other) => other.headings.length > 0);
      if (options?.replaces !== undefined) {
        if (
          headings === undefined ||
          (referenceGroups(headings, rows, '', {}, ROWS_PER_GROUP, others).length === 0 &&
            terms.length === 0)
        ) {
          return;
        }
      }
      replaces = options?.replaces;
      selected = editor.getSelectedText().replace(/\s+/g, ' ').trim();
      href = replaces === undefined ? editor.getLinkHref() : undefined;
      input.value = selected;
      root.hidden = false;
      if (href === undefined) draw();
      else drawLink(href);
      input.focus();
      input.select();
    },
    close() {
      close(true);
    },
  };
}

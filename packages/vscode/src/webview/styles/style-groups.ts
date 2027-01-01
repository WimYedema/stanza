import {
  breakStyles,
  noteStylesOfKinds,
  withBuiltInStyles,
  type StyleName,
  type Stylesheet,
} from '@stanza/core';
import type { StyleKind } from '../../shared/styles-protocol.js';

/**
 * The groups of the samples in the Styles view (ADR 0107). The reserved styles have their group;
 * any other style is in the group of the first reserved style in its chain of bases, else in Text.
 */
export type SampleGroup =
  | 'headings'
  | 'text'
  | 'lists'
  | 'figures'
  | 'contents'
  | 'tables'
  | 'breaks'
  | 'notes'
  | 'cells'
  | 'characters';

export const SAMPLE_GROUPS: readonly {
  readonly id: SampleGroup;
  readonly title: string;
  readonly kind: StyleKind;
}[] = [
  { id: 'headings', title: 'Headings', kind: 'paragraph-style' },
  { id: 'text', title: 'Text', kind: 'paragraph-style' },
  { id: 'lists', title: 'Lists', kind: 'paragraph-style' },
  { id: 'figures', title: 'Figures and captions', kind: 'paragraph-style' },
  { id: 'contents', title: 'Contents', kind: 'paragraph-style' },
  { id: 'tables', title: 'Tables', kind: 'table-style' },
  { id: 'breaks', title: 'Breaks', kind: 'break-style' },
  { id: 'notes', title: 'Notes', kind: 'note-style' },
  { id: 'cells', title: 'Cell styles', kind: 'cell-style' },
  { id: 'characters', title: 'Character styles', kind: 'character-style' },
];

/** The group of a reserved paragraph style, or undefined for one that is not reserved. */
function reservedGroup(name: string): SampleGroup | undefined {
  // A record heading is a heading of a record in a section (ADR 0126).
  if (/^heading-[1-6]$/.test(name) || name === 'record-heading') return 'headings';
  if (/^list-(bulleted|numbered)$/.test(name)) return 'lists';
  if (name === 'figure' || name === 'caption') return 'figures';
  if (/^toc-\d+$/.test(name) || name === 'table-of-figures') return 'contents';
  if (name === 'body' || name === 'code') return 'text';
  return undefined;
}

/** The group of a paragraph style, by the first reserved style in its chain of bases. */
export function paragraphGroup(
  styles: ReadonlyMap<StyleName, { readonly basedOn?: StyleName }>,
  name: StyleName,
): SampleGroup {
  const seen = new Set<string>();
  let current: StyleName | undefined = name;
  while (current !== undefined && !seen.has(current)) {
    const group = reservedGroup(current);
    if (group !== undefined) return group;
    seen.add(current);
    current = styles.get(current)?.basedOn;
  }
  return 'text';
}

/** One style as the Styles view shows it. */
export interface Sample {
  readonly kind: StyleKind;
  readonly name: StyleName;
  readonly label: string | undefined;
  readonly basedOn: StyleName | undefined;
  /** A built-in style that the file leaves out (ADR 0102, ADR 0103). */
  readonly builtIn: boolean;
  readonly group: SampleGroup;
}

/**
 * Every paragraph, table, break, note, cell and character style once, in the order of the file, with the
 * built-in styles that the file leaves out after those of their kind.
 */
export function samplesOf(stylesheet: Stylesheet): readonly Sample[] {
  const paragraphs = withBuiltInStyles(stylesheet).paragraphStyles;
  const samples: Sample[] = [];
  for (const [name, style] of paragraphs) {
    samples.push({
      kind: 'paragraph-style',
      name,
      label: style.label,
      basedOn: style.basedOn,
      builtIn: !stylesheet.paragraphStyles.has(name),
      group: paragraphGroup(paragraphs, name),
    });
  }
  for (const [name, style] of stylesheet.tableStyles) {
    samples.push({
      kind: 'table-style',
      name,
      label: style.label,
      basedOn: style.basedOn,
      builtIn: false,
      group: 'tables',
    });
  }
  // The built-in break is listed when the file leaves it out (ADR 0117).
  for (const [name, style] of breakStyles(stylesheet)) {
    samples.push({
      kind: 'break-style',
      name,
      label: style.label,
      basedOn: style.basedOn,
      builtIn: stylesheet.breakStyles?.has(name) !== true,
      group: 'breaks',
    });
  }
  // Every kind of note is listed (B-435), one without a style of its own as `note` draws it.
  for (const [name, style] of noteStylesOfKinds(stylesheet)) {
    samples.push({
      kind: 'note-style',
      name,
      label: style.label,
      basedOn: style.basedOn,
      builtIn: stylesheet.noteStyles?.has(name) !== true,
      group: 'notes',
    });
  }
  for (const [name, style] of stylesheet.cellStyles ?? []) {
    samples.push({
      kind: 'cell-style',
      name,
      label: style.label,
      basedOn: style.basedOn,
      builtIn: false,
      group: 'cells',
    });
  }
  for (const [name, style] of stylesheet.characterStyles) {
    samples.push({
      kind: 'character-style',
      name,
      label: style.label,
      basedOn: style.basedOn,
      builtIn: false,
      group: 'characters',
    });
  }
  return samples;
}

/** Whether a sample matches what is typed in Find: its name or its label, in any case. */
export function matches(
  sample: { readonly name: string; readonly label: string | undefined },
  find: string,
): boolean {
  const wanted = find.trim().toLowerCase();
  if (wanted === '') return true;
  return (
    sample.name.toLowerCase().includes(wanted) ||
    (sample.label?.toLowerCase().includes(wanted) ?? false)
  );
}

import {
  RESERVED_PARAGRAPH_STYLES,
  resolveNoteStyle,
  styleReferences,
  validateDocument,
} from '@stanza/core';
import { describe, expect, it } from 'vitest';
import { parseDocument } from './parse.js';
import { parseStylesheet } from './stylesheet.js';

/** The section `note-styles` (ADR 0157): read, checked, and the frame a note of a kind takes. */

const BASE = `keimeno-format: 1\ntokens:\n  colors:\n    amber: "#C28A1C"\n    cream: "#FFF4E0"\nparagraph-styles:\n${[
  ...RESERVED_PARAGRAPH_STYLES,
  'small',
]
  .map((name) => `  ${name}: {}\n`)
  .join('')}character-styles:\n  loud: { bold: true }\ntable-styles:\n  table: {}\n`;

const sheet = (notes: string) => parseStylesheet(`${BASE}note-styles:\n${notes}`);

describe('note styles', () => {
  it('are read with their border, background, padding, label and styles', () => {
    const { stylesheet, diagnostics } = sheet(
      '  note:\n    padding: 6\n    space-after: 4\n  warning:\n    label: Watch out\n    based-on: note\n    border: { width: 1, color: amber }\n    background: cream\n    label-style: loud\n    paragraph-style: small\n',
    );
    expect(diagnostics).toEqual([]);
    expect(resolveNoteStyle(stylesheet, 'warning')).toEqual({
      name: 'warning',
      label: 'Watch out',
      border: { widthPt: 1, color: { kind: 'token', name: 'amber' } },
      background: { kind: 'token', name: 'cream' },
      paddingPt: 6,
      spaceAfterPt: 4,
      labelStyle: 'loud',
      paragraphStyle: 'small',
    });
  });

  it('draw a kind without a style with note, keeping the kind\u2019s own word', () => {
    const { stylesheet } = sheet('  note:\n    label: Remark\n    padding: 6\n');
    expect(resolveNoteStyle(stylesheet, 'caution')).toMatchObject({
      name: 'note',
      label: 'Caution',
      paddingPt: 6,
    });
    expect(resolveNoteStyle(stylesheet, 'note').label).toBe('Remark');
  });

  it('take the style that a note names in its annotation', () => {
    const { stylesheet } = sheet('  boxed:\n    label: Box\n    padding: 2\n');
    expect(resolveNoteStyle(stylesheet, 'tip', 'boxed' as never)).toMatchObject({
      name: 'boxed',
      label: 'Box',
    });
  });

  it('have a built-in note when the stylesheet has none', () => {
    const { stylesheet } = parseStylesheet(BASE);
    expect(resolveNoteStyle(stylesheet, 'warning')).toMatchObject({
      name: 'note',
      label: 'Warning',
      paddingPt: 6,
    });
  });

  it('report unknown properties, styles and tokens', () => {
    const codes = (notes: string) =>
      sheet(notes).diagnostics.map((diagnostic) => [diagnostic.code, diagnostic.path]);
    expect(codes('  note:\n    size: 12\n')).toEqual([
      ['unknown-property', 'note-styles.note.size'],
    ]);
    expect(codes('  note:\n    paragraph-style: missing\n    label-style: gone\n')).toEqual([
      ['unknown-note-paragraph-style', 'note-styles.note.paragraph-style'],
      ['unknown-note-label-style', 'note-styles.note.label-style'],
    ]);
    expect(codes('  note:\n    background: nowhere\n').map(([code]) => code)).toEqual([
      'unknown-token',
    ]);
  });

  it('are what the style of a note in its annotation names', () => {
    const { stylesheet } = sheet('  boxed: {}\n');
    const check = (style: string) =>
      validateDocument(
        parseDocument(
          `---\nkeimeno-format: 1\n---\n\n<!-- keimeno: .${style} -->\n> [!TIP]\n> Text.\n`,
        ).document,
        stylesheet,
      ).map((diagnostic) => diagnostic.code);
    expect(check('boxed')).not.toContain('unknown-style');
    expect(check('small')).toContain('unknown-style');
  });
});

describe('the styles a note style uses', () => {
  it('cannot be deleted while it uses them', () => {
    const { stylesheet } = sheet('  note:\n    paragraph-style: small\n    label-style: loud\n');
    expect(styleReferences(stylesheet, 'paragraph', 'small' as never)).toEqual([
      'The note style "note" has it as the style of its text.',
    ]);
    expect(styleReferences(stylesheet, 'character', 'loud' as never)).toEqual([
      'The note style "note" has it as the style of its label.',
    ]);
  });
});

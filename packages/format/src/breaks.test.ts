import { describe, expect, it } from 'vitest';
import { parseDocument } from './parse.js';
import { serializeDocument } from './serialize.js';
import { parseStylesheet } from './stylesheet.js';

/** Breaks between parts (ADR 0117) in the file: `***`, and the section `break-styles`. */

const parseBody = (body: string) => parseDocument(`---\nkeimeno-format: 1\n---\n\n${body}\n`);

const bodyOf = (text: string): string => text.slice(text.indexOf('---\n\n') + 5);

const text = (value: string) => [{ type: 'text', text: value, marks: [] }];

describe('a break in a document', () => {
  it('is read from any thematic break and written as ***', () => {
    for (const marker of ['***', '---', '___', '* * *']) {
      const parsed = parseBody(`A\n\n${marker}\n\nB`);
      expect(parsed.diagnostics).toEqual([]);
      expect(parsed.document.blocks).toEqual([
        { type: 'paragraph', content: text('A') },
        { type: 'break' },
        { type: 'paragraph', content: text('B') },
      ]);
      expect(bodyOf(serializeDocument(parsed.document))).toBe('A\n\n***\n\nB\n');
    }
  });

  it('keeps its style and ID in its annotation', () => {
    const body = 'A\n\n<!-- keimeno: #k7m2q9x4zb .scene -->\n***\n\nB\n';
    const parsed = parseBody(body.trimEnd());
    expect(parsed.document.blocks[1]).toEqual({ type: 'break', id: 'k7m2q9x4zb', style: 'scene' });
    expect(bodyOf(serializeDocument(parsed.document))).toBe(body);
  });

  it('is read in a list item and written back in it', () => {
    const body = '- a\n\n  ***\n\n  b\n';
    const parsed = parseBody(body.trimEnd());
    expect(parsed.diagnostics).toEqual([]);
    expect(bodyOf(serializeDocument(parsed.document))).toBe(body);
  });

  it('is left out of a table cell, with a warning', () => {
    const parsed = parseBody('```keimeno-table\n- - a\n\n    ***\n\n    b\n```');
    expect(parsed.diagnostics.map((d) => d.code)).toEqual(['break-in-cell']);
    const table = parsed.document.blocks[0];
    expect(table?.type === 'table' ? table.header[0]?.blocks.map((b) => b.type) : []).toEqual([
      'paragraph',
      'paragraph',
    ]);
  });
});

describe('break styles in a stylesheet', () => {
  const RESERVED = ['body', 'code', 'list-bulleted', 'list-numbered']
    .concat([1, 2, 3, 4, 5, 6].map((level) => `heading-${String(level)}`))
    .map((name) => `  ${name}: {}`)
    .join('\n');
  const sheet = (extra: string): string =>
    `keimeno-format: 1\nparagraph-styles:\n${RESERVED}\ntable-styles:\n  table: {}\n${extra}`;

  it('are read from break-styles', () => {
    const { stylesheet, diagnostics } = parseStylesheet(
      sheet(
        'break-styles:\n  break: {}\n  scene:\n    label: Scene\n    text: "⁂"\n    paragraph-style: code\n  rule:\n    based-on: break\n    rule: { width: 0.75, color: ink }\ntokens:\n  colors:\n    ink: "#333333"\n',
      ),
    );
    expect(diagnostics).toEqual([]);
    expect(Object.fromEntries(stylesheet.breakStyles ?? [])).toEqual({
      break: {},
      scene: { label: 'Scene', text: '⁂', paragraphStyle: 'code' },
      rule: { basedOn: 'break', rule: { widthPt: 0.75, color: { kind: 'token', name: 'ink' } } },
    });
  });

  it('are absent when the section is', () => {
    expect(parseStylesheet(sheet('')).stylesheet.breakStyles).toBeUndefined();
  });

  it('report a key that a break style does not have', () => {
    const { diagnostics } = parseStylesheet(sheet('break-styles:\n  scene:\n    size: 12\n'));
    expect(diagnostics.map((d) => [d.code, d.path])).toEqual([
      ['unknown-property', 'break-styles.scene.size'],
    ]);
  });
});

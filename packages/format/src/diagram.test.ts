import { describe, expect, it } from 'vitest';
import type { Document } from '@stanza/core';
import { parseAnnotation, formatAnnotation } from './annotation.js';
import { parseDocument } from './parse.js';
import { serializeDocument } from './serialize.js';
import { parseStylesheet } from './stylesheet.js';

const FRONT = '---\nkeimeno-format: 2\ntitle: "T"\n---\n\n';

const SOURCE = [
  '<!-- keimeno: #p4c8w2m7ra size="half" alt="An order goes from placed to paid." -->',
  '```mermaid',
  'stateDiagram-v2',
  '  [*] --> Placed',
  '',
  '  Placed --> Paid',
  '```',
  '',
  '<!-- keimeno: .caption -->',
  'The states of an order.',
  '',
].join('\n');

const blocksOf = (text: string): Document['blocks'] => parseDocument(text).document.blocks;

describe('a Mermaid diagram in the file (ADR 0104)', () => {
  it('is a figure with its source, alt text, size and caption', () => {
    const { document, diagnostics } = parseDocument(FRONT + SOURCE);
    expect(diagnostics).toEqual([]);
    expect(document.blocks).toEqual([
      {
        type: 'figure',
        id: 'p4c8w2m7ra',
        mermaid: 'stateDiagram-v2\n  [*] --> Placed\n\n  Placed --> Paid',
        alt: 'An order goes from placed to paid.',
        size: 'half',
        caption: [{ type: 'text', text: 'The states of an order.', marks: [] }],
      },
    ]);
  });

  it('is written back exactly, in format 2', () => {
    const { document } = parseDocument(FRONT + SOURCE);
    expect(serializeDocument(document)).toBe(FRONT + SOURCE);
  });

  it('keeps alt text with quotes and characters that would end the comment', () => {
    const alt = 'He said "go" --> & <stop>';
    const line = formatAnnotation({ alt }) ?? '';
    expect(line).not.toContain('-->"');
    expect(parseAnnotation(line, 1)?.annotation.alt).toBe(alt);
  });

  it('stays a code block inside a list item', () => {
    const [list] = blocksOf(`${FRONT}- Item\n\n  \`\`\`mermaid\n  flowchart LR\n  \`\`\`\n`);
    expect(list).toMatchObject({ type: 'list' });
    expect(list?.type === 'list' ? list.items[0]?.blocks[1] : undefined).toEqual({
      type: 'code',
      language: 'mermaid',
      text: 'flowchart LR',
    });
  });

  it('makes a document of format 1 need format 2', () => {
    const text = '---\nkeimeno-format: 1\n---\n\n```mermaid\nflowchart LR\n```\n';
    const { document } = parseDocument(text);
    expect(document.blocks[0]).toMatchObject({ type: 'figure', mermaid: 'flowchart LR' });
    expect(serializeDocument(document)).toContain('keimeno-format: 2');
  });

  it('reports alt on an image, whose alt text is in its brackets', () => {
    const { diagnostics } = parseDocument(
      `${FRONT}<!-- keimeno: #p4c8w2m7ra alt="x" -->\n![Pump](pump.png)\n`,
    );
    expect(diagnostics.map((d) => d.code)).toEqual(['alt-not-diagram']);
  });
});

describe('the diagrams section of a stylesheet', () => {
  const base = `keimeno-format: 1
tokens:
  colors:
    ink: '#1F2933'
  fonts:
    body: [Arial]
paragraph-styles:
  body: { font: body, size: 11, color: ink }
  heading-1: {}
  heading-2: {}
  heading-3: {}
  heading-4: {}
  heading-5: {}
  heading-6: {}
  code: {}
  list-bulleted: {}
  list-numbered: {}
  table-cell: {}
table-styles:
  table: {}
`;

  it('names a colour token for each role', () => {
    const result = parseStylesheet(`${base}diagrams:\n  colors:\n    line: ink\n`);
    expect(result.diagnostics.filter((d) => d.code !== 'missing-reserved-style')).toEqual([]);
    expect(result.stylesheet.diagrams).toEqual({
      colors: { line: { kind: 'token', name: 'ink' } },
    });
  });

  it('refuses a raw colour, an unknown token and an unknown role', () => {
    const codes = (yaml: string): string[] =>
      parseStylesheet(`${base}diagrams:\n  colors:\n${yaml}`).diagnostics.map((d) => d.code);
    expect(codes("    line: '#000000'\n")).toContain('raw-color');
    expect(codes('    line: nope\n')).toContain('unknown-token');
    expect(codes('    shadow: ink\n')).toContain('unknown-property');
  });
});

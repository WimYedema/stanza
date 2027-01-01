import { describe, expect, it } from 'vitest';
import { blockStartLines, parseDocument } from './parse.js';
import { serializeDocument } from './serialize.js';

/** Notes, written as GitHub alerts (ADR 0157). */

const FRONT = '---\nkeimeno-format: 1\n---\n\n';
const read = (text: string) => parseDocument(FRONT + text);
const codes = (text: string): string[] => read(text).diagnostics.map((d) => d.code);
const again = (text: string): string => serializeDocument(read(text).document).slice(FRONT.length);

describe('notes (ADR 0157)', () => {
  it('reads an alert as a note of its kind, with its paragraphs and lists', () => {
    const { document, diagnostics } = read(
      '> [!WARNING]\n> Do not open it.\n>\n> - one\n> - two\n',
    );
    expect(diagnostics).toEqual([]);
    expect(document.blocks).toEqual([
      {
        type: 'note',
        kind: 'warning',
        blocks: [
          { type: 'paragraph', content: [{ type: 'text', text: 'Do not open it.', marks: [] }] },
          expect.objectContaining({ type: 'list', kind: 'bulleted' }),
        ],
      },
    ]);
  });

  it('writes it back as an alert, and reads what it wrote as the same', () => {
    const text = '> [!TIP]\n> Save often.\n>\n> Keep a copy.\n';
    expect(again(text)).toBe(text);
    expect(again(again(text))).toBe(text);
  });

  it('takes the kind in any case, and keeps its ID and style from the annotation', () => {
    const { document } = read('<!-- keimeno: #k7m2q9x4zb -->\n> [!caution]\n> Hot.\n');
    expect(document.blocks[0]).toMatchObject({ type: 'note', kind: 'caution', id: 'k7m2q9x4zb' });
    expect(again('<!-- keimeno: #k7m2q9x4zb -->\n> [!caution]\n> Hot.\n')).toBe(
      '<!-- keimeno: #k7m2q9x4zb -->\n> [!CAUTION]\n> Hot.\n',
    );
  });

  it('leaves a quote that is no alert, or an unknown kind, unsupported as before', () => {
    expect(codes('> A quote.\n')).toEqual(['blockquote-unsupported']);
    expect(codes('> [!DANGER]\n> x\n')).toEqual(['blockquote-unsupported']);
    expect(read('> A quote.\n').document.blocks[0]?.type).toBe('paragraph');
  });

  it('keeps a block that is no paragraph or list after the note, and says so', () => {
    const { document, diagnostics } = read('> [!NOTE]\n> Text.\n>\n> ```\n> code\n> ```\n');
    expect(diagnostics.map((d) => d.code)).toEqual(['note-content']);
    expect(document.blocks.map((block) => block.type)).toEqual(['note', 'code']);
  });

  it('counts a note as one block for the lines of blocks', () => {
    expect(blockStartLines(FRONT + 'Before.\n\n> [!NOTE]\n> One.\n>\n> Two.\n\nAfter.\n')).toEqual([
      5, 7, 12,
    ]);
  });
});

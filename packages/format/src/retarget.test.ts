import { describe, expect, it } from 'vitest';
import { retargetReferences } from '@stanza/core';
import { parseDocument, serializeDocument } from './index.js';

/** References that follow a target to another place (ADR 0179). */

const moved = (text: string, targets: readonly [string, string][], title?: string) => {
  const source = `---\nstanza-format: 1\n---\n\n${text}\n`;
  const { document, count } = retargetReferences(parseDocument(source).document, {
    targets: new Map(targets),
    ...(title !== undefined ? { title } : {}),
  });
  return [serializeDocument(document).split('---\n\n')[1]?.trim(), count];
};

describe('references that follow their target', () => {
  it('changes a link, also to another document, and keeps its words', () => {
    expect(
      moved('See [the **late** one](other.stanza.md#bb00000000/R%201) and [x](#cc00000000).', [
        ['bb00000000/R%201', 'gg00000000'],
      ]),
    ).toEqual(['See [the **late** one](other.stanza.md#gg00000000) and [x](#cc00000000).', 1]);
  });

  it('makes a number a link, as the new target has none', () => {
    expect(
      moved('See ![table](stanza:number:bb00000000).', [['bb00000000', 'aa00000000']]),
    ).toEqual(['See [table](#aa00000000).', 1]);
  });

  it('keeps a property, and names the field when a row has no title', () => {
    expect(
      moved(
        '![title](stanza:title:gg00000000), ![owner](stanza:field:owner:gg00000000)',
        [['gg00000000', 'bb00000000/R-1']],
        'name',
      ),
    ).toEqual([
      '![title](stanza:field:name:bb00000000/R-1), ![owner](stanza:field:owner:bb00000000/R-1)',
      2,
    ]);
  });

  it('finds references in lists, cells, notes and captions', () => {
    const [text, count] = moved(
      `- [a](#bb00000000)

| [b](#bb00000000) |
| --- |
| [c](#bb00000000) |

> [!NOTE]
> [d](#bb00000000)`,
      [['bb00000000', 'gg00000000']],
    );
    expect(text).not.toContain('bb00000000');
    expect(count).toBe(4);
  });
});

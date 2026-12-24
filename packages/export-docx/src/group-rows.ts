import {
  rowLook,
  resolveTableStyle,
  type Diagnostic,
  type StyleName,
  type Stylesheet,
} from '@stanza/core';
import type { IParagraphStyleOptions } from 'docx';
import { colorHex, runProps } from './docx-props.js';
import type { RunContext } from './run-styles.js';
import { wordStyleId, wordStyleName } from './style-ids.js';

/**
 * The group rows of tables (ADR 0184). A Word table style has no look for a row in the middle, so
 * the text of a group row has a paragraph style of its own, generated for each table style that a
 * table with groups uses.
 */

/** How the cell of a group row is drawn. */
export interface GroupRowFormat {
  /** The Word ID of the paragraph style of its text. */
  readonly paragraph: string;
  /** What marks in the text are worked out against. */
  readonly runs: RunContext;
  /** The background of the cell, as the hex digits Word takes. */
  readonly fill?: string;
}

/** The generated paragraph styles of group rows, one per table style in use. */
export class GroupRowStyles {
  private readonly generated = new Map<StyleName, IParagraphStyleOptions>();

  constructor(
    private readonly stylesheet: Stylesheet,
    private readonly declaredIds: ReadonlySet<string>,
    private readonly diagnostics: Diagnostic[],
  ) {}

  /** The format of the group rows of a table style, whose cells have this paragraph style. */
  format(style: StyleName, cellStyle: StyleName): GroupRowFormat {
    const { tokens, tableStyles } = this.stylesheet;
    const look = rowLook(resolveTableStyle(this.stylesheet, style), 'groupRow');
    const id = `${wordStyleId(style)}GroupRow`;
    const name = `${wordStyleName(style, tableStyles.get(style)?.label)} Group Row`;
    if (!this.generated.has(style)) {
      if (this.declaredIds.has(id)) {
        this.diagnostics.push({
          severity: 'error',
          code: 'style-id-collision',
          message: `The generated style of the group rows of "${style}" would reuse the Word style "${id}".`,
        });
      }
      this.generated.set(style, {
        id,
        name,
        basedOn: wordStyleId(cellStyle),
        run: runProps(tokens, look.text),
        // A group row never ends a page.
        paragraph: { keepNext: true },
      });
    }
    const fill = look.background === undefined ? undefined : colorHex(tokens, look.background);
    return {
      paragraph: id,
      runs: { id, name, base: look.text },
      ...(fill !== undefined ? { fill } : {}),
    };
  }

  /** The generated paragraph styles, ordered by ID. */
  styles(): readonly IParagraphStyleOptions[] {
    return [...this.generated.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  }
}

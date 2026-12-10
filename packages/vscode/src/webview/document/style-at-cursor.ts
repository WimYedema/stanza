/** Which style the style editor opens at, from the block at the cursor of the document editor (ADR 0107). */
import type { StanzaEditor } from '@stanza/editor';
import type { WebviewMessage } from '../../shared/protocol.js';

/** The longest text of a block that the style editor's sample shows. */
const STYLE_TEXT_LENGTH = 120;

/**
 * The paragraph or table style of the level chosen in the path bar, or of the block above a mark
 * that is chosen, with the text of that block for the style's sample.
 */
export function chosenStyle(editor: StanzaEditor):
  | {
      readonly kind: 'paragraph-style' | 'table-style' | 'break-style';
      readonly name: string;
      readonly text?: string;
    }
  | undefined {
  const path = editor.getSelectionPath();
  const chosen = path.findIndex((level) => level.chosen);
  for (let index = chosen < 0 ? path.length - 1 : chosen; index >= 0; index -= 1) {
    const level = path[index];
    if (level === undefined || level.style === undefined) continue;
    if (level.family !== 'paragraph' && level.family !== 'table' && level.family !== 'break') {
      continue;
    }
    const kind =
      level.family === 'table'
        ? 'table-style'
        : level.family === 'break'
          ? 'break-style'
          : 'paragraph-style';
    const text =
      kind === 'paragraph-style' && level.pos !== undefined
        ? editor.textAt(level.pos).replace(/\s+/g, ' ').trim().slice(0, STYLE_TEXT_LENGTH)
        : '';
    return { kind, name: level.style, ...(text === '' ? {} : { text }) };
  }
  return undefined;
}

/** The message that opens the style editor at the style of the block at the cursor, if any. */
export function editStylesMessage(editor: StanzaEditor | undefined): WebviewMessage {
  const chosen = editor === undefined ? undefined : chosenStyle(editor);
  return chosen === undefined
    ? { type: 'edit-styles' }
    : {
        type: 'edit-styles',
        style: { kind: chosen.kind, name: chosen.name },
        ...(chosen.text === undefined ? {} : { text: chosen.text }),
      };
}

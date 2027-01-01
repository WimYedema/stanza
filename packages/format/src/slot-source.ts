import type { SlotPart } from '@stanza/core';

/** The text of a slot as it is written in the stylesheet: tokens and fields as `[label](keimeno:...)` links. */
export function slotSource(parts: readonly SlotPart[]): string {
  return parts
    .map((part) => {
      switch (part.kind) {
        case 'text':
          return part.text;
        case 'token':
          return `[${part.label}](keimeno:${part.token})`;
        case 'field':
          return `[${part.label}](keimeno:field:${part.name})`;
      }
    })
    .join('');
}

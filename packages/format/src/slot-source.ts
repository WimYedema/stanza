import { SLOT_TOKENS, type SlotPart } from '@stanza/core';

/**
 * The text of a slot, a line of a cover or a title block, as the stylesheet writes it: text with
 * the values that the program fills in as links (ADR 0017). Reading a text and writing its parts
 * gives the same text.
 */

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

/** A token is written as a link whose target is `keimeno:` and the token name (ADR 0017). */
const SLOT_LINK = /\[([^\]]*)\]\(keimeno:([^)\s]*)\)/g;

/** A custom metadata field is written `field:<name>`, with a kebab-case name. */
const FIELD_TOKEN = /^field:([a-z][a-z0-9]*(?:-[a-z0-9]+)*)$/;

/**
 * Splits a text into literal text, tokens and fields. A link to an unknown token stays literal text,
 * and `unknown` is told its name.
 */
export function slotParts(
  text: string,
  unknown: (name: string) => void = () => undefined,
): SlotPart[] {
  const parts: SlotPart[] = [];
  let from = 0;
  const literalUpTo = (end: number): void => {
    if (end > from) parts.push({ kind: 'text', text: text.slice(from, end) });
  };
  for (const match of text.matchAll(SLOT_LINK)) {
    const [whole, label = '', name = ''] = match;
    const token = SLOT_TOKENS.find((candidate) => candidate === name);
    const field = FIELD_TOKEN.exec(name)?.[1];
    if (token === undefined && field === undefined) {
      unknown(name);
      continue;
    }
    literalUpTo(match.index);
    parts.push(
      token !== undefined
        ? { kind: 'token', token, label }
        : { kind: 'field', name: field ?? '', label },
    );
    from = match.index + whole.length;
  }
  literalUpTo(text.length);
  return parts;
}

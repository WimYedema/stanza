import type { DocumentMeta } from './document.js';
import type { SlotPart } from './stylesheet.js';

/** The metadata value of a token or field, or undefined when it has none. */
export function slotValue(
  part: Exclude<SlotPart, { kind: 'text' }>,
  meta: DocumentMeta,
): string | undefined {
  if (part.kind === 'field') {
    const value = meta.fields[part.name];
    return typeof value === 'string' || value === undefined ? value : value.join(', ');
  }
  switch (part.token) {
    case 'title':
      return meta.title;
    case 'authors':
      return meta.authors?.join(', ');
    case 'classification':
      return meta.classification;
    // The version and the date come from the build (ADR 0153); the version of the front matter
    // until there is one, as in the editor.
    case 'version': {
      const own = meta.fields['version'];
      return meta.build?.version ?? (typeof own === 'string' ? own : undefined);
    }
    case 'date':
      return meta.build?.date;
    default:
      return undefined;
  }
}

/** The plain text of a slot, with the label of every token that has no value. */
export function slotText(parts: readonly SlotPart[], meta: DocumentMeta): string {
  return parts
    .map((part) => (part.kind === 'text' ? part.text : (slotValue(part, meta) ?? part.label)))
    .join('');
}

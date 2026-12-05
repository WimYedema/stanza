import { readView, type Diagnostic, type ViewDefinition } from '@stanza/core';
import { isMap, isScalar, parseDocument } from 'yaml';

/**
 * Reads the body of a `stanza-view` block (ADR 0111): YAML, which `core` then reads as a view.
 * A body that is not YAML is an `invalid-view` error. A key written as digits, such as `0108`,
 * keeps the text it was written with rather than becoming a number.
 */
export function readViewBlock(text: string): {
  readonly view: ViewDefinition | undefined;
  readonly diagnostics: readonly Diagnostic[];
} {
  const document = parseDocument(text.replaceAll('\r\n', '\n'));
  const error = document.errors[0];
  if (error !== undefined) {
    const line = error.linePos?.[0].line;
    return {
      view: undefined,
      diagnostics: [
        {
          severity: 'error',
          code: 'invalid-view',
          message: `The view is not valid YAML: ${error.message.split('\n')[0] ?? ''}`,
          ...(line !== undefined ? { line } : {}),
        },
      ],
    };
  }
  const body: unknown = document.toJS();
  const key = isMap(document.contents) ? document.contents.get('key', true) : undefined;
  if (isScalar(key) && typeof key.value === 'number' && key.source !== undefined) {
    return readView({ ...(body as Record<string, unknown>), key: key.source });
  }
  return readView(body);
}

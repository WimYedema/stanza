import { readView, type Diagnostic, type ViewDefinition } from '@stanza/core';
import { isMap, isScalar, parseDocument } from 'yaml';

/**
 * Reads the body of a `keimeno-view` block (ADR 0111): YAML, which `core` then reads as a view.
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

/**
 * A scalar of a view as YAML: plain where YAML reads it back as the same text, else in single
 * quotes. A name, a choice or a key such as `0108` or `yes` is quoted, so it stays text.
 */
function scalar(value: string | boolean): string {
  if (typeof value === 'boolean') return String(value);
  const plain =
    /^[A-Za-z_][A-Za-z0-9 _./-]*$/.test(value) &&
    !value.endsWith(' ') &&
    !/^(?:true|false|yes|no|on|off|null|y|n)$/i.test(value);
  return plain ? value : `'${value.replaceAll("'", "''")}'`;
}

const flowList = (items: readonly string[]): string => `[${items.join(', ')}]`;

/**
 * The body of a `keimeno-view` block for a view (ADR 0111), in a fixed order and in flow style, as
 * the inspector writes it: `data`, `layout` when it is not a grid, `fields`, `filter`, `group`,
 * `sort`, `key` and `written` when it is false. It reads back as the same view.
 */
export function writeViewBlock(view: ViewDefinition): string {
  const lines = [`data: ${scalar(view.data)}`];
  if (view.layout !== 'grid') lines.push(`layout: ${view.layout}`);
  if (view.fields !== undefined) lines.push(`fields: ${flowList(view.fields.map(scalar))}`);
  if (view.filter.length > 0) {
    const entries = view.filter.map(({ field, values }) => {
      const written = values.map(scalar);
      return `${scalar(field)}: ${written.length === 1 ? (written[0] ?? '') : flowList(written)}`;
    });
    lines.push(`filter: { ${entries.join(', ')} }`);
  }
  if (view.group !== undefined) {
    const { field, descending, as } = view.group;
    const by = descending ? `-${field}` : scalar(field);
    lines.push(as === 'rows' ? `group: ${by}` : `group: { by: ${by}, as: ${as} }`);
  }
  if (view.sort.length > 0) {
    lines.push(
      `sort: ${flowList(view.sort.map(({ field, descending }) => (descending ? `-${field}` : scalar(field))))}`,
    );
  }
  if (view.key !== undefined) lines.push(`key: '${view.key.replaceAll("'", "''")}'`);
  if (view.written === false) lines.push('written: false');
  return lines.join('\n');
}

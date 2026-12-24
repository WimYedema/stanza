/**
 * Where the record types of a project name cell styles (ADR 0181): the values of its choices, for
 * the check that each style exists and for what the style editor says about a style.
 */
import type { ProjectSettings, StyleName, Stylesheet } from '@stanza/core';
import type { ProjectDiagnostic } from './diagnostics.js';
import { PROJECT_FILE } from './files.js';

/** A value of a choice field with the cell style its record type gives it. */
export interface CellStyleUse {
  readonly style: string;
  readonly recordType: string;
  readonly field: string;
  readonly value: string;
}

/** Every value that names a cell style, in the order of the types, their fields and the values. */
export function cellStyleUses(settings: Pick<ProjectSettings, 'recordTypes'>): CellStyleUse[] {
  return (settings.recordTypes ?? []).flatMap((type) =>
    type.fields.flatMap((field) =>
      Object.entries(field.styles ?? {}).map(([value, style]) => ({
        style,
        recordType: type.name,
        field: field.name,
        value,
      })),
    ),
  );
}

/** An error for each value whose cell style the stylesheet does not have, in the file of its type. */
export function checkCellStyles(
  settings: Pick<ProjectSettings, 'recordTypes'>,
  stylesheet: Stylesheet,
  files: ReadonlyMap<string, string>,
): ProjectDiagnostic[] {
  return cellStyleUses(settings).flatMap(({ style, recordType, field, value }) => {
    if (stylesheet.cellStyles?.has(style as StyleName) === true) return [];
    const file = files.get(recordType);
    const path = `fields.${field}.styles.${value}`;
    return [
      {
        file: file ?? PROJECT_FILE,
        severity: 'error',
        code: 'unknown-cell-style',
        message: `The value "${value}" has the cell style "${style}", which the stylesheet does not have.`,
        path: file === undefined ? `record-types.${recordType}.${path}` : path,
      },
    ];
  });
}

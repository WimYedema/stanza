/** What the document editor's webview is sent of the loaded project, as plain data. */
import { collectBlockIds, type ProjectSettings } from '@stanza/core';
import type { LoadedProject } from '@stanza/project';
import type { InlineDiagnostic, MetadataField } from '../shared/protocol.js';

/** The fields of the metadata of the project's documents, for the properties panel. */
export const metadataFields = (settings: ProjectSettings): readonly MetadataField[] | undefined =>
  settings.fields === undefined
    ? undefined
    : [...settings.fields].map(([name, field]) => ({ name, ...field }));

/** The IDs of the blocks of the other documents of the project, sorted. */
export function usedIds(loaded: LoadedProject, own: string): readonly string[] {
  return loaded.documents
    .filter((entry) => entry.path !== own)
    .flatMap((entry) => collectBlockIds(entry.document).map((block) => block.id))
    .sort();
}

/** What the checks of the project say about one of its documents, for the editor to show. */
export function inlineDiagnostics(loaded: LoadedProject, own: string): InlineDiagnostic[] {
  return loaded.diagnostics
    .filter((entry) => entry.file === own)
    .map((entry): InlineDiagnostic => ({
      severity: entry.severity,
      code: entry.code,
      message: entry.message,
      ...(entry.path !== undefined ? { path: entry.path } : {}),
      ...(entry.nodeId !== undefined ? { nodeId: entry.nodeId } : {}),
      ...(entry.fix?.kind === 'declare-variant'
        ? { fix: { kind: 'declare-variant', style: entry.fix.style, mark: entry.fix.mark } }
        : entry.fix?.kind === 'reference-path'
          ? {
              fix: {
                kind: 'reference-path',
                href: entry.fix.href,
                replacement: entry.fix.replacement,
              },
            }
          : {}),
    }));
}

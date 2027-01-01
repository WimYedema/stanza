/** The diagnostics the host sends for this document, as the editor shows them on its blocks (ADR 0057). */
import { isNodeId, type Diagnostic } from '@stanza/core';
import type { InlineDiagnostic, InlineFix } from '../../shared/protocol.js';

/** The diagnostics of the host for the editor, and the quick fix of each that has one (item 255). */
export function inlineDiagnostics(entries: readonly InlineDiagnostic[]): {
  readonly diagnostics: Diagnostic[];
  readonly fixes: WeakMap<Diagnostic, InlineFix>;
} {
  const fixes = new WeakMap<Diagnostic, InlineFix>();
  const diagnostics = entries.map((entry) => {
    const diagnostic: Diagnostic = {
      severity: entry.severity,
      code: entry.code,
      message: entry.message,
      ...(entry.path !== undefined ? { path: entry.path } : {}),
      ...(entry.nodeId !== undefined && isNodeId(entry.nodeId) ? { nodeId: entry.nodeId } : {}),
    };
    if (entry.fix !== undefined) fixes.set(diagnostic, entry.fix);
    return diagnostic;
  });
  return { diagnostics, fixes };
}

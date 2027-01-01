import type { Diagnostic } from '@stanza/core';
import type { StanzaEditor } from '@stanza/editor';
import type { InlineFix } from '../../shared/protocol.js';
import { el, redrawKeepingFocus } from '../shared/dom.js';

/**
 * The Problems tab of the inspector (ADR 0105, item 255): the diagnostics of the document, those
 * about the node chosen in the path bar first, each a link to its block, with the quick fixes that
 * VS Code's Problems panel offers for them. The count is on the tab and on the rail. VS Code's own
 * Problems panel stays as it is.
 */

export interface ProblemsTabHost {
  editor(): StanzaEditor | undefined;
  /** The quick fix of a diagnostic, as the host sent it. */
  fixOf(diagnostic: Diagnostic): InlineFix | undefined;
  /** Declares a mark in a style, as the fix of a refused mark does (ADR 0026). */
  declareVariant(style: string, mark: string): void;
  /** Updates the paths of the links to `href`, as the fix of the check does. */
  fixReferencePath(href: string): void;
  /** Shows the count on the tab and on the rail. */
  count(count: number): void;
  /** Whether the tab can be seen; it is not drawn while it cannot. */
  visible(): boolean;
}

export interface ProblemsTab {
  refresh(): void;
  schedule(): void;
}

const DRAW_DELAY_MS = 80;

/** Each level has its own icon and word, as in VS Code's Problems panel (ADR 0110). */
const SEVERITY_ICONS: Readonly<Record<Diagnostic['severity'], string>> = {
  error: '✖',
  warning: '⚠',
  info: 'ℹ',
};
const SEVERITY_LABELS: Readonly<Record<Diagnostic['severity'], string>> = {
  error: 'Error',
  warning: 'Warning',
  info: 'Information',
};

/** What the quick fix of a diagnostic says it does, as in VS Code's Problems panel. */
export function fixTitle(fix: InlineFix): string {
  return fix.kind === 'declare-variant'
    ? `Allow ${fix.mark} in the style "${fix.style}"`
    : `Update reference path to "${fix.replacement}"`;
}

export function createProblemsTab(root: HTMLElement, host: ProblemsTabHost): ProblemsTab {
  let waiting: ReturnType<typeof setTimeout> | undefined;
  let drawn: string | undefined;

  function item(diagnostic: Diagnostic, pos: number | undefined): HTMLElement {
    const entry = el('li', diagnostic.severity);
    const icon = el('span', 'problem-icon', SEVERITY_ICONS[diagnostic.severity]);
    icon.setAttribute('aria-hidden', 'true');
    entry.append(icon);
    const text = `${SEVERITY_LABELS[diagnostic.severity]}: ${diagnostic.message}`;
    if (pos === undefined) {
      entry.append(el('span', 'problem-text', text));
    } else {
      const link = el('button', 'problem-link', text);
      link.type = 'button';
      link.title = 'Go to the block';
      link.addEventListener('click', () => {
        const editor = host.editor();
        if (editor === undefined) return;
        editor.selectAt(pos);
        editor.focus();
      });
      entry.append(link);
    }
    entry.append(el('span', 'problem-code', diagnostic.code));
    const fix = host.fixOf(diagnostic);
    if (fix !== undefined) {
      const action = el('button', 'problem-fix', fixTitle(fix));
      action.type = 'button';
      action.addEventListener('click', () => {
        if (fix.kind === 'declare-variant') host.declareVariant(fix.style, fix.mark);
        else host.fixReferencePath(fix.href);
      });
      entry.append(action);
    }
    return entry;
  }

  function section(
    title: string,
    places: readonly { diagnostic: Diagnostic; pos?: number }[],
  ): HTMLElement {
    const part = el('section', 'inspector-section');
    part.append(el('h2', undefined, `${title} (${String(places.length)})`));
    const list = el('ul', 'inspector-checks problems');
    list.append(...places.map((place) => item(place.diagnostic, place.pos)));
    part.append(list);
    return part;
  }

  function draw(): void {
    clearTimeout(waiting);
    waiting = undefined;
    const editor = host.editor();
    const places = editor?.getDiagnosticPlaces() ?? [];
    host.count(places.length);
    if (!host.visible()) return;
    if (editor === undefined) {
      root.replaceChildren(el('p', 'muted', 'Nothing is open.'));
      drawn = undefined;
      return;
    }
    const path = editor.getSelectionPath();
    const level = path.find((each) => each.chosen) ?? path.at(-1);
    const here = new Set(
      level?.pos === undefined || level.kind === 'document'
        ? []
        : editor.getDiagnosticsAt(level.pos),
    );
    const atSelection = places.filter((place) => here.has(place.diagnostic));
    const elsewhere = places.filter((place) => !here.has(place.diagnostic));
    const key = JSON.stringify([
      atSelection.map((p) => [p.pos, p.diagnostic.code, p.diagnostic.message]),
      elsewhere.map((p) => [p.pos, p.diagnostic.code, p.diagnostic.message]),
      places.map((p) => host.fixOf(p.diagnostic) ?? null),
    ]);
    if (key === drawn) return;
    drawn = key;
    redrawKeepingFocus(root, () => {
      if (places.length === 0) {
        root.replaceChildren(el('p', 'ok', 'No problems in this document.'));
        return;
      }
      root.replaceChildren(
        ...(atSelection.length > 0 ? [section('At the selection', atSelection)] : []),
        section(atSelection.length > 0 ? 'Elsewhere' : 'In the document', elsewhere),
      );
    });
  }

  return {
    refresh: draw,
    schedule() {
      clearTimeout(waiting);
      waiting = setTimeout(draw, DRAW_DELAY_MS);
    },
  };
}

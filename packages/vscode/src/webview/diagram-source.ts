import { diagramSourceProblems } from '@stanza/core';
import type { CommandResult, EditorCommand, StanzaEditor } from '@stanza/editor';
import type { DiagramError, DrawnDiagram } from './diagram-drawer.js';

/**
 * The source of a diagram, edited under its drawing (ADR 0104, item 268). The source is typed in a
 * plain monospace field; a pause in the typing draws it again in place, so the drawing on the page
 * is the preview. While the source has an error, Mermaid's message stays under the field with its
 * line and the page keeps the last drawing that worked. Done puts the source in the document, and
 * the page then stores its pictures; Cancel, or Escape, leaves the diagram as it was.
 */

export interface DiagramSourceHost {
  editor(): StanzaEditor | undefined;
  /** Draws a source with the look of the stylesheet, or undefined when there is no stylesheet. */
  draw(id: string, source: string): Promise<DrawnDiagram | DiagramError | undefined>;
  /** Shows a drawing in place of the stored picture of the diagram, or the stored one again. */
  preview(id: string, drawn: DrawnDiagram | undefined): void;
  /** Draws the diagram from its new source and stores its pictures. */
  store(id: string, source: string): void;
  /** Shows what a command answered. */
  answered(command: EditorCommand, result: CommandResult): void;
}

export interface DiagramSource {
  /** Edits the source of the diagram with this ID. */
  open(id: string, source: string): void;
  /** Closes the field: `apply` puts what was typed in the document. */
  close(apply: boolean): void;
  /** The ID of the diagram whose source is open. */
  editing(): string | undefined;
}

/** How long typing pauses before the source is drawn again. */
const PREVIEW_DELAY_MS = 300;

/**
 * What Mermaid says, short, with the line of the source in front. A parse error names the line
 * first and says what it expected last, under a copy of the line; the rest is its first line.
 */
export function describeError(error: DiagramError): string {
  const lines = error.error
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');
  const first = lines[0] ?? '';
  const shown = /^Parse error on line \d+/i.test(first) ? (lines.at(-1) ?? first) : first;
  return error.line === undefined ? shown : `Line ${String(error.line)}: ${shown}`;
}

export function createDiagramSource(host: DiagramSourceHost): DiagramSource {
  const root = document.createElement('div');
  root.className = 'diagram-source';
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', 'Diagram source');
  // The panel sits in the page of the document, and must not take its text styles.
  root.setAttribute('contenteditable', 'false');

  const field = document.createElement('textarea');
  field.setAttribute('aria-label', 'Mermaid source');
  field.spellcheck = false;
  field.wrap = 'off';

  const problem = document.createElement('p');
  problem.className = 'diagram-problem';
  problem.setAttribute('role', 'status');

  const done = document.createElement('button');
  done.type = 'button';
  done.textContent = 'Done';
  done.title = 'Put the source in the document (Ctrl+Enter)';
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.textContent = 'Cancel';
  cancel.title = 'Leave the diagram as it was (Escape)';
  const row = document.createElement('div');
  row.className = 'row';
  const note = document.createElement('span');
  note.className = 'diagram-note';
  note.textContent = 'Mermaid. The look comes from the stylesheet.';
  row.append(done, cancel, note);
  root.append(field, problem, row);

  let id: string | undefined;
  let original = '';
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** Counts the drawings, so that an older one that finishes late is not shown. */
  let drawing = 0;

  const fitRows = (): void => {
    field.rows = Math.min(20, Math.max(4, field.value.split('\n').length + 1));
  };

  async function preview(): Promise<void> {
    if (id === undefined) return;
    const current = id;
    const source = field.value;
    drawing += 1;
    const mine = drawing;
    const result = await host.draw(current, source);
    if (mine !== drawing || id !== current || result === undefined) return;
    if ('error' in result) {
      problem.textContent = describeError(result);
      problem.dataset['kind'] = 'error';
      return;
    }
    host.preview(current, result);
    // What Mermaid draws, but the document check reports (ADR 0104).
    const found = diagramSourceProblems(source)[0];
    problem.textContent = found === undefined ? '' : `Line ${String(found.line)}: ${found.message}`;
    problem.dataset['kind'] = found?.severity ?? '';
  }

  function schedule(): void {
    clearTimeout(timer);
    timer = setTimeout(() => {
      void preview();
    }, PREVIEW_DELAY_MS);
  }

  function close(apply: boolean): void {
    const current = id;
    if (current === undefined) return;
    id = undefined;
    clearTimeout(timer);
    drawing += 1;
    const editor = host.editor();
    editor?.setDiagramPanel(undefined);
    // Blank lines at the end would stand in the fence of the file, and draw nothing.
    const source = field.value.trimEnd();
    const pos = editor?.positionOf(current);
    if (editor === undefined || pos === undefined) {
      host.preview(current, undefined);
      return;
    }
    editor.selectAt(pos);
    if (apply && source !== original) {
      const command: EditorCommand = { type: 'set-figure', mermaid: source };
      const result = editor.run(command);
      host.answered(command, result);
      if (result.ok) host.store(current, source);
      else host.preview(current, undefined);
    } else host.preview(current, undefined);
    editor.focus();
  }

  field.addEventListener('input', () => {
    fitRows();
    schedule();
  });
  field.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close(false);
    } else if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      close(true);
    } else if (event.key === 'Tab' && !event.shiftKey && !event.ctrlKey && !event.altKey) {
      // Indents, as in a code editor; Shift+Tab still leaves the field.
      event.preventDefault();
      field.setRangeText('  ', field.selectionStart, field.selectionEnd, 'end');
      schedule();
    }
  });
  done.addEventListener('click', () => {
    close(true);
  });
  cancel.addEventListener('click', () => {
    close(false);
  });

  return {
    open(next, source) {
      const editor = host.editor();
      if (editor === undefined) return;
      if (id !== undefined) close(true);
      id = next;
      original = source;
      field.value = source;
      problem.textContent = '';
      problem.dataset['kind'] = '';
      fitRows();
      editor.setDiagramPanel({ id: next, element: root });
      field.focus();
      field.setSelectionRange(source.length, source.length);
      void preview();
    },
    close,
    editing: () => id,
  };
}

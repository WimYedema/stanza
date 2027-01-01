/**
 * The prompt of Define term (ADR 0163): one field under the selected term for a short definition.
 * Enter adds the term with it to the project's list, Escape gives it up; either way the author
 * stays in the document.
 */
import type { StanzaEditor } from '@stanza/editor';

export interface TermPromptHost {
  /** The editor, or nothing while there is none. */
  editor(): StanzaEditor | undefined;
}

export interface TermPrompt {
  /** Asks for the definition of `term`; `define` gets it, trimmed, and may get an empty one. */
  open(term: string, define: (definition: string) => void): void;
  close(): void;
}

export function createTermPrompt(root: HTMLElement, host: TermPromptHost): TermPrompt {
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'Define term');
  const label = document.createElement('p');
  label.className = 'term';
  const input = document.createElement('input');
  input.type = 'text';
  input.placeholder = 'A short definition';
  const hint = document.createElement('p');
  hint.className = 'hint';
  hint.textContent =
    'Enter adds the term to the list of terms; Escape does not. The definition can be left empty.';
  root.replaceChildren(label, input, hint);

  let pending: ((definition: string) => void) | undefined;

  function close(refocus: boolean): void {
    if (root.hidden) return;
    root.hidden = true;
    pending = undefined;
    if (refocus) host.editor()?.focus();
  }

  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      const define = pending;
      close(true);
      define?.(input.value.replace(/\s+/g, ' ').trim());
    } else if (event.key === 'Escape') {
      event.preventDefault();
      close(true);
    }
  });
  root.addEventListener('focusout', (event) => {
    if (!(event.relatedTarget instanceof Node && root.contains(event.relatedTarget))) close(false);
  });

  return {
    open(term, define) {
      const editor = host.editor();
      if (editor === undefined) return;
      pending = define;
      label.textContent = `Define ${term}`;
      input.setAttribute('aria-label', `Definition of ${term}`);
      input.value = '';
      // Under the selection, in place, kept inside the window.
      const box = editor.selectionBox();
      const view = root.ownerDocument.defaultView;
      if (box !== undefined) {
        const width = view?.innerWidth ?? 0;
        root.style.top = `${String(Math.round(box.bottom + 6))}px`;
        root.style.left = `${String(Math.max(8, Math.min(Math.round(box.left), width - 380)))}px`;
      }
      root.hidden = false;
      input.focus();
    },
    close() {
      close(true);
    },
  };
}

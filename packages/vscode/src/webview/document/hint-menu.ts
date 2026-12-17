import type { EditorHint, StanzaEditor } from '@stanza/editor';
import { MAX_DISMISSED_HINTS } from '../../shared/protocol.js';

/**
 * The menu of a hint (ADR 0132): why it is offered, its one conversion and Dismiss, at the button in
 * the margin. A block with several hints, such as two typed references, lists each with its own
 * conversion and Dismiss (ADR 0135). Enter uses the hint of the focused line, Delete dismisses it,
 * Escape closes the menu, and the focus goes back to the text. The dismissed hints of the document are kept here and sent to the host, which
 * keeps them in the workspace of the person, never in the files.
 */

export interface HintMenuHost {
  editor(): StanzaEditor | undefined;
  /** Sends what was typed before a hint is used, so that Undo takes back the hint alone. */
  flush(): void;
  /** Says something in the live region. */
  say(text: string): void;
  /** Gives the host every dismissed key of the document, to keep. */
  keep(keys: readonly string[]): void;
  /**
   * Opens the Properties tab at the action of a hint that writes outside the document, with the
   * cursor in its block and the focus on the action (ADR 0134).
   */
  openAction(hint: EditorHint): void;
}

export interface HintMenu {
  open(hint: EditorHint): void;
  close(): void;
  use(hint: EditorHint): void;
  dismiss(hint: EditorHint): void;
  /** The dismissed keys the host kept, when a document is opened; those whose block is gone go. */
  start(keys: readonly string[]): void;
  /** Takes back the dismissal of a hint, from the Hints tab (ADR 0152). */
  restore(key: string): void;
}

/** What the live region says when the cursor comes to a block with a hint. */
export const reachedText = (hint: EditorHint, mac: boolean): string =>
  `Hint: ${hint.label}. ${mac ? 'Cmd' : 'Ctrl'}+. to open.`;

export function createHintMenu(root: HTMLElement, host: HintMenuHost, mac: boolean): HintMenu {
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'Hint');
  let dismissed: string[] = [];
  let current: EditorHint | undefined;
  /** The hint of each button of the menu, for Delete. */
  let hintOf = new Map<Element, EditorHint>();

  function close(refocus: boolean): void {
    if (root.hidden) return;
    root.hidden = true;
    current = undefined;
    if (refocus) host.editor()?.focus();
  }

  function use(hint: EditorHint): void {
    const editor = host.editor();
    close(false);
    if (editor === undefined) return;
    if (hint.conversion.type === 'open') {
      host.openAction(hint);
      host.say(`${hint.label.replace(/…$/, '')}: in the Properties tab.`);
      return;
    }
    host.flush();
    if (editor.useHint(hint)) {
      host.flush();
      host.say(`Done: ${hint.label}.`);
    } else host.say('The hint no longer applies.');
    editor.focus();
  }

  function dismiss(hint: EditorHint): void {
    const editor = host.editor();
    close(false);
    if (editor === undefined) return;
    editor.dismissHint(hint);
    dismissed = [...dismissed.filter((key) => key !== hint.key), hint.key].slice(
      -MAX_DISMISSED_HINTS,
    );
    host.keep(dismissed);
    host.say('Hint dismissed for this block.');
    editor.focus();
  }

  function item(text: string, key: string, run: () => void): HTMLButtonElement {
    const made = document.createElement('button');
    made.type = 'button';
    made.textContent = text;
    const shortcut = document.createElement('kbd');
    shortcut.textContent = key;
    made.append(' ', shortcut);
    made.addEventListener('click', run);
    return made;
  }

  root.addEventListener('keydown', (event) => {
    if (current === undefined) return;
    const hint =
      document.activeElement === null ? current : (hintOf.get(document.activeElement) ?? current);
    if (event.key === 'Escape') {
      event.preventDefault();
      close(true);
    } else if (event.key === 'Delete') {
      event.preventDefault();
      dismiss(hint);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const buttons = [...root.querySelectorAll('button')];
      const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
      const step = event.key === 'ArrowDown' ? 1 : -1;
      buttons[(at + step + buttons.length) % buttons.length]?.focus();
    }
  });
  root.addEventListener('focusout', (event) => {
    if (!(event.relatedTarget instanceof Node && root.contains(event.relatedTarget))) close(false);
  });

  return {
    open(hint) {
      const editor = host.editor();
      if (editor === undefined) return;
      current = hint;
      const hints = editor.blockHints(hint);
      const listed = hints.length > 0 ? hints : [hint];
      const why = document.createElement('p');
      why.textContent = hint.why;
      const keys = document.createElement('p');
      keys.className = 'hint';
      keys.textContent = `${mac ? 'Cmd' : 'Ctrl'}+. opens the hint at the cursor · Esc closes`;
      hintOf = new Map();
      let make: HTMLButtonElement | undefined;
      const lines = listed.flatMap((each) => {
        const used = item(each.label, 'Enter', () => {
          use(each);
        });
        const drop = item(
          listed.length === 1
            ? 'Dismiss for this block'
            : `Dismiss: ${each.label.replace(/^Make reference: /, '')}`,
          'Delete',
          () => {
            dismiss(each);
          },
        );
        hintOf.set(used, each);
        hintOf.set(drop, each);
        if (each === hint || (each.key === hint.key && each.span?.from === hint.span?.from)) {
          make = used;
        }
        return [used, drop];
      });
      root.replaceChildren(why, ...lines, keys);
      const box = editor.hintBox(hint);
      if (box !== undefined) {
        root.style.top = `${String(Math.round(box.bottom + 4))}px`;
        root.style.left = `${String(Math.max(8, Math.round(box.left - 32)))}px`;
      }
      root.hidden = false;
      (make ?? lines[0])?.focus();
    },
    close() {
      close(true);
    },
    use,
    dismiss,
    start(keys) {
      const editor = host.editor();
      if (editor === undefined) return;
      dismissed = [...editor.setDismissedHints(keys)];
      if (dismissed.length !== keys.length) host.keep(dismissed);
    },
    restore(key) {
      const editor = host.editor();
      if (editor === undefined || !dismissed.includes(key)) return;
      dismissed = [...editor.setDismissedHints(dismissed.filter((each) => each !== key))];
      host.keep(dismissed);
      host.say('The hint is back.');
    },
  };
}

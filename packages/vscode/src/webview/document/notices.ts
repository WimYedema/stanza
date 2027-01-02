import type { DeclareVariantFix } from '@stanza/core';
import type { CommandResult, EditorCommand } from '@stanza/editor';
import type { WebviewMessage } from '../../shared/protocol.js';
import { keepSelection } from './toolbar.js';

export interface Notices {
  /** Shows a line of text in place of what was there. */
  readonly say: (text: string) => void;
  /**
   * Says something about the key just pressed in a short note at the cursor, read out by a screen
   * reader, which goes on the next key or click (ADR 0117). Without a note it is said on the line.
   */
  readonly tell: (text: string) => void;
  /** Says something at the cursor as `tell` does, with a button for what can be done about it. */
  readonly offer: (text: string, label: string, title: string, act: () => void) => void;
  /** Shows what a command answered. A refusal that a variant would remove offers to declare it. */
  readonly answered: (command: EditorCommand, result: CommandResult) => void;
  /**
   * Asks the host for the styles of a table of contents of `depth` levels; the command that needs
   * them, if there is one, runs when they are there.
   */
  readonly addContentsStyles: (depth: number, command?: EditorCommand) => void;
  /** The host has changed the stylesheet, or not. On success the refused command is tried again. */
  readonly declared: (ok: boolean, message: string) => void;
}

/** The note at the selection for a mark the style does not offer (ADR 0105, item 256). */
export interface VariantNote {
  /** The element of the note, outside the page. */
  readonly root: HTMLElement;
  /** Where the selection is on the screen, or undefined when it cannot be told. */
  readonly at: () =>
    { readonly top: number; readonly bottom: number; readonly left: number } | undefined;
  /** The name of a paragraph style as the person sees it. */
  readonly styleLabel: (style: string) => string;
  /** Gives the focus back to the text. */
  readonly focusText: () => void;
}

const MARK_NAMES: Readonly<Record<string, string>> = {
  strong: 'Strong',
  emphasis: 'Emphasis',
  code: 'Code',
  link: 'Link',
};

/**
 * The line under the toolbar. A refusal that the stylesheet could remove carries the offer to do
 * that: nothing is declared until the person editing asks for it (ADR 0026). The command that was
 * refused is tried again once, when the host says that the variant is declared.
 *
 * With a note, such a refusal is not on the line but in a short note at the selection, read out by
 * a screen reader, with Declare variant and Dismiss (ADR 0105, item 256). It goes on the next key
 * or a click elsewhere; Tab moves into it, and Escape closes it. The inspector's list of marks
 * keeps the same offer for as long as the style is the same.
 */
export function createNotices(
  root: HTMLElement,
  send: (message: WebviewMessage) => void,
  run: (command: EditorCommand) => CommandResult | undefined,
  note?: VariantNote,
): Notices {
  let retry: EditorCommand | undefined;
  /** Set once the note can be dismissed, after the event that refused the mark. */
  let armed = false;

  const say = (text: string): void => {
    root.textContent = text;
  };

  const declare = (command: EditorCommand, fix: DeclareVariantFix): void => {
    retry = command;
    say(`Declaring ${fix.mark} in the style ${fix.style}...`);
    send({ type: 'declare-variant', style: fix.style, mark: fix.mark });
  };

  function closeNote(refocus: boolean): void {
    if (note === undefined || note.root.hidden) return;
    note.root.hidden = true;
    note.root.replaceChildren();
    armed = false;
    if (refocus) note.focusText();
  }

  /** Opens the note with a line of text and one thing to do, beside Dismiss; or the text alone. */
  function openNote(
    message: string,
    label?: string,
    title?: string,
    act?: () => void,
    about = 'Mark not offered',
  ): void {
    if (note === undefined) return;
    const text = document.createElement('p');
    text.textContent = message;
    note.root.setAttribute('aria-label', act === undefined ? 'Note' : about);
    if (act === undefined || label === undefined) {
      note.root.replaceChildren(text);
      place(note);
      return;
    }
    const yes = document.createElement('button');
    yes.type = 'button';
    yes.textContent = label;
    yes.title = title ?? label;
    const no = document.createElement('button');
    no.type = 'button';
    no.textContent = 'Dismiss';
    keepSelection(yes);
    keepSelection(no);
    yes.addEventListener('click', () => {
      closeNote(true);
      act();
    });
    no.addEventListener('click', () => {
      closeNote(true);
    });
    const row = document.createElement('div');
    row.className = 'row';
    row.append(yes, no);
    note.root.replaceChildren(text, row);
    place(note);
  }

  /** Shows the note under the selection, armed after the event that opened it. */
  function place(shown: VariantNote): void {
    const at = shown.at();
    shown.root.style.top = at === undefined ? '' : `${String(at.bottom + 6)}px`;
    shown.root.style.left = at === undefined ? '' : `${String(Math.max(8, at.left - 12))}px`;
    shown.root.hidden = false;
    // The key or click that refused the mark is still going on: the note waits for the next one.
    armed = false;
    setTimeout(() => {
      armed = true;
    }, 0);
  }

  if (note !== undefined) {
    note.root.hidden = true;
    note.root.setAttribute('role', 'alert');
    note.root.setAttribute('aria-label', 'Mark not offered');
    document.addEventListener(
      'keydown',
      (event) => {
        if (note.root.hidden || !armed) return;
        const inside = event.target instanceof Node && note.root.contains(event.target);
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          closeNote(true);
        } else if (event.key === 'Tab' && !inside && note.root.querySelector('button') !== null) {
          event.preventDefault();
          event.stopPropagation();
          note.root.querySelector('button')?.focus();
        } else if (!inside) closeNote(false);
      },
      true,
    );
    document.addEventListener(
      'mousedown',
      (event) => {
        if (note.root.hidden || !armed) return;
        if (event.target instanceof Node && note.root.contains(event.target)) return;
        closeNote(false);
      },
      true,
    );
  }

  const tell = (text: string): void => {
    if (note === undefined) {
      say(text);
      return;
    }
    closeNote(false);
    say('');
    openNote(text);
  };

  const offer: Notices['offer'] = (text, label, title, act) => {
    closeNote(false);
    say(note === undefined ? text : '');
    openNote(text, label, title, act, 'Note');
  };

  const answered = (command: EditorCommand, result: CommandResult): void => {
    retry = undefined;
    closeNote(false);
    if (result.ok) {
      say('');
      if (result.note !== undefined) tell(result.note);
      return;
    }
    const { fix, leftOff } = result;
    // Bold in a style that takes it as a lead-in only (ADR 0189).
    const start = (style: string): string =>
      `Strong is only for the start of a block in ${style}, as its lead-in, so nothing was changed.`;
    if (leftOff !== undefined && note !== undefined) {
      // A decision of the stylesheet: it is changed in the style editor, not from here (ADR 0107).
      say('');
      const mark = MARK_NAMES[leftOff.mark] ?? leftOff.mark;
      openNote(
        result.startOnly === true
          ? start(note.styleLabel(leftOff.style))
          : `${mark} is left off in ${note.styleLabel(leftOff.from)} on purpose, so nothing was changed.`,
        'Edit style',
        `Open the marks of ${leftOff.style} in the style editor`,
        () => {
          send({
            type: 'edit-styles',
            style: { kind: 'paragraph-style', name: leftOff.style },
            mark: leftOff.mark,
          });
        },
      );
      return;
    }
    if (fix !== undefined && note !== undefined) {
      // In place of the line, for this refusal.
      say('');
      openNote(
        result.startOnly === true
          ? start(note.styleLabel(fix.style))
          : `${MARK_NAMES[fix.mark] ?? fix.mark} is not offered in ${note.styleLabel(fix.style)}, so nothing was changed.`,
        'Declare variant',
        `Declare ${fix.mark} in the style ${fix.style}, so that it is offered there (ADR 0026)`,
        () => {
          declare(command, fix);
        },
      );
      return;
    }
    say(`${result.reason}: ${result.message}`);
    if (fix === undefined) return;
    const button = document.createElement('button');
    button.textContent = `Allow ${fix.mark} in ${fix.style}`;
    keepSelection(button);
    button.addEventListener('click', () => {
      declare(command, fix);
    });
    root.append(' ', button);
  };

  return {
    say,
    tell,
    offer,
    answered,
    addContentsStyles(depth, command) {
      retry = command;
      say('Adding the styles to the stylesheet...');
      send({ type: 'add-contents-styles', depth });
    },
    declared(ok, message) {
      const command = retry;
      retry = undefined;
      if (!ok) {
        say(message);
        return;
      }
      say('');
      const result = command === undefined ? undefined : run(command);
      if (command !== undefined && result !== undefined) answered(command, result);
    },
  };
}

import type { CommandResult, EditorCommand, StanzaEditor } from '@stanza/editor';

/**
 * The prompt of a new figure (ADR 0102): what the image shows (its alt text), whether it only
 * decorates, and its size, full or half the text width. It opens once the image is picked, since a
 * figure needs its alt text before it is in the document. A figure that is there already is edited
 * in the Object tab of the inspector (ADR 0105). The editor decides what is allowed.
 *
 * A new diagram (item 268) is asked for in the same way, before its source: it is inserted with a
 * small flowchart, whose source then opens under it.
 */

/** The source a new diagram starts with: small, and plainly to be replaced. */
export const NEW_DIAGRAM_SOURCE = 'flowchart LR\n  A[Start] --> B[End]';

export interface FigurePromptHost {
  /** The editor, or nothing while there is none. */
  editor(): StanzaEditor | undefined;
  /** Shows what a command answered. */
  answered(command: EditorCommand, result: CommandResult): void;
  /** A new diagram was inserted and is selected: its source can open. */
  diagramInserted(): void;
}

export interface FigurePrompt {
  /** For a new figure with the picked image. */
  open(src: string): void;
  /** For a new diagram. */
  openDiagram(): void;
  close(): void;
}

export function createFigurePrompt(root: HTMLElement, host: FigurePromptHost): FigurePrompt {
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'Figure');

  const alt = document.createElement('input');
  alt.type = 'text';
  alt.setAttribute('aria-label', 'What the image shows (alt text)');
  alt.placeholder = 'What the image shows, for those who cannot see it';

  const decorative = document.createElement('input');
  decorative.type = 'checkbox';
  const decorativeLabel = document.createElement('label');
  decorativeLabel.append(decorative, ' Only decorates: no alt text');

  const size = document.createElement('select');
  size.setAttribute('aria-label', 'Size');
  for (const [value, text] of [
    ['full', 'Full text width'],
    ['half', 'Half the text width'],
  ] as const) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = text;
    size.append(option);
  }

  const ok = document.createElement('button');
  ok.type = 'button';
  ok.textContent = 'Insert';
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.textContent = 'Cancel';

  const row = document.createElement('div');
  row.className = 'row';
  row.append(decorativeLabel, size, ok, cancel);
  const hint = document.createElement('p');
  hint.className = 'hint';
  root.replaceChildren(alt, row, hint);

  /** The image of the new figure, or undefined for a new diagram. */
  let newSrc: string | undefined = '';

  const showDecorative = (): void => {
    alt.disabled = decorative.checked;
  };

  function close(refocus: boolean): void {
    if (root.hidden) return;
    root.hidden = true;
    if (refocus) host.editor()?.focus();
  }

  function apply(): void {
    const editor = host.editor();
    if (editor === undefined) {
      close(false);
      return;
    }
    const fields = {
      alt: alt.value,
      decorative: decorative.checked,
      size: size.value === 'half' ? ('half' as const) : ('full' as const),
    };
    const command: EditorCommand =
      newSrc === undefined
        ? { type: 'insert-diagram', mermaid: NEW_DIAGRAM_SOURCE, ...fields }
        : { type: 'insert-figure', src: newSrc, ...fields };
    const result = editor.run(command);
    if (!result.ok && result.reason === 'invalid-argument') {
      // The prompt stays open, so that the alt text can be put right.
      hint.textContent = result.message;
      alt.focus();
      return;
    }
    close(false);
    host.answered(command, result);
    if (result.ok && newSrc === undefined) host.diagramInserted();
    else editor.focus();
  }

  function show(src: string | undefined, text: string, placeholder: string): void {
    if (host.editor() === undefined) return;
    newSrc = src;
    alt.value = '';
    alt.placeholder = placeholder;
    decorative.checked = false;
    size.value = 'full';
    hint.textContent = text;
    showDecorative();
    root.hidden = false;
    alt.focus();
  }

  decorative.addEventListener('change', showDecorative);
  ok.addEventListener('click', apply);
  cancel.addEventListener('click', () => {
    close(true);
  });
  root.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && event.target !== cancel) {
      event.preventDefault();
      apply();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      close(true);
    }
  });
  root.addEventListener('focusout', (event) => {
    if (!(event.relatedTarget instanceof Node && root.contains(event.relatedTarget))) close(false);
  });

  return {
    open(src) {
      show(
        src,
        `The image is ${src}. Say what it shows, then Enter inserts the figure.`,
        'What the image shows, for those who cannot see it',
      );
    },
    openDiagram() {
      show(
        undefined,
        'Say what the diagram will show, then Enter inserts it and opens its source.',
        'What the diagram shows, for those who cannot see it',
      );
    },
    close() {
      close(true);
    },
  };
}

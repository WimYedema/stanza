import type { CommandResult, EditorCommand, StanzaEditor } from '@stanza/editor';
import type { FigurePurpose } from '../shared/protocol.js';

/**
 * The prompt of a figure (ADR 0102): what the image shows (its alt text), whether it only
 * decorates, and its size, full or half the text width. It opens for a new figure once its image
 * is picked, and for the selected figure from the Figure button or a double click, where it can
 * also replace the image. The editor decides what is allowed; the figure keeps its ID.
 */

export interface FigurePromptHost {
  /** The editor, or nothing while there is none. */
  editor(): StanzaEditor | undefined;
  /** Shows what a command answered. */
  answered(command: EditorCommand, result: CommandResult): void;
  /** Asks the host for an image, for a new figure or for the selected one. */
  pick(purpose: FigurePurpose): void;
}

export interface FigurePrompt {
  /** For a new figure with the picked image, or, without one, for the selected figure. */
  open(src?: string): void;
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

  const replace = document.createElement('button');
  replace.type = 'button';
  replace.textContent = 'Replace image…';
  const ok = document.createElement('button');
  ok.type = 'button';
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.textContent = 'Cancel';

  const row = document.createElement('div');
  row.className = 'row';
  row.append(decorativeLabel, size, replace, ok, cancel);
  const hint = document.createElement('p');
  hint.className = 'hint';
  root.replaceChildren(alt, row, hint);

  /** The image of a new figure; undefined while the prompt is for the selected one. */
  let newSrc: string | undefined;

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
        ? { type: 'set-figure', ...fields }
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
    editor.focus();
  }

  decorative.addEventListener('change', showDecorative);
  ok.addEventListener('click', apply);
  cancel.addEventListener('click', () => {
    close(true);
  });
  replace.addEventListener('click', () => {
    close(false);
    host.pick('replace');
  });
  root.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && event.target !== replace && event.target !== cancel) {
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
      const editor = host.editor();
      if (editor === undefined) return;
      const figure = src === undefined ? editor.getContext().figure : undefined;
      if (src === undefined && figure === undefined) return;
      newSrc = src;
      alt.value = figure?.alt ?? '';
      decorative.checked = figure?.decorative ?? false;
      size.value = figure?.size ?? 'full';
      replace.hidden = src !== undefined;
      ok.textContent = src === undefined ? 'Apply' : 'Insert';
      hint.textContent =
        src === undefined
          ? `The image is ${figure?.src ?? ''}. Enter applies; the figure keeps its ID.`
          : `The image is ${src}. Say what it shows, then Enter inserts the figure.`;
      showDecorative();
      root.hidden = false;
      (decorative.checked ? decorative : alt).focus();
      alt.select();
    },
    close() {
      close(true);
    },
  };
}

import * as vscode from 'vscode';
import type { StyleChoiceView, StyleFamilyView, StylesShownView } from '../shared/protocol.js';

/**
 * Stanza: Apply Style… and Stanza: Apply Character Style… (ADR 0168): each lists the styles of its
 * family in the stylesheet of the document editor in front, and applies the one chosen to the
 * selection. Each takes a style name as an argument, for a key binding, and then lists nothing.
 */

export const APPLY_STYLE_COMMAND = 'stanza.applyStyle';
export const APPLY_CHARACTER_STYLE_COMMAND = 'stanza.applyCharacterStyle';

/** The document editor in front, as the commands need it. */
export interface StyleTarget {
  /** The styles of its stylesheet, or undefined when no document editor is in front. */
  stylesShown(): StylesShownView | undefined;
  /** Applies a style of a family to its selection. */
  applyStyle(family: StyleFamilyView, style: string): void;
}

const WORDS: Readonly<Record<StyleFamilyView, { readonly kind: string; readonly title: string }>> =
  {
    paragraph: { kind: 'paragraph style', title: 'Apply a style' },
    character: { kind: 'character style', title: 'Apply a character style' },
  };

/** The style a name or a label means: by its name first, then by its label, case ignored. */
export function findStyle(
  choices: readonly StyleChoiceView[],
  wanted: string,
): StyleChoiceView | undefined {
  const lower = wanted.trim().toLowerCase();
  return (
    choices.find((choice) => choice.name === wanted.trim()) ??
    choices.find((choice) => choice.label.toLowerCase() === lower)
  );
}

/**
 * Applies a style of a family to the selection of the editor in front: the one named by the
 * argument, or the one chosen from a list. Says why when there is no editor, no such style, or no
 * style of the family.
 */
export async function applyStyleCommand(
  target: StyleTarget,
  family: StyleFamilyView,
  argument: unknown,
): Promise<void> {
  const { kind, title } = WORDS[family];
  const shown = target.stylesShown();
  if (shown === undefined) {
    await vscode.window.showInformationMessage(
      `Stanza: open a document in the Stanza editor to apply a ${kind}.`,
    );
    return;
  }
  const choices = shown[family];
  if (typeof argument === 'string' && argument.trim() !== '') {
    const found = findStyle(choices, argument);
    if (found === undefined) {
      await vscode.window.showWarningMessage(
        `Stanza: the stylesheet has no ${kind} "${argument}". Nothing was changed.`,
      );
      return;
    }
    target.applyStyle(family, found.name);
    return;
  }
  if (choices.length === 0) {
    await vscode.window.showInformationMessage(`Stanza: the stylesheet has no ${kind}.`);
    return;
  }
  const picked = await vscode.window.showQuickPick(
    choices.map((choice) => ({
      label: choice.label,
      ...(choice.label === choice.name ? {} : { description: choice.name }),
      name: choice.name,
    })),
    { title, placeHolder: `The ${kind} to apply to the selection` },
  );
  if (picked !== undefined) target.applyStyle(family, picked.name);
}

export function registerStyleCommands(target: StyleTarget): vscode.Disposable[] {
  return [
    vscode.commands.registerCommand(APPLY_STYLE_COMMAND, (style?: unknown) =>
      applyStyleCommand(target, 'paragraph', style),
    ),
    vscode.commands.registerCommand(APPLY_CHARACTER_STYLE_COMMAND, (style?: unknown) =>
      applyStyleCommand(target, 'character', style),
    ),
  ];
}

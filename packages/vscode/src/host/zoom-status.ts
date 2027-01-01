import * as vscode from 'vscode';
import { ZOOM_PERCENTS, type ZoomRequestView, type ZoomSettingView } from '../shared/protocol.js';

/**
 * The zoom of the page in VS Code's status bar (ADR 0106), as VS Code's image preview has it. It is
 * shown while a Stanza document is the active editor; a click offers the steps and Fit width.
 * Stanza: Zoom In, Zoom Out and Reset Zoom do the same from the Command Palette.
 */

export const ZOOM_COMMAND = 'stanza.zoom';
export const ZOOM_IN_COMMAND = 'stanza.zoomIn';
export const ZOOM_OUT_COMMAND = 'stanza.zoomOut';
export const ZOOM_RESET_COMMAND = 'stanza.zoomReset';

/** What the active editor shows: its setting and the percentage that comes to. */
export interface ZoomShown {
  readonly zoom: ZoomSettingView;
  readonly percent: number;
}

/** The text of the status bar entry: the step, or Fit with what it comes to. */
export const zoomText = (shown: ZoomShown): string =>
  shown.zoom === 'fit' ? `Fit ${String(shown.percent)}%` : `${String(shown.percent)}%`;

/** The choices of the status bar entry, the one shown now marked. */
export function zoomChoices(
  shown: ZoomShown | undefined,
): (vscode.QuickPickItem & { readonly zoom: ZoomSettingView })[] {
  const current = (zoom: ZoomSettingView): string | undefined =>
    shown?.zoom === zoom ? 'current' : undefined;
  const fit = current('fit');
  return [
    {
      label: 'Fit width',
      detail: 'The page follows the width of the editor.',
      zoom: 'fit',
      ...(fit !== undefined ? { description: fit } : {}),
    },
    ...ZOOM_PERCENTS.map((percent) => {
      const description = current(percent);
      return {
        label: `${String(percent)}%`,
        zoom: percent,
        ...(description !== undefined ? { description } : {}),
      };
    }),
  ];
}

/** What the status bar needs of the editors. */
export interface ZoomTarget {
  /** What the active Stanza editor shows, or undefined when no Stanza editor is active. */
  zoomShown(): ZoomShown | undefined;
  /** Asks the active Stanza editor for a zoom. */
  zoom(request: ZoomRequestView): void;
}

export class ZoomStatus implements vscode.Disposable {
  private readonly item = vscode.window.createStatusBarItem(
    'stanza.zoom',
    vscode.StatusBarAlignment.Right,
    100,
  );

  constructor() {
    this.item.name = 'Stanza Zoom';
    this.item.command = ZOOM_COMMAND;
    this.item.tooltip = 'Zoom of the page. Click to choose a step or Fit width.';
  }

  /** Shows what the active Stanza editor shows, or hides the entry when there is none. */
  show(shown: ZoomShown | undefined): void {
    if (shown === undefined) {
      this.item.hide();
      return;
    }
    this.item.text = zoomText(shown);
    this.item.show();
  }

  dispose(): void {
    this.item.dispose();
  }
}

export function registerZoomCommands(target: ZoomTarget): vscode.Disposable[] {
  return [
    vscode.commands.registerCommand(ZOOM_COMMAND, async () => {
      if (target.zoomShown() === undefined) return;
      const picked = await vscode.window.showQuickPick(zoomChoices(target.zoomShown()), {
        title: 'Zoom of the page',
      });
      if (picked !== undefined) target.zoom(picked.zoom);
    }),
    vscode.commands.registerCommand(ZOOM_IN_COMMAND, () => {
      target.zoom('in');
    }),
    vscode.commands.registerCommand(ZOOM_OUT_COMMAND, () => {
      target.zoom('out');
    }),
    vscode.commands.registerCommand(ZOOM_RESET_COMMAND, () => {
      target.zoom(100);
    }),
  ];
}

/** The extension: registers the editors, the commands and the checks of Stanza projects. */
// First, so that it takes the time before the rest of the bundle runs (ADR 0101).
import { loadedAt } from './load-start.js';
import { performance } from 'node:perf_hooks';
import * as vscode from 'vscode';
import { StylesheetSaves } from './declare-variant.js';
import { DataEditorProvider, saveActiveDataEditor } from './data-provider.js';
import { registerEditStyles } from './edit-styles-command.js';
import { registerOpenDataEditor } from './open-data-command.js';
import { ExportOnSave } from './export-on-save.js';
import { registerExportDocx } from './export-docx-command.js';
import { registerAdoptMarkdown } from './adopt-markdown-command.js';
import { registerAddAgentInstructions } from './add-agent-instructions-command.js';
import { registerGoToHeading } from './go-to-heading-command.js';
import { registerGoToLine } from './go-to-line-command.js';
import { registerImportCover } from './import-cover-command.js';
import { registerImportWord } from './import-word-command.js';
import { registerPullReview } from './review-pull-command.js';
import { registerGetAllComments } from './review-round.js';
import {
  registerDefineTerm,
  registerMakeReference,
  registerPasteText,
} from './make-reference-command.js';
import { registerSectionCommands } from './sections-command.js';
import { registerMarkKeys } from './mark-keys.js';
import { measureOnFirstOpen, registerMeasureResponsiveness } from './measure-command.js';
import { registerNewDocument } from './new-document-command.js';
import { registerDocumentListCommands } from './document-list-commands.js';
import { openWaitingDocument } from './open-new-document.js';
import { offerMigrationOnStart, registerMigrateProject } from './migrate-project-command.js';
import { registerNewProject } from './new-project-command.js';
import { registerOpenInWord } from './open-in-word-command.js';
import { registerOpenTutorial } from './open-tutorial-command.js';
import { followWordFile } from './tutorial.js';
import { registerPaletteCommands } from './palette-commands.js';
import { registerPushReview } from './push-review-command.js';
import { registerStanzaTree } from './stanza-tree.js';
import { ProjectDiagnostics } from './project-diagnostics.js';
import { StanzaEditorProvider } from './provider.js';
import { registerDeclareVariant } from './quick-fix.js';
import { registerWriteViews } from './write-views.js';
import { SAVED_SCHEME, StylesEditorProvider, savedVersionProvider } from './styles-provider.js';
import { activationLine, clockNow, timingFile } from './startup-times.js';
import { registerZoomCommands } from './zoom-status.js';
import { registerStyleCommands } from './style-commands.js';
import { registerShowProperties } from './show-properties-command.js';
import { registerAuthorComments } from './author-comments.js';
import { registerUnlockTable } from './unlock-table-command.js';

export function activate(context: vscode.ExtensionContext): void {
  const start = clockNow();
  const record = timingFile(process.env['STANZA_TIMING_FILE']);
  const diagnostics = new ProjectDiagnostics();
  const log = vscode.window.createOutputChannel('Stanza');
  const saves = new StylesheetSaves(log);
  const exporter = new ExportOnSave(diagnostics, log);
  const editors = new StanzaEditorProvider(context, diagnostics, log, saves, record);
  const wordFile = followWordFile(context.globalState, (uri) => {
    editors.tutorialChanged(uri);
  });
  context.subscriptions.push(
    diagnostics,
    log,
    saves,
    exporter,
    editors,
    registerOpenInWord(exporter, wordFile.opened),
    wordFile,
    registerOpenTutorial(context),
    registerExportDocx(exporter),
    ...registerPaletteCommands(diagnostics, log),
    registerPushReview(context.workspaceState),
    ...registerDeclareVariant(diagnostics, saves),
    ...registerWriteViews(diagnostics),
    vscode.window.registerCustomEditorProvider(
      StanzaEditorProvider.viewType,
      editors,
      // The editor keeps its state when its tab is hidden, and one editor serves a document. The
      // find widget of VS Code searches the page, so the text of the document can be found.
      {
        webviewOptions: { retainContextWhenHidden: true, enableFindWidget: true },
        supportsMultipleEditorsPerDocument: false,
      },
    ),
    registerGoToHeading((uri, block) => {
      editors.reveal(uri, block);
    }),
    registerGoToLine((uri, block) => {
      editors.reveal(uri, block);
    }),
    registerMakeReference((uri) => {
      editors.makeReference(uri);
    }),
    registerPasteText((uri, text) => {
      editors.pasteText(uri, text);
    }),
    registerDefineTerm((uri) => {
      editors.defineTerm(uri);
    }),
    ...registerSectionCommands((uri, action) => {
      editors.sections(uri, action);
    }),
    registerMarkKeys(),
    registerStanzaTree(editors, diagnostics),
    registerMeasureResponsiveness(editors, diagnostics, log),
    registerEditStyles(() => editors.editStylesFromActive()),
    ...registerZoomCommands(editors),
    ...registerStyleCommands(editors),
    registerShowProperties(() => editors.showPropertiesInActive()),
    registerUnlockTable(() => editors.toggleViewLockInActive()),
    ...registerAuthorComments(editors),
    registerNewProject(context.globalState),
    registerMigrateProject(),
    registerNewDocument(context.globalState),
    ...registerDocumentListCommands(diagnostics),
    registerImportCover(log),
    registerImportWord(log, context.globalState),
    registerPullReview(log, context.workspaceState),
    registerGetAllComments(log, context.workspaceState),
    registerAdoptMarkdown(log, context.globalState),
    registerAddAgentInstructions(),
    vscode.window.registerCustomEditorProvider(
      StylesEditorProvider.viewType,
      new StylesEditorProvider(context, log, (uri, block) => editors.open(uri, block)),
      {
        webviewOptions: { retainContextWhenHidden: true },
        supportsMultipleEditorsPerDocument: false,
      },
    ),
    registerOpenDataEditor(),
    vscode.window.registerCustomEditorProvider(
      DataEditorProvider.viewType,
      new DataEditorProvider(context, log, (uri, block) => editors.open(uri, block)),
      {
        webviewOptions: { retainContextWhenHidden: true },
        supportsMultipleEditorsPerDocument: false,
      },
    ),
    vscode.workspace.registerTextDocumentContentProvider(SAVED_SCHEME, savedVersionProvider()),
    // Ctrl+S in the data editor saves the data files it changed too (ADR 0114).
    vscode.commands.registerCommand('stanza.saveData', saveActiveDataEditor),
  );
  void openWaitingDocument(context.globalState);
  void offerMigrationOnStart();
  const activation = {
    hostStart: performance.timeOrigin,
    loaded: loadedAt,
    start,
    end: clockNow(),
  };
  record?.('host-start', activation.hostStart);
  record?.('loaded', activation.loaded);
  record?.('activate-start', activation.start);
  record?.('activate-end', activation.end);
  log.appendLine(activationLine(activation));
  measureOnFirstOpen(editors, process.env['STANZA_MEASURE_RESULTS']);
}

export function deactivate(): void {
  // Everything that needs disposing is in the subscriptions of the context.
}

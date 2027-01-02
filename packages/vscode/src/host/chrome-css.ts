/**
 * The styles both editors share (item 275): the page around the sheet, the reset that keeps a
 * document in the colours of its stylesheet in a dark theme, the top bar and its menus (ADR 0105,
 * item 271), the inspector (ADR 0105), and the page that says why a file is not shown. They take
 * VS Code's theme colours, with those of the dark theme as fallbacks. A page includes them first in
 * its style element, so its own rules come after them.
 *
 * The top bar is `#toolbar` inside `#top`, the inspector is `#inspector`, and what it docks
 * beside is the element with the class `inspected`.
 */
export const CHROME_CSS = `
  /*
   * The desk, the same grey in both editors and every theme (\`ux-principles\` principle 18). VS Code
   * gives a webview's body side padding; the bars and the inspector go edge to edge.
   */
  html, body { margin: 0; min-height: 100%; background: #555555; font-family: sans-serif; }
  /* What is chosen on a page, in both editors: fixed, as the page is (PAGE_SELECTION_COLOUR of @stanza/css). */
  :root { --stanza-page-selection: #0078d4; }
  body { padding: 0; }
  /*
   * The buttons of the inspector, the bars and the notes, in the theme's colours. Through :where the
   * rule weighs no more than an element, so a button with a look of its own, such as a link, keeps it.
   */
  :where(#inspector, .color-form, .new-token, #preview-no-cover, .message-bar, .desk-bar, .variant-note, .sets-view, .types-view, .project-view, .filter-panel, .stanza-view-by-hand, .stanza-view-bar, .stanza-view-locked) button {
    padding: 2px 10px; border: 1px solid var(--vscode-button-border, transparent); border-radius: 2px;
    background: var(--vscode-button-secondaryBackground, #313131); color: var(--vscode-button-secondaryForeground, #cccccc);
    font: 12px var(--vscode-font-family, sans-serif); cursor: pointer; }
  :where(#inspector, .color-form, .new-token, #preview-no-cover, .message-bar, .desk-bar, .variant-note, .sets-view, .types-view, .project-view, .filter-panel, .stanza-view-by-hand, .stanza-view-bar, .stanza-view-locked) button:hover:not(:disabled, [aria-disabled="true"]) {
    background: var(--vscode-button-secondaryHoverBackground, #3c3c3c); }
  :where(#inspector, .color-form, .new-token, #preview-no-cover, .message-bar, .desk-bar, .variant-note, .sets-view, .types-view, .project-view, .filter-panel, .stanza-view-by-hand, .stanza-view-bar, .stanza-view-locked) button:focus-visible {
    outline: 1px solid var(--vscode-focusBorder, #007fd4); outline-offset: 1px; }
  :where(#inspector, .color-form, .new-token, #preview-no-cover, .message-bar, .desk-bar, .variant-note, .sets-view, .types-view, .project-view, .filter-panel, .stanza-view-by-hand, .stanza-view-bar, .stanza-view-locked) button:is(:disabled, [aria-disabled="true"]) {
    color: var(--vscode-disabledForeground, rgba(204, 204, 204, 0.5)); cursor: default; }
  :where(#inspector, .color-form, .new-token, #preview-no-cover, .message-bar, .desk-bar, .variant-note, .sets-view, .types-view, .project-view, .filter-panel, .stanza-view-by-hand, .stanza-view-bar, .stanza-view-locked) button.primary:not(:disabled) {
    background: var(--vscode-button-background, #0078d4); color: var(--vscode-button-foreground, #ffffff); }
  :where(#inspector, .color-form, .new-token, #preview-no-cover, .message-bar, .desk-bar, .variant-note, .sets-view, .types-view, .project-view, .filter-panel, .stanza-view-by-hand, .stanza-view-bar, .stanza-view-locked) button.primary:hover:not(:disabled) {
    background: var(--vscode-button-hoverBackground, #026ec1); }
  /* The filter of a column, at its heading: in the Data Editor, and of a view on the page (B-465). */
  .filter-panel { position: fixed; font: 13px var(--vscode-font-family, sans-serif); z-index: 5; box-sizing: border-box; display: flex; flex-direction: column; align-items: flex-start; gap: 4px;
    min-width: 180px; max-width: min(320px, 90vw); max-height: calc(100vh - 8px); padding: 8px 10px; overflow-y: auto;
    background: var(--vscode-editorWidget-background, #252526); color: var(--vscode-editorWidget-foreground, #cccccc);
    border: 1px solid var(--vscode-editorWidget-border, #454545); border-radius: 4px; box-shadow: 0 2px 8px var(--vscode-widget-shadow, rgba(0, 0, 0, 0.36)); }
  .filter-panel[hidden] { display: none; }
  .filter-title { margin: 0 0 2px; font-weight: 600; }
  .filter-value { display: flex; align-items: center; gap: 6px; }
  .filter-text { display: flex; flex-direction: column; gap: 2px; width: 100%; }
  .filter-text input { box-sizing: border-box; width: 100%; height: 26px; padding: 0 6px; font: inherit;
    background: var(--vscode-input-background, #3c3c3c); color: var(--vscode-input-foreground, #cccccc);
    border: 1px solid var(--vscode-input-border, #3c3c3c); border-radius: 2px; }
  /*
   * A bar of messages under the top bar, one look in both editors: what the editor says, in the
   * theme's colours; a warning, such as errors in the stylesheet, in the theme's warning colours; a
   * check the project makes an error, in its error colours.
   */
  .message-bar { padding: 5px 12px; background: var(--vscode-sideBar-background, #252526);
    border-bottom: 1px solid var(--vscode-panel-border, #2b2b2b); color: var(--vscode-foreground, #cccccc);
    font: 12px var(--vscode-font-family, sans-serif); }
  .message-bar.warning { background: var(--vscode-inputValidation-warningBackground, #352a05);
    color: var(--vscode-foreground, #cccccc); }
  .message-bar.error { background: var(--vscode-inputValidation-errorBackground, #5a1d1d);
    color: var(--vscode-foreground, #cccccc); }
  .message-bar:empty { display: none; }
  .message-bar button { margin-left: 8px; }
  /*
   * VS Code gives code, pre, kbd and blockquote the colours of its theme in every webview. The page
   * is the document, in the colours of its stylesheet whatever the theme, so inside it they inherit;
   * a style that sets one of these is more specific and wins.
   */
  .stanza-document code, .stanza-document pre, .stanza-document kbd,
  .stanza-document blockquote { color: inherit; background-color: transparent;
    font-family: inherit; font-size: inherit; padding: 0; border: 0; border-radius: 0; }
  #top { position: sticky; top: 0; z-index: 2; background: var(--vscode-editor-background, #1e1e1e); }
  /*
   * The top bar (item 271): one row that never wraps, in VS Code's colours and focus styles. What
   * does not fit folds into the Insert and More menus; the toolbar measures that.
   */
  #toolbar { display: flex; flex-wrap: nowrap; align-items: center; gap: 6px; min-height: 30px;
    padding: 6px 10px; border-bottom: 1px solid var(--vscode-panel-border, #2b2b2b);
    color: var(--vscode-foreground, #cccccc); font: 12px var(--vscode-font-family, sans-serif); }
  #toolbar > * { flex: none; }
  #toolbar > .spacer { flex: 1 1 0; min-width: 0; }
  #toolbar .group { display: flex; align-items: center; gap: 2px; padding-left: 6px;
    border-left: 1px solid var(--vscode-menu-separatorBackground, #454545); }
  #toolbar .group[data-group="block"], #toolbar .group[data-group="app"],
  #toolbar .group[data-group="inspector"], #toolbar .group[data-group="more"] { padding-left: 0; border-left: 0; }
  #toolbar .group-name { padding: 0 2px; color: var(--vscode-descriptionForeground, #9d9d9d); }
  #toolbar button svg { display: block; }
  #toolbar .group:has(> :only-child[hidden]) { display: none; }
  /* The switch between the buttons of text and of what the cursor is in (ADR 0200): one control. */
  #toolbar .group[data-group="switch"] { gap: 0; }
  #toolbar .group[data-group="switch"] button { border: 1px solid var(--vscode-dropdown-border, #6b6b6b); border-radius: 4px 0 0 4px; }
  #toolbar .group[data-group="switch"] button + button { margin-left: -1px; border-radius: 0 4px 4px 0; }
  #toolbar .group[data-group="switch"] button[aria-pressed="true"] { position: relative; border-color: var(--vscode-inputOption-activeBorder, #007acc); }
  /* One width, whatever the block at the cursor, so that nothing after it moves (ADR 0200). */
  #toolbar .group[data-group="block"] select { box-sizing: border-box; width: 160px; }
  #toolbar.tight { gap: 3px; padding: 6px 4px; }
  #toolbar.tight button { padding: 0 5px; }
  #toolbar.tight .group[data-group="block"] select { min-width: 0; width: 90px; }
  #toolbar select { height: 26px; min-width: 130px; max-width: 180px; padding: 0 6px; border-radius: 2px;
    font: inherit; background: var(--vscode-dropdown-background, #3c3c3c);
    color: var(--vscode-dropdown-foreground, #f0f0f0); border: 1px solid var(--vscode-dropdown-border, #3c3c3c); }
  #toolbar button { box-sizing: border-box; height: 26px; min-width: 26px; padding: 0 7px; border-radius: 4px;
    border: 1px solid var(--vscode-contrastBorder, transparent); background: transparent; color: inherit;
    font: inherit; white-space: nowrap; cursor: pointer; }
  #toolbar button:hover:not(:disabled, [aria-disabled="true"]) { background: var(--vscode-toolbar-hoverBackground, rgba(90, 93, 94, 0.31)); }
  #toolbar button:hover:not(:disabled, [aria-disabled="true"]), #toolbar select:hover {
    outline: 1px dashed var(--vscode-contrastActiveBorder, transparent); outline-offset: -1px; }
  #toolbar button:focus-visible, #toolbar select:focus-visible {
    outline: 1px solid var(--vscode-focusBorder, #007fd4); outline-offset: -1px; }
  #toolbar button:is(:disabled, [aria-disabled="true"]) { color: var(--vscode-disabledForeground, rgba(204, 204, 204, 0.5)); cursor: default; }
  #toolbar button[aria-pressed="true"], #toolbar button[aria-expanded="true"] {
    background: var(--vscode-inputOption-activeBackground, rgba(0, 127, 212, 0.4));
    border-color: var(--vscode-inputOption-activeBorder, #007acc);
    color: var(--vscode-inputOption-activeForeground, #ffffff); }
  #toolbar button.look-bold { font-weight: 700; }
  #toolbar button.look-italic { font-style: italic; }
  #toolbar button.look-mono { font-family: var(--vscode-editor-font-family, monospace); }
  #toolbar button.needs-variant { border-style: dashed; border-color: var(--vscode-editorWarning-foreground, #cca700); }
  #toolbar button.left-off { color: var(--vscode-disabledForeground, rgba(204, 204, 204, 0.5)); }
  .bar-menu { position: fixed; z-index: 30; display: flex; flex-direction: column; min-width: 200px; max-width: 480px;
    max-height: calc(100vh - 80px); overflow-y: auto; padding: 4px 0;
    background: var(--vscode-menu-background, #252526); color: var(--vscode-menu-foreground, #cccccc);
    border: 1px solid var(--vscode-menu-border, #454545); border-radius: 5px;
    box-shadow: 0 2px 8px var(--vscode-widget-shadow, rgba(0, 0, 0, 0.36));
    font: 12.5px var(--vscode-font-family, sans-serif); }
  .bar-menu button { display: flex; justify-content: space-between; gap: 24px; padding: 4px 14px 4px 26px;
    border: 1px solid transparent; background: transparent; color: inherit; font: inherit; text-align: left;
    cursor: pointer; position: relative; }
  .bar-menu button:hover, .bar-menu button:focus { outline: 0; background: var(--vscode-menu-selectionBackground, #04395e);
    color: var(--vscode-menu-selectionForeground, #ffffff); border-color: var(--vscode-menu-selectionBorder, transparent); }
  .bar-menu button[aria-disabled="true"] { color: var(--vscode-disabledForeground, rgba(204, 204, 204, 0.5)); cursor: default; }
  .bar-menu button[aria-checked="true"]::before { content: "\\2713"; position: absolute; left: 9px; }
  .bar-menu button { flex: none; }
  .bar-menu .menu-key { opacity: 0.8; }
  .bar-menu .menu-heading { padding: 4px 14px 2px; font-size: 11px; color: var(--vscode-descriptionForeground, #a9a9a9); }
  .bar-menu .menu-separator { height: 1px; margin: 4px 0; background: var(--vscode-menu-separatorBackground, #454545); }
  /* The inspector (ADRs 0105, 0116): docked on the right under the top bar, or a rail with a drawer. */
  body.inspector-docked .inspected > :not(#top):not(#inspector) { margin-right: var(--inspector-width, 320px); }
  body.inspector-railed .inspected > :not(#top):not(#inspector) { margin-right: 40px; }
  #inspector { position: fixed; top: var(--inspector-top, 60px); right: 0; bottom: 0; z-index: 2;
    display: flex; color: var(--vscode-foreground, #cccccc); font: 12.5px var(--vscode-font-family, sans-serif); }
  #inspector[hidden], #inspector [hidden] { display: none; }
  #inspector .inspector-panel { position: relative; box-sizing: border-box; width: var(--inspector-width, 320px);
    display: flex; flex-direction: column; background: var(--vscode-sideBar-background, #252526);
    border-left: 1px solid var(--vscode-panel-border, #2b2b2b); }
  body.inspector-drawer #inspector .inspector-panel { position: fixed; top: var(--inspector-top, 60px); right: 40px;
    bottom: 0; box-shadow: -4px 0 12px rgba(0, 0, 0, 0.5); }
  #inspector .inspector-rail { width: 40px; display: flex; flex-direction: column; align-items: center; gap: 6px;
    padding-top: 8px; background: var(--vscode-sideBar-background, #252526); border-left: 1px solid var(--vscode-panel-border, #2b2b2b); }
  #inspector .inspector-rail button { width: 32px; height: 32px; border: 0; border-radius: 4px; background: transparent;
    color: inherit; font: 16px sans-serif; cursor: pointer; }
  #inspector .inspector-rail button[aria-selected="true"] { background: var(--vscode-list-activeSelectionBackground, #04395e); }
  #inspector .inspector-resize { position: absolute; left: -3px; top: 0; bottom: 0; width: 6px; cursor: col-resize; z-index: 1; }
  #inspector .inspector-resize:hover, #inspector .inspector-resize:focus-visible { background: var(--vscode-focusBorder, #007fd4); outline: 0; }
  #inspector .inspector-head { display: flex; align-items: flex-end; border-bottom: 1px solid var(--vscode-panel-border, #2b2b2b); }
  #inspector .inspector-tabs { flex: 1; display: flex; gap: 2px; padding: 6px 10px 0; }
  #inspector .inspector-fold { flex: none; margin: 4px 6px 4px auto; width: 26px; height: 26px; padding: 0; border: 0; border-radius: 4px;
    background: transparent; color: var(--vscode-descriptionForeground, #a9a9a9); font: 16px sans-serif; cursor: pointer; }
  #inspector .inspector-fold:hover { background: var(--vscode-toolbar-hoverBackground, rgba(90, 93, 94, 0.31));
    color: var(--vscode-foreground, #ffffff); }
  #inspector .inspector-tabs button { padding: 6px 10px; border: 0; border-bottom: 2px solid transparent; background: transparent;
    color: var(--vscode-descriptionForeground, #a9a9a9); font: 500 12.5px var(--vscode-font-family, sans-serif); cursor: pointer; }
  #inspector .inspector-tabs button[aria-selected="true"] { color: var(--vscode-foreground, #ffffff); border-bottom-color: var(--vscode-focusBorder, #007fd4); }
  #inspector .inspector-panels { flex: 1; overflow-y: auto; padding: 10px 14px 24px; }
  #inspector .inspector-heading { margin: 0 0 10px; font-weight: 600; color: var(--vscode-foreground, #ffffff); }
  #inspector .inspector-section { margin: 0 0 16px; }
  #inspector .inspector-section h2 { margin: 0 0 6px; font: 600 11px var(--vscode-font-family, sans-serif); letter-spacing: 0.06em;
    text-transform: uppercase; color: var(--vscode-descriptionForeground, #a9a9a9); }
  #inspector .inspector-section p { margin: 0 0 6px; line-height: 1.5; overflow-wrap: anywhere; }
  /* Drawn content (ADR 0115): the wash of the page, as a grey of the theme beside it. */
  .drawn-value { padding: 2px 6px; border-radius: 3px; background: rgba(128, 128, 128, 0.18); }
  /* A row: its name in a column on the left, its value and what can be done beside it. */
  #inspector .inspector-row, #inspector .inspector-marks li { display: grid;
    grid-template-columns: minmax(0, 38%) minmax(0, 1fr) auto; gap: 2px 6px; align-items: center; padding: 2px 0; }
  #inspector .inspector-row .value { overflow-wrap: anywhere; }
  /* A property of a record: its name stays beside the first line of a long value (B-522). */
  #inspector .inspector-property { align-items: baseline; }
  /* A note about a value is under it, so that it never takes the room of the value (B-522). */
  #inspector .inspector-row .inspector-note { grid-column: 2 / -1; }
  #inspector .inspector-row > button, #inspector .inspector-marks li > button { justify-self: start; }
  #inspector .term { color: var(--vscode-descriptionForeground, #a9a9a9); }
  #inspector .inspector-marks, #inspector .inspector-links, #inspector .inspector-checks { margin: 0; padding: 0; list-style: none; }
  #inspector .inspector-marks .on { color: var(--vscode-testing-iconPassed, #89d185); }
  #inspector .inspector-marks .not-offered { margin: 2px -6px; padding: 4px 6px; border-radius: 4px;
    background: var(--vscode-inputValidation-warningBackground, #3a2f1c); }
  /* Left off on purpose is a choice of the stylesheet, not a problem: quiet, in both editors. */
  #inspector .left-off .term, #inspector .left-off .mark-state { color: var(--vscode-descriptionForeground, #a9a9a9); }
  #inspector .inspector-field { display: flex; flex-direction: column; gap: 3px; margin: 4px 0 8px; }
  #inspector .inspector-check { display: block; margin: 0 0 8px; }
  #inspector .inspector-view-field { display: flex; align-items: center; gap: 6px; margin: 0 0 4px; }
  #inspector .inspector-view-field .inspector-check { flex: 1; margin: 0; }
  #inspector .inspector-view-field select { width: auto; flex: 1; }
  #inspector .inspector-view-values { margin: 0 0 6px; padding: 0; border: 0; }
  #inspector .inspector-view-values legend { padding: 0; color: var(--vscode-descriptionForeground, #a9a9a9); }
  #inspector .inspector-view-values .inspector-check { display: inline-block; margin: 0 10px 2px 0; }
  #inspector input[type="text"], #inspector input[type="number"], #inspector select { box-sizing: border-box; width: 100%; padding: 3px 6px;
    background: var(--vscode-input-background, #3c3c3c); color: var(--vscode-input-foreground, #ffffff);
    border: 1px solid var(--vscode-input-border, #3c3c3c); border-radius: 3px; font: inherit; }
  #inspector .inspector-width { display: flex; align-items: center; gap: 6px; margin: 0 0 4px; }
  #inspector .inspector-width .term { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  #inspector .inspector-width input[type="number"] { flex: none; width: 72px; }
  #inspector .inspector-actions { display: flex; flex-wrap: wrap; gap: 6px; margin: 6px 0; }
  #inspector .inspector-links button { border: 0; padding: 2px 0; background: transparent; text-align: left; cursor: pointer;
    color: var(--vscode-textLink-foreground, #3794ff); }
  #inspector .inspector-checks li { margin: 0 0 4px; }
  #inspector .inspector-checks .error { color: var(--vscode-errorForeground, #f48771); }
  #inspector .inspector-checks .warning { color: var(--vscode-editorWarning-foreground, #cca700); }
  #inspector .inspector-checks .info { color: var(--vscode-editorInfo-foreground, #3794ff); }
  #inspector .inspector-count { display: inline-block; min-width: 16px; padding: 0 4px; border-radius: 8px; box-sizing: border-box;
    background: var(--vscode-badge-background, #4d4d4d); color: var(--vscode-badge-foreground, #ffffff);
    font: 600 10px/16px var(--vscode-font-family, sans-serif); text-align: center; }
  #inspector .inspector-rail button { position: relative; }
  #inspector .inspector-rail .inspector-count { position: absolute; right: 0; bottom: 0; }
  #inspector .ok { color: var(--vscode-testing-iconPassed, #89d185); }
  #inspector .muted, #inspector .inspector-hint { color: var(--vscode-descriptionForeground, #a9a9a9); }
  #inspector :focus-visible { outline: 1px solid var(--vscode-focusBorder, #007fd4); outline-offset: 1px; }
  #refused { max-width: 560px; margin: 48px auto; padding: 24px; background: #ffffff; color: #1f1f1f; }
  #refused h1 { margin-top: 0; font-size: 18px; }
  #refused li { margin: 6px 0; }
  #refused button { margin-right: 8px; padding: 4px 12px; }
  [hidden] { display: none !important; }
`;

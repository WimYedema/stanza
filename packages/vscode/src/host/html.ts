export interface HtmlInput {
  /** Where the webview loads the script from. */
  readonly scriptUri: string;
  /** A fresh random value for each page, that the policy allows scripts and styles to carry. */
  readonly nonce: string;
  /** What the webview gives for the origin of the files of the extension. */
  readonly cspSource: string;
  /**
   * The shared chunks that the script imports. Named in the head, the webview fetches them with the
   * script instead of after it (ADR 0101, item 243).
   */
  readonly preloadUris?: readonly string[];
  /**
   * Where the page loads Mermaid from when the document has a diagram (item 268). It is not loaded
   * with the page: it is large, and most documents have no diagram.
   */
  readonly mermaidUri?: string;
}

/** The policy of a page: no remote resources and only the script and styles that carry the nonce. */
export function contentPolicy(nonce: string, cspSource: string): string {
  return [
    "default-src 'none'",
    `script-src 'nonce-${nonce}'`,
    `style-src 'nonce-${nonce}'`,
    `img-src ${cspSource} data:`,
    `font-src ${cspSource}`,
  ].join('; ');
}

/** The head links that fetch the shared chunks together with the script (item 243). */
export const preloadLinks = (uris: readonly string[], nonce: string): string =>
  uris.map((uri) => `<link rel="modulepreload" nonce="${nonce}" href="${uri}">\n`).join('');

/** The page of the editor. Its policy allows no remote resources and only the script that it loads. */
export function buildHtml({
  scriptUri,
  nonce,
  cspSource,
  preloadUris = [],
  mermaidUri,
}: HtmlInput): string {
  const policy = contentPolicy(nonce, cspSource);
  const preloads = preloadLinks(preloadUris, nonce);
  const mermaid =
    mermaidUri === undefined ? '' : `<meta name="stanza-mermaid" content="${mermaidUri}">\n`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${policy}">
${preloads}
<meta name="stanza-nonce" content="${nonce}">
${mermaid}<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Stanza</title>
<style nonce="${nonce}">
  html, body { margin: 0; min-height: 100%; background: #555555; font-family: sans-serif; }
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
  #toolbar .group:has(> :only-child[hidden]) { display: none; }
  #toolbar select { height: 26px; min-width: 130px; max-width: 180px; padding: 0 6px; border-radius: 2px;
    font: inherit; background: var(--vscode-dropdown-background, #3c3c3c);
    color: var(--vscode-dropdown-foreground, #f0f0f0); border: 1px solid var(--vscode-dropdown-border, #3c3c3c); }
  #toolbar button { box-sizing: border-box; height: 26px; min-width: 26px; padding: 0 7px; border-radius: 4px;
    border: 1px solid var(--vscode-contrastBorder, transparent); background: transparent; color: inherit;
    font: inherit; white-space: nowrap; cursor: pointer; }
  #toolbar button:hover:not(:disabled) { background: var(--vscode-toolbar-hoverBackground, rgba(90, 93, 94, 0.31)); }
  #toolbar button:hover:not(:disabled), #toolbar select:hover {
    outline: 1px dashed var(--vscode-contrastActiveBorder, transparent); outline-offset: -1px; }
  #toolbar button:focus-visible, #toolbar select:focus-visible {
    outline: 1px solid var(--vscode-focusBorder, #007fd4); outline-offset: -1px; }
  #toolbar button:disabled { color: var(--vscode-disabledForeground, rgba(204, 204, 204, 0.5)); cursor: default; }
  #toolbar button[aria-pressed="true"], #toolbar button[aria-expanded="true"] {
    background: var(--vscode-inputOption-activeBackground, rgba(0, 127, 212, 0.4));
    border-color: var(--vscode-inputOption-activeBorder, #007acc);
    color: var(--vscode-inputOption-activeForeground, #ffffff); }
  #toolbar button.look-bold { font-weight: 700; }
  #toolbar button.look-italic { font-style: italic; }
  #toolbar button.look-mono { font-family: var(--vscode-editor-font-family, monospace); }
  #toolbar button.needs-variant { border-style: dashed; border-color: var(--vscode-editorWarning-foreground, #cca700); }
  .bar-menu { position: fixed; z-index: 30; display: flex; flex-direction: column; min-width: 200px; padding: 4px 0;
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
  .bar-menu button[aria-checked="true"]::before { content: "¹3"; position: absolute; left: 9px; }
  .bar-menu .menu-key { opacity: 0.8; }
  .bar-menu .menu-heading { padding: 4px 14px 2px; font-size: 11px; color: var(--vscode-descriptionForeground, #a9a9a9); }
  .bar-menu .menu-separator { height: 1px; margin: 4px 0; background: var(--vscode-menu-separatorBackground, #454545); }
  /* The review buttons (ADR 0088), at the top of the Review tab: the one that is due is the primary action. */
  #inspector .review-round { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; margin: 0 0 14px; }
  .review-round-push { position: relative; display: inline-flex; gap: 1px; }
  .review-round-push > button:nth-child(2) { min-width: 18px; padding: 2px 4px; }
  #inspector .review-round button.due { background: var(--vscode-button-background, #0e639c);
    color: var(--vscode-button-foreground, #ffffff); }
  .review-round-status { font: 12px sans-serif; padding-left: 6px; }
  .review-round-status.due { font-weight: 600; }
  .review-round-menu { position: absolute; top: 100%; left: 0; z-index: 20; display: flex;
    flex-direction: column; min-width: 200px; padding: 4px 0; margin-top: 2px;
    background: var(--vscode-menu-background, #252526); color: var(--vscode-menu-foreground, #cccccc);
    border: 1px solid var(--vscode-menu-border, #454545); box-shadow: 0 2px 8px rgba(0, 0, 0, 0.36); }
  .review-round-menu[hidden] { display: none; }
  #inspector .review-round-menu button { text-align: left; border: 0; background: transparent;
    color: inherit; padding: 4px 12px; }
  #inspector .review-round-menu button:hover, #inspector .review-round-menu button:focus {
    background: var(--vscode-menu-selectionBackground, #04395e); }
  #changes { display: flex; gap: 8px; align-items: center; padding: 4px 12px; background: #264f78; border-top: 1px solid #4a4a4a; color: #ffffff; font: 12px sans-serif; }
  #changes button { font: 12px sans-serif; padding: 2px 8px; }
  #notices { padding: 4px 12px; color: #ffcc66; font: 13px monospace; }
  /* The note at the selection for a mark the style does not offer (item 256). */
  .variant-note { position: fixed; z-index: 25; max-width: 320px; padding: 6px 10px;
    background: var(--vscode-editorHoverWidget-background, #252526); color: var(--vscode-editorHoverWidget-foreground, #cccccc);
    border: 1px solid var(--vscode-editorHoverWidget-border, #454545); border-radius: 4px;
    box-shadow: 0 2px 8px var(--vscode-widget-shadow, rgba(0, 0, 0, 0.36)); font: 12.5px var(--vscode-font-family, sans-serif); }
  .variant-note p { margin: 0 0 6px; }
  .variant-note .row { display: flex; gap: 6px; }
  .variant-note button { font: 12px var(--vscode-font-family, sans-serif); padding: 2px 8px; }
  #notices:empty { display: none; }
  #navigation-status { padding: 4px 12px; font: 13px sans-serif; }
  #navigation-status:empty { display: none; }
  #startup-status { padding: 8px 12px; font: 13px sans-serif; }
  #startup-status:empty { display: none; }
  #notices button { margin-left: 8px; font: 12px sans-serif; padding: 2px 8px; }
  #references, #links, #figures { position: fixed; top: 64px; left: 50%; transform: translateX(-50%); z-index: 5;
    width: min(560px, 90vw); background: #252526; color: #cccccc; font: 13px sans-serif;
    border: 1px solid #454545; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.6); }
  #references input, #links input, #figures input[type="text"] { box-sizing: border-box; width: 100%; padding: 6px 8px; font: 13px sans-serif;
    background: #3c3c3c; color: #cccccc; border: 0; border-bottom: 1px solid #454545; }
  #figures .row { display: flex; gap: 8px; align-items: center; padding: 6px 8px; flex-wrap: wrap; }
  #figures .row label { flex: 1; }
  #references .hint, #links .hint, #figures .hint { margin: 0; padding: 4px 8px; font-size: 11px; color: #9d9d9d; }
  /* The source of a diagram, under its drawing in the page (item 268): a panel, not document text. */
  #editor .diagram-source { display: block; margin: 6px 0 0; padding: 6px; text-align: left; line-height: 1.4;
    font: 13px var(--vscode-font-family, sans-serif); background: #252526; color: #cccccc;
    border: 1px solid #454545; border-radius: 3px; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.4); }
  #editor .diagram-source textarea { display: block; box-sizing: border-box; width: 100%; resize: vertical; padding: 4px 6px;
    font: 13px/1.4 var(--vscode-editor-font-family, monospace); tab-size: 2; white-space: pre;
    background: #1e1e1e; color: #d4d4d4; border: 1px solid #454545; }
  #editor .diagram-source .diagram-problem { margin: 4px 0; min-height: 1.4em; white-space: pre-wrap; font-size: 12px; }
  #editor .diagram-source .diagram-problem[data-kind="error"] { color: #f48771; }
  #editor .diagram-source .diagram-problem[data-kind="warning"] { color: #cca700; }
  #editor .diagram-source .row { display: flex; gap: 6px; align-items: center; }
  #editor .diagram-source button { font: 12px sans-serif; padding: 3px 10px; }
  #editor .diagram-source .diagram-note { margin-left: auto; color: #9d9d9d; font-size: 11px; }
  #numbers { position: fixed; z-index: 5; width: min(420px, 90vw); background: #252526;
    color: #cccccc; font: 13px sans-serif; border: 1px solid #454545;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.6); }
  #numbers ul { margin: 0; padding: 0; list-style: none; max-height: 40vh; overflow-y: auto; }
  #numbers li { padding: 3px 8px; cursor: pointer; white-space: nowrap; overflow: hidden;
    text-overflow: ellipsis; }
  #numbers li[aria-selected="true"] { background: #04395e; color: #ffffff; }
  #numbers .hint { margin: 0; padding: 4px 8px; font-size: 11px; color: #9d9d9d; }
  #references ul { margin: 0; padding: 0; list-style: none; max-height: 50vh; overflow-y: auto; }
  #references li { padding: 3px 8px; cursor: pointer; white-space: nowrap; overflow: hidden;
    text-overflow: ellipsis; }
  #references li[aria-selected="true"] { background: #04395e; color: #ffffff; }
  #path { display: flex; align-items: center; min-height: 26px; padding: 0 8px; overflow: hidden;
    border-top: 1px solid #4a4a4a; background: var(--vscode-breadcrumb-background, #252526);
    font: 12px var(--vscode-font-family, sans-serif); white-space: nowrap; }
  #path .path-level, #path .path-more { display: inline-flex; align-items: center; flex: none; }
  #path .path-level[hidden], #path .path-more[hidden] { display: none; }
  #path .path-separator { padding: 0 2px; color: var(--vscode-breadcrumb-foreground, #a9a9a9); }
  #path button.crumb { border: 0; border-radius: 3px; padding: 2px 4px; background: transparent;
    color: var(--vscode-breadcrumb-foreground, #cccccc); font: inherit; cursor: pointer; }
  #path button.crumb:hover { color: var(--vscode-breadcrumb-focusForeground, #e0e0e0);
    background: var(--vscode-toolbar-hoverBackground, #2a2d2e); }
  #path button.crumb:focus-visible { outline: 1px solid var(--vscode-focusBorder, #007fd4); }
  #path button.crumb[aria-current="true"] { color: var(--vscode-breadcrumb-activeSelectionForeground, #ffffff);
    background: var(--vscode-list-activeSelectionBackground, #04395e); }
  #path .path-more { position: relative; }
  #path .path-menu { position: fixed; z-index: 3; display: flex; flex-direction: column; min-width: 160px;
    margin-top: 24px; padding: 4px 0; background: var(--vscode-menu-background, #252526);
    border: 1px solid var(--vscode-menu-border, #454545); box-shadow: 0 4px 8px rgba(0, 0, 0, 0.5); }
  #path .path-menu[hidden] { display: none; }
  #path .path-menu button { border: 0; padding: 3px 12px; text-align: left; background: transparent;
    color: var(--vscode-menu-foreground, #cccccc); font: inherit; }
  #path .path-menu button:hover, #path .path-menu button:focus { background: var(--vscode-menu-selectionBackground, #04395e); }
  /* The properties of the document, in the Properties tab (ADR 0105, item 257). */
  #inspector .inspector-document-link { display: block; margin: 0 0 8px; padding: 0; border: 0; background: transparent;
    color: var(--vscode-textLink-foreground, #3794ff); cursor: pointer; text-align: left; overflow-wrap: anywhere; }
  #inspector .inspector-document-link:hover { text-decoration: underline; }
  #cover, #title-block, #header, #footer { cursor: pointer; }
  #inspector .metadata fieldset { border: 0; padding: 0; margin: 0; min-width: 0; }
  #inspector .metadata section { border-top: 1px solid #454545; padding: 4px 0; }
  #inspector .metadata h3 { margin: 3px 0 4px; font-size: 13px; }
  #inspector .metadata h4 { margin: 0; font-size: 13px; }
  #inspector .metadata .metadata-property { display: grid; grid-template-columns: minmax(0, 1fr) 24px;
    align-items: start; gap: 2px 6px; padding: 3px 0; overflow-wrap: anywhere; }
  #inspector .metadata .metadata-label { grid-column: 1; min-width: 0; padding-top: 4px; }
  #inspector .metadata .metadata-value { grid-column: 1; min-width: 0; }
  #inspector .metadata .metadata-property > .metadata-icon { grid-column: 2; grid-row: 1; }
  #inspector .metadata .metadata-item { display: flex; align-items: flex-start; gap: 4px; }
  #inspector .metadata .metadata-item textarea { flex: 1; min-width: 0; }
  #inspector .metadata .metadata-value ol { margin: 0; padding-left: 22px; }
  #inspector .metadata .metadata-value li { margin-bottom: 3px; }
  #inspector .metadata textarea { display: block; box-sizing: border-box; width: 100%; resize: vertical;
    font: 13px/18px monospace; }
  #inspector .metadata input, #inspector .metadata textarea, #inspector .metadata select { background: #3c3c3c; color: #eeeeee;
    border: 1px solid #777777; padding: 2px 4px; max-width: 100%; }
  #inspector .metadata button { margin: 4px 6px 0 0; padding: 3px 8px; font: 12px sans-serif; }
  #inspector .metadata .metadata-icon { box-sizing: border-box; width: 24px; min-width: 24px; height: 24px;
    flex: none; margin: 0; padding: 0; font: 16px/20px sans-serif; }
  #inspector .metadata .metadata-custom-row { display: grid; grid-template-columns: minmax(0, 1fr) auto 24px; gap: 6px; margin-bottom: 4px; }
  #inspector .metadata .metadata-custom-row input { min-width: 0; }
  #inspector .metadata small { display: block; opacity: 0.8; }
  #inspector .metadata .metadata-origin { margin-bottom: 4px; }
  #inspector .metadata p { margin: 4px 0; }
  #inspector .metadata pre, #inspector .metadata li { white-space: pre-wrap; overflow-wrap: anywhere; }
  #inspector .metadata pre { margin: 0; }
  #inspector .metadata .metadata-value > pre, #inspector .metadata .metadata-value > p { padding: 4px 0; }
  #inspector .metadata .error { color: #ff9999; }
  #inspector .metadata .warning, #inspector .metadata .metadata-status { color: #ffcc66; }
  #inspector .metadata :focus-visible { outline: 2px solid #75beff; outline-offset: 2px; }
  #inspector .metadata .metadata-actions { position: sticky; bottom: -24px; background: var(--vscode-sideBar-background, #252526); padding: 4px 0 8px; }
  #desk { padding: 12px 0 48px; overflow-x: auto; }
  /* The inspector (ADR 0105): docked on the right under the top bar, or a rail with a drawer. */
  body.inspector-docked #editing > :not(#top):not(#inspector) { margin-right: var(--inspector-width, 320px); }
  body.inspector-railed #editing > :not(#top):not(#inspector) { margin-right: 40px; }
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
  #inspector .inspector-tabs { display: flex; gap: 2px; padding: 6px 10px 0; border-bottom: 1px solid var(--vscode-panel-border, #2b2b2b); }
  #inspector .inspector-tabs button { padding: 6px 10px; border: 0; border-bottom: 2px solid transparent; background: transparent;
    color: var(--vscode-descriptionForeground, #a9a9a9); font: 500 12.5px var(--vscode-font-family, sans-serif); cursor: pointer; }
  #inspector .inspector-tabs button[aria-selected="true"] { color: var(--vscode-foreground, #ffffff); border-bottom-color: var(--vscode-focusBorder, #007fd4); }
  #inspector .inspector-panels { flex: 1; overflow-y: auto; padding: 10px 14px 24px; }
  #inspector .inspector-heading { margin: 0 0 10px; font-weight: 600; color: var(--vscode-foreground, #ffffff); }
  #inspector .inspector-section { margin: 0 0 16px; }
  #inspector .inspector-section h2 { margin: 0 0 6px; font: 600 11px var(--vscode-font-family, sans-serif); letter-spacing: 0.06em;
    text-transform: uppercase; color: var(--vscode-descriptionForeground, #a9a9a9); }
  #inspector .inspector-section p { margin: 0 0 6px; line-height: 1.5; overflow-wrap: anywhere; }
  #inspector .inspector-row, #inspector .inspector-marks li { display: flex; justify-content: space-between; align-items: center;
    gap: 8px; padding: 2px 0; }
  #inspector .inspector-row .value { overflow-wrap: anywhere; text-align: right; }
  #inspector .term { color: var(--vscode-descriptionForeground, #a9a9a9); }
  #inspector .inspector-marks, #inspector .inspector-links, #inspector .inspector-checks { margin: 0; padding: 0; list-style: none; }
  #inspector .inspector-marks .on { color: var(--vscode-testing-iconPassed, #89d185); }
  #inspector .inspector-marks .not-offered { margin: 2px -6px; padding: 4px 6px; border-radius: 4px;
    background: var(--vscode-inputValidation-warningBackground, #3a2f1c); }
  #inspector .inspector-field { display: flex; flex-direction: column; gap: 3px; margin: 4px 0 8px; }
  #inspector .inspector-check { display: block; margin: 0 0 8px; }
  #inspector input[type="text"], #inspector select { box-sizing: border-box; width: 100%; padding: 3px 6px;
    background: var(--vscode-input-background, #3c3c3c); color: var(--vscode-input-foreground, #ffffff);
    border: 1px solid var(--vscode-input-border, #3c3c3c); border-radius: 3px; font: inherit; }
  #inspector .inspector-actions { display: flex; flex-wrap: wrap; gap: 6px; margin: 6px 0; }
  #inspector button { font: 12px var(--vscode-font-family, sans-serif); padding: 3px 8px; }
  #inspector .inspector-links button { border: 0; padding: 2px 0; background: transparent; text-align: left; cursor: pointer;
    color: var(--vscode-textLink-foreground, #3794ff); }
  #inspector .inspector-checks li { margin: 0 0 4px; }
  #inspector .inspector-checks .error { color: var(--vscode-errorForeground, #f48771); }
  #inspector .inspector-checks .warning { color: var(--vscode-editorWarning-foreground, #cca700); }
  /* The Problems tab (item 255): each problem a link to its block, with its code and its fix. */
  #inspector .problems li { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 8px; margin: 0 0 8px; }
  #inspector .problems .problem-link { flex: 1 1 100%; padding: 0; border: 0; background: transparent; color: inherit;
    text-align: left; cursor: pointer; overflow-wrap: anywhere; }
  #inspector .problems .problem-link:hover { text-decoration: underline; }
  #inspector .problems .problem-text { flex: 1 1 100%; overflow-wrap: anywhere; }
  #inspector .problems .problem-code { color: var(--vscode-descriptionForeground, #a9a9a9); font-size: 11px; }
  #inspector .inspector-count { display: inline-block; min-width: 16px; padding: 0 4px; border-radius: 8px; box-sizing: border-box;
    background: var(--vscode-badge-background, #4d4d4d); color: var(--vscode-badge-foreground, #ffffff);
    font: 600 10px/16px var(--vscode-font-family, sans-serif); text-align: center; }
  #inspector .inspector-rail button { position: relative; }
  #inspector .inspector-rail .inspector-count { position: absolute; right: 0; bottom: 0; }
  #inspector .ok { color: var(--vscode-testing-iconPassed, #89d185); }
  #inspector .muted, #inspector .inspector-hint { color: var(--vscode-descriptionForeground, #a9a9a9); }
  #inspector :focus-visible { outline: 1px solid var(--vscode-focusBorder, #007fd4); outline-offset: 1px; }
  #editor .reference-hover { text-decoration: underline dotted; text-underline-offset: 3px; }
  /* The text a review comment is about (ADR 0086). */
  #editor .stanza-review-highlight { background: rgba(255, 196, 0, 0.28); border-bottom: 2px solid rgba(214, 150, 0, 0.9); cursor: help; }
  #editor .stanza-review-highlight-selected { background: rgba(255, 196, 0, 0.55); }
  /* The threads in the Review tab (ADR 0105). */
  #inspector .review-thread { margin: 0 0 6px; padding: 6px 8px; border: 1px solid var(--vscode-panel-border, #454545);
    border-left: 3px solid #d69600; border-radius: 3px; cursor: pointer; }
  #inspector .review-thread.selected { border-color: var(--vscode-focusBorder, #75beff); border-left-color: #ffc400; cursor: default; }
  #inspector .review-thread.resolved { border-left-color: #6a9955; }
  #inspector .review-thread header { display: flex; gap: 6px; align-items: baseline; }
  #inspector .review-thread .number { color: #1f1f1f; background: #d69600; border-radius: 8px; padding: 0 5px; font-size: 11px; font-weight: 600; }
  #inspector .review-thread .author { font-weight: 600; overflow-wrap: anywhere; }
  #inspector .review-thread time, #inspector .review-thread .replies, #inspector .review-thread .reactions,
  #inspector .review-thread .note, #inspector .review-thread .source { color: var(--vscode-descriptionForeground, #a9a9a9); font-size: 11px; }
  #inspector .review-thread .text { margin: 2px 0; white-space: pre-wrap; overflow-wrap: anywhere; }
  #inspector .review-thread:not(.selected) .text { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  #inspector .review-thread .reply { margin-top: 4px; padding-top: 4px; border-top: 1px solid var(--vscode-panel-border, #3a3a3a); }
  #inspector .review-thread .gone { margin: 2px 0; color: var(--vscode-editorWarning-foreground, #cca700); font-size: 11px; }
  #inspector .review-thread footer { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; margin-top: 6px; }
  #inspector .review-thread footer .source { flex: 1 1 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  #inspector .review-thread .hint:empty { display: none; }
  #inspector .review-resolved summary { cursor: pointer; margin: 0 0 6px; font: 600 11px var(--vscode-font-family, sans-serif);
    letter-spacing: 0.06em; text-transform: uppercase; color: var(--vscode-descriptionForeground, #a9a9a9); }
  #markers { position: absolute; top: 0; right: 0; bottom: 0; width: 0; z-index: 3; }
  .review-marker { position: absolute; right: 6px; width: 20px; height: 20px; padding: 0; border: 0; border-radius: 10px;
    background: #d69600; color: #1f1f1f; font: 600 11px/20px sans-serif; cursor: pointer; }
  .review-marker.selected { background: #ffc400; outline: 2px solid #0e639c; }
  #editor.reference-mode .reference-hover { cursor: pointer; text-decoration: underline; }
  #editor.reference-opening, #editor.reference-opening a { cursor: progress; }
  .sheet { box-sizing: border-box; position: relative; margin: 12px auto; background: #ffffff; }
  #desk.paper .sheet { box-shadow: 0 1px 6px rgba(0, 0, 0, 0.6); }
  #desk.paper .band { position: absolute; }
  .slots { display: grid; grid-template-columns: 1fr auto 1fr; }
  .slots .slot-center { text-align: center; }
  .slots .slot-right { text-align: right; }
  .slots .field { border-bottom: 1px dotted currentColor; cursor: help; }
  #refused { max-width: 560px; margin: 48px auto; padding: 24px; background: #ffffff; color: #1f1f1f; }
  #refused h1 { margin-top: 0; font-size: 18px; }
  #refused li { margin: 6px 0; }
  #refused button { margin-right: 8px; padding: 4px 12px; }
  [hidden] { display: none !important; }
</style>
</head>
<body>
<div id="startup-status" role="status">Opening Stanza document...</div>
<div id="editing" hidden>
  <div id="top">
    <div id="toolbar"></div>
    <nav id="path"></nav>
    <div id="changes" hidden></div>
  </div>
  <div id="notices" role="status"></div>
  <div id="variant-note" class="variant-note" hidden></div>
  <div id="navigation-status" role="status"></div>
  <div id="references" hidden></div>
  <div id="links" hidden></div>
  <div id="figures" hidden></div>
  <div id="numbers" hidden></div>
  <div id="desk" class="paper" data-vscode-context='{"webviewSection": "editor"}'>
    <div id="sheets">
      <div id="cover" class="sheet" hidden></div>
      <div id="page" class="sheet">
        <div id="header" class="band" hidden></div>
        <div id="title-block" hidden></div>
        <div id="editor"></div>
        <div id="footer" class="band" hidden></div>
        <div id="markers" hidden></div>
      </div>
    </div>
  </div>
  <aside id="inspector" hidden></aside>
</div>
<div id="refused" hidden></div>
<script type="module" nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>
`;
}

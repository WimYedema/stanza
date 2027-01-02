import { CHROME_CSS } from './chrome-css.js';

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
${CHROME_CSS}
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
  /* Changes from outside (ADR 0062): a message bar, in the theme's colours for news. */
  #changes { display: flex; gap: 8px; align-items: center;
    background: var(--vscode-inputValidation-infoBackground, #063b49); border-bottom-color: var(--vscode-inputValidation-infoBorder, #007acc); }
  #changes button { margin-left: 0; }
  /* The note at the selection for a mark the style does not offer (item 256). */
  .variant-note { position: fixed; z-index: 25; max-width: 320px; padding: 6px 10px;
    background: var(--vscode-editorHoverWidget-background, #252526); color: var(--vscode-editorHoverWidget-foreground, #cccccc);
    border: 1px solid var(--vscode-editorHoverWidget-border, #454545); border-radius: 4px;
    box-shadow: 0 2px 8px var(--vscode-widget-shadow, rgba(0, 0, 0, 0.36)); font: 12.5px var(--vscode-font-family, sans-serif); }
  .variant-note p { margin: 0 0 6px; }
  .variant-note .row { display: flex; gap: 6px; }
  /* The pickers and prompts: widgets in the theme's colours, as VS Code's quick input is. */
  #references, #figures { position: fixed; top: 64px; left: 50%; transform: translateX(-50%); z-index: 5;
    width: min(560px, 90vw); background: var(--vscode-editorWidget-background, #252526); color: var(--vscode-editorWidget-foreground, var(--vscode-foreground, #cccccc));
    font: 13px var(--vscode-font-family, sans-serif); border: 1px solid var(--vscode-widget-border, #454545); box-shadow: 0 4px 12px var(--vscode-widget-shadow, rgba(0, 0, 0, 0.36)); }
  #references input, #figures input[type="text"] { box-sizing: border-box; width: 100%; padding: 6px 8px;
    font: 13px var(--vscode-font-family, sans-serif); background: var(--vscode-input-background, #3c3c3c);
    color: var(--vscode-input-foreground, #cccccc); border: 0; border-bottom: 1px solid var(--vscode-widget-border, #454545); }
  :where(#references, #figures, #numbers, #note-kinds, #author-comment) button { padding: 2px 10px; border: 1px solid var(--vscode-button-border, transparent);
    border-radius: 2px; background: var(--vscode-button-secondaryBackground, #313131);
    color: var(--vscode-button-secondaryForeground, #cccccc); font: 12px var(--vscode-font-family, sans-serif); cursor: pointer; }
  #figures .row { display: flex; gap: 8px; align-items: center; padding: 6px 8px; flex-wrap: wrap; }
  #figures .row label { flex: 1; }
  #references .hint, #figures .hint { margin: 0; padding: 4px 8px; font-size: 11px; color: var(--vscode-descriptionForeground, #9d9d9d); }
  /* Define term asks for a definition under the term, in place (ADR 0163). */
  #term-prompt { position: fixed; z-index: 5; width: 360px; background: var(--vscode-editorWidget-background, #252526);
    color: var(--vscode-editorWidget-foreground, var(--vscode-foreground, #cccccc)); font: 13px var(--vscode-font-family, sans-serif);
    border: 1px solid var(--vscode-widget-border, #454545); box-shadow: 0 4px 12px var(--vscode-widget-shadow, rgba(0, 0, 0, 0.36)); }
  #term-prompt .term { margin: 0; padding: 6px 8px 2px; font-weight: 600; }
  #term-prompt input { box-sizing: border-box; width: 100%; padding: 6px 8px; font: 13px var(--vscode-font-family, sans-serif);
    background: var(--vscode-input-background, #3c3c3c); color: var(--vscode-input-foreground, #cccccc); border: 0;
    border-bottom: 1px solid var(--vscode-widget-border, #454545); }
  #term-prompt .hint { margin: 0; padding: 4px 8px; font-size: 11px; color: var(--vscode-descriptionForeground, #9d9d9d); }
  /* An author comment, to read and change (ADR 0192). */
  #author-comment { position: fixed; z-index: 5; box-sizing: border-box; width: 340px; padding: 8px; background: var(--vscode-editorWidget-background, #252526);
    color: var(--vscode-editorWidget-foreground, var(--vscode-foreground, #cccccc)); font: 13px var(--vscode-font-family, sans-serif);
    border: 1px solid var(--vscode-widget-border, #454545); box-shadow: 0 4px 12px var(--vscode-widget-shadow, rgba(0, 0, 0, 0.36)); }
  #author-comment .title { margin: 0 0 6px; font-weight: 600; }
  #author-comment textarea { display: block; box-sizing: border-box; width: 100%; resize: vertical; padding: 4px 6px; font: 13px var(--vscode-font-family, sans-serif);
    background: var(--vscode-input-background, #3c3c3c); color: var(--vscode-input-foreground, #cccccc); border: 1px solid var(--vscode-input-border, transparent); }
  #author-comment .hint { margin: 6px 0; font-size: 11px; color: var(--vscode-descriptionForeground, #9d9d9d); }
  #author-comment .row { display: flex; gap: 6px; }
  #author-comment .row[hidden] { display: none; }
  /* The source of a diagram, under its drawing in the page (item 268): a panel, not document text. */
  #editor .diagram-source { display: block; margin: 6px 0 0; padding: 6px; text-align: left; line-height: 1.4;
    font: 13px var(--vscode-font-family, sans-serif); background: var(--vscode-editorWidget-background, #252526); color: var(--vscode-editorWidget-foreground, var(--vscode-foreground, #cccccc));
    border: 1px solid var(--vscode-widget-border, #454545); border-radius: 3px; box-shadow: 0 2px 8px var(--vscode-widget-shadow, rgba(0, 0, 0, 0.36)); }
  #editor .diagram-source textarea { display: block; box-sizing: border-box; width: 100%; resize: vertical; padding: 4px 6px;
    font: 13px/1.4 var(--vscode-editor-font-family, monospace); tab-size: 2; white-space: pre;
    background: var(--vscode-input-background, #1e1e1e); color: var(--vscode-input-foreground, #d4d4d4); border: 1px solid var(--vscode-widget-border, #454545); }
  #editor .diagram-source .diagram-problem { margin: 4px 0; min-height: 1.4em; white-space: pre-wrap; font-size: 12px; }
  #editor .diagram-source .diagram-problem[data-kind="error"] { color: var(--vscode-errorForeground, #f48771); }
  #editor .diagram-source .diagram-problem[data-kind="warning"] { color: var(--vscode-editorWarning-foreground, #cca700); }
  #editor .diagram-source .row { display: flex; gap: 6px; align-items: center; }
  #editor .diagram-source button { padding: 3px 10px; border: 1px solid var(--vscode-button-border, transparent); border-radius: 2px;
    background: var(--vscode-button-secondaryBackground, #313131); color: var(--vscode-button-secondaryForeground, #cccccc);
    font: 12px var(--vscode-font-family, sans-serif); cursor: pointer; }
  #editor .diagram-source .diagram-note { margin-left: auto; color: var(--vscode-descriptionForeground, #9d9d9d); font-size: 11px; }
  #numbers, #note-kinds { position: fixed; z-index: 5; width: min(420px, 90vw); background: var(--vscode-editorWidget-background, #252526);
    color: var(--vscode-editorWidget-foreground, var(--vscode-foreground, #cccccc)); font: 13px var(--vscode-font-family, sans-serif); border: 1px solid var(--vscode-widget-border, #454545);
    box-shadow: 0 4px 12px var(--vscode-widget-shadow, rgba(0, 0, 0, 0.36)); }
  #numbers ul, #note-kinds ul { margin: 0; padding: 0; list-style: none; max-height: 40vh; overflow-y: auto; }
  #numbers li, #note-kinds li { padding: 3px 8px; cursor: pointer; white-space: nowrap; overflow: hidden;
    text-overflow: ellipsis; }
  #numbers li[aria-selected="true"], #note-kinds li[aria-selected="true"] { background: var(--vscode-list-activeSelectionBackground, #04395e); color: var(--vscode-list-activeSelectionForeground, #ffffff); }
  #numbers .hint, #note-kinds .hint { margin: 0; padding: 4px 8px; font-size: 11px; color: var(--vscode-descriptionForeground, #9d9d9d); }
  /* The menu of a hint (ADR 0132), at its button in the margin, as VS Code's quick fix menu is. */
  #hint-menu, #column-menu, #property-menu { position: fixed; z-index: 5; width: min(320px, 90vw); padding: 4px 0; background: var(--vscode-editorWidget-background, #252526);
    color: var(--vscode-editorWidget-foreground, var(--vscode-foreground, #cccccc)); font: 13px var(--vscode-font-family, sans-serif); border: 1px solid var(--vscode-widget-border, #454545);
    box-shadow: 0 4px 12px var(--vscode-widget-shadow, rgba(0, 0, 0, 0.36)); }
  #hint-menu p, #column-menu p { margin: 0; padding: 4px 10px 6px; }
  #hint-menu .hint, #column-menu .hint { padding: 4px 10px 2px; font-size: 11px; color: var(--vscode-descriptionForeground, #9d9d9d); }
  #hint-menu button, #column-menu button, #property-menu button { display: flex; justify-content: space-between; width: 100%; padding: 3px 10px; border: 0; background: transparent;
    color: inherit; font: inherit; text-align: left; cursor: pointer; }
  #hint-menu button:hover, #hint-menu button:focus, #column-menu button:hover, #property-menu button:hover, #column-menu button:focus, #property-menu button:focus { outline: none; background: var(--vscode-list-activeSelectionBackground, #04395e); color: var(--vscode-list-activeSelectionForeground, #ffffff); }
  #column-menu, #property-menu { max-height: calc(100vh - 8px); overflow-y: auto; }
  #column-menu hr, #property-menu hr { margin: 4px 0; border: 0; border-top: 1px solid var(--vscode-menu-separatorBackground, #454545); }
  /* What only a screen reader says, such as where a moved row is now (ADR 0185). */
  .heard { position: fixed; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  /* The button of a header cell that opens the menu of its column (ADR 0145). */
  th { position: relative; }
  .stanza-column-menu { position: absolute; top: 2px; right: 2px; padding: 0 4px; border: 0; border-radius: 3px; background: transparent;
    color: inherit; opacity: 0.35; font: 11px var(--vscode-font-family, sans-serif); cursor: pointer; }
  th:hover .stanza-column-menu, .stanza-column-menu:focus { opacity: 0.9; background: var(--vscode-toolbar-hoverBackground, rgba(90,93,94,0.31)); }
  /* The headings of a view sort and filter it on the page (ADR 0195). */
  .stanza-column-menu.on { opacity: 1; background: var(--vscode-inputOption-activeBackground, rgba(0, 127, 212, 0.4)); }
  .stanza-view-sort { cursor: pointer; }
  .stanza-view-sort:hover { text-decoration: underline dotted; }
  .stanza-view-mark { margin-left: 4px; }
  .stanza-view-by-hand { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; margin: 4px 0; padding: 4px 8px; border-radius: 3px; line-height: 1.4;
    text-align: left; font: 12px var(--vscode-font-family, sans-serif); background: var(--vscode-editorWidget-background, #252526);
    color: var(--vscode-editorWidget-foreground, var(--vscode-foreground, #cccccc)); }
  /* An unlocked view (ADR 0191): its lines and marks are the editor's, and only its cells the page's. */
  .stanza-view-unlocked { position: relative; outline: 2px solid var(--vscode-focusBorder, #007fd4); outline-offset: 3px; cursor: default; }
  .stanza-view-unlocked.stanza-view-unlocked { background: none; }
  .stanza-view-locked { position: absolute; right: 0; bottom: 100%; z-index: 2; line-height: 1.4; opacity: 0; pointer-events: none; }
  .stanza-block:has(> .stanza-view-locked) { position: relative; }
  .ProseMirror-selectednode > .stanza-view-locked, .stanza-block:hover > .stanza-view-locked, .stanza-view-locked:focus-within { opacity: 1; pointer-events: auto; }
  .stanza-view-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; margin: 0 0 4px; padding: 4px 8px; border-radius: 3px; line-height: 1.4;
    text-align: left; font: 12px var(--vscode-font-family, sans-serif); background: var(--vscode-editorWidget-background, #252526);
    color: var(--vscode-editorWidget-foreground, var(--vscode-foreground, #cccccc)); }
  /* Lock keeps room at its left for + Caption, which stands over the bar (ADR 0199). */
  .stanza-view-bar > .stanza-view-lock { margin-left: auto; }
  .stanza-view-bar > span:last-of-type { margin-right: 76px; }
  .stanza-view-bar ul { flex-basis: 100%; margin: 0; padding: 0; list-style: none; max-height: 30vh; overflow-y: auto; }
  .stanza-view-bar li { margin: 0; padding: 2px 0; }
  button.stanza-view-link { padding: 0; border: 0; background: none; color: var(--vscode-textLink-foreground, #3794ff); text-align: left; text-decoration: underline; cursor: pointer; }
  .stanza-view-unlocked td:focus { outline: 2px solid var(--stanza-page-selection); outline-offset: -2px; }
  .stanza-view-unlocked td[aria-busy] { opacity: 0.6; }
  .stanza-view-unlocked td.stanza-view-open { outline: 2px solid var(--stanza-page-selection); outline-offset: -2px; }
  .stanza-view-open :is(input:not([type="checkbox"]), select) { box-sizing: border-box; width: 100%; min-width: 6em; margin: 0; padding: 1px 2px; font: inherit;
    color: var(--vscode-input-foreground, #cccccc); background: var(--vscode-input-background, #3c3c3c); border: 1px solid var(--vscode-input-border, transparent); }
  .stanza-view-open .check { display: flex; align-items: center; gap: 4px; }
  .stanza-view-unfit { margin-top: 2px; padding: 2px 4px; line-height: 1.4; text-align: left; font: 12px var(--vscode-font-family, sans-serif);
    background: var(--vscode-inputValidation-errorBackground, #5a1d1d); color: var(--vscode-inputValidation-errorForeground, #ffffff); }
  td.stanza-view-drifts { position: relative; }
  .stanza-view-drift { position: absolute; left: -15px; top: 50%; transform: translateY(-50%); width: 14px; height: 14px; border-radius: 7px;
    text-align: center; font: 11px/14px var(--vscode-font-family, sans-serif); background: var(--vscode-editorWidget-background, #252526);
    color: var(--vscode-editorWarning-foreground, #cca700); cursor: help; }
  #hint-menu kbd, #column-menu kbd, #property-menu .required { font: 11px var(--vscode-font-family, sans-serif); opacity: 0.7; }
  #references ul { margin: 0; padding: 0; list-style: none; max-height: 50vh; overflow-y: auto; }
  #references li { padding: 3px 8px; cursor: pointer; white-space: nowrap; overflow: hidden;
    text-overflow: ellipsis; }
  #references li[role="presentation"] { cursor: default; font-size: 11px; color: var(--vscode-descriptionForeground, #9d9d9d); }
  #references li.group { padding-top: 6px; font-weight: 600; }
  #references li.group.sub { font-weight: 400; }
  /* The last line of the list of Link (ADR 0201) stays in sight while the rest scrolls. */
  #references li.last { position: sticky; bottom: 0; padding: 6px 8px; border-top: 1px solid var(--vscode-widget-border, #454545);
    background: var(--vscode-editorWidget-background, #252526); }
  #references li[aria-disabled="true"] { cursor: default; color: var(--vscode-disabledForeground, rgba(204, 204, 204, 0.5)); }
  #references li[aria-selected="true"] { background: var(--vscode-list-activeSelectionBackground, #04395e); color: var(--vscode-list-activeSelectionForeground, #ffffff); }
  #path { display: flex; align-items: center; min-height: 26px; padding: 0 8px; overflow: hidden;
    border-top: 1px solid var(--vscode-panel-border, #2b2b2b); background: var(--vscode-breadcrumb-background, var(--vscode-editor-background, #1e1e1e));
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
  #path button.crumb-beside { padding: 2px 3px; margin-left: -2px; }
  #path .path-more { position: relative; }
  #path .path-menu { position: fixed; z-index: 3; display: flex; flex-direction: column; min-width: 160px;
    margin-top: 24px; padding: 4px 0; background: var(--vscode-menu-background, #252526);
    border: 1px solid var(--vscode-menu-border, #454545); box-shadow: 0 4px 8px rgba(0, 0, 0, 0.5); }
  #path .path-menu[hidden] { display: none; }
  #path .path-menu button { border: 0; padding: 3px 12px; text-align: left; background: transparent;
    color: var(--vscode-menu-foreground, #cccccc); font: inherit; }
  #path .path-menu button:hover, #path .path-menu button:focus { background: var(--vscode-menu-selectionBackground, #04395e); }
  /* The properties of the document, in the Properties tab (ADR 0105, item 257). */
  /* The way up, on one line (ADR 0167). */
  #inspector .inspector-way-up { margin: 0 0 8px; overflow-wrap: anywhere; }
  #inspector .inspector-up-arrow { margin-right: 4px; color: var(--vscode-descriptionForeground, #a0a0a0); }
  #inspector .inspector-up-sep { color: var(--vscode-descriptionForeground, #a0a0a0); }
  #inspector .inspector-document-link { display: inline; margin: 0; padding: 0; border: 0; background: transparent;
    color: var(--vscode-textLink-foreground, #3794ff); cursor: pointer; text-align: left; overflow-wrap: anywhere; }
  /* A section heading folds its section; More holds the rest (ADR 0167). */
  #inspector button.inspector-fold, #inspector button.inspector-more { display: block; width: 100%; margin: 0;
    padding: 0; border: 0; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; }
  #inspector button.inspector-fold::before, #inspector button.inspector-more::before { content: '▾ '; }
  #inspector button.inspector-fold[aria-expanded="false"]::before,
  #inspector button.inspector-more[aria-expanded="false"]::before { content: '▸ '; }
  #inspector button.inspector-more { margin-top: 8px; color: var(--vscode-textLink-foreground, #3794ff); }
  #inspector button.inspector-fold:focus-visible, #inspector button.inspector-more:focus-visible {
    outline: 1px solid var(--vscode-focusBorder, #007fd4); }
  #inspector .inspector-style-line { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 6px; margin: 4px 0 8px; }
  /* Edit style stands beside the list, not beside its label and list, and as tall (B-481). */
  #inspector .inspector-style-line .inspector-field { margin: 0; }
  #inspector .inspector-style-line select, #inspector .inspector-style-line button { box-sizing: border-box; height: 24px; }
  #inspector .inspector-document-link:hover { text-decoration: underline; }
  #inspector .inspector-level-link { display: inline; margin: 0; padding: 0; border: 0; background: transparent;
    color: var(--vscode-textLink-foreground, #3794ff); cursor: pointer; overflow-wrap: anywhere; }
  #inspector .inspector-level-link:hover { text-decoration: underline; }
  #cover, #title-block, #header, #footer { cursor: pointer; }
  /* After a title block the first block of the text can start a new page too (B-419). */
  #title-block:not([hidden]) + #editor .stanza-new-page:first-child::before { display: block; }
  #title-block:not([hidden]) + #editor .stanza-new-page-tight:first-child { margin-top: 14pt; }
  /* Title matter written on the page (ADR 0143): a field takes the look of its entry. */
  .title-field { cursor: text; outline: none; border-radius: 2px; min-width: 1ch; display: inline-block;
    box-shadow: inset 0 -1px 0 color-mix(in srgb, currentColor 25%, transparent); }
  .title-field:hover { box-shadow: inset 0 -1px 0 color-mix(in srgb, currentColor 55%, transparent); }
  .title-field:focus { box-shadow: 0 0 0 1px var(--vscode-focusBorder, #007fd4); }
  .title-field:empty::before { content: attr(data-placeholder); opacity: 0.45; }
  .title-field-fixed { cursor: default; opacity: 0.7; }
  #inspector .metadata fieldset { border: 0; padding: 0; margin: 0; min-width: 0; }
  #inspector .metadata section { border-top: 1px solid var(--vscode-panel-border, #454545); padding: 4px 0; }
  #inspector .metadata h3 { margin: 3px 0 4px; font-size: 13px; }
  #inspector .metadata h4 { margin: 0; font-size: 13px; }
  #inspector .metadata .metadata-property { display: grid; grid-template-columns: minmax(0, 1fr) 24px;
    align-items: start; gap: 2px 6px; padding: 3px 0; overflow-wrap: anywhere; }
  #inspector .metadata .metadata-label { grid-column: 1; min-width: 0; padding-top: 4px; }
  #inspector .metadata .metadata-value { grid-column: 1; min-width: 0; }
  #inspector .metadata .metadata-property > .metadata-icon { grid-column: 2; grid-row: 1; }
  #inspector .metadata .metadata-property > .metadata-project { grid-column: 1; justify-self: start; }
  #inspector .metadata .metadata-item { display: flex; align-items: flex-start; gap: 4px; }
  #inspector .metadata .metadata-item textarea { flex: 1; min-width: 0; }
  #inspector .metadata .metadata-value ol { margin: 0; padding-left: 22px; }
  #inspector .metadata .metadata-value li { margin-bottom: 3px; }
  #inspector .metadata textarea { display: block; box-sizing: border-box; width: 100%; resize: vertical;
    font: 13px/18px monospace; }
  /* A text field takes the inspector's colours, which came after this rule before item 275. */
  #inspector .metadata input:not([type="text"]), #inspector .metadata textarea, #inspector .metadata select {
    background: var(--vscode-input-background, #3c3c3c); color: var(--vscode-input-foreground, #eeeeee);
    border: 1px solid var(--vscode-input-border, #777777); padding: 2px 4px; max-width: 100%; }
  #inspector .metadata button { margin: 4px 6px 0 0; }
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
  #inspector .metadata .error { color: var(--vscode-errorForeground, #ff9999); }
  #inspector .metadata .info { color: var(--vscode-editorInfo-foreground, #3794ff); }
  #inspector .metadata .warning, #inspector .metadata .metadata-status { color: var(--vscode-editorWarning-foreground, #ffcc66); }
  #inspector .metadata :focus-visible { outline: 1px solid var(--vscode-focusBorder, #007fd4); outline-offset: 1px; }
  #inspector .metadata .metadata-actions { position: sticky; bottom: -24px; background: var(--vscode-sideBar-background, #252526); padding: 4px 0 8px; }
  #desk { padding: 12px 0 48px; overflow-x: auto; touch-action: pan-x pan-y; }
  /* The Problems tab (item 255): each problem a link to its block, with its code and its fix. */
  aside.stanza-note { margin: 0 0 8pt; padding: 6pt 10pt; border-left: 3pt solid #4a78c2; background: rgba(74, 120, 194, 0.08); }
  aside.stanza-note::before { content: attr(data-label); display: block; font-weight: bold; margin-bottom: 2pt; }
  aside.stanza-note-tip { border-left-color: #2e8b57; background: rgba(46, 139, 87, 0.08); }
  aside.stanza-note-important { border-left-color: #7b4fc2; background: rgba(123, 79, 194, 0.08); }
  aside.stanza-note-warning { border-left-color: #c28a1c; background: rgba(194, 138, 28, 0.1); }
  aside.stanza-note-caution { border-left-color: #c2412d; background: rgba(194, 65, 45, 0.08); }
  #inspector .problems li { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 8px; margin: 0 0 8px; }
  #inspector .problems .problem-link { flex: 1 1 100%; padding: 0; border: 0; background: transparent; color: inherit;
    text-align: left; cursor: pointer; overflow-wrap: anywhere; }
  #inspector .problems .problem-link:hover { text-decoration: underline; }
  #inspector .problems .problem-text { flex: 1 1 100%; overflow-wrap: anywhere; }
  #inspector .problems .problem-icon { flex: 0 0 auto; width: 1em; text-align: center; }
  #inspector .hint-list { margin: 0; padding: 0; list-style: none; }
  #inspector .hint-news { margin: 0 0 10px; padding: 6px 8px; border-left: 3px solid var(--vscode-textLink-foreground, #3794ff); }
  .inspector-new::after { content: ' •'; color: var(--vscode-textLink-foreground, #3794ff); }
  #inspector .hint-entry { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 8px; margin: 0 0 8px; }
  #inspector .hint-place { flex: 1 1 100%; padding: 0; border: 0; background: transparent; color: inherit;
    font: inherit; text-align: left; cursor: pointer; overflow-wrap: anywhere; }
  #inspector .hint-place:hover { text-decoration: underline; }
  #inspector .hint-label { flex: 1 1 auto; color: var(--vscode-descriptionForeground, #9d9d9d); }
  #inspector .hint-actions { display: flex; gap: 8px; }
  #inspector .problems .problem-link, #inspector .problems .problem-text { flex-basis: calc(100% - 1em - 8px); }
  #inspector .problems .problem-code { color: var(--vscode-descriptionForeground, #a9a9a9); font-size: 11px; }
  #editor .reference-hover { text-decoration: underline dotted; text-underline-offset: 3px; }
  /* What to do next in a review, and the documents in review (ADR 0211). */
  #inspector .review-notes { margin: 0 0 14px; }
  #inspector .review-notes:empty { display: none; }
  #inspector .review-notes p { margin: 0 0 8px; overflow-wrap: anywhere; }
  #inspector button.review-link { display: inline; padding: 0; border: 0; background: transparent; text-align: left;
    color: var(--vscode-textLink-foreground, #3794ff); font: inherit; overflow-wrap: anywhere; cursor: pointer; }
  #inspector button.review-link:hover { text-decoration: underline; }
  #inspector .review-next { padding: 8px 10px; border-left: 3px solid var(--vscode-textLink-foreground, #3794ff);
    background: var(--vscode-textBlockQuote-background, rgba(127, 127, 127, 0.1)); }
  #inspector .review-next h2 { margin: 0 0 4px; font: 600 13px var(--vscode-font-family, sans-serif); letter-spacing: 0; text-transform: none;
    color: inherit; }
  #inspector .review-next-actions { display: flex; flex-wrap: wrap; gap: 6px; }
  #inspector .review-documents summary { cursor: pointer; margin: 0 0 6px; font: 600 11px var(--vscode-font-family, sans-serif);
    letter-spacing: 0.06em; text-transform: uppercase; }
  #inspector .review-documents > button.due { background: var(--vscode-button-background, #0e639c); color: var(--vscode-button-foreground, #ffffff); }
  #inspector .review-documents .review-found { margin: 8px 0; font-weight: 600; }
  #inspector .review-documents .review-found:empty { display: none; }
  #inspector .review-documents ul { margin: 8px 0; padding: 0; list-style: none; }
  #inspector .review-documents li { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 8px; padding: 4px 0;
    border-top: 1px solid var(--vscode-panel-border, #454545); }
  #inspector .review-documents .review-state { margin-left: auto; }
  #inspector .review-documents .review-state.new { font-weight: 600; }
  #inspector .review-documents .review-state.problem { color: var(--vscode-editorWarning-foreground, #cca700); }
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
  #markers { position: absolute; top: 0; right: 0; bottom: 0; width: 0; z-index: 1; }
  .review-marker { position: absolute; right: 6px; width: 20px; height: 20px; padding: 0; border: 0; border-radius: 10px;
    background: #d69600; color: #1f1f1f; font: 600 11px/20px sans-serif; cursor: pointer; }
  .review-marker.selected { background: #ffc400; outline: 2px solid var(--stanza-page-selection); }
  /* Author comments (ADR 0192): beside their block, left of the review markers, in the ink of a pencil. */
  #author-comments { position: absolute; top: 0; right: 0; bottom: 0; width: 0; z-index: 2; }
  .author-comment { position: absolute; display: flex; align-items: flex-start; gap: 3px; box-sizing: border-box; padding: 1px;
    border: 0; border-radius: 2px; background: #ffffff; color: #3d5a80; font: 10px/13px sans-serif; text-align: left; cursor: pointer; }
  .author-comment[hidden] { display: none; }
  .author-comment svg { flex: none; width: 14px; height: 14px; }
  .author-comment span { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow-wrap: anywhere; }
  #author-comments.icons .author-comment span { display: none; }
  .author-comment:hover { background: #e3ebf5; }
  .author-comment:focus-visible { outline: 2px solid var(--stanza-page-selection); }
  /* The ticks beside the finished steps of the tutorial (ADR 0222). */
  #ticks { position: absolute; top: 0; left: 0; bottom: 0; width: 0; z-index: 1; }
  .tutorial-tick { position: absolute; width: 22px; height: 22px; border-radius: 11px; background: #2e7d4f;
    color: #ffffff; font: 700 14px/22px sans-serif; text-align: center; }
  #editor.reference-mode .reference-hover { cursor: pointer; text-decoration: underline; }
  #editor.reference-opening, #editor.reference-opening a { cursor: progress; }
  .sheet { box-sizing: border-box; position: relative; margin: 12px auto; background: #ffffff; }
  #desk.paper .sheet { box-shadow: 0 1px 6px rgba(0, 0, 0, 0.6); }
  #desk.paper .band { position: absolute; }
  .slots { display: grid; grid-template-columns: 1fr auto 1fr; }
  .slots .slot-center { text-align: center; }
  .slots .slot-right { text-align: right; }
  .slots .field { border-bottom: 1px dotted currentColor; cursor: help; }
</style>
</head>
<body>
<div id="startup-status" class="message-bar" role="status">Opening Stanza document...</div>
<div id="editing" class="inspected" hidden>
  <div id="top">
    <div id="toolbar" role="toolbar" aria-label="Document editor"></div>
    <nav id="path"></nav>
    <div id="changes" class="message-bar" hidden></div>
    <div id="tutorial" class="message-bar" role="toolbar" aria-label="Tutorial" hidden></div>
  </div>
  <div id="notices" class="message-bar" role="status"></div>
  <div id="variant-note" class="variant-note" hidden></div>
  <div id="navigation-status" class="message-bar" role="status"></div>
  <div id="references" hidden></div>
  <div id="term-prompt" hidden></div>
  <div id="author-comment" hidden></div>
  <div id="figures" hidden></div>
  <div id="numbers" hidden></div>
  <div id="note-kinds" hidden></div>
<div id="hint-menu" hidden></div>
<div id="column-menu" hidden></div>
<div id="property-menu" hidden></div>
<div id="heard" class="heard" role="status"></div>
  <div id="desk" class="paper" data-vscode-context='{"webviewSection": "editor"}'>
    <div id="sheets">
      <div id="cover" class="sheet" hidden></div>
      <div id="page" class="sheet">
        <div id="header" class="band" hidden></div>
        <div id="title-block" hidden></div>
        <div id="editor"></div>
        <div id="footer" class="band" hidden></div>
        <div id="markers" hidden></div>
        <div id="author-comments" hidden></div>
        <div id="ticks" hidden></div>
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

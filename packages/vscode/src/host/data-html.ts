import { CHROME_CSS } from './chrome-css.js';
import { contentPolicy, preloadLinks, type HtmlInput } from './html.js';

/**
 * The page of the data editor (ADR 0114), with the same policy and chrome as the style editor: a
 * top bar with the views, the view in the centre, and the inspector on the right. Nothing in it is
 * a page of a document, so all of it takes the colours of the VS Code theme.
 */
export function buildDataHtml({
  scriptUri,
  nonce,
  cspSource,
  preloadUris = [],
}: HtmlInput): string {
  const policy = contentPolicy(nonce, cspSource);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${policy}">
${preloadLinks(preloadUris, nonce)}
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Stanza data</title>
<style nonce="${nonce}">
${CHROME_CSS}
  html, body { background: var(--vscode-editor-background, #1e1e1e); color: var(--vscode-foreground, #cccccc);
    font: 13px var(--vscode-font-family, sans-serif); }
  #toolbar .group[data-group="views"], #toolbar .group[data-group="view-list"],
  #toolbar .group[data-group="find"], #toolbar .group[data-group="more"] { padding-left: 0; border-left: 0; }
  #toolbar button.view { height: 30px; border: 0; border-bottom: 2px solid transparent; border-radius: 0;
    color: var(--vscode-descriptionForeground, #a9a9a9); font-weight: 500; }
  #toolbar button.view[aria-selected="true"] { color: var(--vscode-foreground, #ffffff);
    border-bottom-color: var(--vscode-focusBorder, #007fd4); }
  #toolbar input[type="search"] { box-sizing: border-box; height: 26px; width: 200px; padding: 0 6px; border-radius: 2px;
    font: inherit; background: var(--vscode-input-background, #3c3c3c); color: var(--vscode-input-foreground, #cccccc);
    border: 1px solid var(--vscode-input-border, #3c3c3c); }
  #toolbar button.gaps[aria-pressed="true"] { background: var(--vscode-toolbar-activeBackground, rgba(99, 102, 103, 0.31)); }
  #toolbar .unsaved { color: var(--vscode-descriptionForeground, #a9a9a9); }
  #inspector .inspector-tabs { display: none; }
  #inspector .inspector-head { border-bottom: 0; }
  /* The list beside what is selected folds into a strip on the left (ADR 0116). */
  .set-list, .type-list { position: relative; }
  .list-fold { position: absolute; top: 8px; right: 0; width: 24px; height: 24px; padding: 0; border: 0; border-radius: 4px;
    background: transparent; color: var(--vscode-descriptionForeground, #a9a9a9); font: 16px sans-serif; cursor: pointer; }
  .list-fold:hover, .list-strip:hover { background: var(--vscode-toolbar-hoverBackground, rgba(90, 93, 94, 0.31));
    color: var(--vscode-foreground, #ffffff); }
  .sets-view.list-folded, .types-view.list-folded { grid-template-columns: 24px minmax(0, 1fr); }
  .list-strip { display: flex; flex-direction: column; align-items: center; gap: 8px; width: 24px; min-height: 160px; padding: 6px 0;
    border: 0; border-radius: 4px; background: transparent; color: var(--vscode-descriptionForeground, #a9a9a9);
    font: inherit; cursor: pointer; }
  .list-strip .name { writing-mode: vertical-rl; font-size: 11px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; }
  #inspector .inspector-panels { padding: 10px 0 24px; }
  .muted, .inspector-empty { color: var(--vscode-descriptionForeground, #a9a9a9); }
  #inspector .inspector-empty { margin: 12px 14px; }
  #centre { box-sizing: border-box; min-height: calc(100vh - 44px); padding: 12px 16px 48px; }
  /* Data sets: the list of sets beside the records of the one selected. */
  .sets-view { display: grid; grid-template-columns: minmax(240px, 340px) minmax(0, 1fr); gap: 16px; align-items: start; }
  .set-group > h2, .type-list > h2 { margin: 12px 0 4px; font-size: 11px; font-weight: 600; letter-spacing: 0.06em;
    text-transform: uppercase; color: var(--vscode-descriptionForeground, #a9a9a9); }
  .set-item, .type-item { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 2px 8px; width: 100%;
    padding: 6px 8px; border: 1px solid transparent; border-radius: 4px; background: none; color: inherit;
    font: inherit; text-align: left; cursor: pointer; }
  .set-item:hover, .type-item:hover { background: var(--vscode-list-hoverBackground, #2a2d2e); }
  .set-item[aria-selected="true"], .type-item[aria-selected="true"] {
    background: var(--vscode-list-activeSelectionBackground, #04395e); color: var(--vscode-list-activeSelectionForeground, #ffffff); }
  .set-item .name { font-weight: 600; overflow-wrap: anywhere; }
  .set-item .about { grid-column: 1 / span 2; font-size: 12px; color: var(--vscode-descriptionForeground, #a9a9a9); overflow-wrap: anywhere; }
  .set-item[aria-selected="true"] .about { color: inherit; }
  .badge { padding: 0 6px; border-radius: 8px; font-size: 11px; background: var(--vscode-badge-background, #4d4d4d);
    color: var(--vscode-badge-foreground, #ffffff); }
  .badge.problems { background: var(--vscode-editorWarning-foreground, #cca700); color: #1e1e1e; }
  .add-set { margin: 12px 0 0; }
  .records { min-width: 0; }
  .record-scroll { overflow-x: auto; }
  .records > h2 { margin: 12px 0 8px; font-size: 13px; }
  .records table { border-collapse: collapse; width: 100%; }
  .records th, .records td { padding: 4px 8px; border-bottom: 1px solid var(--vscode-panel-border, #2b2b2b);
    text-align: left; vertical-align: top; white-space: nowrap; }
  .records td { max-width: 24em; overflow: hidden; text-overflow: ellipsis; }
  .records th { font-weight: 600; color: var(--vscode-descriptionForeground, #a9a9a9); }
  /* The headings sort and filter the records shown (B-465). */
  .records th { position: relative; }
  .head-line { display: flex; align-items: center; gap: 2px; }
  .head-sort, .head-filter { padding: 0 2px; border: 0; border-radius: 3px; background: none; color: inherit; font: inherit; cursor: pointer; }
  .head-sort { margin-left: -2px; }
  .head-sort:hover, .head-filter:hover { background: var(--vscode-toolbar-hoverBackground, rgba(90, 93, 94, 0.31));
    color: var(--vscode-foreground, #ffffff); }
  .head-sort:focus-visible, .head-filter:focus-visible { outline: 1px solid var(--vscode-focusBorder, #007fd4); }
  .head-mark { margin-left: 4px; }
  .head-filter { opacity: 0.6; }
  .head-filter.on { opacity: 1; background: var(--vscode-inputOption-activeBackground, rgba(0, 127, 212, 0.4));
    color: var(--vscode-inputOption-activeForeground, #ffffff); }
  .records .arranged { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; margin: 0 0 8px; }
  .records tbody tr { cursor: pointer; }
  .records tbody tr:hover { background: var(--vscode-list-hoverBackground, #2a2d2e); }
  .records tbody tr[aria-selected="true"] { background: var(--vscode-list-inactiveSelectionBackground, #37373d); }
  .records tr.has-problems td:first-child { box-shadow: inset 3px 0 var(--vscode-editorWarning-foreground, #cca700); }
  /* The handle of a record (ADR 0185), as that of a row in the document editor. */
  .records td.with-grip { position: relative; padding-left: 18px; }
  .records .record-grip { position: absolute; left: 2px; top: 50%; transform: translateY(-50%); width: 12px; text-align: center;
    cursor: grab; opacity: 0; user-select: none; color: var(--vscode-descriptionForeground, #a9a9a9); }
  .records .record-grip::before { content: '\\283F'; }
  .records tr:hover .record-grip, .records tr[aria-selected="true"] .record-grip { opacity: 1; }
  .records tr.land-before td { box-shadow: inset 0 2px var(--vscode-focusBorder, #007fd4); }
  .records tr.land-after td { box-shadow: inset 0 -2px var(--vscode-focusBorder, #007fd4); }
  .heard { position: fixed; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .records .all { margin: 8px 0; }
  .link { padding: 0; border: 0; background: none; color: var(--vscode-textLink-foreground, #3794ff); font: inherit;
    text-align: left; cursor: pointer; overflow-wrap: anywhere; }
  .link:hover { text-decoration: underline; }
  /* Record types and document types: the list beside the type selected, read only. */
  .types-view { display: grid; grid-template-columns: minmax(200px, 280px) minmax(0, 1fr); gap: 16px; align-items: start; }
  .type-item { grid-template-columns: minmax(0, 1fr); }
  .type-detail h2 { margin: 12px 0 8px; font-size: 13px; }
  .about-type { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 4px 12px; margin: 0; }
  .about-type dt { color: var(--vscode-descriptionForeground, #a9a9a9); }
  .about-type dd { margin: 0; overflow-wrap: anywhere; }
  /* The sections of a document type, with dashed lines where other sections are allowed. */
  .sections { margin: 0; padding: 0; list-style: none; max-width: 48em; }
  .sections .other-sections { height: 0; margin: 4px 0; border-top: 1px dashed var(--vscode-panel-border, #444444); }
  .section-item { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 2px 8px; width: 100%;
    padding: 6px 8px; border: 1px solid transparent; border-radius: 4px; background: none; color: inherit;
    font: inherit; text-align: left; cursor: pointer; }
  .section-item .about { grid-column: 1; font-size: 12px; }
  .section-item .badge { grid-column: 2; grid-row: 1 / span 2; align-self: center; }
  .section-item .badge + .badge { grid-column: 3; }
  .section-item:hover { background: var(--vscode-list-hoverBackground, #2a2d2e); }
  /* Selected in the centre as a field row or a record row is, not as an item of the list. */
  .section-item[aria-selected="true"] { background: var(--vscode-list-inactiveSelectionBackground, #37373d); }
  .section-item:focus-visible { outline: 1px solid var(--vscode-focusBorder, #007fd4); outline-offset: -1px; }
  /* A change that is not kept yet. */
  .section-item.moved { border: 1px dashed var(--vscode-focusBorder, #007fd4); }
  .badge.moved { background: transparent; color: var(--vscode-focusBorder, #007fd4);
    border: 1px solid var(--vscode-focusBorder, #007fd4); }
  .content-choices { display: flex; flex-direction: column; gap: 4px; }
  .side .breaks { gap: 6px; }
  /* The inspector. */
  .side { padding: 0 14px; }
  .side .breadcrumb { margin: 0 0 8px; overflow-wrap: anywhere; }
  .side h2 { margin: 14px 0 6px; font-size: 11px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase;
    color: var(--vscode-descriptionForeground, #a9a9a9); }
  .side dl { display: grid; grid-template-columns: minmax(0, 38%) minmax(0, 1fr); gap: 4px 8px; margin: 0; }
  .side dt { color: var(--vscode-descriptionForeground, #a9a9a9); }
  .side dd { margin: 0; overflow-wrap: anywhere; }
  .side ul { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 8px; }
  .problem { display: flex; flex-direction: column; gap: 4px; }
  .problem .message { overflow-wrap: anywhere; }
  .problem.error .code { color: var(--vscode-errorForeground, #f48771); }
  .problem.warning .code { color: var(--vscode-editorWarning-foreground, #cca700); }
  .problem.accepted { opacity: 0.7; }
  .problem .exits { display: flex; flex-wrap: wrap; gap: 6px; }
  .side form { display: flex; flex-direction: column; gap: 8px; }
  .side label { display: flex; flex-direction: column; gap: 2px; }
  .side input, .side select { box-sizing: border-box; height: 26px; padding: 0 6px; font: inherit;
    background: var(--vscode-input-background, #3c3c3c); color: var(--vscode-input-foreground, #cccccc);
    border: 1px solid var(--vscode-input-border, #3c3c3c); border-radius: 2px; }
  .side .actions { display: flex; gap: 6px; margin: 12px 0; }
  .side textarea { box-sizing: border-box; padding: 4px 6px; font: inherit; resize: vertical;
    background: var(--vscode-input-background, #3c3c3c); color: var(--vscode-input-foreground, #cccccc);
    border: 1px solid var(--vscode-input-border, #3c3c3c); border-radius: 2px; }
  .records .add-record { margin: 0 0 8px; }
  /* A record's field marked as a form in a document marks it: required and empty, or not read. */
  .record-form label.form-required { box-shadow: inset 3px 0 0 var(--vscode-editorWarning-foreground, #cca700); padding-left: 8px; }
  .record-form label.form-invalid { box-shadow: inset 3px 0 0 var(--vscode-errorForeground, #f14c4c); padding-left: 8px; }
  .fields tbody tr:focus { outline: 1px solid var(--vscode-focusBorder, #007fd4); outline-offset: -1px; }
  .fields td.count { color: var(--vscode-descriptionForeground, #a9a9a9); white-space: nowrap; }
  .add-field { margin: 8px 0 0; }
  .used-by { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 4px; }
  .field-form { display: flex; flex-direction: column; gap: 8px; }
  .side label.check { flex-direction: row; align-items: center; gap: 6px; }
  .side label.check input { height: auto; }
  .side .choice-values { gap: 2px; }
  .choice-values li { display: grid; grid-template-columns: minmax(0, 1fr) auto auto auto auto; gap: 4px; align-items: center; }
  .choice-values.unlisted li { grid-template-columns: minmax(0, 1fr) auto auto; }
  .choice-values .value { overflow-wrap: anywhere; justify-self: start; padding: 1px 6px; }
  .side .choice-values .cell-style { grid-column: 1 / -1; margin-bottom: 6px; }
  .side form.add-value { flex-direction: row; }
  .side form.add-value input { flex: 1; min-width: 0; }
  .side .records-broken { margin: 4px 0 0 12px; gap: 2px; }
  /* The settings of the project (ADR 0215): a label beside each value, and the rows below. */
  .project-view { max-width: 60em; }
  .project-part { margin: 0 0 24px; }
  .project-part > h2 { margin: 8px 0; font-size: 14px; font-weight: 600; }
  .project-part > p { margin: 0 0 8px; }
  .project-part .records { margin: 0 0 8px; }
  .project-row { display: grid; grid-template-columns: minmax(90px, 130px) minmax(0, 1fr); gap: 2px 12px; margin: 0 0 10px; }
  .project-row > :first-child { padding-top: 4px; }
  .project-value { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; }
  .project-value p { flex-basis: 100%; margin: 0; overflow-wrap: anywhere; }
  .project-value input:not([type="radio"]), .project-value textarea, .project-value select { box-sizing: border-box; min-height: 26px;
    max-width: 100%; padding: 3px 6px; font: inherit; background: var(--vscode-input-background, #3c3c3c);
    color: var(--vscode-input-foreground, #cccccc); border: 1px solid var(--vscode-input-border, #3c3c3c); border-radius: 2px; }
  .project-value input:not([type="radio"]), .project-value textarea { width: 100%; resize: vertical; }
  .project-value [aria-invalid="true"] { border-color: var(--vscode-inputValidation-errorBorder, #be1100) !important; }
  .project-value label.check { display: flex; flex-basis: 100%; align-items: baseline; gap: 6px; }
  .error { color: var(--vscode-errorForeground, #f48771); }
  #refused { padding: 24px; }
</style>
</head>
<body>
<div id="studio" class="inspected" hidden>
  <div id="top"><div id="toolbar" role="toolbar" aria-label="Data editor"></div></div>
  <div id="problems" class="message-bar warning" role="status" hidden></div>
  <main id="centre"></main>
  <aside id="inspector">
    <div id="inspector-body"><div id="side" class="side"></div></div>
  </aside>
</div>
<div id="refused" hidden></div>
<div id="heard" class="heard" role="status"></div>
<script type="module" nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>
`;
}

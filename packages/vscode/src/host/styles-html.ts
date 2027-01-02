import { CHROME_CSS } from './chrome-css.js';
import { contentPolicy, preloadLinks, type HtmlInput } from './html.js';

/**
 * The page of the style editor (ADR 0036), with the same policy as the page of the document editor
 * and the styles both share (item 275). Around the page it takes VS Code's theme colours; the sheet,
 * the sample and what is drawn on them keep the colours of paper.
 */
export function buildStylesHtml({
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
<meta name="stanza-nonce" content="${nonce}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Stanza styles</title>
<style nonce="${nonce}">
${CHROME_CSS}
  /*
   * Pages lie on the desk; controls follow the theme. Where the style editor shows a
   * page (the samples, the marks grid, the page layout) the page lies on the same grey desk as in
   * the document editor, in every theme, and nothing else lies on the desk: the controls for it are
   * in bars in the colours of the VS Code theme, as the top bar and the inspector are. The Theme
   * view shows no page, so it has the theme's background. The buttons and the message bar are those
   * of CHROME_CSS, as in the document editor.
   */
  html, body { background: var(--vscode-editor-background, #1e1e1e); color: var(--vscode-foreground, #cccccc); }
  /* The top bar of the style editor (ADR 0107): the views as tabs, Find, the unsaved changes. */
  #toolbar .group[data-group="views"], #toolbar .group[data-group="view-list"],
  #toolbar .group[data-group="find"], #toolbar .group[data-group="more"] { padding-left: 0; border-left: 0; }
  #toolbar button.view { height: 30px; border: 0; border-bottom: 2px solid transparent; border-radius: 0;
    color: var(--vscode-descriptionForeground, #a9a9a9); font-weight: 500; }
  #toolbar button.view[aria-selected="true"] { color: var(--vscode-foreground, #ffffff);
    border-bottom-color: var(--vscode-focusBorder, #007fd4); }
  #toolbar input[type="search"] { box-sizing: border-box; height: 26px; width: 200px; padding: 0 6px; border-radius: 2px;
    font: inherit; background: var(--vscode-input-background, #3c3c3c); color: var(--vscode-input-foreground, #cccccc);
    border: 1px solid var(--vscode-input-border, #3c3c3c); }
  #toolbar .unsaved { color: var(--vscode-descriptionForeground, #a9a9a9); }
  /* One panel, no tabs (ADR 0107). */
  #inspector .inspector-tabs { display: none; }
  #inspector .inspector-panels { padding: 0 0 24px; }
  #inspector .inspector-empty { margin: 12px 14px; color: var(--vscode-descriptionForeground, #a9a9a9); }
  /* The inspector of a style (ADR 0107). */
  #panel { padding: 10px 0 0; }
  #panel .breadcrumb { margin: 0 14px 8px; overflow-wrap: anywhere; }
  #panel .breadcrumb .crumb { padding: 0; border: 0; background: none; color: var(--vscode-textLink-foreground, #3794ff);
    font: inherit; cursor: pointer; }
  #panel .style-head { margin: 0 0 12px; padding: 0 0 8px; border-bottom: 1px solid var(--vscode-panel-border, #2b2b2b); }
  #panel .style-head > p { margin: 0 14px 4px; }
  #panel .style-head .delete { margin: 4px 12px 0; }
  #panel .inspector-section { margin: 0 0 14px; }
  #panel .inspector-section > h2 { margin: 0 14px 6px; }
  #panel .inspector-section > p { margin: 0 14px 6px; }
  #panel .set-property { box-sizing: border-box; width: calc(100% - 28px); margin: 6px 14px 0; }
  #panel .inherited-row, #panel .unset-row, #panel .mark-row { display: grid; grid-template-columns: minmax(0, 38%) minmax(0, 1fr) auto auto;
    gap: 2px 6px; align-items: center; padding: 2px 14px; }
  #panel .unset-row { grid-template-columns: minmax(0, 38%) minmax(0, 1fr) auto; }
  /*
   * An inherited value, with where it comes from under it and Set here beside both: on one line the
   * value is squeezed to a letter's width in a narrow inspector.
   */
  #panel .inherited-row { grid-template-columns: minmax(0, 38%) minmax(0, 1fr) auto; align-items: start; }
  #panel .inherited-row .term { grid-row: 1 / span 2; }
  #panel .inherited-row .value { grid-column: 2; grid-row: 1; }
  #panel .inherited-row .from { grid-column: 2; grid-row: 2; font-size: 11px; }
  #panel .inherited-row .set-here { grid-column: 3; grid-row: 1 / span 2; align-self: center; }
  /* A mark's state on its line, what can be done under it: the state is often several words. */
  #panel .mark-row { grid-template-columns: minmax(0, 38%) minmax(0, 1fr); align-items: start; padding-top: 4px; padding-bottom: 4px; }
  #panel .mark-row .mark-actions { grid-column: 2; flex-wrap: wrap; }
  #panel .inherited-row .value, #panel .mark-row .mark-state { overflow-wrap: anywhere; }
  #panel .from, #panel .link-button { padding: 0; border: 0; background: none; text-align: left; cursor: pointer;
    color: var(--vscode-textLink-foreground, #3794ff); font: 12px var(--vscode-font-family, sans-serif); }
  #panel .link-button { margin: 6px 14px 0; }
  /* The other parts of a table style, one link a line, with what each gives. */
  #panel .part-links { display: flex; flex-direction: column; gap: 4px; margin: 0 14px; }
  #panel .part-link { padding: 0; border: 0; background: none; text-align: left; cursor: pointer; overflow-wrap: anywhere;
    color: var(--vscode-foreground, #cccccc); font: 12px var(--vscode-font-family, sans-serif); }
  #panel .part-link b { color: var(--vscode-textLink-foreground, #3794ff); font-weight: 600; }
  #panel .part-link:hover b { text-decoration: underline; }
  #panel .set-here { padding: 0 6px; }
  #panel .mark-row .mark-actions { display: flex; gap: 4px; }
  #panel .mark-row.undeclared .mark-state { color: var(--vscode-editorWarning-foreground, #cca700); }
  #centre { min-height: calc(100vh - 44px); }
  /*
   * The samples (ADR 0107), drawn as the mockup has them: one sheet of paper, like a page of a
   * document, whatever the theme. The labels beside the samples are in the paper's own quiet ink,
   * in the UI font, so that they read as notes in the margin and the samples as the document.
   */
  #samples { box-sizing: border-box; width: calc(100% - 48px); max-width: 860px; margin: 12px auto 48px;
    padding: 8px 28px 28px; background: #ffffff; color: #1f2328;
    box-shadow: 0 1px 6px rgba(0, 0, 0, 0.6);
    font: 13px var(--vscode-font-family, sans-serif); }
  .sample-group { margin: 18px 0 0; }
  .group-head { display: flex; align-items: center; gap: 8px; margin: 0 0 6px; }
  .group-toggle { border: 0; padding: 2px 0; background: transparent; color: #57606a;
    font: 600 11px var(--vscode-font-family, sans-serif); letter-spacing: 0.06em; text-transform: uppercase; cursor: pointer; }
  .group-toggle .count { font-weight: 400; letter-spacing: 0; }
  #samples button.new-style { margin-left: auto; padding: 2px 8px; border: 1px solid #d0d7de; border-radius: 4px;
    background: #ffffff; color: #1f2328; font: 12px var(--vscode-font-family, sans-serif); cursor: pointer; }
  #samples button.new-style:hover { background: #f6f8fa; }
  .group-samples { display: flex; flex-direction: column; gap: 2px; }
  .sample { display: grid; grid-template-columns: 170px minmax(0, 1fr); gap: 18px; align-items: baseline;
    padding: 8px 10px; border: 1px solid transparent; border-radius: 4px; cursor: pointer; }
  .sample:hover { background: #f6f8fa; }
  /* What is chosen on a page is outlined as in the document editor (principle 18). */
  .sample:focus-visible { outline: 2px solid var(--stanza-page-selection); outline-offset: 1px; }
  .sample.selected { outline: 2px solid var(--stanza-page-selection); outline-offset: 1px; }
  .sample-name { align-self: stretch; padding-right: 14px; border-right: 1px solid #d8dee4; font-size: 11px;
    line-height: 1.45; color: #8c959f; overflow-wrap: anywhere; }
  .sample-name b { color: #57606a; font-size: 12px; font-weight: 600; }
  .sample.selected .sample-name b { color: var(--stanza-page-selection); }
  .sample-name .about { display: block; }
  /* The sample sits on the sheet: the paper of the scope is the sheet's, not a box of its own. */
  .sample-body.stanza-document { overflow: hidden; background: transparent; }
  .sample-body > p, .sample-body > pre, .sample-body > ul, .sample-body > ol { white-space: nowrap; overflow: hidden;
    text-overflow: ellipsis; }
  /* A sample shows how the text looks; the space a style keeps around it would only push it about. */
  .sample-body > :first-child { margin-top: 0 !important; }
  .sample-body > :last-child { margin-bottom: 0 !important; }
  .sample-body .picture { display: inline-block; width: 96px; height: 48px; line-height: 48px; text-align: center;
    background: #e9eef3; color: #57606a; font: 11px sans-serif; }
  /* A break between two paragraphs, with the light line the document editor draws across it (ADR 0117). */
  .sample-body .stanza-break { position: relative; isolation: isolate; }
  .sample-body .stanza-break::before { position: relative; z-index: 1; }
  .sample-body .break-line { position: absolute; left: 0; right: 0; top: 50%; z-index: 0;
    border-top: 1px solid #c9d1da; pointer-events: none; }
  .samples-empty { color: #57606a; }
  /* The parts of a table style (ADR 0107): buttons under its sample, the chosen part outlined in it. */
  .table-parts { display: flex; flex-wrap: wrap; gap: 4px; margin: 0 0 8px 198px; }
  #samples .record-fields-sample { cursor: default; }
  .record-fields-choice { display: inline-flex; align-items: center; gap: 4px; font-size: 12px; color: #57606a; }
  #samples .table-parts button { padding: 1px 8px; border: 1px solid #d0d7de; border-radius: 4px; background: #ffffff;
    color: #57606a; font: 11px var(--vscode-font-family, sans-serif); cursor: pointer; }
  #samples .table-parts button:hover { background: #f6f8fa; }
  #samples .table-parts button[aria-pressed="true"] { border-color: var(--stanza-page-selection);
    color: var(--stanza-page-selection); }
  .sample[data-part="header-row"] tr:first-child,
  .sample[data-part="group-row"] tr:has(> .stanza-group-row),
  .sample[data-part="footer-row"] tr:has(> .stanza-footer-row),
  .sample[data-part="banded-rows"] tr + tr:not(:has(> .stanza-group-row, > .stanza-footer-row)) { outline: 2px solid var(--stanza-page-selection); outline-offset: -2px; }
  .sample[data-part="borders"] table { outline: 2px dashed var(--stanza-page-selection); outline-offset: 3px; }
  .add-style { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin: 0 0 8px; padding: 8px;
    border: 1px solid #d0d7de; border-radius: 4px; background: #f6f8fa; color: #1f2328; }
  .add-style input, .add-style select, .add-style button { padding: 2px 6px; font: 12px var(--vscode-font-family, sans-serif);
    background: #ffffff; color: #1f2328; border: 1px solid #d0d7de; border-radius: 3px; }
  .add-style .status { flex: 1 0 100%; margin: 0; color: #cf222e; font-size: 12px; }
  .add-style .status:empty { display: none; }
  /* The Theme view (ADR 0107): the tokens of each kind, how many styles use each, and New token at the end. */
  #tokens { max-width: 820px; margin: 0 auto; padding: 8px 24px 48px; color: var(--vscode-foreground, #cccccc);
    font: 13px var(--vscode-font-family, sans-serif); }
  .token-group h2 { margin: 16px 0 8px; font: 600 11px var(--vscode-font-family, sans-serif); letter-spacing: 0.06em;
    text-transform: uppercase; color: var(--vscode-descriptionForeground, #a9a9a9); }
  .token-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px; }
  .token { display: flex; flex-direction: column; gap: 4px; padding: 8px; text-align: left; cursor: pointer;
    border: 1px solid var(--vscode-panel-border, #3c3c3c); border-radius: 4px; background: transparent;
    color: inherit; font: inherit; }
  .token[aria-pressed="true"] { border-color: var(--vscode-focusBorder, #007fd4); }
  .token .swatch { height: 32px; border-radius: 3px; border: 1px solid rgba(0, 0, 0, 0.2); }
  .token .font-sample { font-size: 22px; }
  .token .value { color: var(--vscode-descriptionForeground, #a9a9a9); font-size: 11px; overflow-wrap: anywhere; }
  .token .used { font-size: 11px; }
  .new-token-button { padding: 8px; border: 1px dashed var(--vscode-panel-border, #3c3c3c); border-radius: 4px;
    background: transparent; color: var(--vscode-textLink-foreground, #3794ff); font: inherit; cursor: pointer; }
  .new-token { display: flex; flex-direction: column; gap: 4px; padding: 8px; border: 1px solid var(--vscode-focusBorder, #007fd4);
    border-radius: 4px; }
  .new-token input { box-sizing: border-box; width: 100%; padding: 2px 4px; font: 12px var(--vscode-font-family, sans-serif);
    background: var(--vscode-input-background, #3c3c3c); color: var(--vscode-input-foreground, #cccccc);
    border: 1px solid var(--vscode-input-border, #555555); }
  .new-token .status { margin: 0; font-size: 11px; color: var(--vscode-errorForeground, #f48771); }
  .new-token .status:empty { display: none; }
  /* The inspector of a token: its breadcrumb and the places that use it, each a link. */
  #theme .breadcrumb { margin: 10px 14px 8px; overflow-wrap: anywhere; }
  #theme .breadcrumb .crumb, #theme .place-link { padding: 0; border: 0; background: none; text-align: left; cursor: pointer;
    color: var(--vscode-foreground, #cccccc); font: 12px var(--vscode-font-family, sans-serif); overflow-wrap: anywhere; }
  #theme .breadcrumb .crumb, #theme .place-link b { color: var(--vscode-textLink-foreground, #3794ff); font-weight: 600; }
  #theme .place-link:hover b, #theme .breadcrumb .crumb:hover { text-decoration: underline; }
  #theme .inspector-section > h2, #theme .inspector-section > section { margin: 0 14px 6px; }
  #theme .used-by { margin: 0 14px 6px; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 4px;
    font-size: 12px; }
  /* The Page layout view: its two parts (ADR 0207). */
  #panel .mark-row.focused { outline: 1px solid var(--vscode-focusBorder, #007fd4); outline-offset: -1px; }
  /* The marks grid and the inspector of a gap (ADR 0107). */
  /* The desk, the same grey as the document editor's (CHROME_CSS), and the bars on it. */
  #centre { background: #555555; }
  #theme-view, #uses-view { min-height: calc(100vh - 44px); background: var(--vscode-editor-background, #1e1e1e); }
  /* Uses in project (ADR 0107): the uses of the selected style by document, each a link to its block. */
  #uses { max-width: 820px; margin: 0 auto; padding: 8px 24px 48px; color: var(--vscode-foreground, #cccccc);
    font: 13px var(--vscode-font-family, sans-serif); }
  #uses h2 { margin: 16px 0 4px; font-size: 14px; font-weight: 600; }
  #uses h3 { margin: 16px 0 6px; font: 600 11px var(--vscode-font-family, sans-serif); letter-spacing: 0.06em;
    text-transform: uppercase; color: var(--vscode-descriptionForeground, #a9a9a9); }
  #uses ul { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 2px; }
  #uses .uses-empty, #uses .uses-summary { color: var(--vscode-descriptionForeground, #a9a9a9); }
  #uses .use-link { display: flex; width: 100%; gap: 12px; align-items: baseline; padding: 4px 8px; border: 0;
    border-radius: 3px; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; }
  #uses .use-link:hover { background: var(--vscode-list-hoverBackground, #2a2d2e); }
  #uses .use-text { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  #uses .use-kind { flex: none; font-size: 11px; color: var(--vscode-descriptionForeground, #a9a9a9); }
  .desk-bar { display: flex; flex-wrap: wrap; gap: 6px 16px; align-items: center; padding: 6px 24px;
    background: var(--vscode-sideBar-background, #252526); border-bottom: 1px solid var(--vscode-panel-border, #2b2b2b);
    color: var(--vscode-foreground, #cccccc); font: 12px var(--vscode-font-family, sans-serif); }
  .desk-bar [hidden] { display: none; }
  #styles-parts { display: flex; gap: 6px; }
  #marks { box-sizing: border-box; width: calc(100% - 48px); max-width: 860px; margin: 12px auto 48px;
    font: 13px var(--vscode-font-family, sans-serif); }
  .grid-filters { display: flex; gap: 12px; align-items: center; }
  .grid-filters select { padding: 2px 4px; background: var(--vscode-dropdown-background, #3c3c3c);
    color: var(--vscode-dropdown-foreground, #cccccc); border: 1px solid var(--vscode-dropdown-border, #555555); }
  /* The grid is on paper too, as the samples are: the cells draw the marks as a document would. */
  .paper { box-sizing: border-box; padding: 6px 18px 18px; background: #ffffff; color: #1f2328;
    box-shadow: 0 1px 6px rgba(0, 0, 0, 0.6); }
  .paper .samples-empty { margin: 12px 0 0; }
  .marks-grid { width: 100%; table-layout: fixed; border-collapse: collapse; background: none; }
  .marks-grid thead th:first-child { width: 150px; }
  .marks-grid th { padding: 8px 10px; text-align: left; font: 600 12px var(--vscode-font-family, sans-serif);
    color: #57606a; border-bottom: 1px solid #d0d7de; }
  .marks-grid td { padding: 0; border-bottom: 1px solid #eaeef2; }
  .marks-grid .row-name { padding: 8px 10px; border-bottom: 1px solid #eaeef2; overflow-wrap: break-word;
    vertical-align: top; color: #1f2328; }
  .marks-grid .row-name .style-name { display: block; font-weight: 400; color: #57606a; }
  .marks-grid .link-button { padding: 0; border: 0; background: none; text-align: left; cursor: pointer;
    color: #1f2328; font: 600 12px var(--vscode-font-family, sans-serif); }
  .marks-grid .link-button:hover { color: #0969da; text-decoration: underline; }
  .mark-cell { display: block; width: 100%; padding: 6px 10px; border: 1px solid transparent; border-radius: 0;
    background: transparent; text-align: left; cursor: pointer; }
  .mark-cell:hover { background: #f6f8fa; }
  .mark-cell > p { margin: 0 !important; text-indent: 0 !important; white-space: nowrap; overflow: hidden;
    text-overflow: ellipsis; }
  .mark-cell .cell-state { display: block; font: 11px var(--vscode-font-family, sans-serif); color: #57606a; }
  .mark-cell.left-off { background: #f6f8fa; }
  .mark-cell.left-off > p { color: #8c959f !important; }
  .mark-cell.undeclared { background: repeating-linear-gradient(135deg, #fff4e0 0 6px, #ffffff 6px 12px); }
  .mark-cell.undeclared .cell-state { color: #7a5a1e; font-weight: 600; }
  .mark-cell[aria-pressed="true"] { outline: 2px solid var(--stanza-page-selection); outline-offset: -2px; }
  .mark-cell:focus-visible { outline: 2px solid var(--stanza-page-selection); outline-offset: -2px; }
  #gap { padding: 10px 14px 0; font: 12px var(--vscode-font-family, sans-serif); }
  #gap .breadcrumb { margin: 0 0 8px; overflow-wrap: anywhere; }
  #gap .breadcrumb .crumb { padding: 0; border: 0; background: none; color: var(--vscode-textLink-foreground, #3794ff);
    font: inherit; cursor: pointer; }
  #gap fieldset { margin: 8px 0; padding: 4px 8px; border: 1px solid var(--vscode-panel-border, #3c3c3c); }
  #gap fieldset label { display: block; padding: 2px 0; }
  #gap input { width: auto; }
  #gap .muted { color: var(--vscode-descriptionForeground, #a9a9a9); }
  #gap .gap-preview { margin: 8px 0 4px; }
  #gap .gap-actions { display: flex; gap: 6px; align-items: center; margin: 10px 0 0; }
  #styles-parts button, #parts button { padding: 3px 10px; border: 1px solid var(--vscode-button-border, #454545); border-radius: 3px;
    background: transparent; color: var(--vscode-foreground, #cccccc); font: 12px var(--vscode-font-family, sans-serif); cursor: pointer; }
  #styles-parts button[aria-pressed="true"], #parts button[aria-pressed="true"] { background: var(--vscode-inputOption-activeBackground, rgba(0, 127, 212, 0.4));
    border-color: var(--vscode-inputOption-activeBorder, #007acc); }
  #parts p { margin: 4px 0; color: var(--vscode-descriptionForeground, #a9a9a9); font: 12px var(--vscode-font-family, sans-serif); }
  .side-panel { border-top: 1px solid var(--vscode-panel-border, #3c3c3c); padding: 0 0 16px; }
  .side-panel summary { margin: 0; padding: 8px 14px 2px; font-size: 11px; font-weight: 600; letter-spacing: 0.06em;
    text-transform: uppercase; color: var(--vscode-descriptionForeground, #9d9d9d); cursor: pointer; }
  .side-panel .subgroup, .side-panel .variant { margin-left: 12px; border-left: 2px solid var(--vscode-panel-border, #3c3c3c); }
  .side-panel .subgroup > summary, .side-panel .variant > summary { font-weight: 400;
    text-transform: none; letter-spacing: 0; }
  .side-panel .row { display: grid; grid-template-columns: minmax(0, 38%) minmax(0, 1fr) 20px; gap: 2px 6px;
    align-items: center; padding: 2px 14px; }
  /* The name of a row is in the colour of the Object tab's names. */
  .side-panel .title { font-size: 12px; color: var(--vscode-descriptionForeground, #a9a9a9); }
  .side-panel .hint { margin: 0 14px 4px; font-size: 11px; color: var(--vscode-descriptionForeground, #9d9d9d); }
  .side-panel .control { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; min-width: 0; }
  /* A number beside its unit or a token: the field keeps a fixed width so the rest has room. */
  .side-panel .control > input[type="number"] { flex: 1 1 56px; max-width: 96px; }
  .side-panel .control > .tokens { flex: 1 1 110px; min-width: 0; }
  #theme .control { flex-wrap: wrap; }
  .side-panel .tokens { flex-wrap: wrap; }
  .side-panel .tokens select { flex: 1 1 0; width: auto; }
  .side-panel .swatch { flex: none; width: 18px; height: 18px; border: 1px solid var(--vscode-panel-border, #555555); }
  .side-panel .sample { flex: none; min-width: 24px; text-align: center; font-size: 14px; }
  .side-panel .warning { flex: 1 0 100%; font-size: 11px; color: var(--vscode-editorWarning-foreground, #cca700); }
  .side-panel input, .side-panel select { box-sizing: border-box; width: 100%; min-width: 0;
    padding: 2px 4px; font: 12px var(--vscode-font-family, sans-serif); background: var(--vscode-input-background, #3c3c3c);
    color: var(--vscode-input-foreground, #cccccc); border: 1px solid var(--vscode-input-border, #555555); }
  #theme input[type="color"] { flex: none; width: 32px; padding: 0; }
  /* The list of colors of a property, and the form for a color (ADR 0205), under the property. */
  .side-panel .tokens .color-picker { flex: 1 1 110px; min-width: 0; }
  .color-button { display: flex; align-items: center; gap: 6px; box-sizing: border-box; width: 100%; padding: 2px 4px;
    font: 12px var(--vscode-font-family, sans-serif); text-align: left; cursor: pointer;
    background: var(--vscode-input-background, #3c3c3c); color: var(--vscode-input-foreground, #cccccc);
    border: 1px solid var(--vscode-input-border, #555555); }
  #inspector .color-button:hover:not(:disabled) { background: var(--vscode-input-background, #3c3c3c); border-color: var(--vscode-focusBorder, #007fd4); }
  .cover-editor .color-picker { flex: 1 1 110px; max-width: 148px; min-width: 110px; }
  .color-button::after { content: '\\25BE'; margin-left: auto; }
  .color-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .color-picker .swatch { flex: none; box-sizing: border-box; width: 16px; height: 16px; border-radius: 2px;
    border: 1px solid var(--vscode-panel-border, #555555); }
  .color-picker .swatch.none { background: linear-gradient(to top right, transparent 46%, currentColor 46% 54%, transparent 54%); }
  .color-pop:empty { display: none; }
  /* It lies over the rows below, as wide as the row or the box its property is in. */
  .side-panel .row, .cover-row-box, .grid-area { position: relative; }
  .color-pop { position: absolute; left: 0; right: 0; z-index: 5; margin-top: 2px; box-shadow: 0 2px 8px var(--vscode-widget-shadow, rgba(0, 0, 0, 0.36));
    border: 1px solid var(--vscode-widget-border, #555555); border-radius: 4px;
    background: var(--vscode-editorWidget-background, #252526); color: var(--vscode-foreground, #cccccc); }
  .color-list { max-height: 260px; overflow-y: auto; padding: 4px 0; }
  .color-heading { padding: 6px 8px 2px; font-size: 11px; color: var(--vscode-descriptionForeground, #a9a9a9); }
  .color-option, .color-action { display: flex; align-items: center; gap: 6px; box-sizing: border-box; width: 100%;
    padding: 3px 8px; border: 0; border-radius: 0; background: none; color: inherit; text-align: left; cursor: pointer;
    font: 12px var(--vscode-font-family, sans-serif); overflow-wrap: anywhere; }
  .color-option[aria-selected="true"] { font-weight: 600; }
  .color-option:hover, .color-action:hover, .color-option:focus, .color-action:focus {
    background: var(--vscode-list-hoverBackground, #2a2d2e); outline: 1px solid var(--vscode-focusBorder, #007fd4); outline-offset: -1px; }
  .color-actions { padding: 4px 0; border-top: 1px solid var(--vscode-widget-border, #555555); }
  .color-action { color: var(--vscode-textLink-foreground, #3794ff); }
  .color-said { display: block; font-size: 11px; color: var(--vscode-descriptionForeground, #a9a9a9); }
  .color-said:empty { display: none; }
  .color-form { display: flex; flex-direction: column; gap: 6px; padding: 8px; font: 12px var(--vscode-font-family, sans-serif); }
  .color-form h3 { margin: 0; font-size: 12px; font-weight: 600; }
  .color-form p { margin: 0; }
  .color-form .hint { margin: 0; font-size: 11px; color: var(--vscode-descriptionForeground, #a9a9a9); overflow-wrap: anywhere; }
  .color-form .color-line { display: flex; align-items: center; gap: 6px; }
  .color-form .color-line > span { flex: 0 0 34px; }
  .color-form input { box-sizing: border-box; flex: 1 1 0; width: auto; min-width: 0; padding: 2px 4px;
    font: 12px var(--vscode-font-family, sans-serif); background: var(--vscode-input-background, #3c3c3c);
    color: var(--vscode-input-foreground, #cccccc); border: 1px solid var(--vscode-input-border, #555555); }
  .color-form input.color-code { flex: 1 1 64px; }
  .color-form input[type="color"] { flex: none; width: 32px; height: 24px; padding: 0; }
  .color-form .color-buttons { display: flex; flex-wrap: wrap; gap: 6px; }
  .color-form .status { padding: 0; background: none; font-size: 11px; color: var(--vscode-errorForeground, #f48771); }
  .color-form .status:empty { display: none; }
  .token-list > .color-form { grid-column: span 2; border: 1px solid var(--vscode-focusBorder, #007fd4); border-radius: 4px; }
  /* A text of a page with the values in it as labels (ADR 0206). */
  .value-field { display: flex; flex-wrap: wrap; gap: 4px; align-items: flex-start; flex: 1 1 100%; min-width: 0; }
  .side-panel .row:has(.value-field) { grid-template-columns: 44px minmax(0, 1fr); align-items: start; }
  .row:has(.value-field) > .title { padding-top: 3px; }
  .value-field .color-pop { top: 100%; }
  .value-text { display: block; flex: 1 1 90px; box-sizing: border-box; min-width: 0; min-height: 22px; padding: 2px 4px;
    font: 12px/1.45 var(--vscode-font-family, sans-serif); white-space: pre-wrap; overflow-wrap: anywhere; cursor: text;
    background: var(--vscode-input-background, #3c3c3c); color: var(--vscode-input-foreground, #cccccc);
    border: 1px solid var(--vscode-input-border, #555555); }
  .value-text:focus { outline: 1px solid var(--vscode-focusBorder, #007fd4); outline-offset: -1px; }
  /* Inline, since the cursor cannot get past a block in the text. */
  .value { padding: 0 4px; border-radius: 3px; cursor: pointer; white-space: nowrap;
    background: var(--vscode-badge-background, #4d4d4d); color: var(--vscode-badge-foreground, #ffffff); }
  .value.undeclared { background: none; color: inherit; outline: 1px dashed var(--vscode-editorWarning-foreground, #cca700); outline-offset: -1px; }
  #inspector .value-insert { flex: none; padding: 2px 6px; }
  .value-notes { flex: 1 0 100%; font-size: 11px; }
  .value-notes:empty { display: none; }
  .value-note { display: block; color: var(--vscode-foreground, #cccccc); }
  #inspector .value-declare { padding: 0; border: 0; background: none; font-size: 11px; text-decoration: underline;
    color: var(--vscode-textLink-foreground, #3794ff); cursor: pointer; }
  .color-form .value-line { display: flex; flex-direction: column; gap: 2px; }
  .color-form .value-line input { flex: none; width: 100%; }
  .cover-editor .cover-entry:focus-within { border-left-color: var(--vscode-focusBorder, #007fd4); }
  #cover-preview .line-marked { outline: 2px solid var(--vscode-focusBorder, #007fd4); outline-offset: 2px; }
  .side-panel .unit { font-size: 11px; color: var(--vscode-descriptionForeground, #9d9d9d); }
  .side-panel .reset { padding: 0; border: 0; background: none; color: var(--vscode-descriptionForeground, #9d9d9d); cursor: pointer; }
  .side-panel button.token-link { flex: none; padding: 0 4px; border: 0; background: none;
    color: var(--vscode-textLink-foreground, #3794ff); cursor: pointer; }
  .side-panel .note { grid-column: 2 / 4; font-size: 11px; color: var(--vscode-descriptionForeground, #9d9d9d); }
  .side-panel .note:empty { display: none; }
  .side-panel .status { margin: 0; padding: 6px 12px;
    background: var(--vscode-inputValidation-errorBackground, #5a1d1d); color: var(--vscode-errorForeground, #ffb4b4);
    font-size: 12px; }
  .side-panel .status:empty { display: none; }
  .side-panel .style-checks { margin: 0; padding: 6px 12px; border-left: 3px solid var(--vscode-editorWarning-foreground, #cca700);
    font-size: 12px; }
  .side-panel .style-checks.error { border-left-color: var(--vscode-editorError-foreground, #f14c4c); }
  .side-panel .style-check { margin: 0 0 4px; }
  .side-panel .style-check-code { font-family: var(--vscode-editor-font-family, monospace); }
  #problems .problem-link { margin: 0 6px 0 0; }
  .preview-sheet { margin: 16px auto; background: #ffffff; box-shadow: 0 1px 6px rgba(0, 0, 0, 0.6); }
  /* The Title part (ADR 0207): the cover and the first page side by side, each with its name. */
  .preview-name { display: none; margin: 0; color: #ffffff; font-size: 12px; }
  .two-pages .preview-name { display: block; }
  .two-pages #preview-pages { display: flex; justify-content: center; gap: 28px; padding: 16px 28px 0; }
  .two-pages.stacked #preview-pages { flex-direction: column; align-items: center; }
  .two-pages .preview-sheet, #preview-no-cover { margin: 6px 0 0; zoom: var(--page-zoom, 1); }
  #preview-no-cover { box-sizing: border-box; display: flex; flex-direction: column; align-items: center; justify-content: center;
    border: 2px dashed #d0d0d0; color: #ffffff; }
  #preview-no-cover > * { zoom: calc(1 / var(--page-zoom, 1)); }
  .two-pages .measure-label { zoom: calc(1 / var(--page-zoom, 1)); }
  #preview-no-cover[hidden], #preview-cover-column[hidden] { display: none; }
  #preview-no-cover p { margin: 0 0 12px; font-size: 13px; }
  .title-places { margin: 0; padding: 10px 14px 6px; border: 0; min-width: 0; }
  .title-places legend { float: left; width: 100%; margin: 0 0 6px; padding: 0; font-size: 13px; font-weight: 600; }
  .title-place { clear: both; display: flex; align-items: center; gap: 6px; padding: 2px 0; font-size: 12px; cursor: pointer; }
  .side-panel .title-place input { flex: none; width: auto; margin: 0; accent-color: var(--vscode-focusBorder, #007fd4); }
  .side-panel .title-places .hint, .side-panel .title-places .confirm { margin-left: 0; margin-right: 0; }
  .preview-note { margin: 12pt 0 0; font: italic 11px sans-serif; color: #9d9d9d; }
  #preview-bar { position: sticky; top: 0; z-index: 5; display: flex; flex-wrap: wrap; gap: 6px;
    align-items: center; padding: 6px 12px; background: var(--vscode-sideBar-background, #252526);
    border-bottom: 1px solid var(--vscode-panel-border, #3c3c3c); font-size: 12px; }
  .cover-grid.editing { position: relative; user-select: none; }
  .cover-grid.editing .grid-cell { position: relative; z-index: 2; cursor: crosshair;
    outline: 1px dashed rgba(0, 120, 212, 0.35); outline-offset: -1px; }
  .cover-grid.editing .grid-cell:hover { background: rgba(0, 120, 212, 0.1); }
  .cover-grid.editing .grid-cell.picked { background: rgba(0, 120, 212, 0.2); }
  .cover-grid.editing .grid-frame.hover { border: 1px solid var(--stanza-page-selection); }
  .cover-grid.editing .grid-frame { position: relative; z-index: 1; pointer-events: none;
    border: 1px solid rgba(0, 120, 212, 0.6); }
  .cover-grid.editing .grid-frame.selected { border: 2px solid var(--stanza-page-selection);
    background: rgba(0, 120, 212, 0.06); }
  .cover-grid.editing .grid-label { position: absolute; top: 0; left: 0; padding: 0 3px;
    font: 9px sans-serif; color: #ffffff; background: rgba(0, 120, 212, 0.75); }
  .cover-editor .grid-area.selected { border-left-color: var(--vscode-focusBorder, #0078d4); }
  #preview-bar .hint { color: var(--vscode-descriptionForeground, #9d9d9d); }
  .measure { position: absolute; z-index: 6; pointer-events: none; color: #d13438; }
  .measure.horizontal { height: 0; border-top: 1px solid currentColor; }
  .measure.vertical { width: 0; border-left: 1px solid currentColor; }
  .measure::before, .measure::after { content: ''; position: absolute; border: 4px solid transparent; }
  .measure.horizontal::before { left: 0; top: -5px; border-left-width: 0;
    border-right: 6px solid currentColor; }
  .measure.horizontal::after { right: 0; top: -5px; border-right-width: 0;
    border-left: 6px solid currentColor; }
  .measure.vertical::before { top: 0; left: -5px; border-top-width: 0;
    border-bottom: 6px solid currentColor; }
  .measure.vertical::after { bottom: 0; left: -5px; border-bottom-width: 0;
    border-top: 6px solid currentColor; }
  .measure-label { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%);
    padding: 0 3px; background: #ffffff; font: 10px sans-serif; white-space: nowrap; }
  .side-panel .confirm { margin: 4px 12px 8px; padding: 6px 8px;
    border-left: 3px solid var(--vscode-editorWarning-foreground, #cca700);
    background: rgba(204, 167, 0, 0.12); font-size: 12px; }
  .side-panel .confirm p { margin: 0 0 6px; }
  .side-panel .confirm button { margin-right: 6px; }
  .layout-box { padding: 4px 0 8px; border-bottom: 1px solid var(--vscode-panel-border, #3c3c3c); }
  .layout-box .layout-name { font-weight: 600; }
  .layout-actions { display: flex; flex-wrap: wrap; gap: 6px; margin: 4px 12px 0; }
  .layout-form { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin: 8px 12px 0; }
  .layout-form label { flex: 1 0 100%; display: flex; gap: 6px; align-items: center; }
  .layout-form label input, .layout-form label select { flex: 1; min-width: 0; }
  .layout-form .hint, .layout-form .status { flex: 1 0 100%; margin: 0; }
  .layout-form .status:empty { display: none; }
  #preview-header .slots, #preview-footer .slots { display: grid;
    grid-template-columns: 1fr auto 1fr; }
  #preview-header .slot-center, #preview-footer .slot-center { text-align: center; }
  #preview-header .slot-right, #preview-footer .slot-right { text-align: right; }
  .cover-editor .grid-area-name { font-weight: 600; }
  .cover-editor .cover-row-box, .cover-editor .cover-entry { margin: 4px 12px 8px;
    padding: 4px 0 4px 6px; border-left: 2px solid var(--vscode-panel-border, #3c3c3c); }
  .cover-editor .cover-entry { margin: 4px 0 6px 8px; }
  .cover-editor .cover-head { display: flex; justify-content: space-between; align-items: center;
    padding-right: 8px; }
  .cover-editor .cover-kind { font-size: 11px; font-weight: 600; text-transform: uppercase;
    color: var(--vscode-descriptionForeground, #9d9d9d); }
  .cover-editor .cover-buttons { display: flex; gap: 2px; }
  .cover-editor .cover-buttons button { padding: 0 6px; }
  .cover-editor .cover-adds { display: flex; flex-wrap: wrap; gap: 4px; align-items: center;
    margin: 4px 0 0 8px; }
  .cover-editor .cover-table-row { position: relative; display: grid; grid-template-columns: 1fr 1.9fr auto; align-items: start;
    gap: 2px 4px; margin: 2px 8px 2px 0; }
  .cover-editor .cover-margins { margin: 0 0 4px; }
  .cover-editor > section > details > div > button, .cover-editor .cover-row-box > button { margin: 4px 12px; }
  #layout-view { padding: 0 0 48px; overflow-x: auto; }
</style>
</head>
<body>
<div id="studio" class="inspected" hidden>
  <div id="top"><div id="toolbar" role="toolbar" aria-label="Style editor"></div></div>
  <div id="problems" class="message-bar warning" role="status" hidden></div>
  <main id="centre">
    <div id="styles-view">
      <div class="desk-bar">
        <div id="styles-parts" role="group" aria-label="Parts of the Styles view"></div>
        <div id="marks-filters" hidden></div>
      </div>
      <div id="samples"></div>
      <div id="marks" hidden></div>
    </div>
    <div id="layout-view" hidden>
      <div id="parts" class="desk-bar" role="group" aria-label="Parts of the page layout"></div>
      <div id="cover-preview" hidden>
        <div id="preview-bar" hidden></div>
        <div id="preview-pages">
          <div id="preview-cover-column">
            <p class="preview-name">Cover page</p>
            <div id="preview-cover" class="preview-sheet" hidden></div>
            <div id="preview-no-cover" hidden></div>
          </div>
          <div>
            <p class="preview-name">First page</p>
            <div id="preview-first" class="preview-sheet" hidden>
              <div id="preview-header" hidden></div>
              <div id="preview-title"></div>
              <p class="preview-note">The text of the document follows here.</p>
              <div id="preview-footer" hidden></div>
            </div>
          </div>
        </div>
      </div>
    </div>
    <div id="theme-view" hidden><div id="tokens"></div></div>
    <div id="uses-view" hidden><div id="uses"></div></div>
  </main>
  <aside id="inspector">
    <div id="inspector-body">
      <p id="inspector-empty" class="inspector-empty">Select a style to see and change it.</p>
      <div id="panel" class="side-panel" hidden></div>
      <div id="gap" class="side-panel" hidden></div>
      <div id="theme" class="side-panel" hidden></div>
      <div id="pages" class="side-panel" hidden></div>
    </div>
  </aside>
</div>
<div id="refused" hidden></div>
<script type="module" nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>
`;
}

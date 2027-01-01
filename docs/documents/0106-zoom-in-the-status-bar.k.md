---
keimeno-format: 1
title: "Zoom in the status bar, and always the sheet"
type: "adr"
decided: "2026-12-02"
items:
  - "B-273"
number: "0106"
packages:
  - "vscode"
refines:
  - "0028"
  - "0105"
status: "Accepted"
summary: "Document view: zoom in the status bar with Fit width, and always the sheet."
topic: "VS Code extension"
---

<!-- keimeno: #v2xc6z67h5 -->
# Zoom in the status bar, and always the sheet

Backlog item 273, done 2026-12-02. Refines ADR 0028 and ADR 0105.

<!-- keimeno: #0smdtbzhym -->
## Context

ADR 0028 put two view controls at the right of the toolbar: **Sheet**, which switched between the sheet and the plain page of before, and the zoom, with buttons for the steps from 50 to 200 percent. The top bar of ADR 0105 holds what is applied to the document, often or once per block (item 271). The zoom and the sheet change only how the page is shown, so they take room there from controls that change the document, and fold into the More menu first when the editor is narrow.

The UX principles ask the editor to use VS Code's status bar where it fits (principle 9). VS Code's own image preview shows its zoom there. The page is also meant to show what is being edited (principle 11): the plain page hides the cover, header and footer that come from the stylesheet and the metadata, and nobody needs it to write. And at 100% the sheet is wider than a narrow split, so the page scrolls sideways (ADR 0028, consequences).

<!-- keimeno: #6t5ss50tzf -->
## Decision

- **The zoom is an entry in VS Code's status bar,** on the right, while a Stanza document is the active editor, as for VS Code's image preview. It shows the step, "100%", or "Fit 83%" when the page fits the width.
- **A click on it offers the steps and Fit width.** The steps stay those of ADR 0028: 50, 75, 100, 125, 150 and 200 percent. **Fit width** scales the sheet to the width of the pane, between 25 and 200 percent, and follows the pane when it is resized or split, so that a narrow split no longer scrolls sideways.
- **Commands:** Stanza: Zoom, Stanza: Zoom In, Stanza: Zoom Out and Stanza: Reset Zoom, in the Command Palette while a Stanza document is active. Zoom In and Out go to the next step from what is shown, also from a fitted zoom between steps. No default keys: VS Code's own zoom keys zoom the whole window.
- **The webview keeps the zoom,** in its state, per editor, as before, and tells the host what it shows; the host only shows it and asks for changes. The zoom is never written to the project.
- **The Sheet button and the plain page go.** The page is always the sheet, with its cover, header and footer, as they come from the stylesheet and the metadata (ADR 0028). A kept state of the plain page opens as the sheet, at its zoom.
- The zoom leaves the top bar; nothing takes its place there.

<!-- keimeno: #t728mp9x9s -->
## Consequences

- The top bar no longer holds controls that only change how the page is shown.
- One way to see the page: what is on the page is what the export has around the text, so no one wonders where the cover went.
- The zoom is one click further away than the buttons were, and a step in or out is two clicks, or a command. It is a choice made once per pane rather than often.
- With Fit width in a narrow pane, the text is smaller than the paper's real size. The status bar says by how much.
- Tests: what is kept, and a kept plain page; the steps from a fitted zoom; Fit width within its bounds; the status bar entry for the active editor only, its text, the choices with the current one marked, and the commands.

<!-- keimeno: #zkdt0rq740 -->
## Alternatives considered

- **Keep the zoom in the top bar, in the More menu.** It would still take part of the top bar and be found only by those who open the menu; VS Code users look for a zoom in the status bar.
- **Keep the plain page as an option.** It was a way back to the editor before the sheet. With the inspector and the path bar, the page needs no simpler mode, and a second look is one more thing to keep working.
- **Fit width as the default.** A wide pane would show the page larger than its real size, and the default stays what ADR 0028 chose, 100%, the real size of the paper.

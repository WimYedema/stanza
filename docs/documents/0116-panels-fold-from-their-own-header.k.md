---
keimeno-format: 1
title: "Panels fold from their own header"
type: "adr"
decided: "2026-12-05"
items:
  - "B-311"
number: "0116"
packages:
  - "vscode"
refines:
  - "0105"
  - "0114"
status: "Accepted"
summary: "Panels fold from their own header, in all three editors."
topic: "VS Code extension"
---

<!-- keimeno: #bx9jxwashr -->
# Panels fold from their own header

Backlog item 311, asked for by the product owner on 2026-12-05 after trying the data editor. Refines ADR 0105 (the inspector and its rail) and ADR 0114 (the layout of the data editor). Applies to the document editor, the style editor (ADR 0107) and the data editor.

<!-- keimeno: #bj2fkpb74t -->
## Context

A set with many fields needs the width of the editor. So the data editor got two buttons at the end of its top bar: List hid the list of sets or types on the left, and Inspector hid the inspector on the right. The Inspector button was the one the document editor has had since ADR 0105.

The product owner found that the List button did not say which panel it hid: it was at the other end of the window from the list. The Inspector button is closer to its panel, but has the same fault. A hidden inspector also left nothing on the screen to say it was there.

The inspector already has a rail: below 1000 px of editor width it folds into a strip of tab buttons, and a button opens its tab as a drawer (ADR 0105).

<!-- keimeno: #vvzae4ppd6 -->
## Decision

**A panel folds from its own header and leaves a strip.** The button that folds a panel is in the panel, at the top on the side of the edge it folds to. What is left is a strip at that edge, and the strip opens the panel again. There is no button for a panel in the top bar.

**The inspector folds into its rail.** A "»" at the right of the inspector's tabs folds it. What is left is the rail of ADR 0105, with a button per tab. A rail button opens the inspector at its tab: docked when the editor is 1000 px wide or more, as a drawer below that. In a drawer, "»" closes the drawer. The Inspector button leaves the top bar of the document editor and of the data editor. Selecting something that is edited in the inspector, such as a field of a record type, opens it, as before.

**The list of the data editor folds to the left.** A "‹" at the top right of the list of sets, of record types or of document types folds it. What is left is a strip on the left with "›" and the name of the list, written down the strip. A click on the strip opens the list. The List button leaves the top bar.

Whether each panel is folded is kept with the state of the webview, never in the project, as ADR 0105 keeps the inspector's.

<!-- keimeno: #88a4dq5r1d -->
## Consequences

- The control of a panel is where the panel is, and a folded panel is still seen as a strip, so it can be found again.
- The inspector and the list fold the same way, and the inspector folds the same way in all three editors.
- The top bars lose a button each, which leaves room for the views and Find before they fold (ADR 0107).
- An inspector that was kept as hidden now shows as a rail.

<!-- keimeno: #0kyjqhptff -->
## Alternatives considered

- **Buttons in the top bar,** as built first. Few clicks, but the button is far from its panel and a hidden panel leaves no trace.
- **A fold button in the panel and the Inspector button kept,** as a second way back. Two controls for one thing; the rail is already a way back.
- **Folding by dragging the edge,** as the resize handle of the inspector. Hard to find and to do with the keyboard; the edge still resizes.

<!-- keimeno: #akq5ppt02q -->
## Not covered

- Folding other panels, such as the list of a view in the style editor.
- A keyboard command to fold a panel; the fold button and the rail buttons are reached with Tab.

---
keimeno-format: 1
title: "A Properties tab that shows first what the selection is"
type: "adr"
decided: "2026-12-21"
items:
  - "B-461"
number: "0167"
packages:
  - "vscode"
refines:
  - "0105"
  - "0132"
status: "Accepted"
summary: "The Properties tab shows the way up, then the problems and what the selection holds, then More with the rest; character styles get a top-bar menu; Alt+Enter shows the tab."
topic: "VS Code extension"
---

<!-- keimeno: #w8b5dtxpm0 -->
# A Properties tab that shows first what the selection is

Refines ADR 0105, whose Object tab, now the Properties tab, draws every section that applies in one fixed order, and ADR 0132, which puts the hint of a block in that tab. It follows the design in `design-properties-tab`. An author found the tab too crowded to find what they needed.

<!-- keimeno: #ssm5xetx02 -->
## Context

The tab has up to 18 sections, and release 0.7.0 added seven of them for data. The style comes first, and what the selection holds, such as a row, a picture or a link, comes later. "Nothing to report here" and "offered" take as much room as sections that say something. The hint, the checks and the marks each have another home as well. Character styles can be applied only in the tab, which is far from the cursor (principle 5).

<!-- keimeno: #q1rgdktxga -->
## Decision

- **Three bands.** First the way up, on one line: `↑ Report › Table 2 › Row 3`. Then the First band: the problems of the node, if it has any, and then what it holds, as the table of `design-properties-tab` lists for each kind of node. Last, **More (n)**, which holds the rest and works as in the style editor (ADR 0155). It opens by itself when a mark is refused.
- **Folding.** Each section heading in the First band folds its section. What is folded is kept per person in the state of the webview, never in the project.
- **Reference** is one line: Copy reference and "Referred to by n". The Bookmark is under More.
- **Checks become "Problems here",** drawn only when there is a problem.
- **The Hint section goes** (ADR 0132). A hint keeps its margin button and the Hints tab. A hint that opens the tab at an action (ADR 0134) still does.
- **Appearance goes under More.** Edit style is next to the style list.
- **Character style ▾** in the top bar, after Link, lists the character styles as the tab does. Each also has a command, "Stanza: Apply Character Style ›" followed by its label.
- **Stanza: Show Properties,** on `Alt+Enter`, opens the tab with the focus on its first control. Escape puts the focus back in the text.

<!-- keimeno: #g09f4ecf7q -->
## Consequences

- Only the order and the band of each section change, so the model needs nothing new.
- The full list of marks is one click away. A refused mark opens More, so nothing is hidden without a reason (principle 4).
- The table of what comes first is a first guess, and is meant to change with what authors ask for.
- The layout table of `ux-principles` says "problems of this node" in place of "checks".

<!-- keimeno: #x6qamreg6b -->
## Alternatives considered

- **Every section folding, in the old order.** The author would still have to fold the same sections on every selection.
- **A tab for each kind of question.** Style, Data and Reference tabs would split one node over several places, and a node seldom fills more than one of them.

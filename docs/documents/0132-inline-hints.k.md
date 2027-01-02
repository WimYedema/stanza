---
keimeno-format: 1
title: "Inline hints"
type: "adr"
decided: "2026-12-10"
items:
  - "B-330"
number: "0132"
packages:
  - "core"
  - "editor"
  - "vscode"
refines:
  - "0105"
  - "0110"
status: "Accepted"
summary: "A hint offers one conversion for a block that was typed, pasted or edited, from a button in the left margin; it is not a check, and a dismissal is kept for the person, not in the project."
topic: "Editor"
---

<!-- keimeno: #h0mtffnn68 -->
# Inline hints

Backlog item B-330. From the mockup of item 330 (https://claude.ai/artifact/C7K7FUHkj3HMEVQLBCp8qr, page "Inline hints (item 330)"). Refines ADR 0105 (the layout of the document editor) and sets hints apart from the checks of ADR 0110. Items B-331, B-333, B-335, B-347, B-349, B-351, B-352, B-354 and B-360 build on it.

<!-- keimeno: #rkvbhx95tx -->
## Context

Authors do by hand what a style would do for them: a short bold line for a heading, typed bullets, a typed section number, a caption written as text. Stanza can see most of these. Where the conversion is certain, the editor makes it as the author types (ADR 0128). The others are guesses: a bold line in a memo may be only bold. They need a way to be offered and declined that never gets in the way of writing.

<!-- keimeno: #4sykeyf2dw -->
## Decision

<!-- keimeno: #cv3bear8pg -->
### A hint

A **hint** offers one conversion for a block, or for a run of like blocks, such as "Make heading 2.1". It changes nothing until it is used. Using it is one step, which one Undo takes back. A detector is a function of the document's blocks and the stylesheet, in `core`; it gives the blocks, the label, why, and the conversion.

<!-- keimeno: #7ykgmrt543 -->
### On the page

- **A button in the left margin**, beside the first line of the block: a light bulb in blue, so that it is not taken for a problem (amber and red, ADR 0057). It sits outside the problem bar and inside the style tag of ADR 0105.
- **Faint while the cursor is elsewhere, full when it is in the block.** The first time the cursor is in a block with a hint, the live region says "Hint: make heading. Ctrl+. to open."
- **A click or `Ctrl+.`** (`Cmd+.` on a Mac), as for VS Code's quick fixes, opens a small menu: one sentence on why, the conversion, and Dismiss. Escape closes it and the focus returns to the text.
- **A run** of like blocks pasted or typed together, such as paragraphs that start with `•`, gets one hint at its first block, with a thin line down the margin along the run.
- **The Properties tab** shows the hint of the block under Hint, with the same two buttons.

<!-- keimeno: #ftky6sect0 -->
### Which blocks

Only blocks typed, pasted or edited in this session get a hint on the page: a hint comes when the author is working on the block and still knows what they meant. An opened document shows none until it is edited, so that an old or imported document is not covered with them; all of its hints are listed in the Hints tab (B-354). The editor keeps the IDs of the blocks touched in the session, in memory only. A hint goes when its block no longer matches, when it is used, or when it is dismissed.

<!-- keimeno: #frcjts2vs6 -->
### Not a check

A hint has no level. It is never in the Problems tab, a build, `stanza validate` or the baseline, and a dismissal needs no reason. A check is about whether the file is right, and its suppression is a decision about the content, written into the file with a reason (ADR 0110). A hint is a guess at what the author meant. As the detectors are in `core`, a command can list hints later, for example after a Word import (B-346).

<!-- keimeno: #0tpqymqzev -->
### Dismissal

A dismissal belongs to the person, not the project (principle 17). The host keeps it in VS Code's workspace state, by document path, block ID and kind of hint, and drops it when the block is gone. A paragraph gets no ID when it is typed (ADR 0024), so a dismissal on one is kept by its text instead; when the text changes, the hint can come back. It survives closing the editor; another person or another clone sees the hint again.

<!-- keimeno: #j9539rrbqn -->
## Consequences

- An author is shown the style for what they did by hand, when they do it, and can say no once for a block.
- The file, the build and CI are unchanged by hints.
- Each hint item adds a detector and a conversion, and nothing else.

<!-- keimeno: #5cxx4n5m9c -->
## Alternatives considered

- **Checks at the level `info` with a quick fix.** The CLI and an agent would see them, but a declined guess would need a suppression with a reason in the file, and the Problems tab would fill with things that are not problems.
- **Hints on every block of an opened document.** An imported report would be covered with them; the Hints tab is the place to go through them.
- **Hints only on blocks typed or pasted.** An author who reworks an old paragraph would not be offered the style for it.
- **Dismissals in a file of the project.** Shared, but a file that no one asked for, and one person's no is not the team's.
- **A floating bubble at the text.** It covers what is being written (ADR 0105).

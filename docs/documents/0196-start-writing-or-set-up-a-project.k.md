---
keimeno-format: 1
title: "Start writing, or set up a project"
type: "adr"
decided: "2026-12-26"
items:
  - "B-496"
number: "0196"
packages:
  - "project"
  - "vscode"
refines:
  - "0042"
  - "0044"
  - "0047"
  - "0060"
status: "Accepted"
summary: "New Document makes a project when there is none, and New Project opens the stylesheet in front of the first document."
topic: "Project and CLI"
---

<!-- keimeno: #8hsf5775q2 -->
# Start writing, or set up a project

B-496. Refines ADR 0042, where New Project opens the first document, and ADRs 0044, 0047 and 0060, where New Document, Import Word Document and Adopt Markdown File refuse to work without a project.

<!-- keimeno: #bmgejb2mzg -->
## Context

An author who wants to write runs New Document and is told that there is no project. That is a dead end (principle 10 of `ux-principles`). New Project is for the person who sets up a project, and the look is what they decide first, but it opens a page to write on.

<!-- keimeno: #eyckr6kt40 -->
## Decision

**New Document without a project makes one.**

- It asks for the title of the document, as now. In a folder named `reports`, the line under the box adds: "There is no project in reports yet, so one is made there." The project gets the name of the folder as its title.
- It writes what New Project writes (ADR 0042), with this document as the first one. A file in the way still means that nothing is written.
- A folder with other files, hidden ones aside, is asked about once: "Make the project in reports" or "Choose another folder…". With several workspace folders the first question is which one.
- With no folder open it asks for one. A folder that is not in the window is opened, with the new document in front. New Project does the same, in place of its message that names the file to open.
- A question that is cancelled writes nothing, also "Which project?" when there are several.
- A folder with a `phrase.yaml` gets no second project; the message names `stanza migrate` (ADR 0083).

**Import Word Document and Adopt Markdown File** do the same. The file is chosen first, and it becomes the first document. The project is written only when the file can be brought in.

**New Project opens the stylesheet.** It opens the first document, then the style editor in front of it, with Back to document leading there (ADR 0107).

<!-- keimeno: #t64jkz1fbn -->
## Consequences

- Each command has one purpose: New Document to write, New Project to set up a project and its look.
- New Document can write several files where it wrote one, and says so before it does.
- The guide starts with New Document. Someone who runs New Project only to write is one click from the page.

<!-- keimeno: #xtnevnycjh -->
## Alternatives considered

- **Only change New Project.** A newcomer who wants to write would then start in the style editor.
- **Make the project without a question in any folder.** Fewer steps, but a code repository would get `stanza.yaml`, `styles/` and `documents/` at its root by surprise (principle 17).
- **Offer the stylesheet in a message after New Project.** Nothing opens unasked, but messages are easily missed.

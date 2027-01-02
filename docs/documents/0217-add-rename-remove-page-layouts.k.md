---
keimeno-format: 1
title: "Page layouts are added, renamed and removed in the style editor"
type: "adr"
decided: "2027-01-02"
items:
  - "B-526"
number: "0217"
packages:
  - "format"
  - "project"
  - "vscode"
refines:
  - "0051"
  - "0053"
  - "0207"
status: "Accepted"
summary: "New, Rename and Remove under the picker of layouts; a new name also goes to the documents and the project default that name the layout."
topic: "VS Code extension"
---

<!-- keimeno: #p1dca0c12m -->
# Page layouts are added, renamed and removed in the style editor

B-526. Refines ADR 0051, which left adding, renaming and removing page templates out of the panel, ADR 0053, which never renames a style, and ADR 0207, whose view this is in.

<!-- keimeno: #xnsgpx1z49 -->
## Context

A second layout starts in the YAML. A layout is named in few places: the front matter of documents, the default in `keimeno.yaml`, and the stylesheet. Unlike a style, it can be renamed without a change in the text of a document.

<!-- keimeno: #rx0vdjjmhe -->
## Decision

**Three buttons under the picker of layouts: New, Rename and Remove.**

- **New** makes a copy of a layout, with its comments, right after it. The form asks for a name, and which layout to start from: the one shown, unless the author picks another.
- **Rename** changes the name in the stylesheet, in each document that names the layout itself, and in the default of the project. The form says first how many documents change. When the layout is `page` and the project has no default, the default is written, so that a document that names no layout looks the same.
- **Remove** asks first. A layout that a document uses, that is the default, or that is the only one stays, and the panel says why.

**A new name saves the files that it changes**, the stylesheet too, so that a build between two saves finds the layout. When one of the documents or the project file has changes that are not saved, nothing is renamed and the panel names the file.

**Undo and Redo of the stylesheet take the other files along**, as ADR 0206 does for a property. A document edited since gets only the name back.

Styles are still not renamed.

<!-- keimeno: #mzmw9mbcbd -->
## Consequences

- The picker marks the default of the project, not always `page`.
- The panel says how many documents use the layout shown.
- A document outside the project folder that names the layout is not found, and shows the check for an unknown page template.

<!-- keimeno: #gy3zm672wm -->
## Alternatives considered

- **Keep the old name as an alias.** A second name for one thing, and a field in the format that only old files need.
- **A new layout that starts empty.** It has no margins, header or title, so the author starts from a page that looks broken.

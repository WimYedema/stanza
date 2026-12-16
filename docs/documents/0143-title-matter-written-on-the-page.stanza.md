---
stanza-format: 1
title: "Title matter written on the page"
type: "adr"
items:
  - "B-423"
  - "B-424"
  - "B-428"
number: "0143"
packages:
  - "core"
  - "editor"
  - "vscode"
refines:
  - "0080"
  - "0090"
  - "0132"
status: "Proposed"
summary: "The title block and the cover in the document editor are edited in place: each token that names a property of the document is a field; hints move typed title matter into the properties."
topic: "VS Code extension"
---

<!-- stanza: #caqat9qzmb -->
# Title matter written on the page

Backlog items B-423, B-424 and B-428, for release 0.7.0. Refines ADR 0080 (document properties) and ADR 0090 (the title block), which the editor shows read-only, and ADR 0132 (hints). Proposed on 2026-12-16; the open points at the end are for the product owner.

<!-- stanza: #gegg55q898 -->
## Context

Authors expect to write the title, the authors and a version at the top of the first page. In Stanza these are properties of the document, in its front matter, and the title block or the cover of its template shows them. The editor draws both at the top of the sheet; a click on them opens the Properties tab with the focus on the title. Authors who do not find that type a heading and an "Author: …" line instead, which the template then shows a second time, and which never reach the cover, the header or the DOCX properties.

<!-- stanza: #4ddhcmn6qx -->
## Decision

<!-- stanza: #yaec0n5398 -->
### Fields in the title block and the cover

- In the editor, each token of an entry of the title block or the cover that names a property of the document, `title`, `authors`, `classification` or `field:<name>`, is a field the author types into. Text of the entry that is not a token is drawn as it is and cannot be typed into: it belongs to the template.
- An empty field shows the label of its property as a placeholder, "Title" or "Authors", in the colour of a hint. In the editor an entry is never left out for being empty, so it can be filled; the build leaves it out as before.
- Authors and other lists are typed as their values separated by a comma and a space.
- `version`, and the date and revision of B-29, are set by the build: drawn as their value or their label, never typed into, with a title that says where they come from.
- Tab and Shift+Tab go from field to field, in the order of the entries; Enter, Tab or Down from the last field goes to the start of the body.
- A property named by two entries, such as the title on the cover and in the header, is one value: typing in one changes all.

<!-- stanza: #ve3fmazk89 -->
### Writing the change

A field is written when the cursor leaves it, as one change of the front matter, which Undo in the editor takes back as one step. Escape puts back the value it had. The values are written as the Properties tab writes them (ADR 0080), through the same edit of the host; its draft, Apply and Cancel stay for the tab. A `field:<name>` that the project does not declare is written all the same, with the warning it gets today.

<!-- stanza: #vp7mdyjt64 -->
### Hints

- **Typed title matter** (B-424): the first block of a document, when it is a level-1 heading, or a short paragraph in a style based on `title`, and the document's `title` is empty or the same text: "Make this the document's title", which sets `title` and removes the block when the template shows the title. Lines `Label: value` at the top, before the first heading, whose label is the label of a property: "Move to the document's properties". Other labels open the Properties tab, where Add property asks for each, as ADR 0134 does for records.
- **No title matter** (B-428): in a document whose page template has neither a title block nor a cover and does not suppress the check of ADR 0144, a hint on the first block says that the title and the other properties are in the Properties tab, and opens it there.

<!-- stanza: #c9yevdzcjj -->
## Consequences

- An author who clicks on the title types the title. The front matter keeps the values; the file does not change form.
- The Properties tab stays the place for every property, also those the template does not show.
- The title block in the editor shows entries the build leaves out, as placeholders.

<!-- stanza: #gppxcmn5ah -->
## Alternatives considered

- **A title block in the body,** a block the author writes. Every document would repeat its layout, and the template could no longer change it for all (ADR 0090).
- **An editor-only strip** for a template without title matter. A new project has title matter by default (ADR 0144), and the hint points elsewhere; a strip would show what no page shows.
- **Writing on each key.** Every key would be a change of the front matter and a step for Undo.

<!-- stanza: #qn9dpfgyj2 -->
## Open points for the product owner

1. Is the cover editable in place too, or only the title block? Proposed: both.
1. Is a field written when the cursor leaves it? Proposed: yes, with Escape to put back.
1. Does the hint of typed title matter remove the block, or leave it for the author? Proposed: remove it where the template shows the title, since it would be shown twice.

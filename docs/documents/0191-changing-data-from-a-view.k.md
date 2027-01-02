---
keimeno-format: 1
title: "Changing data from a view"
type: "adr"
decided: "2026-12-26"
items:
  - "B-464"
number: "0191"
packages:
  - "core"
  - "project"
  - "editor"
  - "vscode"
refines:
  - "0111"
  - "0175"
  - "0185"
status: "Accepted"
summary: "A view can be unlocked in the document editor to change the values it shows, in the source of each record; Undo in the view takes the change back there, and a message says where else the data shows."
topic: "Editor"
---

<!-- keimeno: #7ew45m81dt -->
# Changing data from a view

B-464. Refines ADR 0111, whose views are never edited in place; ADR 0175, whose `changeRecord` gets a third caller; and ADR 0185, for how the document of another record is written. The screens and words are in `design-changing-data-from-a-view`.

<!-- keimeno: #yks8ej8kbr -->
## Context

An author who reads a table of open risks sees a wrong owner. Today they follow the row to its source, change it there, and come back. ADR 0111 made views read-only so that data has one place. That can stay so when the view writes to that place. The product owner chose values only, to start with: no records added or removed (2026-12-23).

<!-- keimeno: #kqapdgkqsc -->
## Decision

**A view is locked until the author unlocks it.** Unlock is a state of the editor, per view. It is not in the file, and is gone when the document is closed. The unlocked view says how many other places show the same data.

**A change goes to the source of the record** by `changeRecord`: a row of a table, a section, the metadata of a document, or a data file that Stanza owns. The view keeps nothing itself.

- Not changed from a view: the ID of a record, since references to it would break; text with paragraphs; the field a view is grouped by; and data that Stanza does not write, as files of other tools and revisions from Git. The cell says why and links to the source.
- A value that does not fit its field is not written. The cell keeps what was typed, with the reason, until it is put right or Escape.
- A source file that had no other changes is saved at once. One with unsaved changes gets the change and stays unsaved. ADR 0185 does the same for a moved record.

**A row stays where it is while the view is unlocked**, also when its new value sorts it elsewhere or the filter no longer keeps it. A mark on the row says so. Locking the view draws it anew.

**Undo in an unlocked view takes back the last change made in that view**, in the source, and Redo makes it again. When the value there is no longer the one the view wrote, nothing changes and a message says so. Outside the view, Undo is that of the document, as now. After locking, a change is undone in its source.

When the source is the document itself, the change is an ordinary edit of it, and Undo is the document's everywhere.

**Only the source is written.** The rows written under this view (ADR 0120) follow when its document is saved. Rows written in other documents are out of date until `stanza format` or a save there, and the check `view-out-of-date` says so, as after any change of data.

<!-- keimeno: #sp6hs5wsmv -->
## Consequences

- Data still has one place, and the view becomes a second way to reach it.
- A change made here shows in Git in another file than the one in front. The message after each change names that file.
- The cells of an unlocked view hold data and its header cells stay controls of the view, so sorting and filtering by hand (B-465) work in both states.

<!-- keimeno: #mkkeqbpjfa -->
## Alternatives considered

- **Always editable.** One step less, but nothing tells an author that this table is not a table of the document.
- **One edit over all files, with the Undo of VS Code.** VS Code then asks at each Undo whether to undo in all files, and a view whose rows are not written gives its own document no edit to undo.
- **Write the rows of the other documents too.** Nothing would be out of date, but one value would change files the author has not opened.
- **Change the grouped field as well,** which moves the row to another group. Useful for a backlog by release; it can be added when this is in use.

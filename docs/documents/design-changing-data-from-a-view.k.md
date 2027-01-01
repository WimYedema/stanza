---
keimeno-format: 1
title: "Design: changing data from a view"
---

<!-- keimeno: #9shne1aesx -->
# Design: changing data from a view

For backlog item B-464, proposed by the UX designer on 2026-12-25, with ADR 0191. The product owner agreed to both on 2026-12-26, with the choices at the end. It builds on ADR 0111 (views), ADR 0114 (the view in the Properties tab) and ADR 0175 (changing the records of any set). The examples use a set "Risks" that is a table in `risks.stanza.md`.

<!-- keimeno: #6sbdp4daxh -->
## Who and when

An author goes through a table of open risks in a report and sees that one has a new owner. They want to put that right where they see it, and to know that it is not only this table that changes.

<!-- keimeno: #xva3f8dm8k -->
## Unlock and lock

A selected view has a button at its top right corner, **Unlock**. The same button is in the Properties tab, above the definition of the view. The command is "Stanza: Unlock or Lock Table", for the view at the cursor.

Typing in a locked view changes nothing and says: "This table shows Risks. Unlock it to change them here.", with the button Unlock.

An unlocked view has a border in the colour of the focus, the button **Lock**, and a line above the table, in the colours of the editor and not of the page:

<!-- keimeno: #4xej8kqgzm -->
| When | The line |
| --- | --- |
| Shown elsewhere | "You are changing the Risks themselves. They also show in 3 other places." |
| Shown nowhere else | "You are changing the Risks themselves." |
| Only some can be changed | "You are changing the Risks themselves. Those from costs.csv cannot be changed here." |

"3 other places" opens a list of them, each a link: the other tables that show the set, and the references in text that show a property of one of its records. A table with a filter that leaves the record out is counted too, since a change can bring the record in.

When none of the data can be changed, Unlock is off, and its tooltip says why: "These come from costs.csv, which another tool writes."

<!-- keimeno: #9x47h77e32 -->
## Changing a value

The arrow keys and Tab go from cell to cell. Enter, a double click or typing opens the cell, with the control the type has in the Data Editor: a list for a choice, a check box, a date, or a line of text. Enter keeps the value, Escape brings the old one back, and Tab keeps it and goes on.

After a change a line under the table says "Changed Owner of R-12 in risks.stanza.md." with **Undo** and **Open**. A screen reader hears it. It stays until the next change.

<!-- keimeno: #8k0nry6zhj -->
| Case | What the author sees |
| --- | --- |
| The value does not fit | The cell stays open: "Likelihood is Low, Medium or High." Nothing is written. |
| The ID | "Change an ID where the Risk is, since references use it.", with Open. |
| Text with paragraphs | "This text has paragraphs. Change it where the Risk is.", with Open. |
| The field of the group | "This table is grouped by Status. Change it where the Risk is.", with Open. |
| The record was changed or removed meanwhile | "This Risk has changed since the table was drawn.", and the table is drawn anew. |
| The source cannot be written | The reason that `changeRecord` gives, with Open. |

<!-- keimeno: #80b63d57ha -->
## A row that no longer belongs

The row stays in its place. A mark at its left edge has the tooltip "Leaves this table when you lock it" or "Moves when you lock it". So a wrong choice can be put right without looking for the row.

<!-- keimeno: #yh42bhm0cy -->
## Undo

Ctrl+Z in the unlocked view takes back the last change made in it, and says "Undone: Owner of R-12." With nothing left to undo it says so, and does not go on to the text of the document. When the value was changed elsewhere since: "Owner of R-12 was changed again elsewhere, so it was not undone.", with Open.

<!-- keimeno: #5exdax3brn -->
## The files

Only the file of the record changes. It is saved when it had no other changes; otherwise the line ends with "Not saved yet: it has other changes." The document in front becomes unsaved only when its own rows are written into it (ADR 0120).

<!-- keimeno: #3wrcrengeb -->
## The principles

- **1 and 10.** The data keeps one home. The locked view says no, and how to go on.
- **17.** A file that is not in front changes. This bends the principle, so the author unlocks first, and each change names its file.
- **19.** "Unlock" and "Lock" are the product owner's words, and those of Excel and Word for protected content. "View" and "data set" are not shown.

<!-- keimeno: #g3neygkjgp -->
## Choices for the product owner

1. The count is said once, when the view is unlocked, and not asked at each change.
1. The field of the group cannot be changed from the view for now.
1. Undo in the view covers only what was changed in it since it was unlocked.

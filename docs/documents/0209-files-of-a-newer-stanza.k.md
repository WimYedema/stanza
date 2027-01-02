---
keimeno-format: 1
title: "Files of a newer Stanza"
type: "adr"
decided: "2027-01-02"
items:
  - "B-537"
number: "0209"
packages:
  - "format"
  - "project"
  - "cli"
  - "vscode"
refines:
  - "0007"
  - "0176"
  - "0208"
status: "Accepted"
summary: "A file has the lowest format number that covers what is in it; an older Stanza says that a file with a higher number needs an update, says nothing else about it and does not write it."
topic: "Format and domain"
---

<!-- keimeno: #5n8y7d95zz -->
# Files of a newer Stanza

B-537. Refines ADR 0007, the project file, ADR 0176, which gave a document with records under a heading a higher format number so that an older Stanza refuses it, and ADR 0208, which kept the numbers.

<!-- keimeno: #w06vy9fb8m -->
## Context

From 0.9 on, people with different versions of Stanza work in one project. A setting that a version does not know gives "Unknown property", as if it were a typing error, and no document is checked. `keimeno.yaml` and the stylesheet always have the number 1, so nothing in them tells a newer file from a mistake. What a released version says cannot be changed afterwards.

<!-- keimeno: #rfahfzzecj -->
## Decision

**Every file has the lowest number that covers what is in it**, as documents have now. The three kinds count apart: a document, `keimeno.yaml` and a stylesheet. A record type in `types/` has no number; that of `keimeno.yaml` counts for it. Everything that 0.9 knows is format 1 in `keimeno.yaml` and a stylesheet, and up to 3 in a document.

**A property, a value or markup that an older Stanza does not know raises the number**, also when the older one could do without it. Stanza writes the higher number when it writes such a thing, and not before, so a colleague who has not updated is stopped only once the project uses something new. In a file that was written by hand, the new thing without its number is reported with the number to write. A changed default does not raise it.

**An older Stanza says one thing about a file with a higher number**, the error `newer-format`:

"This file was made with a newer version of Stanza: it is in format 4, and this version reads up to format 3. Update Stanza to open it. Until then it is not changed."

The words are the same in the editors, the Problems panel and on the command line. Nothing else is said about the file, since the rest would be guesses.

- When it is `keimeno.yaml` or the stylesheet, the whole project waits: no document opens in the editor, nothing is built, and no command writes to it. **Open as text** stays.
- When it is a document, only that document waits. The others open, and references to it still work. A build of the project fails, as with any error.

**An unknown property at a number that the version knows stays a typing error**, with the message it has.

<!-- keimeno: #5ey4ghtw8z -->
## Consequences

- The first property added after 0.9 brings the code that raises the number; now there is nothing to raise.
- A release that adds to the format says so in its changelog.
- Stanza 0.8 and older do not know `keimeno.yaml` at all, so this starts with 0.9.

<!-- keimeno: #hkmhh0w3aj -->
## Alternatives considered

- **Ignore what is not known, with a warning.** The project stays open, but a build leaves something out without the author seeing why, and a typing error looks the same.
- **The version of Stanza in the file.** It says which version to install, but every update would shut out colleagues, also when nothing new is used.
- **One number for the whole project.** One document with something new would close all of them.

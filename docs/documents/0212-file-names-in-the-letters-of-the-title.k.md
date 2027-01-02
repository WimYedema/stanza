---
keimeno-format: 1
title: "File names in the letters of the title"
type: "adr"
decided: "2027-01-02"
items:
  - "B-519"
number: "0212"
packages:
  - "core"
  - "project"
refines:
  - "0042"
  - "0044"
status: "Accepted"
summary: "The file name of a new document keeps the letters of any script, and never is a name that Windows keeps for itself."
topic: "Project and CLI"
---

<!-- keimeno: #zpbfgwprv7 -->
# File names in the letters of the title

B-519. Refines ADR 0042 and ADR 0044, which make the file name of a new document from its title.

<!-- keimeno: #vmngb1c79k -->
## Context

ADR 0042 makes the file name from the lower case letters and digits of the title, and `document` when nothing is left. In the code only `a` to `z` were letters. So every title in Greek, Cyrillic or Japanese gave `document`, and the second such document was refused, as ADR 0044 never makes up another name. A title with both lost the part in the other script.

A title "CON" gave `con.k.md`. Windows keeps `CON`, `PRN`, `AUX`, `NUL`, `COM0` to `COM9` and `LPT0` to `LPT9` for devices, also with an ending after them.

<!-- keimeno: #w0cg2fydcc -->
## Decision

- **A letter is a letter of any script.** "Годовой отчёт" gives `годовой-отчёт.k.md`.
- **An accent goes only from a Latin letter,** as before: "Café" gives `cafe`. In another script a mark can make another letter, or be a vowel, so it stays.
- **`document` stays** for a title without letters or digits, such as "!?".
- **A name that Windows keeps gets `-document` after it:** `con-document.k.md`. This holds for the `file-name` of a document type (ADR 0109) too.

This goes for a file made by New Project, New Document, a Word import and an adopted Markdown file. Existing files keep their names.

<!-- keimeno: #x2b79ybhke -->
## Consequences

- A link to such a file is written with percent codes in the Markdown, as every address is. The editor shows the title.
- Latin letters that are no letter with an accent stay too: "Straße" gives `straße`, where it gave `stra-e`.

<!-- keimeno: #sbeg073h86 -->
## Alternatives considered

- **A number after `document`.** ADR 0044 rejects numbers, and `document-7` says nothing about what is in the file.
- **Writing the title in Latin letters.** It needs a table for each script, and for Japanese a dictionary.
- **Refusing a title such as "CON".** The title is fine; only the file name is not.

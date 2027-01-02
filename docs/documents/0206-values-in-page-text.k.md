---
keimeno-format: 1
title: "Values in the text of a page are shown as labels"
type: "adr"
decided: "2027-01-01"
items:
  - "B-555"
number: "0206"
packages:
  - "format"
  - "vscode"
refines:
  - "0051"
  - "0091"
status: "Accepted"
summary: "The text of a cover, title block, header or footer shows its values as labels with plain names, and a property of the project is chosen by name; the file is as it was."
topic: "VS Code extension"
---

<!-- keimeno: #shxhy0934p -->
# Values in the text of a page are shown as labels

B-555. Refines ADR 0051, whose slots are edited as they are written in the stylesheet, and ADR 0091, which uses the same field for covers and title blocks.

<!-- keimeno: #yxbwjhys6m -->
## Context

A footer reads `Page [1](stanza:page) of [1](stanza:pages)` in a field that shows half of it. An author of a house style has to know a link with an empty text and a scheme of our own. A property of the project is inserted as `field:name`, and when that is left as it is, the cover shows a property called "name" and nothing warns.

<!-- keimeno: #gknwvfvk9x -->
## Decision

**The field shows a value as a label in the text**: Page `Page number` of `Number of pages`. Text is typed around it. Backspace takes a label out as one character, and a screen reader says its name and that it is a value.

**Insert lists the values in plain words**: Title, Authors, Date, Version, Classification, and for a header or footer Page number, Number of pages and Current section. The properties that the project declares follow, by their labels.

**New property… asks for its name**, and declares it in `stanza.yaml`, which the form says. Each document then has a field for it.

**A property that the project does not declare** is marked in the field, with Declare it as the way out.

**A click on a line in the preview** selects it in the panel, and the other way round.

The file does not change: the stylesheet keeps the links, and a text that is opened and not edited is not written.

<!-- keimeno: #2yw4y3wvzr -->
## Consequences

- An author can still write a link in the text of the stylesheet. A link pasted in the field becomes a label.
- The stand-in text of a value, such as Untitled, is a setting of its label, not text in the field.
- The style editor can now change `stanza.yaml`. Undo takes back both files, as in ADR 0204.

<!-- keimeno: #23xwe7hf2s -->
## Alternatives considered

- **A separate control for each part of the text.** ADR 0051 rejected it, and labels in one line of text keep what it chose.
- **The editor of documents on the cover.** A cover line has no marks or blocks, so most of that editor would be switched off.

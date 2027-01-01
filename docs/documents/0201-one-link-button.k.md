---
keimeno-format: 1
title: "One Link button"
type: "adr"
decided: "2026-12-26"
items:
  - "B-502"
number: "0201"
packages:
  - "editor"
  - "vscode"
refines:
  - "0069"
  - "0075"
  - "0105"
  - "0158"
status: "Accepted"
summary: "Link makes every kind of link from one list: to a web address, a heading, figure, table, row or term, or to a new term it defines; the Reference and Define term buttons go."
topic: "Editor"
---

<!-- keimeno: #3wpat8end4 -->
# One Link button

B-502. Refines ADR 0069 and ADR 0075, which have a list for references and a field for addresses; ADR 0105, whose top bar has both; and ADR 0158, whose Define term is a button of its own. Asked by the product owner on 2026-12-26.

<!-- keimeno: #57sr4fjzhh -->
## Context

Link, Reference and Define term all make a piece of text point somewhere. Link takes an address only. Reference has the list of all there is in the project. Define term is only in the top bar, disabled until text is selected, and in a narrow editor it is in the More menu, so hardly anyone finds it. When nothing in the list of Reference matches, its first heading is chosen, and Enter then links to the wrong place.

<!-- keimeno: #13g879y83j -->
## Decision

**Link opens one field with the list of Reference under it.** The Reference and Define term buttons go. `Ctrl+Shift+K` opens the same list. Typing `@` opens the list of ADR 0071 as before.

- **With text selected** it is the first search, and the text stays as it is when a place is chosen.
- **A web address,** or another address that ADR 0075 or ADR 0082 allows, is offered as the first line, under "Web address". One that is not allowed says why.
- **The last line is always in sight:** `+ Define "pump" as a new term…`, with the selected text. It opens the field for a short definition of ADR 0163. It is not there when the text is a term already; that term is then the first line.
- **When nothing matches,** the line that defines the term is chosen, since it writes nothing yet. Without that line, none is chosen and Enter does nothing.
- **With nothing selected** the reference is inserted at the cursor, and an address as its own text. The last line is then disabled, and says "Select a word to define it as a term".
- **With the cursor in a link** the field shows where it goes. Choosing a place changes it. The last line is "Remove link".

**Define term gets two more ways in:** "Stanza: Define Term" in the Command Palette, and the context menu of the editor. "Stanza: Make Reference" is called "Stanza: Link".

**A glossary without terms** says in the editor: "No terms are used yet. Select a word and choose Link to define one."

**The words.** The button stays "Link", with the title "Link to a web page, heading, figure or term". The label of the field is "Where the link goes".

<!-- keimeno: #dyfpdtxf6p -->
## Consequences

- An author meets Define term while making a link, without looking for it.
- The top bar has two buttons fewer.
- Link is no longer disabled when nothing is selected.
- Nothing changes in the files: the same links and terms are written.

<!-- keimeno: #9m29v2mdcv -->
## Alternatives considered

- **Move Define term next to Link.** Easier to see, but disabled most of the time, and only for those who know what it does.
- **A menu under Link, with an entry for each kind.** All kinds are named, but each link takes a click more, and the author must know the kind first.

---
keimeno-format: 1
title: "Design: a Properties tab that shows first what the selection is"
---

<!-- keimeno: #1fq5511yhd -->
# Design: a Properties tab that shows first what the selection is

For backlog item B-461, proposed by the UX designer on 2026-12-21. The item is part of release 0.7.0 (product owner, 2026-12-21). The product owner agreed to the design on the same day, and ADR 0167 records it. It follows a real author who could not find what they needed in the Properties tab because the tab was too crowded. It builds on ADR 0105 (the layout and the Object tab) and takes the pattern of ADR 0155 (the style editor shows first what an author decides) into the document editor. ADR 0167 refines ADRs 0105 and 0132.

<!-- keimeno: #88e7fwcehj -->
## The problem

The Properties tab draws its sections in one fixed order, whatever is selected (`object-tab.ts`): Note, Style, Hint, Link, Marks, Source, Picture, Table, Form, Row, Properties, Properties for sections, Columns, Caption, Identity, Referred to by, Appearance, Checks. Each one is drawn wherever it applies. Release 0.7.0 added seven of them for data, and each new feature adds another.

This has four faults:

- **Style comes first, and what the node holds comes later.** With the cursor in a cell of a table of Risks, the author sees the way up, the style, the list of marks, the form, and only then the Row. The Row holds the ID and Show keys, and it is most likely what they came for.
- **Sections with nothing to say take as much room as the ones that do.** "Checks: Nothing to report here." and "Referred to by: Nothing in this document refers to it." are drawn every time. So are four lines that say "offered" for Strong, Emphasis, Code and Link.
- **Three sections are in a second or third place as well.** The Hint is also on the margin button and in the Hints tab. The Checks are also in the Problems tab, under another name. The marks are also in the top bar and on keys.
- **One thing that is used often has no place closer than the tab.** Character styles can be applied only in the tab (item 272). That goes against principle 5: the inspector is far from the cursor.

We do not know exactly what the author was looking for. A question to them, if it can be asked, would test the table below.

<!-- keimeno: #31etpfkhd9 -->
## Who and when

An author comes to the tab with one of two questions:

1. **Change something about this.** The properties of a row or a section, the alt text or the size of a picture, where a link goes, a caption, the kind of a note, the style, or Copy reference. This is the frequent question.
1. **Why is it like this?** Why a mark is not offered, what refers to this, what the style looks like, what is wrong here. This is a rare question, apart from a problem, which needs attention when there is one.

The tab answers the first question at the top, a problem next to it, and the rest one click away (principle 5).

<!-- keimeno: #7zg90437w1 -->
## The design

<!-- keimeno: #ht78k860k1 -->
### Three bands

The tab always has the same three bands, in this order (principle 18):

1. **The way up:** one line, not one button per line: `↑ Report › Table 2 › Row 3`. Each name is a button. This replaces "Document: … ›" and the level links of item 380, which stack one under another.
1. **First:** the problems of this node, if it has any, then what this node is and holds (the table below).
1. **More (n):** everything else, folded under one button at the end, as in the style editor (ADR 0155). The *n* is the number of sections it holds. Once opened it stays open for the rest of the session. It opens by itself when one of its sections needs a decision: a mark that was just refused (the line "not offered" of ADR 0105).

Each section heading in the First band is a button that folds its section, as the panels of ADR 0116 fold from their own header. What is folded is kept per kind of section, per person, in the state of the webview. It is never written to the project (principle 17).

<!-- keimeno: #59bydk776p -->
### What comes first, per selection

<!-- keimeno: #peyx6zdjqx -->
| Selected | First | Under More |
| --- | --- | --- |
| A paragraph, at the cursor | Style with Edit style; the marks that are on; character styles; Link, on a link; Term, on a use of a term | Marks in the style (offered, not offered, left off); Appearance; Bookmark and Referred to by |
| A heading | Style with Edit style; Properties of its section, if any; Reference | Marks in the style; Properties for sections (Create data set); Appearance; Bookmark and Referred to by |
| A figure | Picture (alt text, decorative, size); Reference | Caption; Bookmark and Referred to by; Source |
| A table without a type | Style; Columns (Set column types); Reference | Form (Turn into a form); Caption; Bookmark and Referred to by; Appearance |
| A table of data, or a cell in it | Row (type, ID, Show keys, + Column); Style; Reference | Form; Caption; Bookmark and Referred to by; Appearance |
| A view | Table (the view's form); Reference | Caption; Bookmark and Referred to by |
| A note | Kind; Style | Marks in the style; Appearance |
| Drawn content | Source | Style; Appearance |
| The document | Its properties, as today (ADR 0080) | The tables of data, forms and views of the document (item 310) |

**Reference** is one line for a node that can be referred to: `[Copy reference]  Referred to by 3`. The count is a button that opens More at the list. When nothing refers to the node, the line says "Not referred to in this document." The Bookmark, which is the ID of the block, is under More. Authors copy a reference often and read the bookmark rarely.

<!-- keimeno: #4pgympgczv -->
### What leaves the tab, and what moves out of it

- **Checks become "Problems here"** and are drawn only when there is a problem. They come first, each with its quick fix, as in the Problems tab. With no problem there is no section: the count on the Problems tab already says so. One word, one thing (principle 19): the tab is called Problems, so the section is too.
- **The Hint section goes.** A hint keeps its margin button and its line in the Hints tab (ADR 0152). A hint that opens the Properties tab at an action (ADR 0134) still does that: the action is in the First band and gets the focus.
- **Appearance goes under More.** Edit style moves next to the style list: `Style  [Body ▾]  [Edit style]`. Principle 2 holds: the appearance stays read-only, and is one click away.
- **Character styles get a menu in the top bar,** "Character style ▾", after Link. It lists the stylesheet's character styles, each marked as on or off (`aria-pressed`). One that has no place at the selection is disabled, with the reason, as in the tab today. Each also gets a command, "Stanza: Apply Character Style › Term", as paragraph styles have (ADR 0105), so that people can bind their own keys. The tab keeps them in the First band too, so the inspector still lists what the style offers (principle 4). This changes what item 272 decided, so it needs the new ADR. It can be built apart from the rest.

<!-- keimeno: #2gfed747a4 -->
## States

- **Nothing open:** "Nothing is open." (as today).
- **A plain paragraph with nothing on it and no bookmark:** the First band holds only the style line. If the stylesheet has character styles, they follow. More (2) holds Marks in Body and Appearance.
- **A problem:** "Problems here (1)" is the first section, above the style.
- **Read only** (drawn content, or a document that is not editable yet): the controls are disabled, each with its reason in its tooltip, as today. Source comes first.
- **A refused mark:** More opens by itself, with the line "Strong: not offered" and Declare variant…. The note at the cursor stays as ADR 0105 has it.

A cell in a table of Risks, today and in this design:

```
Today                              This design
Document: Risk register ›          ↑ Risk register › Table 2 › Row 3
Table 2 ›                          Cell 2
Row 3 ›                            ▾ Row
Cell 2                               Each row is a Risk
Style   table cell                   ID  R-3          [ ] Show keys
Marks in Table cell                  [+ Column]
  Strong     offered               ▾ Style
  Emphasis   offered                 Table style [Risks ▾] [Edit style]
  Code       offered               ▾ Reference
  Link       offered                 [Copy reference]  Referred to by 2
  Term       [off]                 More (4)
Form …
Row
  Each row is a Risk
  ID R-3  [ ] Show keys  [+ Column]
Caption …
Identity  Bookmark …  [Copy reference]
Referred to by 2 …
Appearance …  [Edit style]
Checks  Nothing to report here.
```

<!-- keimeno: #53pvqnyefa -->
## The words

- The way up: `↑` followed by the names of the levels, each separated by `›`. The tooltip of each name: "Show the properties of Table 2".
- `More (4)`. Its accessible name: "More: 4 sections".
- `Problems here (2)`.
- `Copy reference`, `Referred to by 3`, "Not referred to in this document."
- In the top bar: `Character style ▾`, tooltip "Apply a character style". The commands: `Stanza: Apply Character Style › <label>`.
- The command that shows the tab: `Stanza: Show Properties`.
- All other labels stay as they are.

<!-- keimeno: #tt2xfst2hs -->
## The keys

- **`Alt+Enter`, "Stanza: Show Properties",** opens the inspector at the Properties tab and puts the focus on the first control of the First band. Escape puts the focus back in the text. Today the tab cannot be reached from the keyboard without going through the whole webview. Alt+Enter opens Properties in Windows Explorer, which is why it is borrowed here (principle 19, borrow before inventing). On a Mac it is the same key, since Cmd+I is Emphasis.
- More and each section heading are buttons with `aria-expanded`. Enter or Space folds or opens them.
- When More opens by itself, nothing new is announced: the note at the cursor already says why (ADR 0105).
- Focus survives a redraw, as today (`redrawKeepingFocus`). The section that held the focus stays where it is, so a section never jumps while the author is in it.

<!-- keimeno: #f4dznm2bkk -->
## The files

Nothing changes in a file. The folded sections and the open More are kept in the state of the webview, per person (principle 17). Each action in the tab writes what it writes today.

<!-- keimeno: #tpw7sjqvqh -->
## The principles

- **5, frequency decides distance:** the main reason for this design.
- **18, one kind of thing, one look:** More works as it does in the style editor, and every selection gets the same three bands.
- **19:** "Checks" becomes "Problems here".
- **4 bends a little.** The full list of marks, with offered, not offered and left off, is under More, not in view. What is on and the character styles stay in view, and a refused mark opens More, so nothing is hidden silently.
- **1 holds:** a hint has one home again (its margin button, and the Hints tab for the whole document). Character styles get a second way in, the top bar, as Strong does (principle 1 already allows marks on keys and in the top bar).
- No change to `ux-principles` is needed. Its layout table would say "problems of this node" in place of "checks", and the new ADR would record the rest.

<!-- keimeno: #vzm6ph95ex -->
## For the architect

- The tab needs nothing new from the model. The sections exist; only their order, their band and the fold state change. That work is in `object-tab.ts`, plus a little state in the webview.
- The top-bar menu reuses the `toggle-character-style` command and `editor.check`. The command per character style follows the commands per paragraph style.
- `Stanza: Show Properties` is a new command and a message from the host to the webview.

<!-- keimeno: #9d360wa7rk -->
## Answered by the product owner

On 2026-12-21 the product owner answered the design's three questions:

1. The table of what comes first is right. Like the one of ADR 0155, it is a first guess and is meant to change with what authors ask for.
1. The top-bar menu for character styles is part of B-461.
1. `Alt+Enter` is the key of Stanza: Show Properties.

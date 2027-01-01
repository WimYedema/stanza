---
keimeno-format: 1
title: "Lead-ins"
type: "adr"
decided: "2026-12-25"
items:
  - "B-345"
number: "0189"
packages:
  - "core"
  - "format"
  - "css"
  - "export-docx"
  - "editor"
  - "vscode"
refines:
  - "0006"
  - "0026"
status: "Accepted"
summary: "A paragraph style may declare a variant `lead-in`, which gives the bold text at the start of a block a look of its own; the file holds plain bold."
topic: "Stylesheet and pages"
---

<!-- keimeno: #bzt31xekvj -->
# Lead-ins

B-345. Refines ADR 0006, whose variants are for the marks strong, emphasis, code and link, and ADR 0026, which declares them from the editor.

<!-- keimeno: #w5dycxww0p -->
## Context

Authors often start a list item or a paragraph with a few words in bold that say what it is about, and then explain. This record does it below. Those words are a title in the line, not a stress, and a house style may want them in a color or in small letters. Today they look as all bold text in that style does.

<!-- keimeno: #bsa9rjx8rw -->
## Decision

**A paragraph style may declare the variant `lead-in`.**

```yaml
paragraph-styles:
  list-terms:
    based-on: list-bulleted
    variants:
      lead-in: { bold: true, color: brand }
```

- **The lead-in is the strong text at the start of the block**, up to the first text that is not strong. It takes the look of `lead-in` in place of that of `strong`. Strong text further on is `strong`, as today.
- **Only a style that declares it has lead-ins**, and styles based on that one. In `body` bold stays bold.
- **The author chooses the style of the block**, not the lead-in: a list style in the annotation of a list, a paragraph style, or the cell style of a table. Bold is typed as always, with the same button and key.
- **In a list item** it is the start of the first paragraph. An item whose first paragraph is all strong, with the text in a paragraph below it, has that whole paragraph as its lead-in.
- **A style that declares `lead-in` and not `strong`** allows bold at the start only. Bold elsewhere is `mark-not-allowed`, as in any style without the variant.
- **The file is plain Markdown**, `- **Short words.** The rest`. It reads as bold on GitHub.
- **The DOCX** gets a character style for it, such as "List Terms Lead In", as it does for each mark in a style.

**The style editor** shows Lead-in below the four marks of a style, off until it is turned on. The hint that offers a style with a lead-in is B-349.

<!-- keimeno: #7ycv05sj5y -->
## Consequences

- One variant in one style, and no style for each combination of a block and its first words.
- Changing the style of a list changes the look of its lead-ins, with no change to the text.
- A bold first word that is only a stress takes the look of a lead-in in such a style. The author then takes another style for that list.

<!-- keimeno: #z4p6h0b5j5 -->
## Alternatives considered

- **A character style that the author applies to the words.** It works today, but it has to be done for every item, and the file gets a `<span>` in each.
- **A mark of its own in the file.** Markdown has none, and GitHub would show the characters.
- **A check for an item without a lead-in.** B-345 mentions one. A list may have such an item for a good reason, so it is left out until someone misses it.

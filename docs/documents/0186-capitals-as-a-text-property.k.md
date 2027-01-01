---
keimeno-format: 1
title: "Capitals as a text property"
type: "adr"
decided: "2026-12-25"
items:
  - "B-348"
number: "0186"
packages:
  - "core"
  - "css"
  - "export-docx"
  - "import-docx"
  - "project"
refines:
  - "0006"
  - "0033"
status: "Accepted"
summary: "A text property `capitals`, `all`, `small` or `none`, draws a style in capitals; the document keeps the letters as typed."
topic: "Stylesheet and pages"
---

<!-- keimeno: #23334km62w -->
# Capitals as a text property

B-348. Refines ADR 0006 (the text properties of a style) and ADR 0033 (the list of style properties), which have no capitals.

<!-- keimeno: #dagwd7agjg -->
## Context

Authors type headings and labels in capitals because a house style asks for them. No style can take that back: the case of each word is lost, and a table of contents, a reference and a search show the capitals too. Word has two properties for it, all capitals and small capitals.

<!-- keimeno: #g8zccfw1nw -->
## Decision

**A text property `capitals`: `all`, `small` or `none`.** It can stand wherever the other text properties can: in a paragraph or character style, in a variant, and in the header, group and footer rows of a table style.

```yaml
paragraph-styles:
  heading-1: { based-on: body, size: 18, capitals: all }
```

- The document keeps the letters as they were typed. Only the drawing changes.
- Left out, a style has the capitals of the style it is based on. `none` switches them off.
- The DOCX has Word's own properties (`w:caps`, `w:smallCaps`) in the style, so the text in Word keeps its letters too. In a run whose style has no capitals, in a paragraph that has them, they are switched off in the run itself. Word lets a character style do that for neither bold nor capitals.
- The style editor shows it under More, as "Capitals".
- The import of a cover from Word reads it with the other properties of a style.

**No hint for a heading typed in capitals.** B-348 mentions one. A hint offers a conversion (ADR 0132), and there is none here: Stanza cannot tell an acronym from a word, so the author has to type the heading again.

<!-- keimeno: #jh7yase3h0 -->
## Consequences

- One more property, that a reader of a stylesheet knows from Word.
- Small capitals are drawn by the font where it has them, and otherwise as smaller capitals, so the editor and Word can differ a little.

<!-- keimeno: #fmxjngp3w0 -->
## Alternatives considered

- **Two properties that are on or off, as in Word.** A style could then have both, and Word has a rule for which one wins.
- **Change the letters in the build.** The text in Word would no longer be what the author typed, and a review that comes back would show it as a change.

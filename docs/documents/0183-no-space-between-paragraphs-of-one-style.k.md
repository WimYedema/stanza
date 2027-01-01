---
keimeno-format: 1
title: "No space between paragraphs of one style"
type: "adr"
decided: "2026-12-24"
items:
  - "B-472"
number: "0183"
packages:
  - "core"
  - "format"
  - "css"
  - "export-docx"
  - "vscode"
refines:
  - "0033"
  - "0180"
status: "Accepted"
summary: "A paragraph style may set `space-between-same: false`: no space between two paragraphs in that style, with the space before the first and after the last kept."
topic: "Stylesheet and pages"
---

<!-- keimeno: #3mvs1ejwgn -->
# No space between paragraphs of one style

B-472. Refines ADR 0033 (the list of style properties), which has no such property, and ADR 0180, whose lines use it.

<!-- keimeno: #zgpyh2ps8t -->
## Context

The properties of a record drawn as lines (ADR 0180) should stand close together, with space after the last one. A paragraph style has only one space after, so today the text below the properties stands as close to them as they do to each other. Addresses and other short lines have the same problem. Word has a property for it: "Don't add space between paragraphs of the same style".

<!-- keimeno: #6qfsnsxa84 -->
## Decision

**A paragraph style may set `space-between-same: false`.** Between two paragraphs in a row that both have this style, the space after the first and the space before the second are left out. The space before the first and after the last stay.

```yaml
paragraph-styles:
  record-field: { based-on: body, space-after: 8, space-between-same: false }
```

- Left out, or `true`, nothing changes. It is inherited through `based-on`, as other properties are.
- Only the same style counts, not one based on it, as in Word.
- In the DOCX it is Word's own property in the style (`w:contextualSpacing`), so it keeps working when someone edits the file.
- The style editor shows it with the spacing, as "Space between paragraphs of this style", on or off.

**The lines of ADR 0180 use it.** Lines, in the style editor, writes the style `record-field` with this property and a space after. A `record-field` that is in a stylesheet already is not changed.

**The import of a cover from Word** reads it with the other spacing of a style.

<!-- keimeno: #akt6wj8b8z -->
## Consequences

- One more property, that a reader of a stylesheet knows from Word.
- It works in the list styles too: a list can stand close together with space after its last item.

<!-- keimeno: #3cxn97s7bs -->
## Alternatives considered

- **Take the space off every line but the last in the build.** No new property, but it would only serve properties of records, and be direct formatting in the DOCX.
- **A second style for the last line.** The author would have two styles to keep equal.
- **Call it `contextual-spacing`**, after the name in the DOCX. It does not say what it does.

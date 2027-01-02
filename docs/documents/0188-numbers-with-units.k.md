---
keimeno-format: 1
title: "Numbers with units"
type: "adr"
decided: "2026-12-25"
items:
  - "B-431"
number: "0188"
packages:
  - "core"
  - "format"
  - "css"
  - "export-docx"
  - "editor"
  - "vscode"
refines:
  - "0108"
  - "0111"
  - "0145"
  - "0154"
status: "Accepted"
summary: "A number field may have a `unit` and a number of `decimals`; the data holds the plain number, and a column is drawn with its decimal marks in line and its unit in the header or after each value."
topic: "Format and domain"
---

<!-- keimeno: #ncx0th6xa0 -->
# Numbers with units

B-431. Refines ADR 0108 (the types of fields), ADR 0111 (how a value is written), ADR 0145 (types guessed from a column) and ADR 0154, which aligns a column of numbers right.

<!-- keimeno: #8g8x6cda97 -->
## Context

A column of measures or amounts reads well when the decimal marks stand in line. In Word an author sets a decimal tab by hand in each column. In Stanza numbers are aligned right, so `12.5` and `0.125` are not in line, and a unit can only be part of the label or make the value a text, which does not sort as a number.

The spike (`spike-findings`, "Notes and numbers in Word") found one form that lines up in Word desktop, Word online and LibreOffice: aligned right, with figure spaces up to the longest fraction, then a zero-width no-break space, then the unit.

<!-- keimeno: #r0etggaxsq -->
## Decision

**A number field may have `unit` and `decimals`.**

```yaml
fields:
  mass: { type: number, unit: kg }
  price: { type: number, unit: EUR, decimals: 2 }
```

- **The data holds the plain number**, `12.5`, in a table, a section and a data file, so it sorts and other tools read it. Views and builds add the unit.
- **`decimals`** is the number of digits after the mark. A value with fewer is filled up with zeros, `12.50`. A value with more is a warning and is drawn whole; Stanza never rounds.
- **Without `decimals`** each value keeps the digits it has, and the column is padded so that the decimal marks are in line.

**Where the unit is drawn is a choice of the stylesheet**, for all columns: `values: { unit: header }`, the default, writes "Mass (kg)" once in the header; `value` writes it after each value. Where there is no column, such as in a key-value view, a form or the properties of a record, it always follows the value. A no-break space stands before it, except before `%` and `°`.

**In the editor** the padding and the unit are drawn beside the number, not in it: the cell holds `12.5`, and the cursor does not stop in what is drawn. "12.5 kg" typed in such a cell becomes `12.5`. Another unit is reported as a value that does not fit, and is not converted.

**The column menu guesses it.** A column whose values all are a number and the same word, such as "12.5 kg", is offered as a number with that unit.

**The rows written under a view** (ADR 0120) have the unit where the view has it, and no padding.

<!-- keimeno: #92gtcqcsne -->
## Consequences

- The decimal marks line up in every column of a number field, also without a unit. A column of whole numbers looks as today.
- Word online marks some of the padded values as a spacing mistake, on the screen only.
- Text copied from the DOCX has the padding in it.
- A screen reader was not tried in the spike; it is part of building this.

<!-- keimeno: #ertp7g5ec8 -->
## Alternatives considered

- **A decimal tab in each cell.** It needs a position measured for each column, and the text would shift when Word changes the column width.
- **The unit in the data.** "12.5 kg" would be a text to every other tool, and each value could have a unit of its own.
- **Converting units.** It needs a table of units and rounds. The author writes the number in the unit of the column.
- **A currency sign before the amount.** Left for later; `unit: EUR` works now.

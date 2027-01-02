---
keimeno-format: 1
title: "Subscript and superscript"
type: "adr"
decided: "2027-01-02"
items:
  - "B-490"
number: "0213"
packages:
  - "core"
  - "format"
  - "css"
  - "export-docx"
  - "import-docx"
  - "editor"
  - "vscode"
refines:
  - "0001"
  - "0005"
  - "0167"
status: "Accepted"
summary: "Subscript and superscript are marks of the dialect, written `<sub>` and `<sup>`; no stylesheet declares or changes them."
topic: "Format and domain"
---

<!-- keimeno: #gqvtwp1csq -->
# Subscript and superscript

B-490. Refines ADR 0001, which reports all inline HTML but a character style, ADR 0005, for the order of the marks, and ADR 0167, for the menu of the character styles.

<!-- keimeno: #gsyvpccdrf -->
## Context

The 2 in H₂O and in m² is part of what the text says: without it the text says something else. Stanza has no way to write it. A character style would hide the meaning in a stylesheet, and a Word import drops it. Unicode has small digits, but few letters, and not every font has them.

Markdown has no syntax for it. Pandoc writes `H~2~O` and `m^2^`. GitHub shows the first as struck through and the second as typed.

<!-- keimeno: #0eyw13kr40 -->
## Decision

- **In the file:** `H<sub>2</sub>O` and `m<sup>2</sup>`. These are the only forms, and GitHub shows them as meant. This adds two tags to the inline HTML that the dialect reads.
- **They are marks, and content.** Every style takes them, and a stylesheet neither declares nor changes them. They go with the other marks; in canonical order they come after emphasis and before code.
- **Text is one or the other.** One inside the other is reported as `nested-script`, and the inner one is dropped.
- **In Word** they are Word's own subscript and superscript, in the generated character style of the run, as for the other marks. Import reads them back, from a run or from its character style.
- **In the editor** they are the first two entries of the menu **Aa**, which is then always there, with the character styles of the project under them. The keys are Ctrl+Shift+, for subscript and Ctrl+Shift+. for superscript: on many keyboards `<` and `>`.
- **Pasted text** keeps them, from Word, Google Docs and web pages.

The format number stays as it is: 0.9 is the first version with these formats (ADR 0209).

<!-- keimeno: #jwf82h70bk -->
## Consequences

- A formula of one line can be written. Real mathematics, with fractions and roots, stays out.
- Small digits of Unicode that an author types stay as they are.
- An entry of a table of contents and a file name have the plain text, H2O, as they have for bold.

<!-- keimeno: #19njcfcd48 -->
## Alternatives considered

- **`^2^` and `~2~`, as in Pandoc.** Shorter to type, but wrong on GitHub, and a `~` or `^` in ordinary text would need an escape.
- **Two reserved character styles.** No new syntax, but the meaning would go with the stylesheet.
- **Unicode characters only.** No letters such as the i of xᵢ in many fonts, and a search for H2O does not find it.
- **The keys of Word, Ctrl+= and Ctrl+Shift+=.** In VS Code they make everything larger, which some people need.
- **The keys of Google Docs, Ctrl+, and Ctrl+..** The first opens the settings of VS Code, and the second opens a hint in the Stanza editor.

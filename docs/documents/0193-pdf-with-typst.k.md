---
keimeno-format: 1
title: "PDF with Typst"
type: "adr"
decided: "2026-12-26"
items:
  - "B-159"
number: "0193"
packages:
  - "core"
  - "project"
  - "cli"
  - "vscode"
refines:
  - "0002"
status: "Accepted"
summary: "A build can write a PDF next to the DOCX, laid out by Typst as a WebAssembly library, from the same model and stylesheet, with the fonts embedded and the same bytes for the same input."
topic: "Project and CLI"
---

<!-- keimeno: #dj21yc80a9 -->
# PDF with Typst

B-159. Refines ADR 0002, which rules out a Typst program as a dependency; a library that comes with Stanza is not one. What was tried is in `spike-findings`, "PDF with Typst".

<!-- keimeno: #sy7jwakb3c -->
## Context

Readers who do not review want a file that looks the same everywhere. Today an author exports the DOCX and saves it as PDF in Word, by hand, with a date of its own in each file. The product vision has PDF as the second output.

A PDF needs what a DOCX leaves to Word: lines, pages and page numbers. So Stanza needs something that lays out text. It must work offline, need no other program, have a permissive licence, and give the same bytes for the same input.

<!-- keimeno: #ef8afgpz3h -->
## Decision

**A package `export-pdf` writes a Typst source from the document model and compiles it in the process.** The compiler is Typst as WebAssembly (`typst-ts-web-compiler`, Apache-2.0), at an exact version. Typst stays inside the package, as the `docx` library does in `export-docx`. The author never sees or writes Typst.

- **The same rule as for DOCX:** Stanza computes heading numbers, caption numbers and references, and writes them as text. Typst computes only what depends on pages, so the table of contents has its page numbers at once.
- **The same stylesheet.** There are no settings for PDF alone. What Typst cannot draw as Word does is written down as a difference.
- **Which outputs** a project builds is a line in `stanza.yaml`, `outputs: [docx, pdf]`, with `docx` when left out. `stanza build --output pdf` takes one. The editor has Export PDF beside Export DOCX.
- **Fonts are embedded,** so the build needs their files. It looks in `fonts/` of the project, then on the machine. A font that is not found is an error that names it, not a silent replacement. A project that wants the same bytes on every machine keeps its fonts in `fonts/`.
- **The date in the file** is the timestamp of the build, never the clock.
- **The PDF is tagged,** with the title, the language and alt texts. PDF/A and PDF/UA are for later.
- **Review stays with the DOCX.** Comments in a PDF are not read back.

**Order of work.** First the real documents of `examples/`, with a cover, a header and long tables, are put next to their DOCX. That shows which differences are left before the rest is built.

<!-- keimeno: #xkszeg553b -->
## Consequences

- Pages break at other places than in Word. A page number quoted from one is not right for the other.
- Two exporters must draw each new feature.
- The compiler is 28 MB, about 11 MB compressed, and the built extension is 20 MB now. It is loaded only for a PDF.
- The WebAssembly build is kept by a small project beside Typst. If it stops, Stanza builds it from Typst itself, or stays at its last version.

<!-- keimeno: #hm6zy5aawc -->
## Alternatives considered

- **Print with an installed browser,** as `stanza diagrams` draws. It reuses the CSS and adds nothing to the download, but the pages depend on the version of the browser, and a build would need one.
- **Convert the DOCX with Word or LibreOffice.** The pages are those of Word, but it needs that program on every build machine.
- **A PDF library with a layout of our own.** Small, but line breaking, tables over pages and tagging would be ours to write.

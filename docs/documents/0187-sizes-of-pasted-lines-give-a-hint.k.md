---
keimeno-format: 1
title: "Sizes of pasted lines give a hint"
type: "adr"
decided: "2026-12-25"
items:
  - "B-376"
number: "0187"
packages:
  - "core"
  - "editor"
  - "vscode"
refines:
  - "0023"
  - "0132"
status: "Accepted"
summary: "A pasted line that is larger than the text around it gets the hint \"Make heading\", with a level from its size; the size itself still does not reach the document."
topic: "Editor"
---

<!-- keimeno: #8tzgqc8dhw -->
# Sizes of pasted lines give a hint

B-376. Refines ADR 0023, which drops the sizes of pasted text before anything reads them, and ADR 0132, whose hint for a bold line sees only the document.

<!-- keimeno: #9zgeqddrwb -->
## Context

In text from Word or a web page, a title is often a line in larger letters, with no heading style. The size is the best sign that it is a title, but the paste drops it. So a title that is not bold gets no hint, and two bold titles of different sizes are offered as if they were alike.

<!-- keimeno: #f7qf2stf08 -->
## Decision

**The sizes of a paste are read before it is cleaned, only for hints.** A paragraph whose letters all have one size, at least 15% larger than most of the text pasted with it, is a larger line. When it has no style, is no longer than 200 characters and does not end as a sentence, it gets the hint "Make heading", in place of the hint for a bold line.

- **The size gives the level.** The largest size in the paste is one level below the heading above it, the next size one lower, and so on. When the paste has headings of its own, the level is one below the heading above the line, as for a bold line.
- **Nothing is written into the document.** ADR 0023 stays as it is: no size reaches the text. The editor remembers the larger lines by their text, in memory, until it is closed. A line whose text is changed loses this hint.
- **Sizes in points and pixels count**, on the text or in the style sheet that Word sends along. When a paste does not say how large the text around a line is, there is no hint, as for a line pasted alone.

<!-- keimeno: #1xjyp29fem -->
## Consequences

- A report pasted from Word without heading styles gets a hint per title, at the right level.
- `stanza hints` cannot give this hint, since a file has no sizes.
- An introduction in larger letters gets none, because it ends as a sentence. A larger line that is no title, such as a slogan, does; it is dismissed as any other hint.

<!-- keimeno: #pg3e6rdw4k -->
## Alternatives considered

- **Keep the size as an attribute of the paragraph in the editor.** It would survive a change of the text, but the document in the editor would hold something that the file does not.
- **Make the heading at once.** A larger line is a guess, as a bold one is (ADR 0132).

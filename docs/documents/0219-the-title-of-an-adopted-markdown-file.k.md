---
keimeno-format: 1
title: "The title of an adopted Markdown file"
type: "adr"
decided: "2027-01-02"
items:
  - "B-540"
number: "0219"
packages:
  - "format"
  - "project"
refines:
  - "0060"
status: "Accepted"
summary: "An adopted Markdown file takes its title from its first heading, which leaves the text where the page shows the title already."
topic: "Project and CLI"
---

<!-- keimeno: #3gq5616bkp -->
# The title of an adopted Markdown file

B-540. Refines ADR 0060, which takes the title from the front matter, else from the name of the file.

<!-- keimeno: #58jysjavc5 -->
## Context

Most Markdown files have no front matter and start with their title as a heading. `plan.md` with `# Project plan` became a document called "plan". A page template with a title block or a cover shows the title (ADR 0144), so the page said "plan" and under it "Project plan". A new document has no title heading there either (ADR 0147).

The other headings of such a file are at level 2 and deeper. Without the title above them, the document would start at level 2, and its numbers would start at 0.1.

<!-- keimeno: #06tr5q55nm -->
## Decision

- **The title is that of the front matter, else the first heading, else the name of the file.** The heading counts when it is at level 1 and no other content stands before it. The name of the new file still comes from the name of the Markdown file.
- **The heading leaves the text when the page shows the title and the heading says the same.** The page template is the one a new document gets: the project's default, else `page`. Where the page shows no title, or the front matter has another one, the heading stays.
- **The headings under it then go up a level, when it was the only one at level 1.** With more at level 1, no heading moves.
- **The report says each of these**, as information.

<!-- keimeno: #6nd6kkw43y -->
## Consequences

- The title is printed once, and the document starts at level 1.
- An author who chooses a page template without a title later has no title on the page, as with a new document; the check `no-title-matter` says so.
- The original file is not changed, as before.

<!-- keimeno: #pfcm68v66e -->
## Alternatives considered

- **Keep the heading and let the hint "Make this the document's title" remove it.** The hint leaves the levels as they are, and everyone who adopts a file would have to use it.
- **Always take the heading out.** Without a title block or a cover, the title would be nowhere on the page.

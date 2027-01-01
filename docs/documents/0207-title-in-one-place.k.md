---
keimeno-format: 1
title: "The title of a layout is set in one place"
type: "adr"
decided: "2027-01-01"
items:
  - "B-556"
number: "0207"
packages:
  - "vscode"
refines:
  - "0096"
  - "0100"
  - "0107"
status: "Accepted"
summary: "Page layout has two parts, Title and Pages; Title asks where the title shows, and holds the cover and the title block together."
topic: "VS Code extension"
---

<!-- keimeno: #vwcj61gyzc -->
# The title of a layout is set in one place

B-556. Refines ADR 0096, which divides a page layout into Cover page and Body pages, ADR 0100, whose presets make a cover, and ADR 0107, which took those parts over.

<!-- keimeno: #8n66ek4mdr -->
## Context

The cover and the title block answer one question, where a reader sees the title. They are in two views, and the title block is the last group of the second, under the header and footer. A layout without a cover shows an empty desk. A preset adds a cover and leaves the title block, so the title is printed twice without being asked for.

<!-- keimeno: #dyt7p9xpbn -->
## Decision

**Page layout has the parts Title and Pages.** Pages holds the size, the margins, the header and the footer.

**Title starts with the question "Where does the title show?"**: on a cover page, at the top of the first page, on both, or nowhere. The answer is read from the stylesheet: a layout with a `cover`, a `title-block`, both or neither. Nothing new is stored.

- An answer that adds a cover starts it from the classic preset. One that adds a title block writes that of ADR 0144.
- An answer that removes one asks first, and says what goes, as in ADR 0096.
- Nowhere shows the check `no-title-matter` in its own words.

**The settings of each follow the question**, the cover first. The kinds of cover, its margins and its background are under More, since a preset sets them.

**The preview shows the cover page and the first page side by side**, or one under the other in a narrow window. Without a cover, its place offers Add a cover page.

**From a document**, the cover and the title block have a link Edit layout in the Properties tab, which opens this view at the layout of the document.

<!-- keimeno: #mc7jtavjq1 -->
## Consequences

- A cover from a preset no longer repeats the title, unless the author chooses both.
- The layout `page-cover` of a new project has both, as ADR 0144 decided, and shows as such.
- Adding and removing layouts (B-526) and importing a cover (B-527) are designed into this view.

<!-- keimeno: #p07cz4qdh0 -->
## Alternatives considered

- **The title block under Cover page.** The cover page has no title block, so the name would be wrong.
- **One view with everything.** The panel already has more settings than fit, and the header and footer are another question.

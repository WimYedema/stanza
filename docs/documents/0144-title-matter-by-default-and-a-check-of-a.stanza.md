---
stanza-format: 1
title: "Title matter by default, and a check of a template without it"
type: "adr"
items:
  - "B-425"
  - "B-429"
number: "0144"
packages:
  - "core"
  - "format"
  - "project"
  - "vscode"
refines:
  - "0042"
  - "0090"
  - "0130"
status: "Proposed"
summary: "The stylesheet of a new project has a title block and a template with a cover; a page template with neither gets the stylesheet check `no-title-matter`, which a template can suppress with a reason."
topic: "Stylesheet and pages"
---

<!-- stanza: #frwps6kkwz -->
# Title matter by default, and a check of a template without it

Backlog items B-425 and B-429, for release 0.7.0. Refines ADR 0042 (starting a project), whose default stylesheet has no cover and no second template, ADR 0090 (the title block) and ADR 0130 (checks of how a stylesheet looks). The product owner decided on 2026-12-16 that most documents have a title, so a new project starts with one, and that a template without title matter gets a warning. The product owner chose on 2026-12-16 that the template with a cover is in the default stylesheet, since it is easier to take away what is there than to find what is not, and that the authors' line is left out when there are no authors.

<!-- stanza: #58xffdyzhx -->
## Context

The first document of a new project has no title on its page and no cover: the default stylesheet has one A4 template with a header and a footer. The title is in the front matter and in the header, and nowhere an author looks first. ADR 0143 makes the title block the place to write it, which helps only where a template has one.

<!-- stanza: #8303qpsn9t -->
## Decision

<!-- stanza: #9frfj10xky -->
### The default stylesheet

- Two paragraph styles, `title` and `title-meta`, based on `body`: the title larger and in the heading colour, the line under it in the muted colour.
- The template `page` gets a title block: the title in `title`, and the authors in `title-meta`. When B-29 gives a build date and a version, they join the authors' line.
- A second template, `page-cover`, is `page` with the classic cover of ADR 0100 and the same title block, so a document gets a cover by choosing that template in its properties.
- New documents keep `page` as their template.
- The authors' line is left out of the build when the document has no authors, as ADR 0090 leaves out a paragraph without text. In the editor its placeholder, "Authors", is the hint that it can be filled (ADR 0143); there is no hint of its own.

<!-- stanza: #pgvresgz3n -->
### The check

- `no-title-matter`, a stylesheet check of ADR 0130 at the level `warning`: a page template with neither a `title-block` nor a `cover`. Its path is `page-templates.<name>`, so the style editor shows it on the template, and its message says that documents on this template show their title nowhere on the page.
- The style editor offers "Add title block" there: it writes the title block of the default stylesheet into the template, with the styles `title` and `title-meta` where the stylesheet does not have them, as a cover preset adds what it uses (ADR 0100).
- A page template may suppress a check with `suppress`, a map of codes to reasons, as a style can (ADR 0130), for a template that is right without title matter, such as a form. A letter is not such a template: its title is its subject line, which its title block shows as "Subject: …".

<!-- stanza: #635pawxfjf -->
## Consequences

- A new project shows a title on its first page, and an author who has not found the properties sees where to type it (ADR 0143).
- Stylesheets of existing projects and the examples without title matter get a warning until a title block is added or the check is suppressed; the examples are brought in line in the same change.
- Every page template gets the key `suppress`.

<!-- stanza: #01xh9askeb -->
## Alternatives considered

- **A cover by default.** A cover is a page of its own, which most short documents do not want; it is one choice of template away.
- **An error.** A template without title matter can be right; it is a matter of the house style.

<!-- stanza: #tq567e4yh1 -->
## Open point for the product owner

1. No hint of its own for an empty authors' line, since the placeholder in the title block is one where the author looks? Proposed: none.

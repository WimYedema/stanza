---
keimeno-format: 1
title: "Word files are open by default"
type: "adr"
decided: "2026-12-31"
items:
  - "B-538"
number: "0210"
packages:
  - "core"
  - "export-docx"
  - "project"
  - "cli"
refines:
  - "0085"
status: "Accepted"
summary: "Without `review-protection` in the project file a DOCX is not protected, so that reviewers can comment in Word for the web."
topic: "DOCX export"
---

<!-- keimeno: #8xvqxqfjjx -->
# Word files are open by default

B-538. Refines ADR 0085, which made the protection a setting and kept it on for a project that does not set it.

<!-- keimeno: #ckvgras21e -->
## Context

Word for the web opens a protected document read-only, so nobody can comment on it there (ADR 0085). Review through SharePoint in the browser is the round that Stanza puts first, and with the default of ADR 0085 it fails until the author finds a setting in the project file. ADR 0085 kept that default because of what existing projects send to reviewers who use Word on the desktop. Release 0.9 is the last one that can change such a default easily, and the product owner chose a file that can be written to.

<!-- keimeno: #cb91ce1pg6 -->
## Decision

- **Absent means `none`.** A project without `review-protection` exports DOCX files without protection: in a build, on save, with Open in Word and when a document is sent for review.
- **`comments` stays,** as the choice of a project whose reviewers all use Word on the desktop. `--protection` overrides the project file for one build, as before.
- **The project file is not changed.** Stanza does not write the setting into existing projects, and the format number stays the same.

<!-- keimeno: #xj0trqz075 -->
## Consequences

- Reviewers can comment in the browser without any setting.
- Reviewers can also change the text, by mistake or on purpose. The pull lists those changes and applies none (ADR 0084).
- A project that relied on the default gets files without protection after the update. The changelog says so, and says which line keeps the protection.

<!-- keimeno: #m4t8w2rk6p -->
## Alternatives considered

- **Writing `review-protection: comments` into existing projects.** It keeps what they had, and with it the fault: comments in the browser stay impossible without a word about why.
- **Protection by destination,** open for a review folder and protected elsewhere. A file in `build/` is often put in SharePoint by hand, and would then fail.

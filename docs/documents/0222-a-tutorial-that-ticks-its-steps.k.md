---
keimeno-format: 1
title: "A tutorial that ticks its steps"
type: "adr"
decided: "2027-01-02"
items:
  - "B-550"
number: "0222"
packages:
  - "vscode"
refines:
  - "0196"
status: "Accepted"
summary: "The tutorial is a small project that Stanza writes in a folder of its own; the editor reads from the document which steps are done, and writes nothing about it."
topic: "VS Code extension"
---

<!-- keimeno: #nf4wjwsd98 -->
# A tutorial that ticks its steps

B-550. Refines ADR 0196, which has New Document and New Project as the ways to start. The screens and the steps are in `design-tutorial`.

<!-- keimeno: #k96bwqx51a -->
## Context

Someone new needs to do a few things in Stanza before the idea is clear: looks come from a stylesheet, numbers and references follow. Reading about it does not show that. The tutorial is a document that the reader changes. The reader has to know whether a step worked, and must be able to break everything without harm to their own work.

<!-- keimeno: #cy67ak1bcq -->
## Decision

- **The tutorial is an ordinary project** that comes with the extension. **Stanza: Open Tutorial** writes it into a new folder, `Stanza tutorial`, and opens it. It is never written into a folder that has something in it.
- **A step is done when its result is there.** The editor knows the steps by the IDs of their headings, and looks at the document and the stylesheet as they are. Undo takes a tick away again.
- **Nothing about the progress is written in a file.** The ticks and the bar are drawn by the editor, as comments and hints are, and are not in the Word file. One thing cannot be read from the files, that the Word file was opened. VS Code remembers that for the folder.
- **Nothing is sent.** What a reader does in the tutorial stays on the computer. Feedback is a link that the reader chooses to follow.

<!-- keimeno: #ttznpps1hs -->
## Consequences

- The format and the command line do not change. Without the extension, the tutorial is a document that says what to do and what to expect.
- The IDs of the steps are part of the extension. A test does each step and looks at its tick.
- A reader who reaches the result in another way than the text says gets the tick too.

<!-- keimeno: #etz8m2wm5z -->
## Alternatives considered

- **Only the text, with what to expect under each step.** Less to build, and it is what remains without the extension. But someone new does not know whether a small difference matters.
- **Check boxes in the document.** The reader would tick them by hand, or Stanza would write in the file unasked (principle 17).
- **A walkthrough of VS Code with all steps.** It has ticks, but it stands in a tab of its own, apart from the document, and knows which command was run and not what is on the page.

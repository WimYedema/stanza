---
keimeno-format: 1
title: "Pinch zoom follows the pinch"
type: "adr"
decided: "2026-12-23"
items:
  - "B-453"
number: "0169"
packages:
  - "vscode"
refines:
  - "0156"
status: "Accepted"
summary: "A pinch on a touchpad or a touchscreen zooms the page as the fingers move, about the point between them, and settles on the nearest step of the zoom when it ends; a notch of the wheel still takes one step."
topic: "VS Code extension"
---

<!-- keimeno: #rxhgdfqvca -->
# Pinch zoom follows the pinch

Backlog item B-453, found by T-17. Refines ADR 0156, under which a pinch on a touchpad adds up its small events and takes a step each time they pass 50, and a touchscreen does nothing.

<!-- keimeno: #1qgc804fay -->
## Context

A pinch by steps comes late and in jumps: nothing happens, then the page jumps 25%. In image viewers and browsers the page follows the fingers. On a touchscreen the webview gets a pinch as two pointers, not as Ctrl and the wheel, and Stanza does not listen for it.

<!-- keimeno: #6s6r0kt625 -->
## Decision

- **A notch of the wheel** with Ctrl, an event of 50 pixels or more, still takes one step of Zoom In or Zoom Out, as in ADR 0156.
- **A pinch on a touchpad,** which comes as Ctrl and the wheel in events of less than 50 pixels, zooms the page by each event as it comes, about the point under the pointer.
- **A pinch on a touchscreen,** two fingers on the page, zooms the page by how far the fingers are apart, about the point between them.
- The page follows the pinch between the smallest and the largest step, 50% and 200%. When no event has come for 200 ms, or the fingers are lifted, the zoom settles on the nearest step. The feedback is at once: the page moves with the fingers, and the status bar shows the zoom as it changes, such as 137%, then the step it settles on.
- Fit width ends with a pinch, as before. One finger still scrolls and selects as before.

<!-- keimeno: #v2z7ffrtxe -->
## Consequences

- The zoom kept for the person is always a step, so the status bar, the commands and the kept state need nothing new.
- At the end of a pinch the page moves a little, to the step; the point between the fingers stays where it is.
- The two fingers' pinch is the webview's own: the page asks the browser not to zoom it (`touch-action: pan-x pan-y`), so VS Code's window does not zoom either.

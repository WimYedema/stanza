---
keimeno-format: 1
title: "Ctrl and the mouse wheel zoom the page"
type: "adr"
decided: "2026-12-17"
items:
  - "B-418"
number: "0156"
packages:
  - "vscode"
refines:
  - "0106"
status: "Accepted"
summary: "Ctrl and the mouse wheel, and a pinch on a touchpad, zoom the page of the document editor by the steps of Zoom In and Zoom Out, about the point under the pointer."
topic: "VS Code extension"
---

<!-- keimeno: #a953ewzxkb -->
# Ctrl and the mouse wheel zoom the page

Backlog item B-418, GitHub issue #45. Refines ADR 0106, which zooms the page with commands and the status bar only. Decided with the product owner on 2026-12-17.

<!-- keimeno: #0hygc960tb -->
## Context

In most editors and viewers Ctrl and the mouse wheel zoom, and so does a pinch on a touchpad. In the document editor they zoom VS Code's whole window, which the webview does not get as a zoom of its page, or do nothing. The webview gets both as a `wheel` event with `ctrlKey` set.

<!-- keimeno: #kz7jerrq0c -->
## Decision

A `wheel` event with Ctrl (Cmd on a Mac is not used, as in browsers) over the page of the document editor zooms the page and is not passed on, so VS Code does not zoom the window. Each notch goes one step of Zoom In or Zoom Out (ADR 0106). A pinch gives many small events: their `deltaY` is added up, and a step is taken each time it passes 50, so a slow pinch zooms as smoothly as the steps allow. The point under the pointer stays where it is on the screen. The zoom is the same one the status bar shows, kept per person as before, and Fit width ends when the page is zoomed this way. The style editor and the data editor do not zoom.

<!-- keimeno: #01s32m2q6k -->
## Consequences

- Ctrl and the wheel no longer zoom VS Code's window while the pointer is over the page; outside the page, they do as before.
- A touchpad that sends a pinch as Ctrl and the wheel zooms the page, which is what the issue asked for.

---
keimeno-format: 2
title: "Caching the Build Index"
date: "2026-11-25"
document-number: "TN-042"
reviewers:
  - "Storage Team"
  - "Build Team"
status: "Draft"
subtitle: "Design and measurements"
---

<!-- keimeno: #tm4cg3402b -->
# Summary

This example shows a cover grid: the logo sits beside the document number and date at the top, the title runs across both columns low on the page, and the table of authors sits beside the status and classification at the bottom. The areas in the stylesheet are a small picture of the page.

```keimeno-toc
depth: 2
```

```keimeno-toc
of: figures
```

<!-- keimeno: #3wqkf1w6pv -->
# Design

The index is rebuilt only for the documents that changed since the last build, as ![figure](keimeno:number:5v4enh4628) shows; ![table](keimeno:number:a468bze14f) in section ![number](keimeno:number:r8e2ppv104) has the times.

<!-- keimeno: #5v4enh4628 -->
![Three boxes in a row joined by arrows: the documents, the cache, which is shaded, and the index](../assets/index-cache.png)

<!-- keimeno: .caption -->
Only the documents that changed pass through the cache to the index.

<!-- keimeno: #xn4k5rtzpq -->
## When a document is read again

A build asks the cache for each document, as ![figure](keimeno:number:k3w7d2m9qa) shows: only a document whose text changed since the last build is read and parsed again.

<!-- keimeno: #k3w7d2m9qa alt="A document whose hash is in the cache is taken from it; one whose hash is not is parsed, stored in the cache and then taken into the index." -->
```mermaid
flowchart LR
  A[Document] --> B{Hash in the cache?}
  B -->|yes| C[Take the cached entry]
  B -->|no| D[Parse the document]
  D --> E[Store it in the cache]
  C --> F[Index]
  E --> F
```

<!-- keimeno: .caption -->
How a build decides whether to parse a document again.

<!-- keimeno: #r8e2ppv104 -->
## Measurements

<!-- keimeno: #a468bze14f -->
| Project | Before | After |
| --- | --- | --- |
| Small | 1.2 s | 0.3 s |
| Large | 14 s | 2.1 s |

<!-- keimeno: .caption -->
Build times before and after the cache.

---
keimeno-format: 2
title: "Diagrams"
---

<!-- keimeno: #p4c8w2m7ra alt="An order goes from placed to paid to shipped; a cancelled order ends." -->
```mermaid
stateDiagram-v2
  [*] --> Placed
  Placed --> Paid
  Paid --> Shipped
  Placed --> Cancelled
  Shipped --> [*]
```

<!-- keimeno: .caption -->
The states of an order.

<!-- keimeno: #b3n9x2k7qd size="half" decorative="true" -->
```mermaid
flowchart LR
  A["Say &quot;hi&quot;"] --> B
```

- A Mermaid fence in a list item is code:

  ```mermaid
  flowchart LR
  ```

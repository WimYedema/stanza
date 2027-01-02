import { describe, expect, it } from 'vitest';
import { parseDocument } from './parse.js';
import { planRecordSetup } from './record-sections.js';
import { serializeDocument } from './serialize.js';

/** Create data set (ADR 0127): what it does to the document it starts from. */

const source = `---
keimeno-format: 1
title: Plans
---

# Plans

## T-2: Paint the shed

- size: M
- owner: Ann

The north wall first.

## Fix the gate

- size: S
- due: 2026-12-01

## Mow the lawn

- number: T-7

## Sweep the path
`;

const plan = (prefix = 'T-') =>
  planRecordSetup(parseDocument(source).document, { name: 'plans', level: 2, prefix });

describe('planRecordSetup', () => {
  it('names the type and gives the next keys to headings without one', () => {
    const result = plan();
    expect(result.headings).toBe(4);
    expect(result.keys).toEqual(['T-8', 'T-9']);
    const text = serializeDocument(result.document);
    expect(text).toContain('type: "plans"');
    expect(text).toContain('## T-2: Paint the shed');
    expect(text).toContain('## T-8: Fix the gate');
    // The key in the list stays there; stanza format moves it.
    expect(text).toContain('## Mow the lawn');
    expect(text).toContain('## T-9: Sweep the path');
    expect(text).toContain('# Plans\n');
  });

  it('finds the fields that the lists name, in the order they come', () => {
    expect(plan().fields).toEqual(['size', 'owner', 'due']);
  });

  it('starts the sequence at 1 when no heading has a key of the prefix', () => {
    expect(plan('P-').keys).toEqual(['P-1', 'P-2']);
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import type { RecordType } from '@stanza/core';
import { addTableColumn } from './project-edits.js';
import { reset, world } from './vscode-fake.testing.js';

vi.mock('vscode', async () => {
  const fake = await import('./vscode-fake.testing.js');
  return fake.createFakeVscode();
});

const ROOT = '/w/p';
const root = vscode.Uri.file(ROOT);
const PROJECT = 'stanza-format: 1\nstylesheet: styles/default.yaml\n';
const TYPE = 'label: Pump\nfields:\n  name: { type: text }\n  flow: { type: number }\n';

const TEXT = `---
stanza-format: 1
title: "Pumps"
---

<!-- stanza: #aaaaaaaaa1 type="pump" -->
| Name | Flow | key |
| --- | --- | --- |
| P1 | 4 | k1 |
`;

const PUMP: RecordType = {
  name: 'pump',
  label: 'Pump',
  fields: [
    { name: 'name', label: 'Name', type: { kind: 'text' }, required: false },
    { name: 'flow', label: 'Flow', type: { kind: 'number' }, required: false },
  ],
};

/** The document as its editor has it, which the change applies to. */
const edited = () => {
  let text = TEXT;
  return {
    text: () => text,
    apply: (next: string) => {
      text = next;
      return Promise.resolve(true);
    },
  };
};

const place = { table: 'aaaaaaaaa1', column: 2 };
const undone = () => Promise.resolve();

beforeEach(() => {
  reset(
    { [`${ROOT}/stanza.yaml`]: PROJECT, [`${ROOT}/types/pump.yaml`]: TYPE },
    `${ROOT}/documents/pumps.stanza.md`,
    TEXT,
  );
});

describe('+ Column on a table of data (ADR 0160)', () => {
  it('adds the property to the type and the column to the table, and says so', async () => {
    const document = edited();
    expect(await addTableColumn(root, document, place, PUMP, undefined, undone)).toBe(true);
    expect(world.files.get(`${ROOT}/types/pump.yaml`)).toMatch(
      /flow: \{ type: number \}\n {2}new-column:/,
    );
    expect(document.text()).toContain('| Name | Flow | New column | key |');
    expect(world.infos.at(-1)).toMatch(/added the property New column to Pump/);
  });

  it('changes nothing when the author cancels the question', async () => {
    const document = edited();
    const ask = vi.fn(() => Promise.resolve(false));
    expect(await addTableColumn(root, document, place, PUMP, ask, undone)).toBe(false);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(world.files.get(`${ROOT}/types/pump.yaml`)).toBe(TYPE);
    expect(document.text()).toBe(TEXT);
  });

  it('takes back both on Undo', async () => {
    world.infoChoice = 'Undo';
    const document = edited();
    const done = vi.fn(undone);
    expect(await addTableColumn(root, document, place, PUMP, undefined, done)).toBe(true);
    await vi.waitFor(() => {
      expect(done).toHaveBeenCalled();
    });
    expect(world.files.get(`${ROOT}/types/pump.yaml`)).toBe(TYPE);
    expect(document.text()).toBe(TEXT);
  });
});

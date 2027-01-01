import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import type { RecordType } from '@stanza/core';
import { addTableColumn, makeSectionData, type SectionTyping } from './project-edits.js';
import { FollowedEdit, type WrittenEdit } from './undone-files.js';
import { reset, world } from './vscode-fake.testing.js';

vi.mock('vscode', async () => {
  const fake = await import('./vscode-fake.testing.js');
  return fake.createFakeVscode();
});

const ROOT = '/w/p';
const root = vscode.Uri.file(ROOT);
const PROJECT = 'keimeno-format: 1\nstylesheet: styles/default.yaml\n';
const TYPE = 'label: Pump\nfields:\n  name: { type: text }\n  flow: { type: number }\n';

const TEXT = `---
keimeno-format: 1
title: "Pumps"
---

<!-- keimeno: #aaaaaaaaa1 type="pump" -->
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
const edited = (start = TEXT) => {
  let text = start;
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
const filed = ({ before, files }: WrittenEdit): FollowedEdit =>
  new FollowedEdit({
    root,
    files,
    undoes: (text) => text === before,
    needs: () => Promise.resolve(false),
    used: () => Promise.resolve(false),
  });

beforeEach(() => {
  reset(
    { [`${ROOT}/keimeno.yaml`]: PROJECT, [`${ROOT}/types/pump.yaml`]: TYPE },
    `${ROOT}/documents/pumps.k.md`,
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

describe('properties for the sections under a heading (ADR 0177)', () => {
  const NOTE = `---
keimeno-format: 1
title: "Note"
---

<!-- keimeno: #tt00000000 -->
# Note

<!-- keimeno: #rr00000000 -->
## Requirements

<!-- keimeno: #ff00000001 -->
### REQ-1: Single sign-on

<!-- keimeno: #ff00000002 -->
### Audit log
`;
  const typing: SectionTyping = {
    kind: 'new',
    name: 'requirements',
    label: 'Requirements',
    fields: [
      {
        name: 'priority',
        label: 'Priority',
        type: { kind: 'choice', values: ['high', 'low'] },
        required: false,
      },
    ],
    prefix: 'REQ-',
    property: 'priority',
    replacing: false,
  };
  const TYPE_FILE = `${ROOT}/types/requirements.yaml`;
  it('writes the type, the heading and the IDs, and says so', async () => {
    const document = edited(NOTE);
    expect(await makeSectionData(root, document, 'rr00000000', typing, undone, filed)).toBe(true);
    expect(document.text()).toContain('#rr00000000 records="requirements" -->\n## Requirements');
    expect(document.text()).toContain('### REQ-2: Audit log');
    const written = world.files.get(TYPE_FILE) ?? '';
    expect(written).toContain('label: Requirements');
    expect(written).toContain('key: number');
    expect(written).toMatch(/number:.*REQ-0/s);
    expect(written).toMatch(/title:[^]*priority:[^]*text:/);
    expect(world.infos.at(-1)).toBe(
      'Stanza: the 2 sections under "Requirements" have the property Priority now. Their type is in types/requirements.yaml, which is saved. New IDs: REQ-2.',
    );
  });

  it('takes back both files on Undo, and reads the project again', async () => {
    world.infoChoice = 'Undo';
    const document = edited(NOTE);
    const again = vi.fn(() => Promise.resolve());
    expect(await makeSectionData(root, document, 'rr00000000', typing, again, filed)).toBe(true);
    await vi.waitFor(() => {
      expect(again).toHaveBeenCalledTimes(1);
    });
    expect(document.text()).toBe(NOTE);
    expect(world.files.has(TYPE_FILE)).toBe(false);
  });

  it('writes only the document for a type that the project has, in a set of their own', async () => {
    const document = edited(NOTE.replace('REQ-1: ', ''));
    const pump: SectionTyping = { kind: 'existing', recordType: PUMP, set: 'pump-sections' };
    const before = [...world.files.keys()];
    expect(await makeSectionData(root, document, 'rr00000000', pump, undone, filed)).toBe(true);
    expect(document.text()).toContain('records="pump" set="pump-sections"');
    expect([...world.files.keys()]).toEqual(before);
    expect(world.infos.at(-1)).toBe(
      'Stanza: the 2 sections under "Requirements" have the properties of Pump now.',
    );
  });

  it('writes nothing for a heading that is gone, or whose sections have properties', async () => {
    const before = [...world.files.keys()];
    const made = NOTE.replace('keimeno-format: 1', 'keimeno-format: 3').replace(
      '#rr00000000 -->',
      '#rr00000000 records="pump" -->',
    );
    for (const [text, under, reason] of [
      [NOTE, 'nn00000000', /not in the document any more/],
      [made, 'rr00000000', /have properties already/],
    ] as const) {
      const document = edited(text);
      expect(await makeSectionData(root, document, under, typing, undone, filed)).toBe(false);
      expect(document.text()).toBe(text);
      expect(world.warnings.at(-1)).toMatch(reason);
    }
    expect([...world.files.keys()]).toEqual(before);
  });
});

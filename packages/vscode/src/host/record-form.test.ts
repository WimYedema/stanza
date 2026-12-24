import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import { loadProject } from '@stanza/project';
import { uriInProject, storageOf } from './project-files.js';
import { changeRecordForm, recordFormView } from './record-form.js';
import { reset, world } from './vscode-fake.testing.js';

vi.mock('vscode', async () => {
  const fake = await import('./vscode-fake.testing.js');
  return fake.createFakeVscode();
});

/** A table of data turned into sections by the host, with its references and Undo (ADR 0179). */

const ROOT = '/w/p';
const root = vscode.Uri.file(ROOT);
const PROJECT = `stanza-format: 1
stylesheet: styles/default.yaml
documents:
  - documents/risks.stanza.md
  - documents/note.stanza.md
`;
const TYPE = `label: Risk
key: id
fields:
  id: { type: text, label: ID }
  name: { type: text }
  measure: { type: text }
`;
const RISKS = `---
stanza-format: 1
title: "Risks"
---

<!-- stanza: #aa00000001 -->
# Risks

See [the first](#tt00000001/R-1).

<!-- stanza: #tt00000001 type="risk" -->
| ID | Name | Measure |
| --- | --- | --- |
| R-1 | Late | Order early. |
| R-2 | Fire |  |
`;
const NOTE = `---
stanza-format: 1
title: "Note"
---

See [it](#tt00000001/R-2) and [all](#tt00000001).
`;
const FILES = {
  [`${ROOT}/stanza.yaml`]: PROJECT,
  [`${ROOT}/styles/default.yaml`]: readFileSync(
    new URL('../../../../fixtures/example-project/styles/default.yaml', import.meta.url),
    'utf8',
  ),
  [`${ROOT}/types/risk.yaml`]: TYPE,
  [`${ROOT}/documents/risks.stanza.md`]: RISKS,
  [`${ROOT}/documents/note.stanza.md`]: NOTE,
};
const PATH = 'documents/risks.stanza.md';
const request = {
  into: 'sections',
  id: 'tt00000001',
  title: 'name',
  body: 'measure',
} as const;

const edited = (start = RISKS) => {
  let text = start;
  return {
    text: () => text,
    apply: (next: string) => {
      text = next;
      return Promise.resolve(true);
    },
  };
};
const project = () => loadProject(storageOf(root));
const note = (): string | undefined => world.files.get(`${ROOT}/documents/note.stanza.md`);
const done = () => Promise.resolve();

beforeEach(() => {
  reset(FILES, `${ROOT}/${PATH}`, RISKS);
});

describe('what the form shows', () => {
  it('is what would change, and nothing is written', async () => {
    expect(recordFormView(await project(), PATH, RISKS, request)).toMatchObject({
      into: 'sections',
      id: 'tt00000001',
      titles: [{ name: 'name', label: 'Name' }, { name: 'measure' }],
      title: 'name',
      body: 'measure',
      records: 2,
      references: 1,
      others: [{ path: 'documents/note.stanza.md', count: 1 }],
      heading: 'Risk',
      added: true,
      moved: 0,
      richer: 'measure',
    });
    expect(note()).toBe(NOTE);
  });

  it('is what is in the way, with the columns to choose from', async () => {
    const text = RISKS.replace('| Fire |', '|  |');
    expect(recordFormView(await project(), PATH, text, request)).toMatchObject({
      refused: 'Row 2 has no Name, which is its heading.',
      title: 'name',
    });
    expect(recordFormView(await project(), PATH, `${RISKS}\n\n* x\n`, request).refused).toBe(
      'Format the document first (Stanza: Format), so that only this changes.',
    );
  });
});

describe('a project that cannot be read', () => {
  it('changes nothing, as the references are not known', async () => {
    world.files.set(`${ROOT}/styles/default.yaml`, 'colour: red\n');
    expect(recordFormView(await project(), PATH, RISKS, request).refused).toContain(
      'The project could not be read',
    );
  });
});

describe('turning a table into sections', () => {
  it('changes the document, the type and the other document, and says so', async () => {
    const document = edited();
    expect(await changeRecordForm(root, await project(), PATH, document, request, done)).toBe(true);
    expect(world.warnings).toEqual([]);
    const text = document.text();
    expect(text).toContain('<!-- stanza: #tt00000001 records="risk" title="name" -->\n## Risk\n');
    expect(text).toMatch(/### R-1: Late\n\nOrder early\.\n/);
    const [, first, second] = [...text.matchAll(/#([0-9a-z]{10}) -->/g)].map((each) => each[1]);
    expect(text).toContain(`See [the first](#${first ?? ''}).`);
    expect(note()).toContain(`See [it](#${second ?? ''}) and [all](#tt00000001).`);
    expect(world.files.get(`${ROOT}/types/risk.yaml`)).toContain('measure: { type: rich-text }');
    expect(world.infos.at(-1)).toBe(
      'Stanza: "Risk" has 2 sections now, one for each row. The 2 references to them follow. Changed and saved types/risk.yaml and documents/note.stanza.md too.',
    );
  });

  it('does nothing while another document has unsaved changes', async () => {
    const loaded = await project();
    const other = (await vscode.workspace.openTextDocument(
      uriInProject(root, 'documents/note.stanza.md'),
    )) as unknown as { isDirty: boolean };
    other.isDirty = true;
    const document = edited();
    expect(await changeRecordForm(root, loaded, PATH, document, request, done)).toBe(false);
    expect(world.warnings.at(-1)).toBe(
      'Stanza: the table was not turned into sections. documents/note.stanza.md has references to them and changes that are not saved. Save or undo them first.',
    );
    expect(document.text()).toBe(RISKS);
    expect(world.files.get(`${ROOT}/types/risk.yaml`)).toBe(TYPE);
  });

  it('puts back what it wrote when the document cannot be changed', async () => {
    const document = { ...edited(), apply: () => Promise.resolve(false) };
    expect(await changeRecordForm(root, await project(), PATH, document, request, done)).toBe(
      false,
    );
    expect(note()).toBe(NOTE);
    expect(world.files.get(`${ROOT}/types/risk.yaml`)).toBe(TYPE);
  });

  it('takes back all of it on Undo', async () => {
    world.infoChoice = 'Undo';
    const document = edited();
    const undone = vi.fn(done);
    expect(await changeRecordForm(root, await project(), PATH, document, request, undone)).toBe(
      true,
    );
    await vi.waitFor(() => {
      expect(undone).toHaveBeenCalled();
    });
    expect(document.text()).toBe(RISKS);
    expect(note()).toBe(NOTE);
    expect(world.files.get(`${ROOT}/types/risk.yaml`)).toBe(TYPE);
  });
});

describe('turning sections into a table', () => {
  it('gives back the table, with the references', async () => {
    const document = edited();
    await changeRecordForm(root, await project(), PATH, document, request, done);
    world.files.set(`${ROOT}/${PATH}`, document.text());
    const again = { into: 'table', id: 'tt00000001' } as const;
    expect(await changeRecordForm(root, await project(), PATH, document, again, done)).toBe(true);
    expect(document.text()).toContain('| R-1 | Late | Order early. |');
    expect(document.text()).toContain('## Risk\n');
    expect(note()).toMatch(/See \[it\]\(#[0-9a-z]{10}\/R-2\) and \[all\]\(#tt00000001\)\./);
    expect(world.infos.at(-1)).toBe(
      'Stanza: the 2 sections are one table now. The 2 references to them follow. Changed and saved documents/note.stanza.md too.',
    );
  });
});

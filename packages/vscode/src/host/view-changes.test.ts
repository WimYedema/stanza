import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import type { HostMessage, RecordValueChange } from '../shared/protocol.js';
import { FRONT, PROJECT, files, open, posted, settled } from './editor-session.testing.js';
import { fromWebview, world } from './vscode-fake.testing.js';

vi.mock('vscode', async () => {
  const fake = await import('./vscode-fake.testing.js');
  return fake.createFakeVscode();
});

const DATA = `${PROJECT}record-types:
  risk:
    key: number
    fields:
      number: { type: text, required: true }
      status: { type: choice, values: [open, closed], required: true }
  action:
    key: number
    fields:
      number: { type: text, required: true }
      done: { type: yes-no }
data:
  risks: { source: 'data/risks.yaml', type: risk, owned: true }
`;
const RISKS = `- number: R-1
  status: open
- number: R-2
  status: closed
`;
const RISKS_FILE = '/w/p/data/risks.yaml';
const VIEW = '```stanza-view\ndata: risks\n```\n';
// A reference that shows a property needs format 3 (ADR 0178).
const TEXT = `${FRONT.replace('stanza-format: 1', 'stanza-format: 3')}<!-- stanza: #k7m2q9x4zb -->\n${VIEW}\n<!-- stanza: #rk7c2m9x4a type="action" set="actions" -->\n| Number | Done |\n| --- | --- |\n| A-1 | no |\n\n<!-- stanza: #vw4k8p2m7q -->\n\`\`\`stanza-view\ndata: actions\n\`\`\`\n\n<!-- stanza: #b2c3d4e5f6 -->\nIs it done: ![done](stanza:field:done:rk7c2m9x4a/A-1).\n`;
const PLAN = `${FRONT}<!-- stanza: #a1b2c3d4e5 -->\n# The plan\n\n<!-- stanza: #f1e2d3c4b5 -->\n${VIEW}`;

const answers = (): Extract<HostMessage, { type: 'record-value-changed' }>[] =>
  posted().filter((message) => message.type === 'record-value-changed');
/** Changes a value of a risk as the page asks for it, and gives the answer. */
async function change(
  asked: Partial<RecordValueChange> & Pick<RecordValueChange, 'field' | 'value' | 'seen'>,
): Promise<unknown> {
  const before = answers().length;
  fromWebview({
    type: 'change-record-value',
    change: { request: 1, set: 'risks', record: { key: 'R-1', place: 1, of: 2 }, ...asked },
  });
  await settled(() => {
    expect(answers()).toHaveLength(before + 1);
  });
  return answers().at(-1)?.result;
}

beforeEach(async () => {
  open(
    TEXT,
    '\n',
    files({
      '/w/p/stanza.yaml': DATA,
      [RISKS_FILE]: RISKS,
      '/w/p/documents/plan.stanza.md': PLAN,
    }),
  );
  fromWebview({ type: 'ready' });
  await settled(() => {
    expect(posted().some((message) => message.type === 'init')).toBe(true);
  });
});

describe('a value changed in an unlocked view (ADR 0191)', () => {
  it('is written and saved where its record is, and nothing else is', async () => {
    const plan = world.files.get('/w/p/documents/plan.stanza.md');
    expect(await change({ field: 'status', value: 'closed', seen: 'open' })).toEqual({
      outcome: 'changed',
      path: 'data/risks.yaml',
      own: false,
      saved: true,
      was: 'open',
    });
    expect(world.files.get(RISKS_FILE)).toBe(RISKS.replace('open', 'closed'));
    expect(world.saved).toEqual([RISKS_FILE]);
    expect(world.text).toBe(TEXT);
    expect(world.files.get('/w/p/documents/plan.stanza.md')).toBe(plan);
    // The page has the new data before the answer.
    const types = posted().map((message) => message.type);
    expect(types.lastIndexOf('data-sets')).toBeLessThan(types.indexOf('record-value-changed'));
    expect(types).toContain('data-sets');
  });

  it('leaves a file with other changes unsaved', async () => {
    const file = await vscode.workspace.openTextDocument(vscode.Uri.file(RISKS_FILE));
    Object.assign(file, { isDirty: true });
    expect(await change({ field: 'status', value: 'closed', seen: 'open' })).toMatchObject({
      outcome: 'changed',
      saved: false,
    });
    expect(file.getText()).toContain('status: closed\n- number: R-2');
    expect(world.saved).toEqual([]);
  });

  it('is an edit of the document when its record is in it', async () => {
    const asked = { set: 'actions', record: { key: 'A-1', place: 1, of: 1 }, field: 'done' };
    expect(await change({ ...asked, value: 'yes', seen: 'no' })).toMatchObject({
      outcome: 'changed',
      path: 'documents/one.stanza.md',
      own: true,
      saved: false,
    });
    expect(world.text).toContain('| A-1 | yes |');
    expect(world.saved).toEqual([]);
    // The page gets the text once, before the answer.
    const types = posted().map((message) => message.type);
    expect(types.filter((type) => type === 'external-text')).toHaveLength(1);
    expect(types.indexOf('external-text')).toBeLessThan(types.indexOf('record-value-changed'));
  });

  it('is refused when it does not fit, or when the record has changed since', async () => {
    expect(await change({ field: 'status', value: 'lost', seen: 'open' })).toMatchObject({
      outcome: 'refused',
      message: expect.stringContaining('lost') as string,
    });
    expect(await change({ field: 'status', value: 'open', seen: 'closed' })).toMatchObject({
      outcome: 'refused',
      stale: true,
    });
    expect(world.files.get(RISKS_FILE)).toBe(RISKS);
  });
});

describe('the other places that show the data of a view', () => {
  it('are the other views of the set, whatever the document', async () => {
    fromWebview({ type: 'find-data-places', set: 'risks', view: 'k7m2q9x4zb' });
    await settled(() => {
      expect(posted().at(-1)?.type).toBe('data-places');
    });
    expect(posted().at(-1)).toEqual({
      type: 'data-places',
      set: 'risks',
      view: 'k7m2q9x4zb',
      places: [
        {
          kind: 'view',
          path: 'documents/plan.stanza.md',
          nodeId: 'f1e2d3c4b5',
          name: 'The plan',
        },
      ],
    });
  });

  it('are the texts that show a value of one of its records too', async () => {
    fromWebview({ type: 'find-data-places', set: 'actions', view: 'vw4k8p2m7q' });
    await settled(() => {
      expect(posted().at(-1)?.type).toBe('data-places');
    });
    expect(posted().at(-1)).toMatchObject({
      places: [{ kind: 'reference', path: 'documents/one.stanza.md', nodeId: 'b2c3d4e5f6' }],
    });
  });
});

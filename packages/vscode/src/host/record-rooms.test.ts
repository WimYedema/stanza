import { describe, expect, it } from 'vitest';
import { loadProject, type ProjectStorage } from '@stanza/project';
import { recordRooms, sectionRecordsOf } from './record-rooms.js';

/** Where the records of a set can move (ADR 0185). */

const TEXTS: Record<string, string> = {
  'stanza.yaml': `stanza-format: 1
title: 'P'
stylesheet: 's.yaml'
record-types:
  item:
    key: number
    fields:
      number: { type: text, required: true }
      title: { type: text, required: true }
      theme: { type: text, label: 'Topic' }
  part:
    key: name
    fields:
      name: { type: text, required: true }
document-types:
  backlog:
    records:
      type: item
      level: 3
      group: { level: 2, field: theme }
      heading: '{number}: {title}'
data:
  items: { sections: [backlog] }
  ours: { source: 'ours.csv', type: part, owned: true }
  theirs: { source: 'theirs.csv', type: part }
`,
  's.yaml': `stanza-format: 1
paragraph-styles:
  body: {}
  heading-1: {}
  heading-2: {}
  heading-3: {}
  heading-4: {}
  heading-5: {}
  heading-6: {}
  code: {}
  list-bulleted: {}
  list-numbered: {}
table-styles:
  table: {}
`,
  'ours.csv': 'name\nLid\n',
  'theirs.csv': 'name\nBox\n',
  'documents/a.stanza.md':
    '---\nstanza-format: 1\ntype: "backlog"\n---\n\n<!-- stanza: #aaaaaaaaaa -->\n## Now\n\n<!-- stanza: #bbbbbbbbbb -->\n### B-1: One\n\n<!-- stanza: #cccccccccc -->\n### B-2: Two\n\n<!-- stanza: #dddddddddd -->\n## Later\n\n<!-- stanza: #eeeeeeeeee -->\n### B-3: Three\n',
  'documents/b.stanza.md':
    '---\nstanza-format: 1\n---\n\n<!-- stanza: #ffffffffff type="part" -->\n| Name |\n| --- |\n| Cap |\n',
};
const storage: ProjectStorage = {
  readText: (path) => {
    const text = TEXTS[path];
    return text === undefined ? Promise.reject(new Error(path)) : Promise.resolve(text);
  },
  readBytes: async (path) => new TextEncoder().encode(await storage.readText(path)),
  list: (directory) =>
    Promise.resolve(
      directory === 'documents'
        ? [
            { name: 'a.stanza.md', directory: false },
            { name: 'b.stanza.md', directory: false },
          ]
        : directory === ''
          ? [{ name: 'documents', directory: true }]
          : [],
    ),
  writeFile: () => Promise.resolve(),
  writeText: () => Promise.resolve(),
};

describe('recordRooms', () => {
  it('gives the group of a section, the table of a row and an owned file, and no other file', async () => {
    const project = await loadProject(storage);
    const rooms = (name: string) => {
      const loaded = project.data.find((each) => each.name === name);
      if (loaded === undefined) throw new Error(`No set ${name}.`);
      return recordRooms(project, loaded);
    };
    const items = rooms('items');
    expect(items?.group).toBe('Topic');
    expect(items?.of[0]).toBe(items?.of[1]);
    expect(items?.of[2]).not.toBe(items?.of[0]);
    expect(rooms('ours')).toEqual({ of: ['ours.csv'] });
    expect(rooms('theirs')).toBeUndefined();
    expect(rooms('part')).toEqual({ of: ['documents/b.stanza.md#ffffffffff'] });
    expect([...sectionRecordsOf(project).values()].map((record) => record.key)).toEqual([
      'B-1',
      'B-2',
      'B-3',
    ]);
  });
});

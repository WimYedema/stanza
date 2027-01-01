import { describe, expect, it } from 'vitest';
import type { RecordType } from '@stanza/core';
import type { DataSetView } from '../../shared/protocol.js';
import { ProjectRecords, recordPlaces } from './project-records.js';

const set = (
  name: string,
  type: string,
  records: { key?: string; title?: string; path?: string }[],
): DataSetView => ({
  name,
  catalogued: true,
  hasErrors: false,
  type: { name: type, label: type, fields: [] },
  records: records.map((record) => ({
    ...(record.key !== undefined ? { key: record.key } : {}),
    values: record.title !== undefined ? { title: record.title } : {},
    ...(record.path !== undefined ? { source: { path: record.path, nodeId: 'tb00000001' } } : {}),
  })),
});

describe('where the records are, for keys in reference fields (ADR 0142)', () => {
  it('finds a record by its type and key, with its title, the first set first', () => {
    const places = recordPlaces([
      set('boundaries', 'boundary', [
        { key: 'TB1', title: 'Public interface', path: 'a.stanza.md' },
        { key: 'TB2', path: 'a.stanza.md' },
        { key: 'TB3' },
      ]),
      set('more', 'boundary', [{ key: 'TB1', title: 'Other', path: 'b.stanza.md' }]),
    ]);
    expect(places('boundary', 'TB1')).toEqual({
      source: { path: 'a.stanza.md', nodeId: 'tb00000001' },
      title: 'Public interface',
    });
    expect(places('boundary', 'TB2')).toEqual({
      source: { path: 'a.stanza.md', nodeId: 'tb00000001' },
    });
    // A record with no place, a key of another type and an unknown key have none.
    expect(places('boundary', 'TB3')).toBeUndefined();
    expect(places('risk', 'TB1')).toBeUndefined();
    expect(places('boundary', 'TB9')).toBeUndefined();
  });
});

describe('what finds the records of the document, for the editor', () => {
  const ITEM: RecordType = {
    name: 'item',
    label: 'Item',
    fields: [{ name: 'title', label: 'Title', type: { kind: 'text' }, required: true }],
  };
  const project = (type: string | undefined): ProjectRecords => {
    const records = new ProjectRecords(() => undefined);
    records.recordTypes = [ITEM];
    records.dataSets = [set('needs', 'item', [{ key: 'A-1' }, { key: 'A-2' }])];
    records.setViews([
      { documentType: 'backlog', recordType: 'item', level: 2, named: [], keys: ['A-9'] },
    ]);
    records.setDocumentType(type);
    return records;
  };

  it('is the type of the document, when it has records', () => {
    const found = project('backlog').current();
    expect(found.document).toMatchObject({ recordType: ITEM, keys: ['A-9'] });
    expect(found.types).toBeUndefined();
  });

  it('is what its headings say in any other document (ADR 0176), with the keys of a set', () => {
    for (const type of [undefined, 'report']) {
      const found = project(type).current();
      expect(found.document).toBeUndefined();
      expect(found.types).toEqual([ITEM]);
      expect(found.setKeys?.('needs')).toEqual(['A-1', 'A-2']);
      expect(found.setKeys?.('other')).toEqual([]);
    }
  });
});

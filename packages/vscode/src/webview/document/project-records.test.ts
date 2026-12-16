import { describe, expect, it } from 'vitest';
import type { DataSetView } from '../../shared/protocol.js';
import { recordPlaces } from './project-records.js';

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

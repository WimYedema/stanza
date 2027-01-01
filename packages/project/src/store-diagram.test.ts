import { describe, expect, it } from 'vitest';
import type { NodeId } from '@stanza/core';
import { storeDiagramPicture } from './draw-diagrams.js';
import { memoryStorage } from './memory-storage.testing.js';

describe('storing the pictures the editor drew (item 268)', () => {
  it('writes the SVG and PNG under the hash, and removes the older pictures of that diagram', async () => {
    const storage = memoryStorage({
      'assets/diagrams/p4c8w2m7ra-aaaaaaaaaaaa.svg': '<svg/>',
      'assets/diagrams/p4c8w2m7ra-aaaaaaaaaaaa.png': 'png',
      'assets/diagrams/b3n9x2k7qd-cccccccccccc.svg': '<svg/>',
    });
    const removed: string[] = [];
    const result = await storeDiagramPicture(
      storage,
      {
        id: 'p4c8w2m7ra' as NodeId,
        hash: 'bbbbbbbbbbbb',
        svg: '<svg viewBox="0 0 10 10"/>',
        png: new Uint8Array([1, 2]),
      },
      (path) => {
        removed.push(path);
        return Promise.resolve();
      },
    );
    expect(result.written).toEqual([
      'assets/diagrams/p4c8w2m7ra-bbbbbbbbbbbb.svg',
      'assets/diagrams/p4c8w2m7ra-bbbbbbbbbbbb.png',
    ]);
    expect(storage.texts.get('assets/diagrams/p4c8w2m7ra-bbbbbbbbbbbb.svg')).toBe(
      '<svg viewBox="0 0 10 10"/>',
    );
    expect(storage.written.get('assets/diagrams/p4c8w2m7ra-bbbbbbbbbbbb.png')).toEqual(
      new Uint8Array([1, 2]),
    );
    // The pictures of other diagrams stay.
    expect(removed).toEqual([
      'assets/diagrams/p4c8w2m7ra-aaaaaaaaaaaa.png',
      'assets/diagrams/p4c8w2m7ra-aaaaaaaaaaaa.svg',
    ]);
    expect(result.removed).toEqual(removed);
  });
});

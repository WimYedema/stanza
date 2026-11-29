import { resolveFigurePath } from '@stanza/core';
import { describe, expect, it } from 'vitest';
import { figureSrc, placeFigureImage } from './figure-place.js';
import { memoryStorage } from './memory-storage.testing.js';

/** The start of a PNG of the given width: enough for its size to be read. */
function png(width: number): Uint8Array {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, 100);
  return bytes;
}

const DOCUMENT = 'docs/report.stanza.md';

describe('the src of a figure', () => {
  it('leads from the document to the file, with escapes that read back', () => {
    expect(figureSrc(DOCUMENT, 'assets/pump.png')).toBe('../assets/pump.png');
    expect(figureSrc(DOCUMENT, 'docs/pump.png')).toBe('pump.png');
    expect(figureSrc('report.stanza.md', 'docs/img/pump.png')).toBe('docs/img/pump.png');
    for (const path of ['assets/pump house.png', 'assets/a,b#c?.png', 'assets/café.jpg']) {
      expect(resolveFigurePath(DOCUMENT, figureSrc(DOCUMENT, path))).toBe(path);
    }
  });
});

describe('placing the image picked for a figure (ADR 0102)', () => {
  it('leaves an image of the project where it is', async () => {
    const storage = memoryStorage({}, [], { 'docs/img/pump.png': png(800) });
    const placed = await placeFigureImage(storage, DOCUMENT, {
      projectPath: 'docs/img/pump.png',
      name: 'pump.png',
      bytes: png(800),
    });
    expect(placed).toMatchObject({ ok: true, src: 'img/pump.png', copied: false });
    expect(storage.written.size).toBe(0);
  });

  it('copies an image from outside into assets, under a name that is free', async () => {
    const storage = memoryStorage({}, [], { 'assets/pump.png': png(10) });
    const placed = await placeFigureImage(storage, DOCUMENT, {
      name: 'pump.png',
      bytes: png(800),
    });
    expect(placed).toMatchObject({
      ok: true,
      src: '../assets/pump-2.png',
      path: 'assets/pump-2.png',
      copied: true,
      image: { format: 'png', widthPx: 800 },
    });
    expect([...storage.written.keys()]).toEqual(['assets/pump-2.png']);
  });

  it('uses a copy that is there already with the same content', async () => {
    const storage = memoryStorage({}, [], { 'assets/pump.png': png(800) });
    const placed = await placeFigureImage(storage, DOCUMENT, { name: 'pump.png', bytes: png(800) });
    expect(placed).toMatchObject({ ok: true, path: 'assets/pump.png', copied: false });
    expect(storage.written.size).toBe(0);
  });

  it('gives a copy a plain file name', async () => {
    const storage = memoryStorage({});
    const placed = await placeFigureImage(storage, DOCUMENT, {
      name: 'Pump house (1).png',
      bytes: png(800),
    });
    expect(placed).toMatchObject({ ok: true, path: 'assets/Pump-house-1-.png' });
  });

  it('refuses a file that is not a PNG or JPEG', async () => {
    const storage = memoryStorage({});
    const text = new TextEncoder().encode('not an image');
    expect(await placeFigureImage(storage, DOCUMENT, { name: 'a.png', bytes: text })).toEqual({
      ok: false,
      message: '"a.png" is not a PNG or JPEG file.',
    });
    expect(
      await placeFigureImage(storage, DOCUMENT, { name: 'a.gif', bytes: png(1) }),
    ).toMatchObject({ ok: false });
    expect(storage.written.size).toBe(0);
  });
});

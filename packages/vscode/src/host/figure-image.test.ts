import { beforeEach, describe, expect, it, vi } from 'vitest';
import { pickFigureImage } from './figure-image.js';
import { FakeUri, reset, world } from './vscode-fake.testing.js';

vi.mock('vscode', async () => {
  const fake = await import('./vscode-fake.testing.js');
  return fake.createFakeVscode();
});

const ROOT = '/w/p';

/** The start of a PNG: enough for its size to be read. */
function png(width: number): Uint8Array {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, 100);
  return bytes;
}

const pick = () =>
  pickFigureImage(
    new FakeUri(ROOT) as never,
    new FakeUri(`${ROOT}/docs/report.stanza.md`) as never,
    'insert',
  );

beforeEach(() => {
  reset({}, `${ROOT}/docs/report.stanza.md`, '');
});

describe('picking the image of a figure (ADR 0102)', () => {
  it('copies an image from outside the project into assets, and gives its src', async () => {
    world.binary.set('/elsewhere/pump.png', png(800));
    world.dialogFolder = '/elsewhere/pump.png';
    const answer = await pick();
    expect(answer).toMatchObject({
      type: 'figure-image',
      purpose: 'insert',
      src: '../assets/pump.png',
    });
    expect(answer?.url.startsWith('data:image/png;base64,')).toBe(true);
    expect(world.binary.get(`${ROOT}/assets/pump.png`)).toEqual(png(800));
    expect(world.infos).toEqual(['Stanza: copied the image to assets/pump.png.']);
  });

  it('leaves an image of the project where it is', async () => {
    world.binary.set(`${ROOT}/docs/img/pump.png`, png(800));
    world.dialogFolder = `${ROOT}/docs/img/pump.png`;
    expect(await pick()).toMatchObject({ src: 'img/pump.png' });
    expect(world.binary.has(`${ROOT}/assets/pump.png`)).toBe(false);
  });

  it('says why a file was refused, and gives nothing', async () => {
    world.files.set('/elsewhere/notes.png', 'not an image');
    world.dialogFolder = '/elsewhere/notes.png';
    expect(await pick()).toBeUndefined();
    expect(world.errors).toEqual([
      'Stanza: the image was not added. "notes.png" is not a PNG or JPEG file.',
    ]);
  });

  it('refuses an image too large for the editor to show, before copying it', async () => {
    const large = new Uint8Array(16_000_000);
    large.set(png(800));
    world.binary.set('/elsewhere/huge.png', large);
    world.dialogFolder = '/elsewhere/huge.png';
    expect(await pick()).toBeUndefined();
    expect(world.errors[0]).toContain('16.0 MB');
    expect(world.binary.has(`${ROOT}/assets/huge.png`)).toBe(false);
  });

  it('gives nothing when the person cancels', async () => {
    world.dialogFolder = undefined;
    expect(await pick()).toBeUndefined();
    expect(world.errors).toEqual([]);
  });
});

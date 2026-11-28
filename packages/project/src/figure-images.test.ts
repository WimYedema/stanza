import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { buildProject } from './build.js';
import { loadProject } from './load.js';
import { memoryStorage } from './memory-storage.testing.js';

/** The start of a PNG of the given size: enough for the size to be read. */
function png(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
}

const PROJECT =
  "stanza-format: 1\ntitle: 'P'\nstylesheet: 'styles.yaml'\ndocuments:\n  - docs/report.stanza.md\n";
const RESERVED = [
  'body',
  'heading-1',
  'heading-2',
  'heading-3',
  'heading-4',
  'heading-5',
  'heading-6',
  'code',
  'list-bulleted',
  'list-numbered',
]
  .map((name) => `  ${name}: {}`)
  .join('\n');
const STYLES = `stanza-format: 1\nparagraph-styles:\n${RESERVED}\ntable-styles:\n  table: {}\n`;

/** A document with one figure of the given `src` and size. */
const report = (src: string, size = ''): string =>
  `---\nstanza-format: 2\n---\n\n<!-- stanza: #k7m2q9x4zb${size} -->\n![The pump house](${src})\n`;

function storage(document: string, binary: Record<string, Uint8Array>) {
  return memoryStorage(
    { 'stanza.yaml': PROJECT, 'styles.yaml': STYLES, 'docs/report.stanza.md': document },
    [],
    binary,
  );
}

async function findings(document: string, binary: Record<string, Uint8Array> = {}) {
  const loaded = await loadProject(storage(document, binary));
  return {
    loaded,
    found: loaded.diagnostics.map((d) => [d.severity, d.code, d.file, d.path, d.nodeId]),
  };
}

const at = ['docs/report.stanza.md', 'blocks[0]', 'k7m2q9x4zb'];

describe('the images of figures (ADR 0102)', () => {
  it('are read when the project loads, by their path in the project', async () => {
    const image = png(3000, 2000);
    const { loaded, found } = await findings(report('../assets/pump.png'), {
      'assets/pump.png': image,
    });
    expect(found).toEqual([]);
    expect(loaded.figureImages.get('assets/pump.png')).toMatchObject({
      format: 'png',
      widthPx: 3000,
      heightPx: 2000,
    });
  });

  it('reports an image that is not there, or not a PNG or JPEG', async () => {
    expect((await findings(report('../assets/pump.png'))).found).toEqual([
      ['error', 'image-not-found', ...at],
    ]);
    const text = new TextEncoder().encode('not an image');
    expect(
      (await findings(report('../assets/pump.png'), { 'assets/pump.png': text })).found,
    ).toEqual([['error', 'image-unsupported', ...at]]);
  });

  it('reports an image outside the project', async () => {
    expect((await findings(report('../../pump.png'))).found).toEqual([
      ['error', 'figure-outside-project', ...at],
    ]);
  });

  it('warns about an image with too few pixels for its printed width', async () => {
    // 451 pt of text width is 6.27 inches, so 900 pixels is about 143 per inch.
    const { found } = await findings(report('../assets/pump.png'), {
      'assets/pump.png': png(900, 600),
    });
    expect(found).toEqual([['warning', 'figure-low-resolution', ...at]]);
    // At half the width the same image has twice as many pixels per inch.
    const half = await findings(report('../assets/pump.png', ' size="half"'), {
      'assets/pump.png': png(900, 600),
    });
    expect(half.found).toEqual([]);
  });

  it('warns about an image that must shrink to less than half its width to fit a page', async () => {
    const { found } = await findings(report('../assets/tall.png'), {
      'assets/tall.png': png(3000, 12000),
    });
    expect(found).toEqual([['warning', 'figure-too-tall', ...at]]);
  });

  it('are embedded when the document is built, at the width of the text', async () => {
    const files = storage(report('../assets/pump.png'), { 'assets/pump.png': png(3000, 2000) });
    const result = await buildProject(files, {
      outDir: 'out',
      timestamp: new Date('2026-01-02T03:04:05Z'),
    });
    expect(result.diagnostics).toEqual([]);
    const bytes = files.written.get('out/docs/report.docx');
    expect(bytes).toBeDefined();
    const docx = unzipSync(bytes ?? new Uint8Array());
    const xml = strFromU8(docx['word/document.xml'] ?? new Uint8Array());
    expect(xml).toContain('<w:pStyle w:val="Figure"/>');
    expect(xml).toContain('<w:bookmarkStart w:name="stanza_k7m2q9x4zb"');
    // The stylesheet has no figure style, so the built-in one is written: centred.
    const styles = strFromU8(docx['word/styles.xml'] ?? new Uint8Array());
    expect(styles).toMatch(/w:styleId="Figure".*?<w:jc w:val="center"\/>/s);
    expect(xml).toContain('descr="The pump house"');
    // 451.3 pt is 5731510 EMU, and the height keeps the aspect ratio.
    expect(xml).toMatch(/<wp:extent cx="573151\d" cy="382100\d"\/>/);
    expect(Object.keys(docx).some((name) => name.startsWith('word/media/'))).toBe(true);
  });
});

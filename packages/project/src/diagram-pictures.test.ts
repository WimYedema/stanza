import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { diagramHash, resolveDiagramTheme, withBuiltInStyles } from '@stanza/core';
import { parseStylesheet } from '@stanza/format';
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

const svg = (width: number, height: number): Uint8Array =>
  new TextEncoder().encode(
    `<svg xmlns="http://www.w3.org/2000/svg" width="100%" viewBox="0 0 ${String(width)} ${String(height)}"><text x="4" y="14">A</text></svg>`,
  );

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

const ID = 'p4c8w2m7ra';
const SOURCE = 'flowchart LR\n  A --> B';
const REPORT = `---\nstanza-format: 2\n---\n\n<!-- stanza: #${ID} alt="A goes to B." -->\n\`\`\`mermaid\n${SOURCE}\n\`\`\`\n`;

const CURRENT = diagramHash(
  SOURCE,
  resolveDiagramTheme(withBuiltInStyles(parseStylesheet(STYLES).stylesheet)),
);

const pictures = (hash: string, width = 200, height = 100): Record<string, Uint8Array> => ({
  [`assets/diagrams/${ID}-${hash}.svg`]: svg(width, height),
  [`assets/diagrams/${ID}-${hash}.png`]: png(width * 3, height * 3),
});

const storage = (binary: Record<string, Uint8Array>) =>
  memoryStorage(
    { 'stanza.yaml': PROJECT, 'styles.yaml': STYLES, 'docs/report.stanza.md': REPORT },
    [],
    binary,
  );

async function findings(binary: Record<string, Uint8Array>) {
  const loaded = await loadProject(storage(binary));
  return {
    loaded,
    found: loaded.diagnostics.map((d) => [d.severity, d.code, d.file, d.nodeId]),
  };
}

const at = ['docs/report.stanza.md', ID];

describe('the stored pictures of diagrams (ADR 0104)', () => {
  it('are read when the project loads, when current', async () => {
    const { loaded, found } = await findings(pictures(CURRENT));
    expect(found).toEqual([]);
    expect(loaded.diagramPictures.get(ID as never)).toMatchObject({ widthPx: 200, heightPx: 100 });
  });

  it('are an error when there is none', async () => {
    const { found } = await findings({});
    expect(found).toEqual([['error', 'diagram-missing', ...at]]);
  });

  it('are used with a warning when out of date', async () => {
    const { loaded, found } = await findings(pictures('0123456789ab'));
    expect(found).toEqual([['warning', 'diagram-out-of-date', ...at]]);
    expect(loaded.diagramPictures.has(ID as never)).toBe(true);
  });

  it('need both the SVG and the PNG', async () => {
    const both = pictures(CURRENT);
    const svgOnly = Object.fromEntries(
      Object.entries(both).filter(([path]) => path.endsWith('.svg')),
    );
    const { found } = await findings(svgOnly);
    expect(found).toEqual([['error', 'diagram-missing', ...at]]);
  });

  it('are an error when the SVG has no size', async () => {
    const broken = {
      ...pictures(CURRENT),
      [`assets/diagrams/${ID}-${CURRENT}.svg`]: new TextEncoder().encode('<svg width="100%"/>'),
    };
    const { found } = await findings(broken);
    expect(found).toEqual([['error', 'diagram-picture-invalid', ...at]]);
  });

  it('are built into DOCX as SVG with the PNG as fallback', async () => {
    const store = storage(pictures(CURRENT));
    const result = await buildProject(store, {
      outDir: 'out',
      timestamp: new Date('2026-01-02T03:04:05Z'),
    });
    expect(result.diagnostics).toEqual([]);
    const files = unzipSync(store.written.get('out/docs/report.docx') ?? new Uint8Array());
    const xml = strFromU8(files['word/document.xml'] ?? new Uint8Array());
    expect(xml).toContain('asvg:svgBlip');
    expect(xml).toContain('descr="A goes to B."');
    const media = Object.keys(files).filter((name) => name.startsWith('word/media/'));
    expect(media.some((name) => name.endsWith('.svg'))).toBe(true);
    expect(media.some((name) => name.endsWith('.png'))).toBe(true);
  });
});

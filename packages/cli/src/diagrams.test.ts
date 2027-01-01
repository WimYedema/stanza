import {
  cpSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DiagramDrawer } from '@stanza/project';
import type { DrawerResult } from './mermaid-drawer.js';
import { run } from './run.js';

const EXAMPLE = fileURLToPath(new URL('../../../fixtures/example-project/', import.meta.url));

const DOCUMENT = (source: string): string =>
  [
    '---',
    'stanza-format: 2',
    'title: "Diagrams"',
    'document-number: "D-1"',
    '---',
    '',
    '<!-- stanza: #p4c8w2m7ra alt="A goes to B." -->',
    '```mermaid',
    source,
    '```',
    '',
  ].join('\n');

/** The start of a PNG of the given size: enough for its size to be read. */
function png(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
}

/** Draws every diagram as the same small SVG, or fails on a source that says "broken". */
const fakeDrawer: DiagramDrawer = {
  draw: (id, source) =>
    Promise.resolve(
      source.includes('broken')
        ? { error: 'Parse error on line 2.' }
        : { svg: `<svg id="${id}" width="100%" viewBox="0 0 200 100"><text>A</text></svg>` },
    ),
  png: (_svg, size) => Promise.resolve(png(size.widthPx * 3, size.heightPx * 3)),
};

let work: string;
let project: string;
beforeEach(() => {
  work = mkdtempSync(join(tmpdir(), 'stanza-diagrams-'));
  project = join(work, 'project');
  cpSync(EXAMPLE, project, { recursive: true, filter: (source) => basename(source) !== 'build' });
  writeFileSync(
    join(project, 'documents', 'diagrams.stanza.md'),
    DOCUMENT('flowchart LR\n  A --> B'),
  );
});
afterEach(() => {
  rmSync(work, { recursive: true, force: true });
});

async function stanza(
  argv: string[],
  drawer: DrawerResult = { ok: true, drawer: fakeDrawer, close: () => Promise.resolve() },
): Promise<{ code: number; out: string; err: string }> {
  let out = '';
  let err = '';
  const code = await run(argv, {
    cwd: work,
    stdout: (text) => (out += text),
    stderr: (text) => (err += text),
    openDrawer: () => Promise.resolve(drawer),
  });
  return { code, out, err };
}

const pictures = (): string[] => {
  const directory = join(project, 'assets', 'diagrams');
  return existsSync(directory) ? readdirSync(directory).sort() : [];
};

describe('stanza diagrams (ADR 0104)', () => {
  it('lists a missing picture with --check, writes nothing and fails', async () => {
    const result = await stanza(['diagrams', 'project', '--check']);
    expect(result.code).toBe(1);
    expect(result.out).toContain('missing: documents/diagrams.stanza.md #p4c8w2m7ra');
    expect(pictures()).toEqual([]);
  });

  it('draws the SVG and the PNG, after which the project is current and builds', async () => {
    const drawn = await stanza(['diagrams', 'project']);
    expect(drawn.code).toBe(0);
    expect(drawn.out).toContain('drew documents/diagrams.stanza.md #p4c8w2m7ra');
    const files = pictures();
    expect(files).toHaveLength(2);
    expect(files[0]).toMatch(/^p4c8w2m7ra-[0-9a-f]{12}\.png$/);
    expect(files[1]).toMatch(/^p4c8w2m7ra-[0-9a-f]{12}\.svg$/);
    expect((await stanza(['diagrams', 'project', '--check'])).code).toBe(0);
    const validate = await stanza(['validate', 'project']);
    expect(validate.out).not.toContain('diagram-');
  });

  it('redraws a changed diagram and removes its older picture', async () => {
    await stanza(['diagrams', 'project']);
    const before = pictures();
    writeFileSync(
      join(project, 'documents', 'diagrams.stanza.md'),
      DOCUMENT('flowchart LR\n  A --> C'),
    );
    const check = await stanza(['diagrams', 'project', '--check']);
    expect(check.out).toContain('out of date: documents/diagrams.stanza.md #p4c8w2m7ra');
    const redrawn = await stanza(['diagrams', 'project']);
    expect(redrawn.code).toBe(0);
    expect(redrawn.out).toContain(`removed assets/diagrams/${before[0] ?? ''}`);
    const after = pictures();
    expect(after).toHaveLength(2);
    expect(after).not.toEqual(before);
  });

  it('removes pictures that belong to no diagram', async () => {
    await stanza(['diagrams', 'project']);
    writeFileSync(join(project, 'assets', 'diagrams', 'zzzzzzzzzz-0123456789ab.svg'), '<svg/>');
    const check = await stanza(['diagrams', 'project', '--check']);
    expect(check.code).toBe(1);
    expect(check.out).toContain('unused: assets/diagrams/zzzzzzzzzz-0123456789ab.svg');
    const result = await stanza(['diagrams', 'project']);
    expect(result.out).toContain('removed assets/diagrams/zzzzzzzzzz-0123456789ab.svg');
    expect(pictures()).toHaveLength(2);
  });

  it('reports a diagram Mermaid cannot draw and keeps its older picture', async () => {
    await stanza(['diagrams', 'project']);
    const before = pictures();
    writeFileSync(
      join(project, 'documents', 'diagrams.stanza.md'),
      DOCUMENT('flowchart LR\n  broken -->'),
    );
    const result = await stanza(['diagrams', 'project']);
    expect(result.code).toBe(1);
    expect(result.out).toContain('diagram-not-drawn');
    expect(result.out).toContain('Parse error on line 2.');
    expect(pictures()).toEqual(before);
  });

  it('changes nothing without a browser', async () => {
    const result = await stanza(['diagrams', 'project'], {
      ok: false,
      message: 'no browser was found.',
    });
    expect(result.code).toBe(2);
    expect(result.err).toContain('no browser was found. Nothing was changed.');
    expect(pictures()).toEqual([]);
  });
});

describe('the Mermaid that Stanza draws with', () => {
  it('is the version that the hash of every diagram names', async () => {
    const { MERMAID_VERSION } = await import('@stanza/core');
    const manifest = JSON.parse(
      readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
    ) as { dependencies: Record<string, string> };
    expect(manifest.dependencies['mermaid']).toBe(MERMAID_VERSION);
  });
});

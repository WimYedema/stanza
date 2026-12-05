// Builds the bundles of the extension: the code for the extension host, and the code for the three
// webviews, the document editor, the style editor and the data editor. The packages it uses must be built first
// (`tsc -b` at the root).
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { build } from 'esbuild';

mkdirSync('dist', { recursive: true });

await build({
  entryPoints: ['src/host/extension.ts'],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node20',
  outfile: 'dist/extension.cjs',
  external: ['vscode'],
  minify: true,
  sourcemap: true,
  logLevel: 'warning',
});

// The two webviews share most of their code (the editor, the parser), so they are built together as
// ES modules and that code goes into shared chunks, instead of a full copy in each bundle. Chunks of
// an earlier build are removed first, so that the package does not take along stale ones.
for (const name of readdirSync('dist', { withFileTypes: true })) {
  if (name.isFile() && name.name.startsWith('chunk-')) rmSync(join('dist', name.name));
}
await build({
  entryPoints: {
    webview: 'src/webview/document/main.ts',
    styles: 'src/webview/styles/main.ts',
    data: 'src/webview/data/main.ts',
  },
  bundle: true,
  splitting: true,
  platform: 'browser',
  format: 'esm',
  target: 'es2022',
  outdir: 'dist',
  chunkNames: 'chunk-[hash]',
  minify: true,
  sourcemap: true,
  logLevel: 'warning',
});

// Mermaid goes along as it is, the same file the command line draws with (ADR 0104). The editor
// loads it with a script element only when a document has a diagram (item 268); as a chunk of the
// bundle it would be fetched with every page.
const require = createRequire(import.meta.url);
let mermaid = dirname(require.resolve('mermaid'));
while (!mermaid.endsWith('mermaid') && dirname(mermaid) !== mermaid) mermaid = dirname(mermaid);
const { version } = JSON.parse(readFileSync(join(mermaid, 'package.json'), 'utf8'));
const expected = /MERMAID_VERSION = '([^']+)'/.exec(
  readFileSync('../core/src/diagram.ts', 'utf8'),
)?.[1];
if (version !== expected)
  throw new Error(`Mermaid ${version} is installed; Stanza draws with ${expected}.`);
copyFileSync(join(mermaid, 'dist', 'mermaid.min.js'), join('dist', 'mermaid.min.js'));

console.log(
  'built dist/extension.cjs, dist/webview.js, dist/styles.js and dist/data.js; copied dist/mermaid.min.js',
);

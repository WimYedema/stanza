import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';

const restrictImports = (group, message) => ({
  'no-restricted-imports': ['error', { patterns: [{ group, message }] }],
});

/**
 * The rule of a part of the webviews (ADR 0174): it may not import the host, the `others` among the
 * webviews, or the `protocols` of another editor.
 */
const webview = (name, others, protocols) => ({
  files: [`packages/vscode/src/webview/${name}/**/*.ts`],
  ignores: ['**/*.test.ts'],
  rules: restrictImports(
    [
      '@stanza/*',
      '!@stanza/core',
      '!@stanza/css',
      '!@stanza/format',
      '!@stanza/editor',
      'vscode',
      'node:*',
      '**/host/**',
      ...others.map((other) => `../${other}/**`),
      ...protocols.map((protocol) => `../../shared/${protocol}`),
    ],
    `webview/${name} may import core, css, format, the editor, its own protocol and webview/shared, and not vscode, Node, the host or another webview (ADR 0174).`,
  ),
});

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '.venv/**',
      'word-examples/**',
      '*.config.*',
      'packages/*/build.mjs',
      'scripts/**',
    ],
  },
  eslint.configs.recommended,
  tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        project: [
          'packages/*/tsconfig.json',
          'packages/*/tsconfig.test.json',
          'packages/vscode/tsconfig.webview.json',
        ],
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    files: ['packages/core/src/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: restrictImports(
      ['@stanza/*', 'node:*'],
      'core must not import other packages or Node built-ins.',
    ),
  },
  {
    files: ['packages/format/src/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: restrictImports(
      ['@stanza/*', '!@stanza/core', 'node:*'],
      'format may import only @stanza/core and no Node built-ins.',
    ),
  },
  {
    files: ['packages/export-docx/src/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: restrictImports(
      ['@stanza/*', '!@stanza/core', 'node:*'],
      'export-docx may import only @stanza/core and no Node built-ins.',
    ),
  },
  {
    files: ['packages/import-docx/src/**/*.ts'],
    ignores: ['**/*.test.ts', '**/*.testing.ts'],
    rules: restrictImports(
      ['@stanza/*', '!@stanza/core', 'node:*'],
      'import-docx may import only @stanza/core and no Node built-ins.',
    ),
  },
  {
    files: ['packages/css/src/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: restrictImports(
      ['@stanza/*', '!@stanza/core', 'node:*'],
      'css may import only @stanza/core and no Node built-ins.',
    ),
  },
  {
    files: ['packages/editor/src/**/*.ts'],
    ignores: ['**/*.test.ts', '**/*.testing.ts'],
    rules: restrictImports(
      ['@stanza/*', '!@stanza/core', '!@stanza/css', 'node:*'],
      'editor may import only core and css, and no Node built-ins.',
    ),
  },
  {
    files: ['packages/project/src/**/*.ts'],
    ignores: ['**/*.test.ts', '**/*.testing.ts'],
    rules: restrictImports(
      [
        '@stanza/*',
        '!@stanza/core',
        '!@stanza/format',
        '!@stanza/export-docx',
        '!@stanza/import-docx',
        'node:*',
      ],
      'project may import core, format, export-docx and import-docx, and no Node built-ins.',
    ),
  },
  // The components of the extension (ADR 0174): the host and the webviews meet only in the protocol.
  {
    files: ['packages/vscode/src/host/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: restrictImports(
      ['@stanza/*', '!@stanza/core', '!@stanza/format', '!@stanza/project', '**/webview/**'],
      'The host side of the extension may import core, format, project and the protocol, and not the editor or a webview.',
    ),
  },
  webview('document', ['styles', 'data'], ['styles-protocol.js', 'data-protocol.js']),
  webview('styles', ['document', 'data'], ['protocol.js', 'protocol/**', 'data-protocol.js']),
  webview('data', ['document', 'styles'], ['protocol.js', 'protocol/**', 'styles-protocol.js']),
  webview('shared', ['document', 'styles', 'data'], []),
  {
    files: ['packages/vscode/src/shared/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: restrictImports(
      ['@stanza/*', 'vscode', 'node:*', '**/host/**', '**/webview/**'],
      'The messages are plain data and import nothing.',
    ),
  },
  {
    files: ['packages/cli/src/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: restrictImports(
      ['@stanza/*', '!@stanza/core', '!@stanza/project'],
      'cli may import only core and project.',
    ),
  },
);

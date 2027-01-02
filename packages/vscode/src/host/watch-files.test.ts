import { expect, it, vi } from 'vitest';
import type * as vscode from 'vscode';
import { projectFilesPattern } from './watch-files.js';
import { FakeUri } from './vscode-fake.testing.js';

vi.mock('vscode', async () => {
  const fake = await import('./vscode-fake.testing.js');
  return fake.createFakeVscode();
});

it('watches the documents of a project by the ending they have', () => {
  const { pattern } = projectFilesPattern(new FakeUri('/w/p') as unknown as vscode.Uri);
  expect(pattern).toMatch(/^\*\*\/\*\.\{(.*,)?k\.md(,.*)?\}$/);
});

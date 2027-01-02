import {
  nodeIdFromRandomBytes,
  titleSlug,
  usableFileName,
  type Document,
  type NodeId,
} from '@stanza/core';
import { serializeDocument } from '@stanza/format';
import { addAgentInstructions } from './agent-instructions.js';
import { DEFAULT_STYLESHEET } from './default-stylesheet.js';
import { DOCUMENT_SUFFIX, PROJECT_FILE } from './files.js';
import { stagedStorage } from './staged-storage.js';
import type { ProjectStorage } from './storage.js';

export interface NewProjectOptions {
  /** The title of the first document, and of the project unless that has a title of its own. */
  readonly title: string;
  /** The ID of the first heading. The host supplies the random bytes, since `core` has none. */
  readonly randomBytes: () => Uint8Array;
}

export interface CreateProjectOptions extends NewProjectOptions {
  /** The title of the project, when it is not that of its first document (ADR 0196). */
  readonly projectTitle?: string;
}

export type NewProjectResult =
  | {
      readonly ok: true;
      readonly files: readonly string[];
      readonly document: string;
      /** `AGENTS.md` (ADR 0061) is written when the folder has none, and never over one. */
      readonly agentInstructions: 'written' | 'exists';
    }
  | { readonly ok: false; readonly reason: 'empty-title' }
  | { readonly ok: false; readonly reason: 'exists'; readonly existing: readonly string[] };

const STYLESHEET_PATH = 'styles/default.yaml';

/** A file name from a title: lower case letters and digits, joined by hyphens (ADR 0209). */
export const slugOf = (title: string): string => usableFileName(titleSlug(title));

const yamlSingleQuoted = (text: string): string => `'${text.replaceAll("'", "''")}'`;

/**
 * The first text of a new document without a type. Its title is a heading unless its page template
 * shows the title already, in a title block or on a cover (ADR 0144), where a heading would print it
 * twice; the ID goes to the first block.
 */
export function firstDocument(title: string, id: NodeId, titleShown = false): string {
  const start = 'Start writing here.';
  const document: Document = {
    meta: { title, fields: {} },
    blocks: titleShown
      ? [{ type: 'paragraph', id, content: [{ type: 'text', text: start, marks: [] }] }]
      : [
          { type: 'heading', level: 1, id, content: [{ type: 'text', text: title, marks: [] }] },
          { type: 'paragraph', content: [{ type: 'text', text: start, marks: [] }] },
        ],
  };
  return serializeDocument(document);
}

export async function names(
  storage: ProjectStorage,
  directory: string,
): Promise<readonly string[]> {
  try {
    return (await storage.list(directory)).map((entry) => entry.name);
  } catch {
    return [];
  }
}

/** Git's list of what it leaves out, written with a new project. */
const GITIGNORE = '.gitignore';

const normalizedTitle = (title: string): string => title.trim().replace(/\s+/g, ' ');

/** The project file and the default stylesheet of a new project, by path. */
const projectFiles = (title: string): readonly [string, string][] => [
  [
    PROJECT_FILE,
    `keimeno-format: 1\ntitle: ${yamlSingleQuoted(title)}\nstylesheet: ${yamlSingleQuoted(STYLESHEET_PATH)}\n`,
  ],
  [STYLESHEET_PATH, DEFAULT_STYLESHEET],
];

/** Which of the files are there already. */
async function existingOf(
  storage: ProjectStorage,
  files: readonly (readonly [string, string])[],
): Promise<readonly string[]> {
  const existing: string[] = [];
  for (const [path] of files) {
    const slash = path.lastIndexOf('/');
    const directory = slash < 0 ? '' : path.slice(0, slash);
    if ((await names(storage, directory)).includes(path.slice(slash + 1))) existing.push(path);
  }
  return existing;
}

/** Writes what a project has besides its own files: `.gitignore` and `AGENTS.md`, if not there. */
async function writeCompanions(storage: ProjectStorage): Promise<'written' | 'exists'> {
  if (!(await names(storage, '')).includes(GITIGNORE))
    await storage.writeText(GITIGNORE, 'build/\n');
  return (await addAgentInstructions(storage)).ok ? 'written' : 'exists';
}

/**
 * Writes a new project into a folder (ADR 0042): the project file, a default stylesheet and a first
 * document. It writes nothing when any of those files exists already. The instructions for agents
 * (ADR 0061) are the exception: they are written only when there is no such file. So is a
 * `.gitignore` that leaves out the build output, so that a build is no change to Git and the
 * version stays the tag (ADR 0153, B-436).
 */
export async function createProject(
  storage: ProjectStorage,
  options: CreateProjectOptions,
): Promise<NewProjectResult> {
  const title = normalizedTitle(options.title);
  if (title === '') return { ok: false, reason: 'empty-title' };

  const document = `documents/${slugOf(title)}${DOCUMENT_SUFFIX}`;
  const files: readonly [string, string][] = [
    ...projectFiles(normalizedTitle(options.projectTitle ?? '') || title),
    // The default stylesheet has a title block, so the title is not a heading too (ADR 0144).
    [document, firstDocument(title, nodeIdFromRandomBytes(options.randomBytes()), true)],
  ];

  const existing = await existingOf(storage, files);
  if (existing.length > 0) return { ok: false, reason: 'exists', existing };

  for (const [path, text] of files) await storage.writeText(path, text);
  const agentInstructions = await writeCompanions(storage);
  return {
    ok: true,
    files: files.map(([path]) => path),
    document,
    agentInstructions,
  };
}

export type ProjectAroundResult<Brought> =
  | {
      readonly ok: true;
      readonly brought: Brought;
      readonly agentInstructions: 'written' | 'exists';
    }
  | { readonly ok: false; readonly reason: 'exists'; readonly existing: readonly string[] }
  /** The first document could not be made; `brought` says why. */
  | { readonly ok: false; readonly reason: 'refused'; readonly brought: Brought };

/**
 * Makes a new project whose first document is brought in from outside (ADR 0196). `bring` gets the
 * storage as if the project were there; nothing is written unless it succeeds.
 */
export async function createProjectAround<Brought extends { readonly ok: boolean }>(
  storage: ProjectStorage,
  title: string,
  bring: (storage: ProjectStorage) => Promise<Brought>,
): Promise<ProjectAroundResult<Brought>> {
  const files = projectFiles(normalizedTitle(title));
  const existing = await existingOf(storage, files);
  if (existing.length > 0) return { ok: false, reason: 'exists', existing };

  const staged = stagedStorage(storage);
  for (const [path, text] of files) await staged.storage.writeText(path, text);
  const brought = await bring(staged.storage);
  if (!brought.ok) return { ok: false, reason: 'refused', brought };
  await staged.write();
  return { ok: true, brought, agentInstructions: await writeCompanions(storage) };
}

/** A storage that keeps what is written until it is told to write it (ADR 0196). */
import type { DirectoryEntry, ProjectStorage } from './storage.js';

export interface StagedStorage {
  /** Reads what is staged first, and the files below it otherwise. */
  readonly storage: ProjectStorage;
  /** Writes what is staged, in the order it was first written. */
  write(): Promise<void>;
}

export function stagedStorage(below: ProjectStorage): StagedStorage {
  const staged = new Map<string, string | Uint8Array>();
  const storage: ProjectStorage = {
    ...below,
    readText: (path) => {
      const content = staged.get(path);
      if (content === undefined) return below.readText(path);
      return Promise.resolve(
        typeof content === 'string' ? content : new TextDecoder().decode(content),
      );
    },
    readBytes: (path) => {
      const content = staged.get(path);
      if (content === undefined) return below.readBytes(path);
      return Promise.resolve(
        typeof content === 'string' ? new TextEncoder().encode(content) : content,
      );
    },
    list: async (directory) => {
      const prefix = directory === '' ? '' : `${directory}/`;
      const entries = new Map<string, DirectoryEntry>();
      for (const path of staged.keys()) {
        if (!path.startsWith(prefix)) continue;
        const [name = '', ...rest] = path.slice(prefix.length).split('/');
        entries.set(name, { name, directory: rest.length > 0 });
      }
      try {
        for (const entry of await below.list(directory)) entries.set(entry.name, entry);
      } catch (error) {
        // A directory that only the staged files make is not there yet.
        if (entries.size === 0) throw error;
      }
      return [...entries.values()];
    },
    writeText: (path, text) => {
      staged.set(path, text);
      return Promise.resolve();
    },
    writeFile: (path, content) => {
      staged.set(path, content);
      return Promise.resolve();
    },
  };
  return {
    storage,
    write: async () => {
      for (const [path, content] of staged) {
        if (typeof content === 'string') await below.writeText(path, content);
        else await below.writeFile(path, content);
      }
    },
  };
}

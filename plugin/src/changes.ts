import type { FileAccess } from "./file-access.js";

/** A file to write, or to remove (content null); undo writes the old content back. */
export interface FileChange {
  path: string;
  content: string | null;
}

/**
 * Writes the changes one after the other and returns the old content of every file, for undo.
 * If one write fails, the files already written are put back before the error goes on: no half-saved change.
 */
export async function applyChanges(files: FileAccess, changes: readonly FileChange[]): Promise<FileChange[]> {
  const before = await Promise.all(changes.map(async ({ path }) => ({ path, content: await files.read(path) })));
  const put = (change: FileChange) => (change.content === null ? files.remove(change.path) : files.write(change.path, change.content));
  const done: FileChange[] = [];
  try {
    for (const change of changes) {
      await put(change);
      done.push(before.find((b) => b.path === change.path)!);
    }
  } catch (error) {
    for (const old of done.reverse()) await put(old).catch(() => undefined);
    throw error;
  }
  return before;
}

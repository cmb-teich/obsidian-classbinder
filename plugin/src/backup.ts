/**
 * Automatic backup of the data store: once a day a copy of every file in `<root>/.backups/<date>/`,
 * the newest 30 are kept. Synchronisation (a cloud folder) alone also carries a deletion or an overwrite along; a snapshot does not.
 * The key file with the names lies outside the store and is not copied (no second copy of names).
 */
import { messages } from "../../src/core/index.js";
import type { FileChange } from "./changes.js";
import type { FileAccess } from "./file-access.js";

export const BACKUP_FOLDER = ".backups";
export const KEEP_SNAPSHOTS = 30;
/** Files of a subject taken out of a class; never pruned, not a snapshot to restore. */
export const REMOVED_FOLDER = "entfernt";

const text = messages.plugin.backup;

export interface Snapshot {
  /** Folder name: the date, or the date with a suffix (before a restore). */
  name: string;
  fileCount: number;
}

async function allFiles(files: FileAccess, folder: string, skip: string | null): Promise<string[]> {
  const own = await files.list(folder);
  const inner = await Promise.all((await files.folders(folder)).filter((f) => f !== skip).map((f) => allFiles(files, f, skip)));
  return [...own, ...inner.flat()].sort();
}

const backupRoot = (root: string) => `${root}/${BACKUP_FOLDER}`;

/** Every file of the store, without the backups. */
export const storeFilesOf = (files: FileAccess, root: string) => allFiles(files, root, backupRoot(root));

/** Copies the store into `.backups/<name>/`. */
export async function takeSnapshot(files: FileAccess, root: string, name: string): Promise<void> {
  const written: string[] = [];
  try {
    for (const path of await storeFilesOf(files, root)) {
      const content = await files.read(path);
      if (content === null) continue;
      const target = `${backupRoot(root)}/${name}/${path.slice(root.length + 1)}`;
      await files.write(target, content);
      written.push(target);
    }
  } catch (error) {
    // An incomplete copy must not stand as the snapshot of the day: restoring it would remove the files it lacks.
    for (const path of written) await files.remove(path).catch(() => undefined);
    throw error;
  }
}

/** Snapshots, newest first. */
export async function snapshotsOf(files: FileAccess, root: string): Promise<Snapshot[]> {
  const folders = await files.folders(backupRoot(root));
  const snapshots = await Promise.all(
    folders.map(async (folder) => ({ name: folder.slice(backupRoot(root).length + 1), fileCount: (await allFiles(files, folder, null)).length })),
  );
  return snapshots.sort((a, b) => b.name.localeCompare(a.name));
}

/** The snapshot of the day, if there is none yet; the oldest beyond 30 are removed. True when one was taken. */
export async function dailySnapshot(files: FileAccess, root: string, date: string): Promise<boolean> {
  const existing = await snapshotsOf(files, root);
  if (existing.some((s) => s.name === date)) return false;
  await takeSnapshot(files, root, date);
  for (const old of (await snapshotsOf(files, root)).filter((s) => s.name !== REMOVED_FOLDER).slice(KEEP_SNAPSHOTS)) {
    for (const path of await allFiles(files, `${backupRoot(root)}/${old.name}`, null)) await files.remove(path);
  }
  return true;
}

/** What restoring a snapshot changes: files that differ get their old content, files added since then are removed. */
export async function restoreChanges(files: FileAccess, root: string, name: string): Promise<FileChange[]> {
  const folder = `${backupRoot(root)}/${name}`;
  const saved = await allFiles(files, folder, null);
  if (saved.length === 0) throw new Error(text.unknownSnapshot(name));
  const changes: FileChange[] = [];
  const restored = new Set<string>();
  for (const path of saved) {
    const target = `${root}/${path.slice(folder.length + 1)}`;
    restored.add(target);
    const content = await files.read(path);
    if (content !== null && content !== (await files.read(target))) changes.push({ path: target, content });
  }
  for (const path of await storeFilesOf(files, root)) if (!restored.has(path)) changes.push({ path, content: null });
  return changes;
}

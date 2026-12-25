import type { FileAccess } from "./file-access.js";

/**
 * File access that remembers what the plugin last read or wrote of each file. Before a change is saved,
 * `changedOutside` tells which of its files differ on the disk now: another device (OneDrive) has written them since,
 * and saving the view's older state would silently overwrite that work.
 */
export interface TrackedFiles extends FileAccess {
  changedOutside(paths: readonly string[]): Promise<string[]>;
}

export function trackedFiles(files: FileAccess): TrackedFiles {
  const seen = new Map<string, string | null>();
  return {
    read: async (path) => {
      const content = await files.read(path);
      seen.set(path, content);
      return content;
    },
    write: async (path, content) => {
      await files.write(path, content);
      seen.set(path, content);
    },
    list: (folder) => files.list(folder),
    folders: (folder) => files.folders(folder),
    remove: async (path) => {
      await files.remove(path);
      seen.set(path, null);
    },
    changedOutside: async (paths) => {
      const changed: string[] = [];
      for (const path of paths) {
        if (seen.has(path) && seen.get(path) !== (await files.read(path))) changed.push(path);
      }
      return changed;
    },
  };
}

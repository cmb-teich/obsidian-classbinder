import { messages } from "../../src/core/index.js";

const text = messages.plugin.settings;

export interface PathStatus {
  isProblem: boolean;
  text: string;
}

/** Store folder: exists in the vault and holds courses.json. */
export function storeFolderStatus(found: { isFolder: boolean; hasCourses: boolean }): PathStatus {
  if (!found.isFolder) return { isProblem: true, text: text.folderMissing };
  if (!found.hasCourses) return { isProblem: true, text: text.storeWithoutCourses };
  return { isProblem: false, text: text.storeFound };
}

/** Key file: exists, and its IDs fit the store (the register); a wrong file would show IDs instead of names. */
export function keyFileStatus(people: ReadonlyMap<string, unknown> | null, registered: readonly string[]): PathStatus {
  if (people === null) return { isProblem: true, text: text.keyFileMissing };
  if (registered.length === 0) return { isProblem: false, text: text.keyFileNames(people.size) };
  const named = registered.filter((id) => people.has(id)).length;
  if (named === registered.length) return { isProblem: false, text: text.keyFileAll(named) };
  if (named === 0) return { isProblem: true, text: text.keyFileNone(registered.length) };
  return { isProblem: true, text: text.keyFileSome(named, registered.length) };
}

import { messages } from "../../src/core/index.js";
/** The few file operations the plugin needs; in Obsidian the vault adapter, in tests a map. */
export interface FileAccess {
  /** Content of a text file, or null when it does not exist. */
  read(path: string): Promise<string | null>;
  write(path: string, content: string): Promise<void>;
  /** Paths of the files directly inside a folder; empty when the folder does not exist. */
  list(folder: string): Promise<string[]>;
  /** Paths of the folders directly inside a folder; empty when the folder does not exist. */
  folders(folder: string): Promise<string[]>;
  /** Removes a file and the folder it leaves empty; used to undo a file that was created. */
  remove(path: string): Promise<void>;
}

/** The few calls of Node's fs the plugin uses outside the vault (desktop only). */
export interface NodeFs {
  existsSync(path: string): boolean;
  readFileSync(path: string, encoding: "utf8"): string;
  writeFileSync(path: string, content: string): void;
  mkdirSync(path: string, options: { recursive: true }): unknown;
  readdirSync(path: string, options: { withFileTypes: true }): { name: string; isDirectory(): boolean }[];
  rmSync(path: string, options: { force: true }): void;
}

/** "/…" and "~/…" lie outside the vault; everything else is a vault path (one field, the plugin tells). */
export const isOutsidePath = (path: string) => path.startsWith("/") || path === "~" || path.startsWith("~/");

const parentOf = (path: string) => path.slice(0, path.lastIndexOf("/"));

/** Files on the disk through Node's fs; "~" stands for the home folder. */
export function nodeFiles(fs: NodeFs, home: string): FileAccess {
  const full = (path: string) => (path === "~" || path.startsWith("~/") ? home + path.slice(1) : path);
  const entries = (folder: string) => (fs.existsSync(full(folder)) ? fs.readdirSync(full(folder), { withFileTypes: true }) : []);
  return {
    read: async (path) => (fs.existsSync(full(path)) ? fs.readFileSync(full(path), "utf8") : null),
    write: async (path, content) => {
      fs.mkdirSync(parentOf(full(path)), { recursive: true });
      fs.writeFileSync(full(path), content);
    },
    list: async (folder) => entries(folder).filter((e) => !e.isDirectory()).map((e) => `${folder}/${e.name}`),
    folders: async (folder) => entries(folder).filter((e) => e.isDirectory()).map((e) => `${folder}/${e.name}`),
    // Undo removes only the file: a folder outside the vault belongs to the user.
    remove: async (path) => fs.rmSync(full(path), { force: true }),
  };
}

/** Vault paths go to the vault, paths outside to the disk; without a disk (phone) outside reads nothing and writes fail. */
export function routedFiles(vault: FileAccess, outside: FileAccess | null): FileAccess {
  const pick = (path: string): FileAccess | null => (isOutsidePath(path) ? outside : vault);
  const fail = () => Promise.reject(new Error(messages.plugin.outsideDesktopOnly));
  return {
    read: async (path) => (pick(path) ? pick(path)!.read(path) : null),
    write: (path, content) => (pick(path) ? pick(path)!.write(path, content) : fail()),
    list: async (folder) => (pick(folder) ? pick(folder)!.list(folder) : []),
    folders: async (folder) => (pick(folder) ? pick(folder)!.folders(folder) : []),
    remove: (path) => (pick(path) ? pick(path)!.remove(path) : fail()),
  };
}

/** A file chosen in the system dialog: inside the vault it becomes a vault path, otherwise it stays absolute. */
export function vaultRelative(absolute: string, vaultPath: string): string {
  const base = vaultPath.replace(/\/+$/, "");
  return absolute.startsWith(`${base}/`) ? absolute.slice(base.length + 1) : absolute;
}

/** A place chosen in the system dialog as it is saved; null where it is not allowed. */
export function toSettingsPath(chosen: string, options: { where: "vault" | "anywhere"; keepInsideAsVaultPath: boolean }, vault: string): string | null {
  const relative = vaultRelative(chosen, vault);
  const inside = relative !== chosen;
  if (inside) return options.keepInsideAsVaultPath ? relative : chosen;
  return options.where === "vault" ? null : chosen;
}

/** Node's fs in Obsidian on the desktop; null on phones and tablets. */
export function desktopFiles(): FileAccess | null {
  const req = typeof window === "undefined" ? undefined : (window as unknown as { require?: (id: string) => unknown }).require;
  if (!req) return null;
  const os = req("os") as { homedir(): string };
  return nodeFiles(req("fs") as NodeFs, os.homedir());
}

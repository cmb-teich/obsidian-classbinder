import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import type { FileAccess } from "../../plugin/src/file-access.js";

/** In-memory vault folder for tests, optionally filled from a folder on disk. */
export class MemoryFiles implements FileAccess {
  readonly files = new Map<string, string>();

  static fromFolder(folder: string, prefix: string): MemoryFiles {
    const memory = new MemoryFiles();
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else memory.files.set(`${prefix}/${relative(folder, path)}`, readFileSync(path, "utf8"));
      }
    };
    walk(folder);
    return memory;
  }

  async read(path: string): Promise<string | null> {
    return this.files.get(path) ?? null;
  }

  async write(path: string, content: string): Promise<void> {
    this.files.set(path, content);
  }

  async folders(folder: string): Promise<string[]> {
    const inside = [...this.files.keys()].filter((p) => p.startsWith(`${folder}/`)).map((p) => p.slice(folder.length + 1));
    return [...new Set(inside.filter((p) => p.includes("/")).map((p) => `${folder}/${p.split("/")[0]}`))];
  }

  async remove(path: string): Promise<void> {
    this.files.delete(path);
  }

  async list(folder: string): Promise<string[]> {
    return [...this.files.keys()].filter((p) => p.startsWith(`${folder}/`) && !p.slice(folder.length + 1).includes("/"));
  }
}

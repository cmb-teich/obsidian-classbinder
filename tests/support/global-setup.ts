/**
 * Writes the invented test data before every run (no test data in the repository).
 * Generated from fixed seeds, so every run sees the same files: fixtures/dummy/, fixtures/store/ and the
 * random cases of the cross-check (fixtures/crosscheck/random.json, percent.json). All of them are ignored by git.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { generate } from "../../scripts/dummy.js";
import { generateStore } from "../../scripts/dummy-store.js";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));

function writeAll(folder: string, files: Record<string, string>): void {
  rmSync(folder, { recursive: true, force: true });
  for (const [path, content] of Object.entries(files)) {
    const target = join(folder, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
}

export default function setup(): void {
  writeAll(join(ROOT, "fixtures/dummy"), generate());
  writeAll(join(ROOT, "fixtures/store"), generateStore().files);
  // The independent Python reference writes its random cases itself (fixed seeds).
  execFileSync("python3", [join(ROOT, "scripts/crosscheck.py")], { cwd: ROOT, stdio: "ignore" });
  execFileSync("python3", [join(ROOT, "scripts/crosscheck_percent.py")], { cwd: ROOT, stdio: "ignore" });
}

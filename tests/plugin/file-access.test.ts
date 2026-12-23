import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import * as fs from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { nodeFiles, routedFiles, vaultRelative } from "../../plugin/src/file-access.js";
import { MemoryFiles } from "./memory-files.js";

const temp: string[] = [];
const tempDir = () => {
  const dir = mkdtempSync(join(tmpdir(), "km-"));
  temp.push(dir);
  return dir;
};
afterEach(() => temp.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

describe("plugin: files in and outside the vault", () => {
  it("sends relative paths to the vault and absolute ones to the disk", async () => {
    const vault = new MemoryFiles();
    const dir = tempDir();
    const files = routedFiles(vault, nodeFiles(fs, dir));
    await files.write("noten/a.json", "in");
    await files.write(`${dir}/Schluessel/key.csv`, "out");
    expect(vault.files.get("noten/a.json")).toBe("in");
    expect(readFileSync(join(dir, "Schluessel/key.csv"), "utf8")).toBe("out");
    expect(await files.read(`${dir}/Schluessel/key.csv`)).toBe("out");
    expect(await files.read(`${dir}/missing.csv`)).toBeNull();
  });

  it("expands ~ to the home folder", async () => {
    const home = tempDir();
    const files = routedFiles(new MemoryFiles(), nodeFiles(fs, home));
    await files.write("~/key.csv", "x");
    expect(readFileSync(join(home, "key.csv"), "utf8")).toBe("x");
  });

  it("removes a created file outside the vault again (undo)", async () => {
    const dir = tempDir();
    const files = routedFiles(new MemoryFiles(), nodeFiles(fs, dir));
    await files.write(`${dir}/key.csv`, "x");
    await files.remove(`${dir}/key.csv`);
    expect(await files.read(`${dir}/key.csv`)).toBeNull();
  });

  it("on a phone reads nothing outside the vault and refuses to write there", async () => {
    const files = routedFiles(new MemoryFiles(), null);
    expect(await files.read("/Users/x/key.csv")).toBeNull();
    await expect(files.write("/Users/x/key.csv", "x")).rejects.toThrow(/Desktop/);
  });

  it("turns a file chosen inside the vault into a vault path", () => {
    expect(vaultRelative("/Users/x/Vault/Schluessel/key.csv", "/Users/x/Vault")).toBe("Schluessel/key.csv");
    expect(vaultRelative("/Users/x/Other/key.csv", "/Users/x/Vault")).toBe("/Users/x/Other/key.csv");
    expect(vaultRelative("/Users/x/Vault2/key.csv", "/Users/x/Vault")).toBe("/Users/x/Vault2/key.csv");
  });
});

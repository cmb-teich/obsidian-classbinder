import { describe, expect, it } from "vitest";
import { applyChanges } from "../../plugin/src/changes.js";
import { MemoryFiles } from "./memory-files.js";

describe("plugin: writing a change of several files", () => {
  it("returns the old content for undo", async () => {
    const disk = new MemoryFiles();
    disk.files.set("a", "1");
    expect(await applyChanges(disk, [{ path: "a", content: "2" }, { path: "b", content: "new" }])).toEqual([{ path: "a", content: "1" }, { path: "b", content: null }]);
    expect([disk.files.get("a"), disk.files.get("b")]).toEqual(["2", "new"]);
  });

  it("puts back what it wrote when a later write fails", async () => {
    const disk = new MemoryFiles();
    disk.files.set("a", "1");
    const breaking = Object.assign(Object.create(disk), { write: async (path: string, content: string) => (path === "c" ? Promise.reject(new Error("voll")) : disk.write(path, content)) });
    await expect(applyChanges(breaking, [{ path: "a", content: "2" }, { path: "b", content: "new" }, { path: "c", content: "x" }])).rejects.toThrow("voll");
    expect([...disk.files]).toEqual([["a", "1"]]);
  });
});

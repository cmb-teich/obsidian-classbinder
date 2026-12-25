import { describe, expect, it } from "vitest";
import { trackedFiles } from "../../plugin/src/tracked-files.js";
import { MemoryFiles } from "./memory-files.js";

describe("plugin: noticing that another device changed a file", () => {
  it("reports a file that differs from what was read, and not what the plugin wrote itself or never read", async () => {
    const disk = new MemoryFiles();
    disk.files.set("a.json", "1");
    disk.files.set("b.json", "1");
    const files = trackedFiles(disk);
    await files.read("a.json");
    await files.read("b.json");
    await files.read("missing.json");
    expect(await files.changedOutside(["a.json", "b.json", "missing.json", "other.json"])).toEqual([]);
    disk.files.set("a.json", "2"); // another device
    disk.files.set("missing.json", "new");
    disk.files.set("other.json", "x"); // never read: nothing to compare with
    expect(await files.changedOutside(["a.json", "b.json", "missing.json", "other.json"])).toEqual(["a.json", "missing.json"]);
    await files.write("a.json", "3");
    await files.remove("missing.json");
    expect(await files.changedOutside(["a.json", "missing.json"])).toEqual([]);
  });
});

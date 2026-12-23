import { describe, expect, it } from "vitest";
import { newStoreFiles, storeState } from "../../plugin/src/store-setup.js";
import { loadStore } from "../../plugin/src/store.js";
import { MemoryFiles } from "./memory-files.js";

const ROOT = "noten";

describe("plugin: setting up a new data store", () => {
  it("knows an empty or missing folder, a store, and a half one", async () => {
    const files = new MemoryFiles();
    expect(await storeState(files, ROOT)).toBe("none");
    await files.write(`${ROOT}/settings.json`, "{}");
    expect(await storeState(files, ROOT)).toBe("partial");
    await files.write(`${ROOT}/courses.json`, "{}");
    expect(await storeState(files, ROOT)).toBe("store");
  });

  it("writes a store that loads: no courses, the school's default weights 50/20/20/10", async () => {
    const files = new MemoryFiles();
    for (const f of newStoreFiles(ROOT)) await files.write(f.path, f.content);
    const store = await loadStore(files, ROOT);
    expect(store.courses.courses).toEqual([]);
    expect(store.settings.defaults.categories.map((c) => [c.id, c.weight])).toEqual([
      ["written", 50], ["participation", 20], ["assessment1", 20], ["assessment2", 10],
    ]);
    expect(store.settings.defaults.allowsDecimalGrades).toBe(true);
    expect(store.register).toEqual([]);
  });
});

import { describe, expect, it } from "vitest";
import { BACKUP_FOLDER, dailySnapshot, KEEP_SNAPSHOTS, restoreChanges, snapshotsOf, storeFilesOf, takeSnapshot } from "../../plugin/src/backup.js";
import { MemoryFiles } from "./memory-files.js";

const ROOT = "K";
const store = () => MemoryFiles.fromFolder("fixtures/store", ROOT);

describe("plugin: automatic backup of the data store", () => {
  it("copies every file of the store into .backups/<date>, without earlier backups", async () => {
    const files = store();
    const before = await storeFilesOf(files, ROOT);
    expect(before.length).toBeGreaterThan(10);
    expect(before.some((p) => p.includes(BACKUP_FOLDER))).toBe(false);
    await takeSnapshot(files, ROOT, "2026-12-20");
    for (const path of before) expect(await files.read(`${ROOT}/${BACKUP_FOLDER}/2026-12-20/${path.slice(ROOT.length + 1)}`)).toBe(await files.read(path));
    expect(await storeFilesOf(files, ROOT)).toEqual(before);
  });

  it("leaves no incomplete snapshot behind when copying fails halfway (restoring it would delete the missing files)", async () => {
    const files = store();
    const paths = await storeFilesOf(files, ROOT);
    const breaking = Object.assign(Object.create(files), {
      write: async (path: string, content: string) => (path.endsWith(paths.at(-1)!.slice(ROOT.length + 1)) && path.includes(BACKUP_FOLDER) ? Promise.reject(new Error("voll")) : files.write(path, content)),
    });
    await expect(dailySnapshot(breaking, ROOT, "2026-12-20")).rejects.toThrow("voll");
    expect(await snapshotsOf(files, ROOT)).toEqual([]);
    expect(await dailySnapshot(files, ROOT, "2026-12-20")).toBe(true);
  });

  it("takes one snapshot a day and keeps the newest 30", async () => {
    // A small store: 36 snapshots of the full one take seconds in memory.
    const files = new MemoryFiles();
    for (const path of ["courses.json", "settings.json", "courses/A/entries.json"]) await files.write(`${ROOT}/${path}`, path);
    expect(await dailySnapshot(files, ROOT, "2026-12-20")).toBe(true);
    expect(await dailySnapshot(files, ROOT, "2026-12-20")).toBe(false);
    for (let day = 1; day <= 35; day++) await dailySnapshot(files, ROOT, `2027-01-${String(day).padStart(2, "0")}`);
    const snapshots = await snapshotsOf(files, ROOT);
    expect(snapshots).toHaveLength(KEEP_SNAPSHOTS);
    expect([snapshots[0]!.name, snapshots.at(-1)!.name]).toEqual(["2027-01-35", "2027-01-06"]);
    expect(snapshots[0]!.fileCount).toBe((await storeFilesOf(files, ROOT)).length);
  });

  it("restores a snapshot: changed files back, files added since then removed", async () => {
    const files = store();
    await takeSnapshot(files, ROOT, "2026-12-20");
    const original = (await files.read(`${ROOT}/courses.json`))!;
    await files.write(`${ROOT}/courses.json`, "{}");
    await files.write(`${ROOT}/courses/NEW/entries.json`, "{}");
    const changes = await restoreChanges(files, ROOT, "2026-12-20");
    expect(changes).toContainEqual({ path: `${ROOT}/courses.json`, content: original });
    expect(changes).toContainEqual({ path: `${ROOT}/courses/NEW/entries.json`, content: null });
    // Unchanged files are left alone.
    expect(changes).toHaveLength(2);
  });

  it("refuses an unknown snapshot", async () => {
    await expect(restoreChanges(store(), ROOT, "1999-01-01")).rejects.toThrow();
  });

  it("backs up and restores a store in a nested folder like Classbinder/Daten", async () => {
    const nested = "Classbinder/Daten";
    const files = new MemoryFiles();
    for (const path of ["courses.json", "settings.json", "courses/A/entries.json"]) await files.write(`${nested}/${path}`, path);
    expect(await dailySnapshot(files, nested, "2026-12-20")).toBe(true);
    await files.write(`${nested}/courses/A/entries.json`, "changed");
    const changes = await restoreChanges(files, nested, "2026-12-20");
    expect(changes.length).toBeGreaterThan(0);
    expect((await snapshotsOf(files, nested)).map((s) => s.name)).toEqual(["2026-12-20"]);
    expect(await storeFilesOf(files, nested)).toHaveLength(3);
  });
});

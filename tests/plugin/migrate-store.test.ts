import { describe, expect, it } from "vitest";
import { coursesSchema, messages } from "../../src/core/index.js";
import { restoreChanges } from "../../plugin/src/backup.js";
import { MIGRATION_NOTICE_MS, migrateStoreIfNeeded } from "../../plugin/src/migrate-store.js";
import { loadClasses, loadCourse, loadStore, StoreError } from "../../plugin/src/store.js";
import { legacyCalculate } from "../support/legacy-v2.js";
import { storeV2, TRACK_OF, v2Files, dataFor, type Json } from "../support/store-v2.js";
import { MemoryFiles } from "./memory-files.js";

const TRACKS = Object.keys(TRACK_OF);
const ROOT = "noten";

const memory = (settings: Json = {}) => {
  const input = storeV2(TRACKS, { settings });
  const files = new MemoryFiles();
  for (const [path, content] of v2Files(input, ROOT)) files.files.set(path, content);
  return { input, files };
};
const copyOf = (files: MemoryFiles) => new Map(files.files);
const storeContent = (files: MemoryFiles) => new Map([...files.files].filter(([path]) => !path.startsWith(`${ROOT}/.backups/`)));

/** Grades of every course as 1.4 calculated them on the old data and as 1.5 calculates the migrated store. */
async function expectSameGrades(files: MemoryFiles, input: ReturnType<typeof storeV2>) {
  const store = await loadStore(files, ROOT);
  for (const old of (input.courses as Json).courses as Json[]) {
    const before = legacyCalculate({ settings: input.settings as Json, course: old, ...dataFor(old), gradeKeys: input.gradeKeys });
    const after = (await loadCourse(files, store, old.id)).result;
    const grades = (students: Json[]) => students.map(({ studentId, suggestedGrade, manualGrade, decimalGrade, categories }) => ({ studentId, suggestedGrade, manualGrade, decimalGrade, categories }));
    expect(grades(after.students)).toEqual(grades(before.students));
  }
}

describe("plugin: opening a store of version 1.4", () => {
  it("makes a complete copy, writes the new form and keeps every grade", async () => {
    const { input, files } = memory({ trackGradeKeys: { "A-AV": "key-1" }, courses: { "BY25-M": { gradeKeyId: "anlage-a" } } });
    const before = copyOf(files);
    const report = await migrateStoreIfNeeded(files, ROOT);
    expect(report).toEqual({ migrated: true, backup: "vor-1-5" });
    // the copy is byte for byte the old store
    for (const [path, content] of before) expect(files.files.get(`${ROOT}/.backups/vor-1-5/${path.slice(ROOT.length + 1)}`)).toBe(content);
    expect(JSON.parse(files.files.get(`${ROOT}/settings.json`)!).schema).toBe(3);
    expect(JSON.parse(files.files.get(`${ROOT}/courses/CZ24-IF/entries.json`)!).schema).toBe(3);
    expect(JSON.parse(files.files.get(`${ROOT}/grade-keys/key-1.json`)!).schema).toBe(3);
    expect(JSON.parse(files.files.get(`${ROOT}/subjects.json`)!).schema).toBe(3);
    expect((await loadClasses(files, ROOT, coursesSchema.parse(JSON.parse(files.files.get(`${ROOT}/courses.json`)!)))).map((c) => [c.name, c.info?.gradeKeyId])).toEqual([
      ["AX23", "key-1"], ["BY25", "anlage-b-c"], ["CZ21", "anlage-b-c"], ["CZ24", "anlage-d-q"], ["DW21", "anlage-a"], ["EV21", "anlage-b-c"],
    ]);
    await expectSameGrades(files, input);
  });

  it("the names of the grades of the key in use become the one setting; the key files lose them", async () => {
    const { files } = memory({ trackGradeKeys: { "A-AV": "key-1" } });
    const path = `${ROOT}/grade-keys/key-1.json`;
    const own = { 1: "Spitze", 2: "gut", 3: "befriedigend", 4: "ausreichend", 5: "mangelhaft", 6: "ungenügend" };
    files.files.set(path, JSON.stringify({ ...JSON.parse(files.files.get(path)!), labels: own }));
    await migrateStoreIfNeeded(files, ROOT);
    expect(JSON.parse(files.files.get(`${ROOT}/settings.json`)!).gradeLabels).toEqual(own);
    expect(JSON.parse(files.files.get(path)!)).not.toHaveProperty("labels");
    const store = await loadStore(files, ROOT);
    expect(store.settings.gradeLabels).toEqual(own);
  });

  it("does nothing for a store that is current or empty, and a second time", async () => {
    const empty = new MemoryFiles();
    expect(await migrateStoreIfNeeded(empty, ROOT)).toEqual({ migrated: false });
    const { files } = memory();
    await migrateStoreIfNeeded(files, ROOT);
    const after = copyOf(files);
    expect(await migrateStoreIfNeeded(files, ROOT)).toEqual({ migrated: false });
    expect(copyOf(files)).toEqual(after);
  });

  it("refuses a store of a newer version", async () => {
    const { files } = memory();
    const settings = JSON.parse(files.files.get(`${ROOT}/settings.json`)!);
    files.files.set(`${ROOT}/settings.json`, JSON.stringify({ ...settings, schema: 4 }));
    await expect(migrateStoreIfNeeded(files, ROOT)).rejects.toThrow(/neueren Version/);
  });

  it("changes nothing and names the problem when a file cannot be read", async () => {
    const { files } = memory();
    files.files.set(`${ROOT}/courses.json`, "{ kaputt");
    const before = copyOf(files);
    await expect(migrateStoreIfNeeded(files, ROOT)).rejects.toThrow(StoreError);
    expect(copyOf(files)).toEqual(before);
  });

  it("changes nothing when the data does not fit the new form (no backup made either)", async () => {
    const { files } = memory();
    const raw = JSON.parse(files.files.get(`${ROOT}/courses/BY25-M/entries.json`)!);
    raw.entries[0].weight = 0;
    files.files.set(`${ROOT}/courses/BY25-M/entries.json`, JSON.stringify(raw));
    const before = copyOf(files);
    await expect(migrateStoreIfNeeded(files, ROOT)).rejects.toThrow(/entries\.json/);
    expect(copyOf(files)).toEqual(before);
  });

  it("changes nothing when the backup cannot be made", async () => {
    const { files } = memory();
    const before = copyOf(files);
    const failing = Object.assign(Object.create(files), {
      write: async (path: string, content: string) => {
        if (path.includes("/.backups/")) throw new Error("Platte voll");
        return files.write(path, content);
      },
    });
    await expect(migrateStoreIfNeeded(failing, ROOT)).rejects.toThrow(/Sicherung.*Platte voll|Platte voll/s);
    expect(storeContent(files)).toEqual(storeContent({ files: before } as unknown as MemoryFiles));
  });

  it("changes nothing when the backup is not an exact copy", async () => {
    const { files } = memory();
    const before = copyOf(files);
    const lossy = Object.assign(Object.create(files), {
      write: async (path: string, content: string) => files.write(path, path.includes("/.backups/") && path.endsWith("courses.json") ? content.slice(0, -5) : content),
    });
    await expect(migrateStoreIfNeeded(lossy, ROOT)).rejects.toThrow(/Sicherung/);
    expect(storeContent(files)).toEqual(storeContent({ files: before } as unknown as MemoryFiles));
  });

  it("continues where it stopped: an interruption after courses.json leaves a store the next opening completes", async () => {
    const { input, files } = memory({ courses: { "AX23-D": { categories: { assessment2: { weight: 5 } } } } });
    const clean = memory({ courses: { "AX23-D": { categories: { assessment2: { weight: 5 } } } } });
    await migrateStoreIfNeeded(clean.files, ROOT);
    const breaking = Object.assign(Object.create(files), {
      write: async (path: string, content: string) => {
        if (path === `${ROOT}/settings.json`) throw new Error("Verbindung weg");
        return files.write(path, content);
      },
    });
    await expect(migrateStoreIfNeeded(breaking, ROOT)).rejects.toThrow(/unterbrochen.*Verbindung weg/s);
    expect(JSON.parse(files.files.get(`${ROOT}/courses.json`)!).schema).toBe(3);
    expect(JSON.parse(files.files.get(`${ROOT}/settings.json`)!).schema).toBe(2);
    expect(await migrateStoreIfNeeded(files, ROOT)).toEqual({ migrated: true, backup: "vor-1-5" });
    expect(storeContent(files)).toEqual(storeContent(clean.files));
    await expectSameGrades(files, input);
  });

  it("completes after an interruption at every single write, to the same store as a clean run", async () => {
    const settings = { trackGradeKeys: { "A-AV": "key-1" }, courses: { "AX23-D": { categories: { assessment2: { weight: 5 } } } } };
    const clean = memory(settings);
    await migrateStoreIfNeeded(clean.files, ROOT);
    const writes = memory(settings);
    const counted: string[] = [];
    await migrateStoreIfNeeded(Object.assign(Object.create(writes.files), { write: async (path: string, content: string) => (counted.push(path), writes.files.write(path, content)) }), ROOT);
    const failures: string[] = [];
    for (const [n, path] of counted.entries()) {
      const { input, files } = memory(settings);
      const breaking = Object.assign(Object.create(files), {
        write: async (target: string, content: string) => {
          if (target === path) throw new Error("Verbindung weg");
          return files.write(target, content);
        },
      });
      try {
        await expect(migrateStoreIfNeeded(breaking, ROOT)).rejects.toThrow();
        await migrateStoreIfNeeded(files, ROOT);
        expect(storeContent(files), path).toEqual(storeContent(clean.files));
        await expectSameGrades(files, input);
      } catch (error) {
        failures.push(`write ${n + 1} (${path}): ${error instanceof Error ? error.message.split("\n")[0] : String(error)}`);
      }
    }
    expect(failures).toEqual([]);
  });

  it("an old backup can be restored and is migrated again on the next opening", async () => {
    const { input, files } = memory();
    await migrateStoreIfNeeded(files, ROOT);
    for (const change of await restoreChanges(files, ROOT, "vor-1-5")) {
      if (change.content === null) files.files.delete(change.path);
      else files.files.set(change.path, change.content);
    }
    expect(JSON.parse(files.files.get(`${ROOT}/settings.json`)!).schema).toBe(2);
    expect(await migrateStoreIfNeeded(files, ROOT)).toEqual({ migrated: true, backup: "vor-1-5-2" });
    await expectSameGrades(files, input);
  });
});

describe("plugin: the notice about the conversion", () => {
  it("goes away by itself, and is short: two sentences, with the hint that every device needs 1.5", () => {
    expect(MIGRATION_NOTICE_MS).toBeGreaterThan(0);
    expect(MIGRATION_NOTICE_MS).toBeLessThanOrEqual(20_000);
    const message = messages.plugin.migration.done("vor-1-5");
    expect(message.split(/(?<=\.)\s+/)).toHaveLength(2);
    expect(message).toContain(".backups/vor-1-5");
    expect(message).toContain("Geräte");
  });
});

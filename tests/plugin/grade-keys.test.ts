import { describe, expect, it } from "vitest";
import { settingsSchema, type Course, type GradeKey } from "../../src/core/index.js";
import { assignKeys, copyKey, coursesUsing, deleteProblem, exportKey, importKey, keyFromForm, newKey, keyUsedBy, mergeGradeKeys, saveKey } from "../../plugin/src/grade-keys.js";
import { profile } from "../support/fixtures.js";

const percentKey = (id: string, name: string, bounds = [90, 75, 60, 45, 20, 0]): GradeKey => ({
  schema: 2,
  id,
  name,
  type: "percentSteps",
  steps: bounds.map((minPercent, i) => ({ grade: i + 1, minPercent })),
  labels: { 1: "sehr gut", 2: "gut", 3: "befriedigend", 4: "ausreichend", 5: "mangelhaft", 6: "ungenügend" },
});
const shipped = [percentKey("anlage-a", "Anlage A", [92, 81, 67, 50, 30, 0]), percentKey("anlage-b-c", "Anlage B/C")];
const course = (id: string, track: Course["track"], profileId: string): Course => ({ id, className: id, subject: "D", program: "X", track, term: "2026-1", profileId });
const courses = [course("AX23-D", "A-AV", "av"), course("DW21-IT", "A", "track-a")];
const settings = settingsSchema.parse({ schema: 2, defaults: profile() });
const keys = [...shipped];

describe("plugin: editable grading keys", () => {
  it("lets own keys replace shipped ones with the same id and adds the others", () => {
    const own = [percentKey("anlage-b-c", "Eigene B/C"), percentKey("key-1", "Zusatz")];
    expect(mergeGradeKeys(shipped, own).map((k) => k.name)).toEqual(["Anlage A", "Eigene B/C", "Zusatz"]);
  });

  it("reads the form into a key and refuses gaps or wrong order", () => {
    const values = { name: "Neu", "step:1": "95", "step:2": "80,5", "step:3": "65", "step:4": "50", "step:5": "25", "step:6": "0", "label:1": "top" };
    const key = keyFromForm(shipped[1]!, values) as GradeKey;
    expect(key.name).toBe("Neu");
    expect(key.steps[1]).toEqual({ grade: 2, minPercent: 80.5 });
    expect(key.labels["1"]).toBe("top");
    expect(typeof keyFromForm(shipped[1]!, { ...values, "step:3": "85" })).toBe("string");
    expect(typeof keyFromForm(shipped[1]!, { ...values, "step:6": "5" })).toBe("string");
    expect(typeof keyFromForm(shipped[1]!, { ...values, name: " " })).toBe("string");
  });

  it("copies a key under a new id", () => {
    const copy = copyKey(shipped[0]!, keys, "Kopie");
    expect(copy.id).toBe("key-1");
    expect(copy.steps).toEqual(shipped[0]!.steps);
    expect(copyKey(shipped[0]!, [...keys, copy], "Kopie 2").id).toBe("key-2");
  });

  it("knows which tracks and courses use a key", () => {
    expect(keyUsedBy(settings, "anlage-b-c")).toEqual(["A-AV", "B", "C", "D-EF"]);
    expect(coursesUsing(settings, courses, "anlage-a").map((c) => c.id)).toEqual(["DW21-IT"]);
  });

  it("changes a used key for all courses in place", () => {
    const edited = { ...shipped[0]!, name: "Anlage A neu" };
    const result = saveKey(settings, courses, keys, edited, "all");
    expect(result.key).toEqual(edited);
    expect(result.settings).toEqual(settings);
    expect(result.previous).toBeNull();
  });

  it("keeps the old version for existing courses when only new courses shall use the change", () => {
    const edited = { ...shipped[0]!, name: "Anlage A neu" };
    const { key, previous, settings: next } = saveKey(settings, courses, keys, edited, "newOnly");
    expect(key.id).toBe("key-1");
    expect(previous).toMatchObject({ id: "anlage-a", name: "Anlage A (bisherige Fassung)", steps: shipped[0]!.steps });
    expect(next.trackGradeKeys).toEqual({ A: "key-1" });
    expect(next.courses["DW21-IT"]?.gradeKeyId).toBe("anlage-a");
    expect(next.courses["AX23-D"]).toBeUndefined();
  });

  it("assigns keys to tracks and pins existing courses on request", () => {
    const all = assignKeys(settings, courses, { "A-AV": "anlage-a" }, "all");
    expect(all.trackGradeKeys).toEqual({ "A-AV": "anlage-a" });
    expect(all.courses["AX23-D"]).toBeUndefined();
    const newOnly = assignKeys(settings, courses, { "A-AV": "anlage-a" }, "newOnly");
    expect(newOnly.courses["AX23-D"]?.gradeKeyId).toBe("anlage-b-c");
    expect(assignKeys(all, courses, { "A-AV": "anlage-b-c" }, "all").trackGradeKeys).toEqual({});
  });
});

describe("plugin: grading keys in the data store", () => {
  it("loads own key files next to the shipped keys", async () => {
    const { MemoryFiles } = await import("./memory-files.js");
    const { newStoreFiles } = await import("../../plugin/src/store-setup.js");
    const { loadStore } = await import("../../plugin/src/store.js");
    const files = new MemoryFiles();
    for (const { path, content } of newStoreFiles("noten")) await files.write(path, content);
    expect((await loadStore(files, "noten")).gradeKeys.map((k) => k.name)).toEqual(["Anlage A", "Anlage B/C (auch AV und D-EF)", "Anlage D (Q1/Q2)"]);
    await files.write("noten/grade-keys/key-1.json", JSON.stringify(percentKey("key-1", "Eigener")));
    expect((await loadStore(files, "noten")).gradeKeys.map((k) => k.id)).toEqual(["anlage-a", "anlage-b-c", "anlage-d-q", "key-1"]);
  });
});

describe("plugin: new and deleted grading keys", () => {
  it("starts a new key from the steps of its kind", () => {
    const key = newKey(keys, "Neu", "percentSteps");
    expect([key.id, key.name, key.steps]).toEqual(["key-1", "Neu", shipped[0]!.steps]);
  });
  it("refuses to delete shipped or used keys", () => {
    expect(deleteProblem(settings, courses, shipped[0]!)).toContain("mitgeliefert");
    const own = percentKey("key-1", "Eigen");
    const assigned = assignKeys(settings, courses, { B: "key-1" }, "all");
    expect(deleteProblem(assigned, courses, own)).toContain("verwendet");
    expect(deleteProblem(settings, courses, own)).toBeNull();
  });
});

describe("plugin: grading keys as files", () => {
  it("exports a key with its format and reads it back under a new id", () => {
    const file = exportKey(shipped[0]!);
    expect(JSON.parse(file)).toMatchObject({ format: "classbinder-grade-key", version: 1, key: { name: "Anlage A", type: "percentSteps" } });
    expect(JSON.parse(file).key.id).toBeUndefined();
    const imported = importKey(file, [percentKey("anlage-b-c", "Anlage B/C")]) as GradeKey;
    expect([imported.id, imported.name, imported.steps]).toEqual(["key-1", "Anlage A", shipped[0]!.steps]);
  });
  it("never replaces a key with the same name", () => {
    const imported = importKey(exportKey(shipped[0]!), keys) as GradeKey;
    expect([imported.id, imported.name]).toEqual(["key-1", "Anlage A (importiert)"]);
  });
  it("refuses broken files, wrong steps and newer versions with a message", () => {
    expect(importKey("kein json", keys)).toMatch(/JSON/);
    const broken = JSON.parse(exportKey(shipped[0]!));
    broken.key.steps[2].minPercent = 95;
    expect(typeof importKey(JSON.stringify(broken), keys)).toBe("string");
    expect(importKey(JSON.stringify({ ...JSON.parse(exportKey(shipped[0]!)), version: 2 }), keys)).toMatch(/neuere/);
    expect(typeof importKey(JSON.stringify({ hello: 1 }), keys)).toBe("string");
  });
});

import { describe, expect, it } from "vitest";
import { settingsSchema, type Course, type Courses, type GradeKey } from "../../src/core/index.js";
import { classesUsing, copyKey, coursesUsing, deleteProblem, exportKey, importKey, keyFromForm, keyUsage, newKey, mergeGradeKeys, saveKey, setClassKey } from "../../plugin/src/grade-keys.js";
import { profile } from "../support/fixtures.js";

const percentKey = (id: string, name: string, bounds = [90, 75, 60, 45, 20, 0]): GradeKey => ({
  schema: 3,
  id,
  name,
  type: "percentSteps",
  steps: bounds.map((minPercent, i) => ({ grade: i + 1, minPercent })),
  labels: { 1: "sehr gut", 2: "gut", 3: "befriedigend", 4: "ausreichend", 5: "mangelhaft", 6: "ungenügend" },
});
const shipped = [percentKey("anlage-a", "Anlage A", [92, 81, 67, 50, 30, 0]), percentKey("anlage-b-c", "Anlage B/C")];
const course = (id: string, className: string, gradeKeyId: string, term = "2026-1"): Course => ({ id, className, subject: "D", term, gradeKeyId });
const courses = [course("AX23-D", "AX23", "anlage-b-c"), course("DW21-IT", "DW21", "anlage-a"), course("DW21-M", "DW21", "anlage-b-c")];
const classes = [
  { name: "AX23", info: { gradeKeyId: "anlage-b-c" } },
  { name: "DW21", info: { gradeKeyId: "anlage-a" } },
];
const settings = settingsSchema.parse({ schema: 3, defaults: profile() });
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
    expect(keyFromForm(shipped[1]!, { ...values, "step:3": "85" })).toMatchObject({ message: expect.any(String) });
    expect(keyFromForm(shipped[1]!, { ...values, "step:6": "5" })).toMatchObject({ field: "step:6" });
    expect(keyFromForm(shipped[1]!, { ...values, name: " " })).toMatchObject({ field: "name" });
  });

  it("reads how the key calculates and the switch “exactly x,5 counts to the better grade”: stored only where it differs from the default of the way of calculating", () => {
    const values = { name: "IHK-artig", "step:1": "92", "step:2": "81", "step:3": "67", "step:4": "50", "step:5": "30", "step:6": "0" };
    // grades: on is the default, only “off” is stored
    const marksOn = keyFromForm(shipped[0]!, { ...values, calc: "marks", halfMarks: "on", halfPercent: "on" }) as GradeKey;
    expect(marksOn).not.toHaveProperty("calc");
    expect(marksOn).not.toHaveProperty("halfToBetter");
    expect(keyFromForm(shipped[0]!, { ...values, calc: "marks", halfMarks: "off", halfPercent: "on" })).toMatchObject({ halfToBetter: false });
    // percent: off is the default, only “on” is stored; each way reads its own field
    const percentOff = keyFromForm(shipped[0]!, { ...values, calc: "percent", halfMarks: "off", halfPercent: "off" }) as GradeKey;
    expect(percentOff).toMatchObject({ calc: "percent" });
    expect(percentOff).not.toHaveProperty("halfToBetter");
    expect(keyFromForm(shipped[0]!, { ...values, calc: "percent", halfMarks: "off", halfPercent: "on" })).toMatchObject({ calc: "percent", halfToBetter: true });
    // a key that has the switch keeps it when the form is saved
    expect(keyFromForm({ ...shipped[0]!, calc: "percent", halfToBetter: true } as GradeKey, { ...values, calc: "percent", halfPercent: "on" })).toMatchObject({ halfToBetter: true });
    // without the fields in the form nothing changes
    expect(keyFromForm({ ...shipped[0]!, halfToBetter: false } as GradeKey, values)).toMatchObject({ halfToBetter: false });
  });

  it("reads the switch of a key with points", () => {
    const points = { schema: 3, id: "p", name: "P", type: "pointSteps", steps: Array.from({ length: 16 }, (_, i) => ({ grade: 15 - i, minPercent: i === 15 ? 0 : 95 - i * 6 })), labels: Object.fromEntries(Array.from({ length: 16 }, (_, i) => [String(i), `${i} Punkte`])) } as unknown as GradeKey;
    const stepValues = Object.fromEntries((points.steps as { grade: number; minPercent: number }[]).map((s) => [`step:${s.grade}`, String(s.minPercent)]));
    expect(keyFromForm(points, { name: "P2", ...stepValues, calc: "percent", halfPoints: "on" })).not.toHaveProperty("calc");
    expect(keyFromForm(points, { name: "P2", ...stepValues, halfPoints: "off" })).toMatchObject({ halfToBetter: false });
    expect(keyFromForm(points, { name: "P2", ...stepValues, halfPoints: "on" })).not.toHaveProperty("halfToBetter");
  });

  it("copies a key under a new id", () => {
    const copy = copyKey(shipped[0]!, keys, "Kopie");
    expect(copy.id).toBe("key-1");
    expect(copy.steps).toEqual(shipped[0]!.steps);
    expect(copyKey(shipped[0]!, [...keys, copy], "Kopie 2").id).toBe("key-2");
  });

  it("knows which classes and subjects use a key", () => {
    expect(classesUsing(classes, "anlage-b-c").map((c) => c.name)).toEqual(["AX23"]);
    expect(coursesUsing(settings, courses, "anlage-a").map((c) => c.id)).toEqual(["DW21-IT"]);
    // DW21 has the key Anlage A; its subject M deviates and is named on its own
    expect(keyUsage(settings, courses, classes, "anlage-b-c")).toEqual({ classes: ["AX23"], subjects: ["DW21 D"] });
    expect(keyUsage(settings, courses, classes, "anlage-a")).toEqual({ classes: ["DW21"], subjects: [] });
  });

  it("changes a used key for all courses in place", () => {
    const edited = { ...shipped[0]!, name: "Anlage A neu" };
    const result = saveKey(settings, courses, classes, keys, edited, "all");
    expect(result.key).toEqual(edited);
    expect(result.classInfos).toEqual({});
    expect(result.previous).toBeNull();
  });

  it("keeps the old version for existing courses when only new courses shall use the change", () => {
    const edited = { ...shipped[0]!, name: "Anlage A neu" };
    const { key, previous, classInfos } = saveKey(settings, courses, classes, keys, edited, "newOnly");
    expect(key.id).toBe("key-1");
    expect(previous).toMatchObject({ id: "anlage-a", name: "Anlage A (bisherige Fassung)", steps: shipped[0]!.steps });
    // new subjects of the class get the new key; the existing ones carry the old id themselves
    expect(classInfos).toEqual({ DW21: { gradeKeyId: "key-1" } });
  });

  it("changes the key of a class for new subjects only, or for the subjects of the open term too", () => {
    const all: Courses = { schema: 3, courses: [course("DW21-IT", "DW21", "anlage-a", "2026-2"), course("DW21-IT-1", "DW21", "anlage-a", "2026-1")] };
    const info = { gradeKeyId: "anlage-a" };
    const newOnly = setClassKey(info, all, "DW21", "2026-2", "anlage-b-c", "newOnly");
    expect(newOnly.info).toEqual({ gradeKeyId: "anlage-b-c" });
    expect(newOnly.courses).toEqual(all);
    const everything = setClassKey(info, all, "DW21", "2026-2", "anlage-b-c", "all");
    expect(everything.courses.courses.map((c) => [c.id, c.gradeKeyId])).toEqual([["DW21-IT", "anlage-b-c"], ["DW21-IT-1", "anlage-a"]]);
  });
});

describe("plugin: grading keys in the data store", () => {
  it("loads own key files next to the shipped keys", async () => {
    const { MemoryFiles } = await import("./memory-files.js");
    const { newStoreFiles } = await import("../../plugin/src/store-setup.js");
    const { loadStore } = await import("../../plugin/src/store.js");
    const files = new MemoryFiles();
    for (const { path, content } of newStoreFiles("noten")) await files.write(path, content);
    expect((await loadStore(files, "noten")).gradeKeys.map((k) => k.name)).toEqual(["Anlage A", "Anlage B/C und AV", "Anlage D (EF)", "Anlage D (Q1/Q2) (Punkte)", "IHK (Prozent)"]);
    await files.write("noten/grade-keys/key-1.json", JSON.stringify(percentKey("key-1", "Eigener")));
    expect((await loadStore(files, "noten")).gradeKeys.map((k) => k.id)).toEqual(["anlage-a", "anlage-b-c", "anlage-d-ef", "anlage-d-q", "ihk", "key-1"]);
  });
});

describe("plugin: new and deleted grading keys", () => {
  it("starts a new key from the steps of its kind", () => {
    const key = newKey(keys, "Neu", "percentSteps");
    expect([key.id, key.name, key.steps]).toEqual(["key-1", "Neu", shipped[0]!.steps]);
  });
  it("refuses to delete shipped or used keys", () => {
    const shippedIds = ["anlage-a", "anlage-b-c"];
    expect(deleteProblem(settings, courses, classes, shipped[0]!, shippedIds)).toContain("mitgeliefert");
    const own = percentKey("key-1", "Eigen");
    const usedByClass = [{ name: "EV21", info: { gradeKeyId: "key-1" } }];
    expect(deleteProblem(settings, courses, usedByClass, own, shippedIds)).toContain("verwendet");
    expect(deleteProblem(settings, [course("EV21-M", "EV21", "key-1")], [], own, shippedIds)).toContain("verwendet");
    expect(deleteProblem(settings, courses, classes, own, shippedIds)).toBeNull();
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
  it("reads a key file exported by 1.4, whose key still says data form 2", () => {
    const file = JSON.parse(exportKey(shipped[0]!));
    file.key.schema = 2;
    const imported = importKey(JSON.stringify(file), keys) as GradeKey;
    expect(typeof imported).toBe("object");
    expect([imported.schema, imported.name, imported.steps]).toEqual([3, "Anlage A (importiert)", shipped[0]!.steps]);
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

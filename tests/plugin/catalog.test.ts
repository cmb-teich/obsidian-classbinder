import { describe, expect, it } from "vitest";
import { addCatalogSubject, catalogOf, changeCatalogSubject, removeCatalogSubject, setWeights } from "../../plugin/src/catalog.js";
import { AdminError } from "../../plugin/src/admin.js";
import { coursesSchema, settingsSchema, subjectCatalogSchema } from "../../src/core/index.js";
import { read } from "../support/fixtures.js";

const courses = coursesSchema.parse(JSON.parse(read("fixtures/store/courses.json")));
const settings = settingsSchema.parse(JSON.parse(read("fixtures/store/settings.json")));
const empty = { schema: 2 as const, subjects: [] };

describe("plugin catalog: subjects", () => {
  it("takes the subjects of existing courses into the list when there is no catalog yet", () => {
    const catalog = catalogOf(null, courses);
    expect(catalog.subjects.map((s) => s.code)).toEqual(["D", "E", "IF", "M"]);
    expect(subjectCatalogSchema.safeParse(catalog).success).toBe(true);
  });

  it("keeps names from the catalog and adds codes only courses know", () => {
    const catalog = catalogOf({ schema: 2, subjects: [{ code: "D", name: "Deutsch" }, { code: "BI" }] }, courses);
    expect(catalog.subjects).toEqual([{ code: "BI" }, { code: "D", name: "Deutsch" }, { code: "E" }, { code: "IF" }, { code: "M" }]);
  });

  it("adds a subject with trimmed code and optional name, sorted", () => {
    const one = addCatalogSubject(empty, " BI ", "  ");
    const two = addCatalogSubject(one, "IF", "Informatik");
    expect(two.subjects).toEqual([{ code: "BI" }, { code: "IF", name: "Informatik" }]);
  });

  it("refuses an empty code, a code that is too long and a code that exists in other case", () => {
    expect(() => addCatalogSubject(empty, "  ", "")).toThrow(AdminError);
    expect(() => addCatalogSubject(empty, "X".repeat(13), "")).toThrow(AdminError);
    expect(() => addCatalogSubject({ schema: 2, subjects: [{ code: "IF" }] }, "if", "")).toThrow(AdminError);
  });

  it("changes code and name and carries the new code into every course, keeping course IDs", () => {
    const catalog = catalogOf(null, courses);
    const result = changeCatalogSubject(catalog, courses, "D", "MuI", "Deutsch");
    expect(result.catalog.subjects).toContainEqual({ code: "MuI", name: "Deutsch" });
    expect(result.catalog.subjects.some((s) => s.code === "D")).toBe(false);
    const renamed = result.courses.courses.filter((c) => c.subject === "MuI");
    expect(renamed.map((c) => c.id)).toEqual(courses.courses.filter((c) => c.subject === "D").map((c) => c.id));
    expect(renamed.length).toBeGreaterThan(0);
  });

  it("allows keeping the code while changing only the name, and refuses a code another subject has", () => {
    const catalog = catalogOf(null, courses);
    expect(changeCatalogSubject(catalog, courses, "D", "D", "Medien").catalog.subjects).toContainEqual({ code: "D", name: "Medien" });
    expect(() => changeCatalogSubject(catalog, courses, "D", "m", "")).toThrow(AdminError);
  });
});

describe("plugin catalog: weights", () => {
  it("sets the default weights and the share of the previous term", () => {
    const next = setWeights(settings, null, { categories: { written: 40, participation: 30 }, previousShare: 25 });
    const weights = Object.fromEntries(next.defaults.categories.map((c) => [c.id, c.weight]));
    expect(weights).toMatchObject({ written: 40, participation: 30, assessment1: 20, assessment2: 10 });
    expect(next.defaults.previousTerm.value).toBe(25);
    expect(settingsSchema.safeParse(next).success).toBe(true);
  });

  it("writes a course patch only for changed fields and removes it again when all fields follow the defaults", () => {
    const patched = setWeights(settings, "AX23-D", { categories: { written: 60, participation: null }, previousShare: null });
    expect(patched.courses["AX23-D"]).toEqual({ categories: { written: { weight: 60 } } });
    const back = setWeights(patched, "AX23-D", { categories: { written: null }, previousShare: null });
    expect(back.courses["AX23-D"]).toBeUndefined();
    expect(settingsSchema.safeParse(patched).success).toBe(true);
  });

  it("keeps other fields of a course patch, also when it lists categories as an array", () => {
    const withArray = { ...settings, courses: { X: { gradeKeyId: "anlage-a", categories: [{ id: "written", name: "Klausur", weight: 50 }] } } };
    const next = setWeights(withArray, "X", { categories: { written: 70 }, previousShare: 10 });
    expect(next.courses.X).toEqual({ gradeKeyId: "anlage-a", categories: { written: { name: "Klausur", weight: 70 } }, previousTerm: { value: 10 } });
  });

  it("renames an area for all courses or for one course; empty follows the defaults again", () => {
    const all = setWeights(settings, null, { categories: {}, previousShare: null, names: { assessment1: "Projektarbeit" } });
    expect(all.defaults.categories.find((c) => c.id === "assessment1")?.name).toBe("Projektarbeit");
    const one = setWeights(settings, "AX23-D", { categories: {}, previousShare: null, names: { assessment1: "Referat" } });
    expect(one.courses["AX23-D"]).toEqual({ categories: { assessment1: { name: "Referat" } } });
    expect(setWeights(one, "AX23-D", { categories: {}, previousShare: null, names: { assessment1: null } }).courses["AX23-D"]).toBeUndefined();
    expect(settingsSchema.safeParse(one).success).toBe(true);
  });

  it("sets and removes the planned number of assessments of a course next to its weights", () => {
    const planned = setWeights(settings, "AX23-D", { categories: { written: 60 }, previousShare: null, planned: { written: 2, assessment1: 3 } });
    expect(planned.courses["AX23-D"]).toEqual({ categories: { written: { weight: 60, plannedCount: 2 }, assessment1: { plannedCount: 3 } } });
    const back = setWeights(planned, "AX23-D", { categories: { written: null }, previousShare: null, planned: { written: null, assessment1: null } });
    expect(back.courses["AX23-D"]).toBeUndefined();
    expect(settingsSchema.safeParse(planned).success).toBe(true);
  });

  it("switches whether the previous term counts by default, without touching its share", () => {
    const on = setWeights(settings, null, { categories: {}, previousShare: null, previousIncluded: true });
    expect(on.defaults.previousTerm).toMatchObject({ isActive: true, value: settings.defaults.previousTerm.value });
    const off = setWeights(on, null, { categories: {}, previousShare: null, previousIncluded: false });
    expect(off.defaults.previousTerm.isActive).toBe(false);
  });

  it("stores a planned range such as 2–3 and removes the upper end with a single number", () => {
    const ranged = setWeights(settings, "AX23-D", { categories: {}, previousShare: null, planned: { written: { min: 2, max: 3 } } });
    expect(ranged.courses["AX23-D"]).toEqual({ categories: { written: { plannedCount: 2, plannedMax: 3 } } });
    const single = setWeights(ranged, "AX23-D", { categories: {}, previousShare: null, planned: { written: { min: 2, max: 2 } } });
    expect(single.courses["AX23-D"]).toEqual({ categories: { written: { plannedCount: 2 } } });
    expect(settingsSchema.safeParse(ranged).success).toBe(true);
  });

  it("stores the lessons per week and whether the subject has written work, per course", () => {
    const set = setWeights(settings, "AX23-D", { categories: {}, previousShare: null, hoursPerWeek: 4, isWritten: false });
    expect(set.courses["AX23-D"]).toEqual({ hoursPerWeek: 4, categories: { written: { isActive: false } } });
    expect(settingsSchema.safeParse(set).success).toBe(true);
    const back = setWeights(set, "AX23-D", { categories: {}, previousShare: null, hoursPerWeek: null, isWritten: null });
    expect(back.courses["AX23-D"]).toBeUndefined();
  });

  it("refuses lessons per week that are not a positive number", () => {
    expect(() => setWeights(settings, "AX23-D", { categories: {}, previousShare: null, hoursPerWeek: 0 })).toThrow(AdminError);
    expect(() => setWeights(settings, "AX23-D", { categories: {}, previousShare: null, hoursPerWeek: 41 })).toThrow(AdminError);
  });

  it("refuses a planned number that is not a whole number from 1", () => {
    expect(() => setWeights(settings, "AX23-D", { categories: {}, previousShare: null, planned: { written: 0 } })).toThrow(AdminError);
    expect(() => setWeights(settings, "AX23-D", { categories: {}, previousShare: null, planned: { written: 1.5 } })).toThrow(AdminError);
  });

  it("refuses a negative weight and a share above 100", () => {
    expect(() => setWeights(settings, null, { categories: { written: -1 }, previousShare: null })).toThrow(AdminError);
    expect(() => setWeights(settings, null, { categories: {}, previousShare: 101 })).toThrow(AdminError);
  });
});

describe("plugin catalog: removing a subject", () => {
  const catalog = catalogOf(null, courses);
  it("removes a subject no course uses", () => {
    const withDe = addCatalogSubject(catalog, "DE", "Deutsch");
    expect(removeCatalogSubject(withDe, courses, "DE").subjects.map((s) => s.code)).toEqual(catalog.subjects.map((s) => s.code));
  });
  it("refuses a subject a class still has, and names the classes", () => {
    expect(() => removeCatalogSubject(catalog, courses, "D")).toThrow(/AX23/);
    expect(() => removeCatalogSubject(catalog, courses, "XY")).toThrow(AdminError);
  });
});


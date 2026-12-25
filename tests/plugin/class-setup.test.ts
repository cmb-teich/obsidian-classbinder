import { describe, expect, it } from "vitest";
import { coursesSchema, settingsSchema } from "../../src/core/index.js";
import { AdminError } from "../../plugin/src/admin.js";
import { CLASS_KEY, chosenKeyId, setCourseKey, setupClass, shownKeyChoice } from "../../plugin/src/class-setup.js";
import { setWeights } from "../../plugin/src/catalog.js";
import { read } from "../support/fixtures.js";

const courses = coursesSchema.parse(JSON.parse(read("fixtures/store/courses.json")));
const settings = settingsSchema.parse(JSON.parse(read("fixtures/store/settings.json")));

describe("plugin: setting up a class with its subjects", () => {
  const input = { className: "FX26", gradeKeyId: "ihk", term: "2026/27-1", subjects: ["D", "M"] };

  it("creates one subject per tick with the key of the class", () => {
    const result = setupClass(courses, input);
    expect(result.created.map((c) => [c.id, c.subject, c.gradeKeyId, c.term])).toEqual([
      ["FX26-D", "D", "ihk", "2026/27-1"],
      ["FX26-M", "M", "ihk", "2026/27-1"],
    ]);
    expect(result.courses.courses).toHaveLength(courses.courses.length + 2);
    expect(coursesSchema.safeParse(result.courses).success).toBe(true);
  });

  it("works without any subject", () => {
    const result = setupClass(courses, { ...input, subjects: [] });
    expect(result.created).toEqual([]);
    expect(result.courses).toEqual(courses);
  });

  it("refuses one subject twice", () => {
    expect(() => setupClass(courses, { ...input, subjects: ["D", "D"] })).toThrow(AdminError);
  });
});

describe("plugin: another key for one subject", () => {
  it("changes only that subject", () => {
    const next = setCourseKey(courses, "BY25-M", "anlage-a");
    expect(next.courses.map((c) => [c.id, c.gradeKeyId])).toEqual(courses.courses.map((c) => [c.id, c.id === "BY25-M" ? "anlage-a" : c.gradeKeyId]));
  });
  it("refuses an unknown subject", () => {
    expect(() => setCourseKey(courses, "XX", "anlage-a")).toThrow(AdminError);
  });
});

describe("plugin: the written grade of a subject", () => {
  it("is stored only where the subject differs from the default", () => {
    const on = setWeights(settings, "AX23-D", { categories: {}, previousShare: null, writtenRequired: true });
    expect(on.courses["AX23-D"]).toEqual({ categories: { written: { isRequired: true } } });
    const back = setWeights(on, "AX23-D", { categories: {}, previousShare: null, writtenRequired: null });
    expect(back.courses["AX23-D"]).toBeUndefined();
    expect(settingsSchema.safeParse(on).success).toBe(true);
  });
});

describe("plugin: the key list of a subject", () => {
  it("shows the key of the class as 'like the class' and saves it as that key", () => {
    expect(shownKeyChoice("anlage-a", "anlage-a")).toBe(CLASS_KEY);
    expect(shownKeyChoice("ihk", "anlage-a")).toBe("ihk");
    expect(shownKeyChoice("ihk", undefined)).toBe("ihk");
    expect(chosenKeyId(CLASS_KEY, "anlage-a")).toBe("anlage-a");
    expect(chosenKeyId("ihk", "anlage-a")).toBe("ihk");
    expect(chosenKeyId(CLASS_KEY, undefined)).toBe(CLASS_KEY);
  });
});

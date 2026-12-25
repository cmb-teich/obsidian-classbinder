import { describe, expect, it } from "vitest";
import { resolveProfile, settingsSchema, type GradeKey } from "../../src/core/index.js";
import { avCourse, gradeKey, profile } from "../support/fixtures.js";

const settingsWith = (course: object = {}, student: object = {}) =>
  settingsSchema.parse({
    schema: 3,
    defaults: profile(),
    courses: { "AX23-D": course },
    students: { "AX23-D": { S07: student } },
  });
const weights = (r: ReturnType<typeof resolveProfile>) => r.profile.categories.map((c) => c.weight);

describe("T-HIE hierarchy", () => {
  it("takes the defaults without a patch", () => {
    const r = resolveProfile(settingsWith(), avCourse, "S01");
    expect(weights(r)).toEqual([50, 20, 20, 10]);
    expect(new Set(Object.values(r.origins))).toEqual(new Set(["default"]));
  });
  it("lets the course override and the student override the course", () => {
    const settings = settingsWith(
      { categories: { assessment2: { weight: 5 } } },
      { categories: { assessment2: { weight: 15 } } },
    );
    const other = resolveProfile(settings, avCourse, "S01");
    const s07 = resolveProfile(settings, avCourse, "S07");
    expect([weights(other)[3], other.origins["categories.assessment2.weight"]]).toEqual([5, "course"]);
    expect([weights(s07)[3], s07.origins["categories.assessment2.weight"]]).toEqual([15, "student"]);
    expect(s07.origins["categories.assessment2.name"]).toBe("default");
  });
  it("merges categories by ID, also in list form", () => {
    const r = resolveProfile(settingsWith({ categories: [{ id: "assessment2", isActive: false }] }), avCourse, "S01");
    expect(r.profile.categories.map((c) => [c.id, c.isActive])).toEqual([
      ["written", true], ["participation", true], ["assessment1", true], ["assessment2", false],
    ]);
  });
  it("adds a new category if all required fields are present", () => {
    const added = { name: "Projekt", weight: 10, scale: "grade", aggregation: "mean", isActive: true };
    const r = resolveProfile(settingsWith({ categories: { project: added } }), avCourse, "S01");
    expect(r.profile.categories.at(-1)).toMatchObject({ id: "project", weight: 10 });
    expect(r.origins["categories.project.weight"]).toBe("course");
    const incomplete = settingsWith({ categories: { project: { weight: 10 } } });
    expect(() => resolveProfile(incomplete, avCourse, "S01")).toThrow(/project/);
  });
  it("merges previous term and rounding field by field", () => {
    const settings = settingsWith({ rounding: { gradeFromAverage: "alwaysBetter" } }, { previousTerm: { isActive: false } });
    const r = resolveProfile(settings, avCourse, "S07");
    expect(r.profile.previousTerm).toMatchObject({ isActive: false, value: 20 });
    expect([
      r.origins["previousTerm.isActive"], r.origins["previousTerm.value"], r.origins["rounding.gradeFromAverage"],
    ]).toEqual(["student", "default", "course"]);
  });
  it("rejects an unknown field in a patch", () => expect(() => settingsWith({ weight: 1 })).toThrow());
});

describe("T-KUR the course carries its grade key", () => {
  const key = (id: string, extra: object = {}) => ({ ...gradeKey("anlage-b-c"), id, ...extra }) as GradeKey;
  const keys = [gradeKey("anlage-a"), gradeKey("anlage-b-c"), gradeKey("anlage-d-q")];

  it.each(["anlage-a", "anlage-b-c", "anlage-d-q"])("takes the key %s from the course", (gradeKeyId) => {
    const r = resolveProfile(settingsWith(), { ...avCourse, gradeKeyId }, "S01", keys);
    expect(r.profile.gradeKeyId).toBe(gradeKeyId);
    expect(r.origins.gradeKeyId).toBe("default");
  });
  it("lets the student patch name another key", () => {
    const r = resolveProfile(settingsWith({}, { gradeKeyId: "anlage-a" }), avCourse, "S07", keys);
    expect([r.profile.gradeKeyId, r.origins.gradeKeyId]).toEqual(["anlage-a", "student"]);
  });
  it("takes rounding and the name of the written area from the key unless a patch says otherwise", () => {
    const own = [key("own", { rounding: "halfToBetter", writtenName: "Klausuren" })];
    const course = { ...avCourse, gradeKeyId: "own" };
    const plain = resolveProfile(settingsWith(), course, "S01", own).profile;
    expect([plain.rounding.gradeFromAverage, plain.categories[0]!.name]).toEqual(["halfToBetter", "Klausuren"]);
    const patched = resolveProfile(settingsWith({ rounding: { gradeFromAverage: "commercial" }, categories: { written: { name: "Arbeiten" } } }), course, "S01", own).profile;
    expect([patched.rounding.gradeFromAverage, patched.categories[0]!.name]).toEqual(["commercial", "Arbeiten"]);
  });
  it("leaves the defaults alone for a key without such settings", () => {
    const r = resolveProfile(settingsWith(), avCourse, "S01", keys).profile;
    expect([r.rounding.gradeFromAverage, r.categories[0]!.name, r.categories[0]!.isRequired]).toEqual(["truncateDecimal", "Schriftliche Leistung", false]);
  });
  it("takes the duty to grade the written area from the settings of the course", () => {
    const r = resolveProfile(settingsWith({ categories: { written: { isRequired: true } } }), avCourse, "S01", keys);
    expect(r.profile.categories[0]!.isRequired).toBe(true);
  });
});

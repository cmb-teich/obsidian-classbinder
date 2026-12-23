import { describe, expect, it } from "vitest";
import { resolveProfile, settingsSchema } from "../../src/core/index.js";
import { avCourse, profile } from "../support/fixtures.js";

const settingsWith = (course: object = {}, student: object = {}) =>
  settingsSchema.parse({
    schema: 2,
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

describe("T-KUR the track determines grade key and duty", () => {
  const settings = settingsWith();
  it.each([
    ["A", "track-a", "anlage-a", true],
    ["A-AV", "av", "anlage-b-c", false],
    ["B", "track-b", "anlage-b-c", true],
    ["C", "track-c", "anlage-b-c", true],
    ["D-EF", "track-d-ef", "anlage-b-c", true],
  ] as const)("track %s", (track, profileId, gradeKeyId, isRequired) => {
    const r = resolveProfile(settings, { ...avCourse, track, profileId }, "S01");
    expect([r.profile.gradeKeyId, r.profile.categories[0]!.isRequired]).toEqual([gradeKeyId, isRequired]);
  });
  it("lets the course patch override the grade key", () => {
    const r = resolveProfile(settingsWith({ gradeKeyId: "anlage-a" }), avCourse, "S01");
    expect(r.profile.gradeKeyId).toBe("anlage-a");
  });
  it("reports E06 if track and profile do not match or the track is missing", () => {
    expect(() => resolveProfile(settings, { ...avCourse, track: "C" }, "S01")).toThrow(/E06/);
    expect(() => resolveProfile(settings, { ...avCourse, track: "D-Q" }, "S01")).toThrow(/E06/);
  });
});

describe("grade key per track", () => {
  it("follows the track template unless the settings assign another key", () => {
    expect(resolveProfile(settingsWith(), avCourse, "S01").profile.gradeKeyId).toBe("anlage-b-c");
    const assigned = settingsSchema.parse({ ...settingsWith(), trackGradeKeys: { "A-AV": "own-key" } });
    expect(resolveProfile(assigned, avCourse, "S01").profile.gradeKeyId).toBe("own-key");
  });
  it("lets a course keep its own key against the assignment", () => {
    const settings = settingsSchema.parse({ ...settingsWith({ gradeKeyId: "anlage-b-c" }), trackGradeKeys: { "A-AV": "own-key" } });
    expect(resolveProfile(settings, avCourse, "S01").profile.gradeKeyId).toBe("anlage-b-c");
  });
});

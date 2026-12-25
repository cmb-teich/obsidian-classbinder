import { describe, expect, it } from "vitest";
import {
  calculateCourse,
  coursesSchema,
  entriesSchema,
  manualGradesSchema,
  membershipsSchema,
  previousGradesSchema,
  settingsSchema,
  type CourseRun,
  type GradingError,
} from "../../src/core/index.js";
import { COURSE, courseRun, first, manual, other, type Scenario } from "../support/course.js";
import { gradeKey, readJson, TERM } from "../support/fixtures.js";
import { codes, entry, graded } from "../support/grading.js";

describe("names of the grades", () => {
  it("come from the settings of the store, for every grade of the course", () => {
    const run = courseRun({ entries: [graded("assessment1", 3)], manualGrades: [manual("overall", 2)] });
    const named = calculateCourse({ ...run, settings: { ...run.settings, gradeLabels: { 1: "sehr gut", 2: "gute Leistung", 3: "Drei", 4: "ausreichend", 5: "mangelhaft", 6: "ungenügend" } } }).students[0]!;
    expect([named.suggestedGradeLabel, named.finalGradeLabel]).toEqual(["Drei", "gute Leistung"]);
  });
});

describe("T-OVR manual grade", () => {
  const some = [graded("assessment1", 3)];
  it("replaces the suggestion as overall grade while it stays visible", () => {
    const r = first({ entries: some, manualGrades: [manual("overall", 2)] });
    expect([r.suggestedGrade, r.manualGrade, r.finalGrade, r.finalGradeLabel]).toEqual([3, 2, 2, "gut"]);
  });
  it("A9 with a manual overall grade 2", () => {
    const r = first({
      entries: [
        entry({ categoryId: "written", scale: "percent", value: 75 }),
        graded("participation", 2), graded("assessment1", 2), graded("assessment2", 2),
      ],
      previousGrades: [{ studentId: "S01", suggested: 5 }],
      manualGrades: [manual("overall", 2)],
    });
    expect([r.suggestedGrade, r.finalGrade]).toEqual([3, 2]);
  });
  it("accepts a category grade with one decimal (2,3), but the overall grade stays whole", () => {
    expect(manualGradesSchema.safeParse([manual("assessment1", 2.3), manual("written", 6)]).success).toBe(true);
    const r = first({ entries: some, manualGrades: [manual("assessment1", 2.3)] });
    const category = r.categories.find((c) => c.categoryId === "assessment1")!;
    expect(category.value?.toString()).toBe("23/10");
    expect(category.isManual).toBe(true);
  });
  it("calculates with a manual category grade and keeps the calculated value", () => {
    const r = first({ entries: some, manualGrades: [manual("assessment1", 1)] });
    expect(r.total?.toString()).toBe("1");
    expect(r.categories[2]).toMatchObject({ isManual: true });
    expect(r.categories[2]!.calculatedValue?.toString()).toBe("3");
  });
  it("also fills an empty required category", () => {
    const r = first({ manualGrades: [manual("written", 2)], patch: { categories: { written: { isRequired: true } } } });
    expect([r.suggestedGrade, codes(r)]).toEqual([2, []]);
  });
  it("applies without any entries", () => {
    const r = first({ manualGrades: [manual("overall", 4)] });
    expect([r.suggestedGrade, r.finalGrade]).toEqual([null, 4]);
  });
  it("counts only in the matching course and term", () => {
    const r = first({
      entries: some,
      manualGrades: [manual("overall", 1, { term: "2025/26-2" }), manual("overall", 1, { courseId: other.id })],
    });
    expect([r.manualGrade, r.finalGrade]).toEqual([null, 3]);
  });
  it.each([
    ["twice", [manual("overall", 1), manual("overall", 2)]],
    ["grade 16", [manual("overall", 16)]],
    ["grade 2.5", [manual("overall", 2.5)]],
    ["reason too long", [manual("overall", 2, { reason: "x".repeat(201) })]],
    ["category grade with two decimals", [manual("assessment1", 2.35)]],
    ["category grade 15.1", [manual("assessment1", 15.1)]],
  ])("rejects: %s", (_n, grades) => expect(manualGradesSchema.safeParse(grades).success).toBe(false));
  // The file allows 0 to 15 (points in Q1/Q2); a course with grades accepts only 1 to 6.
  it.each([
    ["grade 7", [manual("overall", 7)]],
    ["category grade 0.9", [manual("assessment1", 0.9)]],
    ["category grade 6.1", [manual("assessment1", 6.1)]],
  ])("rejects in a course with grades: %s", (_n, manualGrades) => {
    expect(() => calculateCourse(courseRun({ entries: [graded("assessment1", 2)], manualGrades }))).toThrow(/E00/);
  });
  it("rejects an unknown level", () => {
    expect(() => calculateCourse(courseRun({ manualGrades: [manual("xy", 2)] }))).toThrow(/xy/);
  });
});

describe("T-VOR previous term from the last run", () => {
  const entries = [graded("assessment1", 2)];
  const previousGrades = [{ studentId: "S01", suggested: 5, manual: 3 }];
  it("takes the manual grade with basis final", () => {
    expect(first({ entries, previousGrades }).previousTerm?.grade).toBe(3);
  });
  it("takes the suggestion with basis calculated", () => {
    const r = first({ entries, previousGrades, patch: { previousTerm: { basis: "calculated" } } });
    expect(r.previousTerm?.grade).toBe(5);
  });
  it("calculates both modes differently", () => {
    const total = (patch?: object) => first({ entries, previousGrades, patch }).total?.toString();
    expect([total(), total({ previousTerm: { mode: "weight" } })]).toEqual(["11/5", "5/2"]);
  });
  it("yields a row without grade and W03 with only the previous term", () => {
    const r = first({ previousGrades });
    expect([r.finalGrade, codes(r)]).toEqual([null, ["W03"]]);
    expect(r.previousTerm).toMatchObject({ grade: 3, path: "excluded" });
  });
  it("rejects a record without any grade", () => {
    expect(previousGradesSchema.safeParse([{ studentId: "S01" }]).success).toBe(false);
  });
});

describe("T-KW change of class", () => {
  it("gives every member of the course a row, also without any grade (decision 26)", () => {
    const memberships = [{ studentId: "S09", courseId: COURSE, from: "2026-08-01" }];
    const result = calculateCourse(courseRun({ entries: [graded("participation", 2)], memberships }));
    expect(result.students.map((s) => s.studentId)).toEqual(["S01", "S09"]);
    expect(result.students[1]).toMatchObject({ finalGrade: null });
  });
  it("ignores members of other courses", () => {
    const memberships = [{ studentId: "S09", courseId: other.id, from: "2026-08-01" }];
    expect(calculateCourse(courseRun({ entries: [graded("participation", 2)], memberships })).students).toHaveLength(1);
  });
  const broughtAlong = entry({
    categoryId: "written", scale: "percent", value: 91, gradeKeyId: "anlage-a", origin: { courseId: "FI1" },
  });
  it("converts with the entry's own grade key", () => {
    expect(first({ entries: [broughtAlong] }).suggestedGrade).toBe(2);
    expect(first({ entries: [entry({ categoryId: "written", scale: "percent", value: 91 })] }).suggestedGrade).toBe(1);
  });
  it("reports E05 for a missing grade key", () => {
    const entries = [{ ...broughtAlong, gradeKeyId: "missing" }];
    expect(() => calculateCourse(courseRun({ entries }))).toThrow(/E05/);
  });
  it("calculates the same student ID separately in two courses", () => {
    const entries = [graded("assessment1", 1), graded("assessment1", 5, { courseId: other.id })];
    expect(first({ entries }).suggestedGrade).toBe(1);
    expect(first({ entries, courseId: other.id }).suggestedGrade).toBe(5);
  });
  it("rejects overlapping and reversed membership periods", () => {
    const period = (from: string, to?: string) => ({ studentId: "S01", courseId: COURSE, from, to });
    const valid = (...periods: object[]) => membershipsSchema.safeParse(periods).success;
    expect(valid(period("2026-11-01", "2026-12-01"), period("2026-12-01"))).toBe(false);
    expect(valid(period("2026-12-02", "2026-12-01"))).toBe(false);
    expect(valid(period("2026-11-01", "2026-11-30"), period("2026-12-01"))).toBe(true);
  });
  it("reports W06 for entries outside the period and counts them anyway", () => {
    const r = first({
      entries: [graded("assessment1", 2, { date: "2026-10-01" })],
      memberships: [{ studentId: "S01", courseId: COURSE, from: "2026-11-01" }],
    });
    expect([r.suggestedGrade, codes(r)]).toEqual([2, ["W06"]]);
  });
});

describe("course run", () => {
  it("keeps the grade of every counting entry and the effective profile", () => {
    const percent = entry({ categoryId: "written", scale: "percent", value: 74 });
    const points = entry({ categoryId: "written", scale: "points", value: 45, max: 50 });
    const skipped = entry({ categoryId: "written", scale: "percent", value: 10, status: "notGraded" });
    const r = first({ entries: [percent, points, skipped], patch: { categories: { assessment2: { weight: 0 } } } });
    const written = r.categories.find((c) => c.categoryId === "written")!;
    expect(written.entries.map((e) => [e.entry.id, e.grade.toString()])).toEqual([[percent.id, "3"], [points.id, "1"]]);
    expect(r.profile.categories.find((c) => c.id === "assessment2")!.weight).toBe(0);
  });
  const sourceOf = (scenario: Scenario) => {
    try {
      calculateCourse(courseRun(scenario));
    } catch (error) {
      return (error as GradingError).source;
    }
    return "no error";
  };
  it("names the input an error comes from", () => {
    expect(sourceOf({ entries: [graded("unknown", 2)] })).toBe("entries");
    expect(sourceOf({ entries: [graded("assessment1", 2.5)] })).toBe("entries");
    expect(sourceOf({ entries: [{ ...graded("written", 2), gradeKeyId: "missing" }] })).toBe("entries");
    expect(sourceOf({ entries: [graded("assessment1", 2)], manualGrades: [manual("unknown", 2)] })).toBe("manualGrades");
    expect(sourceOf({ entries: [graded("assessment1", 2)], patch: { categories: [{ id: "new" }] } })).toBe("settings");
    expect(sourceOf({ courseId: "X1" })).toBe("courses");
  });
  it("reports E06 for an unknown course, also in entries and patches", () => {
    expect(() => calculateCourse(courseRun({ courseId: "X1" }))).toThrow(/E06/);
    expect(() => calculateCourse(courseRun({ entries: [graded("assessment1", 2, { courseId: "X1" })] }))).toThrow(/E06/);
  });
  it("calculates the dummy data in a stable order", () => {
    const dummy = (name: string) => readJson(`fixtures/dummy/${name}.json`);
    const run: CourseRun = {
      courseId: COURSE,
      term: TERM,
      settings: settingsSchema.parse(dummy("settings")),
      courses: coursesSchema.parse(dummy("courses")),
      entries: entriesSchema.parse(dummy("entries")),
      manualGrades: manualGradesSchema.parse(dummy("manual-grades")),
      gradeKeys: [gradeKey("anlage-b-c")],
    };
    const r = calculateCourse(run);
    const ids = r.students.map((s) => s.studentId);
    expect(ids).toHaveLength(24);
    expect(ids).toEqual([...ids].sort());
    expect(r.students.find((s) => s.studentId === "S05")!.finalGrade).toBe(2);
    expect(r.students.find((s) => s.studentId === "S07")!.origins["previousTerm.isActive"]).toBe("student");
    expect(calculateCourse(run)).toEqual(r);
  });
});

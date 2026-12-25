import { describe, expect, it } from "vitest";
import { nextTermChoices, nextTermCourses, previousGradesOf } from "../../plugin/src/next-term.js";
import { AdminError } from "../../plugin/src/admin.js";
import { loadCourse, loadStore } from "../../plugin/src/store.js";
import { coursesSchema, previousGradesSchema, settingsSchema } from "../../src/core/index.js";
import { read } from "../support/fixtures.js";
import { MemoryFiles } from "./memory-files.js";

const courses = coursesSchema.parse(JSON.parse(read("fixtures/store/courses.json")));
const settings = settingsSchema.parse(JSON.parse(read("fixtures/store/settings.json")));

describe("plugin: next term", () => {
  it("creates the subjects of a class for the next term that are not there yet, with the same grading key", () => {
    const { courses: next, created } = nextTermCourses(courses, settings, "AX23", "2026/27-1");
    // D already exists in 2026/27-2 (fixture), so only E is new.
    expect(created.map((c) => [c.from?.id, c.to.subject, c.to.term, c.to.gradeKeyId])).toEqual([["AX23-E", "E", "2026/27-2", "anlage-b-c"]]);
    expect(next.courses).toHaveLength(courses.courses.length + 1);
    expect(coursesSchema.safeParse(next).success).toBe(true);
  });

  it("copies the own settings of a course (weights, planned numbers) to the new course", () => {
    const own = { ...settings, courses: { "AX23-E": { categories: { written: { weight: 60, plannedCount: 2 } } } } };
    const { settings: next, created } = nextTermCourses(courses, own, "AX23", "2026/27-1");
    expect(next.courses[created[0]!.to.id]).toEqual({ categories: { written: { weight: 60, plannedCount: 2 } } });
    expect(settingsSchema.safeParse(next).success).toBe(true);
  });

  it("goes from the second half to the first half of the next school year", () => {
    const { created } = nextTermCourses(courses, settings, "AX23", "2026/27-2");
    expect(created.map((c) => c.to.term)).toEqual(["2027/28-1"]);
  });

  it("refuses when the class has no subjects in the term or all exist already", () => {
    expect(() => nextTermCourses(courses, settings, "AX23", "2025/26-1")).toThrow(AdminError);
    const once = nextTermCourses(courses, settings, "AX23", "2026/27-1").courses;
    expect(() => nextTermCourses(once, settings, "AX23", "2026/27-1")).toThrow(AdminError);
  });

  it("takes over only the chosen subjects and adds new ones from the subject list (a new subject after the change of term)", () => {
    const info = { program: "AV", gradeKeyId: "anlage-b-c" };
    const { courses: next, created } = nextTermCourses(courses, settings, "AX23", "2026/27-1", ["DE"], info);
    // E is left out, DE is new: no course to take over from.
    expect(created.map((c) => [c.from?.id ?? null, c.to.id, c.to.subject, c.to.term, c.to.gradeKeyId, c.to.program])).toEqual([[null, "AX23-DE", "DE", "2026/27-2", "anlage-b-c", "AV"]]);
    expect(coursesSchema.safeParse(next).success).toBe(true);
    const both = nextTermCourses(courses, settings, "AX23", "2026/27-1", ["E", "DE"], info).created;
    expect(both.map((c) => [c.from?.id ?? null, c.to.subject])).toEqual([["AX23-E", "E"], [null, "DE"]]);
  });
  it("refuses an empty choice and a subject that exists in the next term already", () => {
    const info = { program: "AV", gradeKeyId: "anlage-b-c" };
    expect(() => nextTermCourses(courses, settings, "AX23", "2026/27-1", [], info)).toThrow(AdminError);
    expect(() => nextTermCourses(courses, settings, "AX23", "2026/27-1", ["D"], info)).toThrow(AdminError);
  });
  it("offers the subjects of the term checked and the rest of the subject list unchecked, without those already there", () => {
    const catalog = [{ code: "D" }, { code: "E" }, { code: "DE" }, { code: "EN" }];
    expect(nextTermChoices(courses, "AX23", "2026/27-1", catalog)).toEqual({
      options: ["E", "DE", "EN"],
      checked: ["E"],
      existing: ["D"],
    });
  });

  it("takes the final grades as the previous term: the suggestion and an own grade where there is one", async () => {
    const files = MemoryFiles.fromFolder("fixtures/store", "K");
    const store = await loadStore(files, "K");
    const data = await loadCourse(files, store, "AX23-D");
    const grades = previousGradesOf(data.result);
    expect(previousGradesSchema.safeParse(grades).success).toBe(true);
    expect(grades.find((g) => g.studentId === "WD832")).toMatchObject({ manual: 2 });
    const withGrade = data.result.students.filter((s) => s.suggestedGrade !== null || s.manualGrade !== null);
    expect(grades).toHaveLength(withGrade.length);
  });
});

import { describe, expect, it } from "vitest";
import { newestTermWithSubjects, nextTermAll, nextTermPicks, nextTermCourses, previousGradesOf } from "../../plugin/src/next-term.js";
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
    const info = { gradeKeyId: "anlage-b-c" };
    const { courses: next, created } = nextTermCourses(courses, settings, "AX23", "2026/27-1", ["DE"], info);
    // E is left out, DE is new: no course to take over from.
    expect(created.map((c) => [c.from?.id ?? null, c.to.id, c.to.subject, c.to.term, c.to.gradeKeyId])).toEqual([[null, "AX23-DE", "DE", "2026/27-2", "anlage-b-c"]]);
    expect(coursesSchema.safeParse(next).success).toBe(true);
    const both = nextTermCourses(courses, settings, "AX23", "2026/27-1", ["E", "DE"], info).created;
    expect(both.map((c) => [c.from?.id ?? null, c.to.subject])).toEqual([["AX23-E", "E"], [null, "DE"]]);
  });
  it("refuses an empty choice and a subject that exists in the next term already", () => {
    const info = { gradeKeyId: "anlage-b-c" };
    expect(() => nextTermCourses(courses, settings, "AX23", "2026/27-1", [], info)).toThrow(AdminError);
    expect(() => nextTermCourses(courses, settings, "AX23", "2026/27-1", ["D"], info)).toThrow(AdminError);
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

describe("plugin: next term for all classes at once", () => {
  const both = (list: readonly { name: string; isArchived?: boolean }[]) => list.map((c) => ({ name: c.name, info: { gradeKeyId: "anlage-b-c", isArchived: c.isArchived } }));

  it("starts from the newest term that has subjects", () => {
    expect(newestTermWithSubjects(courses)).toBe(courses.courses.map((c) => c.term).sort().at(-1));
    expect(newestTermWithSubjects({ ...courses, courses: [] })).toBeNull();
  });

  it("offers the subjects of every active class for the new term, all ticked, and none that exist there already or of an archived class", () => {
    const term = "2026/27-1";
    const picks = nextTermPicks(courses, both([{ name: "AX23" }, { name: "BY25" }, { name: "CZ24", isArchived: true }]), term);
    const sourceOf = (name: string) => courses.courses.filter((c) => c.className === name && c.term === term).map((c) => c.subject);
    const existingIn = (name: string) => courses.courses.filter((c) => c.className === name && c.term === "2026/27-2").map((c) => c.subject);
    const expected = ["AX23", "BY25"].flatMap((name) => sourceOf(name).filter((s) => !existingIn(name).includes(s)).map((s) => `${name}|${s}`));
    expect(picks.map((p) => p.value)).toEqual(expected);
    expect(picks.every((p) => p.checked)).toBe(true);
    expect(picks.some((p) => p.value.startsWith("CZ24"))).toBe(false);
  });

  it("creates the chosen subjects of several classes in one step, with their settings, without grades and without touching what exists", () => {
    const term = "2026/27-1";
    const classes = both([{ name: "AX23" }, { name: "BY25" }]);
    const picks = nextTermPicks(courses, classes, term).map((p) => p.value);
    const own = { ...settings, courses: { ...settings.courses, "AX23-E": { categories: { written: { weight: 60 } } } } };
    const result = nextTermAll(courses, own, classes, term, picks);
    expect(result.created.length).toBe(picks.length);
    expect(result.created.every((x) => x.to.term === "2026/27-2")).toBe(true);
    // Every old course is still there, unchanged, and the ids are new.
    for (const old of courses.courses) expect(result.courses.courses).toContainEqual(old);
    expect(new Set(result.courses.courses.map((c) => c.id)).size).toBe(result.courses.courses.length);
    const newE = result.created.find((x) => x.from?.id === "AX23-E")!.to;
    expect(result.settings.courses[newE.id]).toEqual({ categories: { written: { weight: 60 } } });
    expect(coursesSchema.safeParse(result.courses).success).toBe(true);
  });

  it("takes over only what is ticked and refuses an empty choice", () => {
    const classes = both([{ name: "AX23" }]);
    const all = nextTermPicks(courses, classes, "2026/27-1");
    expect(nextTermAll(courses, settings, classes, "2026/27-1", [all[0]!.value]).created).toHaveLength(1);
    expect(() => nextTermAll(courses, settings, classes, "2026/27-1", [])).toThrow(AdminError);
  });
});

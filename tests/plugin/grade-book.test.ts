import { describe, expect, it } from "vitest";
import { coursesSchema, entriesSchema, manualGradesSchema, type Entries } from "../../src/core/index.js";
import {
  addAssessment,
  addLateResult,
  changeOccasion,
  removeOccasion,
  setOccasionResults,
  activeClassesOf,
  classesOf,
  firstClassOf,
  termsOf,
  currentTerm,
  nextTerm,
  termOfDate,
  lessonMarks,
  setLessonMark,
  changeEntry,
  editStateOf,
  setRemark,
  setManualGrade,
  subjectsOf,
  type Mark,
} from "../../plugin/src/grade-book.js";
import { read } from "../support/fixtures.js";

const courses = coursesSchema.parse(JSON.parse(read("fixtures/store/courses.json")));
const empty: Entries = { schema: 3, term: "2026/27-1", entries: [] };
const lesson = { courseId: "AX23-D", categoryId: "participation", date: "2026-12-15" };

describe("plugin: the term of a day", () => {
  it("is the first half from August to January and the second from February to July", () => {
    expect(termOfDate("2026-12-20")).toBe("2026/27-1");
    expect(termOfDate("2026-08-01")).toBe("2026/27-1");
    expect(termOfDate("2027-01-31")).toBe("2026/27-1");
    expect(termOfDate("2027-02-01")).toBe("2026/27-2");
    expect(termOfDate("2027-07-31")).toBe("2026/27-2");
    expect(termOfDate("2099-09-01")).toBe("2099/00-1");
  });
});

describe("plugin: term, class and subject", () => {
  it("lists the terms, newest first", () => {
    expect(termsOf(courses)).toEqual(["2026/27-2", "2026/27-1"]);
  });
  it("picks the term that runs today: 1st half from August, 2nd half from February", () => {
    const terms = ["2026/27-2", "2026/27-1", "2025/26-2"];
    expect(currentTerm(terms, "2026-12-20")).toBe("2026/27-1");
    expect(currentTerm(terms, "2027-02-01")).toBe("2026/27-2");
    expect(currentTerm(terms, "2026-07-31")).toBe("2025/26-2");
    expect(currentTerm(["2026/27-1"], "2020-01-01")).toBe("2026/27-1");
    expect(currentTerm([], "2026-12-20")).toBe("");
  });
  it("names the term after a term", () => {
    expect(nextTerm("2026/27-1")).toBe("2026/27-2");
    expect(nextTerm("2026/27-2")).toBe("2027/28-1");
    expect(nextTerm("2099/00-2")).toBe("2100/01-1");
    expect(nextTerm("Sommer")).toBeNull();
  });
  it("lists every class of a term once, sorted", () => {
    expect(classesOf(courses, "2026/27-1")).toEqual(["AX23", "BY25", "CZ24"]);
    expect(classesOf(courses, "2026/27-2")).toEqual(["AX23"]);
    // archived classes stay in the list, behind the others, so their grades can still be looked at
    expect(classesOf(courses, "2026/27-1", new Set(["AX23"]))).toEqual(["BY25", "CZ24", "AX23"]);
    expect(activeClassesOf(courses, "2026/27-1", new Set(["AX23"]))).toEqual(["BY25", "CZ24"]);
    // the class a start falls back to is never an archived one while another exists
    expect(firstClassOf(courses, "2026/27-1", new Set(["AX23"]))).toBe("BY25");
    expect(firstClassOf(courses, "2026/27-2", new Set(["AX23"]))).toBe("AX23");
    expect(firstClassOf(courses, "2030/31-1", new Set())).toBe("");
  });
  it("lists the subjects of one class in one term", () => {
    expect(subjectsOf(courses, "AX23", "2026/27-1").map((c) => c.subject)).toEqual(["D", "E"]);
    expect(subjectsOf(courses, "AX23", "2026/27-2").map((c) => c.id)).toEqual(["AX23-D-26-27-2"]);
  });
});

describe("plugin: grading a lesson", () => {
  it("adds, changes and removes the mark of one student in one lesson", () => {
    const one = setLessonMark(empty, { ...lesson, studentId: "KX482", mark: 3 });
    expect(one.entries).toEqual([
      { id: "e001", studentId: "KX482", courseId: "AX23-D", categoryId: "participation", scale: "grade", value: 3, date: "2026-12-15", lessonId: "lesson-2026-12-15" },
    ]);
    const changed = setLessonMark(one, { ...lesson, studentId: "KX482", mark: "excused" });
    expect(changed.entries).toHaveLength(1);
    expect(changed.entries[0]).toMatchObject({ id: "e001", status: "excused" });
    expect(changed.entries[0]).not.toHaveProperty("value");
    expect(setLessonMark(changed, { ...lesson, studentId: "KX482", mark: null }).entries).toEqual([]);
    expect(entriesSchema.safeParse(changed).success).toBe(true);
  });

  it("replaces excused by a grade clicked afterwards", () => {
    const excused = setLessonMark(empty, { ...lesson, studentId: "KX482", mark: "excused" });
    const graded = setLessonMark(excused, { ...lesson, studentId: "KX482", mark: 2 });
    expect(graded.entries).toHaveLength(1);
    expect(graded.entries[0]).toMatchObject({ id: "e001", value: 2 });
    expect(graded.entries[0]).not.toHaveProperty("status");
  });

  it("never touches the input and continues the entry numbers", () => {
    const start: Entries = { ...empty, entries: [{ id: "e041", studentId: "AB123", courseId: "AX23-D", categoryId: "written", scale: "percent", value: 70 }] };
    const next = setLessonMark(start, { ...lesson, studentId: "KX482", mark: 2 });
    expect(start.entries).toHaveLength(1);
    expect(next.entries.map((e) => e.id)).toEqual(["e041", "e042"]);
  });

  it("reads the marks of one lesson back", () => {
    let file = setLessonMark(empty, { ...lesson, studentId: "KX482", mark: 3 });
    file = setLessonMark(file, { ...lesson, studentId: "AB123", mark: "notGraded" });
    file = setLessonMark(file, { ...lesson, date: "2026-12-16", studentId: "AB123", mark: 1 });
    expect(lessonMarks(file, lesson)).toEqual(new Map<string, Mark>([["KX482", 3], ["AB123", "notGraded"]]));
  });
});

describe("plugin: adding an assessment", () => {
  it("adds one entry per student with points and the maximum", () => {
    const file = addAssessment(empty, {
      courseId: "AX23-D", categoryId: "written", kind: "classTest", date: "2026-11-26", scale: "points", max: 50,
      results: new Map<string, Mark>([["KX482", 37], ["AB123", "excused"]]),
    });
    expect(entriesSchema.safeParse(file).success).toBe(true);
    expect(file.entries).toEqual([
      { id: "e001", studentId: "KX482", courseId: "AX23-D", categoryId: "written", kind: "classTest", scale: "points", value: 37, max: 50, date: "2026-11-26" },
      { id: "e002", studentId: "AB123", courseId: "AX23-D", categoryId: "written", kind: "classTest", scale: "points", max: 50, date: "2026-11-26", status: "excused" },
    ]);
  });
});

describe("plugin: adding a result later to an assessment already held", () => {
  const held = addAssessment(empty, {
    courseId: "AX23-D", categoryId: "written", kind: "classTest", date: "2026-11-26", scale: "points", max: 50,
    results: new Map<string, Mark>([["KX482", 37]]),
  });

  it("takes kind, scale and maximum from the assessment of that date", () => {
    const file = addLateResult(held, { courseId: "AX23-D", categoryId: "written", occasion: "2026-11-26" }, "AB123", 41);
    expect(file.entries.at(-1)).toEqual({
      id: "e002", studentId: "AB123", courseId: "AX23-D", categoryId: "written", kind: "classTest", scale: "points", value: 41, max: 50, date: "2026-11-26",
    });
    expect(entriesSchema.safeParse(file).success).toBe(true);
  });

  it("refuses an assessment that does not exist", () => {
    expect(() => addLateResult(held, { courseId: "AX23-D", categoryId: "written", occasion: "2026-01-01" }, "AB123", 41)).toThrow();
  });
});

describe("plugin: editing and removing an assessment held", () => {
  const held = addAssessment(
    addAssessment(empty, {
      courseId: "AX23-D", categoryId: "written", date: "2026-11-26", scale: "points", max: 50,
      results: new Map<string, Mark>([["KX482", 37], ["AB123", "excused"]]),
    }),
    { courseId: "AX23-D", categoryId: "written", date: "2026-12-10", scale: "grade", results: new Map<string, Mark>([["KX482", 2]]) },
  );
  const first = { courseId: "AX23-D", categoryId: "written", occasion: "2026-11-26" };

  it("moves every result of the assessment to the new date and maximum", () => {
    const file = changeOccasion(held, first, { date: "2026-11-27", max: 40 });
    expect(file.entries.slice(0, 2).map((e) => [e.date, "max" in e ? e.max : undefined])).toEqual([["2026-11-27", 40], ["2026-11-27", 40]]);
    expect(file.entries[2]).toEqual(held.entries[2]);
  });

  it("refuses a date another assessment of the category already has, and a maximum below a result", () => {
    expect(() => changeOccasion(held, first, { date: "2026-12-10" })).toThrow(/10\.12\.2026/);
    expect(() => changeOccasion(held, first, { date: "2026-11-26", max: 30 })).toThrow(/37/);
  });

  it("enters results into an assessment held: changes the ones there, adds the missing ones, leaves the others", () => {
    const file = setOccasionResults(held, first, new Map<string, Mark>([["AB123", 44], ["CD345", "excused"]]));
    expect(file.entries.filter((e) => e.date === "2026-11-26").map((e) => [e.studentId, e.value, e.status, e.scale, "max" in e ? e.max : null])).toEqual([
      ["KX482", 37, undefined, "points", 50],
      ["AB123", 44, undefined, "points", 50],
      ["CD345", undefined, "excused", "points", 50],
    ]);
    expect(entriesSchema.safeParse(file).success).toBe(true);
  });

  it("removes all results of that assessment and nothing else", () => {
    const file = removeOccasion(held, first);
    expect(file.entries).toEqual([held.entries[2]]);
  });
});

describe("plugin: own final grade", () => {
  const base = { studentId: "KX482", courseId: "AX23-D", term: "2026/27-1", setOn: "2026-12-20" };
  it("sets, replaces and removes the manual overall grade", () => {
    const set = setManualGrade([], { ...base, grade: 2, reason: "Entwicklung" });
    expect(set).toEqual([{ ...base, level: "overall", grade: 2, reason: "Entwicklung" }]);
    const replaced = setManualGrade(set, { ...base, grade: 3 });
    expect(replaced).toEqual([{ ...base, level: "overall", grade: 3 }]);
    expect(manualGradesSchema.safeParse(replaced).success).toBe(true);
    expect(setManualGrade(replaced, { ...base, grade: null })).toEqual([]);
  });
});

describe("plugin: changing an entry later", () => {
  const file: Entries = {
    ...empty,
    entries: [
      { id: "e001", studentId: "KX482", courseId: "AX23-D", categoryId: "written", scale: "points", value: 37, max: 50 },
      { id: "e002", studentId: "KX482", courseId: "AX23-D", categoryId: "assessment1", scale: "grade", value: 3 },
    ],
  };
  const base = { id: "e002", studentId: "KX482", courseId: "AX23-D", categoryId: "assessment1" };
  it("changes the value and keeps everything else", () => {
    const changed = changeEntry(file, "e001", { status: "graded", scale: "points", value: 40, max: 50 });
    expect(changed.entries[0]).toEqual({ ...file.entries[0], value: 40 });
    expect(file.entries[0]).toMatchObject({ value: 37 });
  });
  it("changes the input of an entry, e.g. a grade into points with a maximum or into percent", () => {
    expect(changeEntry(file, "e002", { status: "graded", scale: "points", value: 28.5, max: 40 }).entries[1])
      .toEqual({ ...base, scale: "points", value: 28.5, max: 40 });
    expect(changeEntry(file, "e001", { status: "graded", scale: "percent", value: 78.5 }).entries[0])
      .toEqual({ id: "e001", studentId: "KX482", courseId: "AX23-D", categoryId: "written", scale: "percent", value: 78.5 });
  });
  it("sets excused or not graded without value and back to graded", () => {
    const excused = changeEntry(file, "e002", { status: "excused", scale: "grade" });
    expect(excused.entries[1]).toEqual({ ...base, scale: "grade", status: "excused" });
    expect(changeEntry(excused, "e002", { status: "graded", scale: "grade", value: 2 }).entries[1]).toEqual({ ...file.entries[1], value: 2 });
    expect(changeEntry(file, "e002", { status: "notGraded", scale: "grade" }).entries[1]).toEqual({ ...base, scale: "grade", status: "notGraded" });
    expect(entriesSchema.safeParse(excused).success).toBe(true);
  });
  it("offers no value for a not graded entry, although the file keeps one (table shows a dash)", () => {
    const entry = { ...base, scale: "grade" as const, value: 4, status: "notGraded" as const, date: "2026-11-23" };
    expect(editStateOf(entry)).toEqual({ status: "notGraded", scale: "grade", value: undefined, max: undefined });
    expect(editStateOf(file.entries[0]!)).toEqual({ status: "graded", scale: "points", value: 37, max: 50 });
  });
  it("removes an entry", () => {
    expect(changeEntry(file, "e001", null).entries.map((e) => e.id)).toEqual(["e002"]);
  });
});

describe("plugin: manual category grade", () => {
  const base = { studentId: "KX482", courseId: "AX23-D", term: "2026/27-1", setOn: "2026-12-20" };
  it("sets the grade of one category next to the overall grade", () => {
    const overall = setManualGrade([], { ...base, grade: 2 });
    const both = setManualGrade(overall, { ...base, level: "participation", grade: 3 });
    expect(both.map((g) => [g.level, g.grade])).toEqual([["overall", 2], ["participation", 3]]);
    expect(setManualGrade(both, { ...base, level: "participation", grade: null })).toEqual(overall);
  });
});

describe("plugin: remark per student and lesson", () => {
  const key = { studentId: "KX482", courseId: "AX23-D", date: "2026-12-15" };
  it("sets, replaces and removes the remark of one student in one lesson", () => {
    const other = { ...key, studentId: "AB123", note: "Fehlte Material" };
    const set = setRemark([other], { ...key, note: "  Sehr gut erklärt " });
    expect(set).toEqual([other, { ...key, note: "Sehr gut erklärt" }]);
    expect(setRemark(set, { ...key, note: "Unruhig" })).toEqual([other, { ...key, note: "Unruhig" }]);
    expect(setRemark(set, { ...key, note: "" })).toEqual([other]);
  });
});

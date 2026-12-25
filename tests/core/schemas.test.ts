import { describe, expect, it } from "vitest";
import {
  classInfoSchema,
  classMembersSchema,
  coursesSchema,
  entriesSchema,
  gradeKeySchema,
  lessonNotesSchema,
  remarksSchema,
  membershipsOfClass,
  profileSchema,
  settingsSchema,
} from "../../src/core/index.js";
import { avCourse, gradeKey, profile } from "../support/fixtures.js";

const entry = { id: "e001", studentId: "S01", courseId: "AX23-D", categoryId: "written", scale: "percent", value: 74 };
const file = (...entries: object[]) => ({ schema: 3, term: "2026/27-1", entries });
const accepts = (schema: { safeParse(x: unknown): { success: boolean } }, x: unknown) => schema.safeParse(x).success;

describe("profile and settings", () => {
  it("accepts the default profile", () => expect(accepts(profileSchema, profile())).toBe(true));
  it("rejects unknown fields", () => expect(accepts(profileSchema, { ...profile(), wieght: 1 })).toBe(false));
  it("rejects the old schema version", () => expect(accepts(profileSchema, { ...profile(), schema: 1 })).toBe(false));
  it("rejects negative weight, duplicate and reserved categories", () => {
    const p = profile();
    expect(accepts(profileSchema, { ...p, categories: [{ ...p.categories[0], weight: -1 }] })).toBe(false);
    expect(accepts(profileSchema, { ...p, categories: [p.categories[0], p.categories[0]] })).toBe(false);
    expect(accepts(profileSchema, { ...p, categories: [{ ...p.categories[0], id: "overall" }] })).toBe(false);
  });
  it("accepts an optional planned number of assessments per category, a whole number from 1", () => {
    const p = profile();
    const withPlanned = (plannedCount: unknown) => ({ ...p, categories: [{ ...p.categories[0], plannedCount }, ...p.categories.slice(1)] });
    expect(accepts(profileSchema, withPlanned(2))).toBe(true);
    expect(accepts(profileSchema, withPlanned(0))).toBe(false);
    expect(accepts(profileSchema, withPlanned(1.5))).toBe(false);
  });
  it("rejects a default profile without categories", () => {
    expect(accepts(profileSchema, { ...profile(), categories: [] })).toBe(false);
  });
  it("limits the share of the previous term to 0 to 100", () => {
    const p = profile();
    expect(accepts(profileSchema, { ...p, previousTerm: { ...p.previousTerm, value: 101 } })).toBe(false);
    expect(accepts(profileSchema, { ...p, previousTerm: { ...p.previousTerm, mode: "weight", value: 101 } })).toBe(true);
  });
  it("accepts patches per course and student and catches typos", () => {
    const settings = {
      schema: 3,
      defaults: profile(),
      courses: { "AX23-D": { categories: [{ id: "assessment2", weight: 0, isActive: false }] } },
      students: { "AX23-D": { S07: { previousTerm: { isActive: false } } } },
    };
    const patched = (patch: object) => ({ ...settings, courses: { "AX23-D": patch } });
    expect(accepts(settingsSchema, settings)).toBe(true);
    expect(accepts(settingsSchema, patched({ categories: { assessment2: { weight: 0 } } }))).toBe(true);
    expect(accepts(settingsSchema, patched({ categories: { assessment2: { wieght: 0 } } }))).toBe(false);
    expect(accepts(settingsSchema, { ...settings, students: { "AX23-D": { Mustermann: {} } } })).toBe(false);
  });
});

describe("courses", () => {
  const courses = (...list: object[]) => ({ schema: 3, courses: list });
  it("accepts a course", () => expect(accepts(coursesSchema, courses(avCourse))).toBe(true));
  it("rejects duplicate IDs and unknown tracks", () => {
    expect(accepts(coursesSchema, courses(avCourse, avCourse))).toBe(false);
    expect(accepts(coursesSchema, courses({ ...avCourse, track: "Z" }))).toBe(false);
  });
  it("refuses an ID that could leave its folder (slash, backslash, dots) in the course and the class name", () => {
    for (const bad of ["../x", "a/b", "a\\b", "..", "."]) {
      expect(accepts(coursesSchema, courses({ ...avCourse, id: bad })), `id ${bad}`).toBe(false);
      expect(accepts(coursesSchema, courses({ ...avCourse, className: bad })), `class ${bad}`).toBe(false);
    }
    expect(accepts(coursesSchema, courses({ ...avCourse, id: "AX23-D-26-27-2", className: "AX23" }))).toBe(true);
  });
  it("has no programme (Bildungsgang) any more", () => {
    expect(accepts(coursesSchema, courses({ ...avCourse, program: "AV" }))).toBe(false);
    expect(accepts(classInfoSchema, { gradeKeyId: "anlage-a", other: 1 })).toBe(false);
  });
});

describe("grade keys", () => {
  it("accepts the shipped keys", () => {
    expect(accepts(gradeKeySchema, gradeKey("anlage-a"))).toBe(true);
    expect(accepts(gradeKeySchema, gradeKey("anlage-b-c"))).toBe(true);
  });
  it("refuses a key ID that could leave the folder of the keys", () => {
    for (const bad of ["../x", "a/b", ".."]) expect(accepts(gradeKeySchema, { ...gradeKey("anlage-a"), id: bad }), bad).toBe(false);
  });
  it("rejects a missing grade, rising steps and a missing 0", () => {
    const key = gradeKey("anlage-b-c");
    const changed = (grade: number, minPercent: number) => ({
      ...key,
      steps: key.steps.map((s) => (s.grade === grade ? { ...s, minPercent } : s)),
    });
    expect(accepts(gradeKeySchema, { ...key, steps: key.steps.slice(0, 5) })).toBe(false);
    expect(accepts(gradeKeySchema, changed(2, 95))).toBe(false);
    expect(accepts(gradeKeySchema, changed(6, 1))).toBe(false);
  });
});

describe("entries", () => {
  it("accepts valid entries", () => {
    expect(accepts(entriesSchema, file(entry, { ...entry, id: "e002", scale: "points", value: 37, max: 50 }))).toBe(true);
  });
  it("accepts a kind with an addition next to it, and an addition alone", () => {
    expect(accepts(entriesSchema, file({ ...entry, kind: "Klassenarbeit", addition: "Klausur" }))).toBe(true);
    expect(accepts(entriesSchema, file({ ...entry, addition: "Klausur" }))).toBe(true);
    expect(accepts(entriesSchema, file({ ...entry, addition: 3 }))).toBe(false);
  });
  it.each([
    ["grade 7", { scale: "grade", value: 7 }],
    ["grade 0", { scale: "grade", value: 0 }],
    ["text as value", { value: "gut" }],
    ["null as value", { value: null }],
    ["percent 100.1", { value: 100.1 }],
    ["negative points", { scale: "points", value: -1, max: 50 }],
    ["points above maximum", { scale: "points", value: 51, max: 50 }],
    ["points without maximum", { scale: "points", value: 5 }],
    ["a graded entry without value", { value: undefined }],
    ["a pending points entry without maximum", { scale: "points", value: undefined, status: "pending" }],
    ["maximum 0", { scale: "points", value: 0, max: 0 }],
    ["weight 0", { weight: 0 }],
    ["real name as ID", { studentId: "Mustermann" }],
    ["free text field", { remark: "x" }],
  ])("rejects: %s", (_name, change) => {
    expect(accepts(entriesSchema, file({ ...entry, ...change }))).toBe(false);
  });
  it.each(["notGraded", "excused", "pending"])("accepts a %s entry without value (decision 32)", (status) => {
    const { value: _value, ...withoutValue } = entry;
    expect(accepts(entriesSchema, file({ ...withoutValue, status }))).toBe(true);
    expect(accepts(entriesSchema, file({ ...withoutValue, id: "e002", scale: "points", max: 50, status }))).toBe(true);
  });
  it("rejects duplicate IDs and a wrong schema version", () => {
    expect(accepts(entriesSchema, file(entry, entry))).toBe(false);
    expect(accepts(entriesSchema, { ...file(entry), schema: 1 })).toBe(false);
  });
  it("points at the second entry with a duplicate ID (E03)", () => {
    const result = entriesSchema.safeParse(file(entry, { ...entry, value: 80 }));
    expect(result.error?.issues[0]).toMatchObject({ path: ["entries", 1, "id"], message: expect.stringContaining("E03") });
  });
});

describe("class members", () => {
  const member = { studentId: "KX482", from: "2026-08-01" };

  it("accepts a class list and turns it into the memberships of one course", () => {
    const members = classMembersSchema.parse([member, { studentId: "AB123", from: "2026-08-01", to: "2026-10-31" }]);
    expect(membershipsOfClass(members, "AX23-D")).toEqual([
      { ...member, courseId: "AX23-D" },
      { studentId: "AB123", courseId: "AX23-D", from: "2026-08-01", to: "2026-10-31" },
    ]);
  });

  it.each([
    ["a course ID", [{ ...member, courseId: "AX23-D" }]],
    ["a missing start", [{ studentId: "KX482" }]],
    ["an end before the start", [{ ...member, to: "2026-07-01" }]],
    ["overlapping periods of one student", [member, { ...member, from: "2026-09-01" }]],
  ])("rejects %s", (_name, list) => {
    expect(classMembersSchema.safeParse(list).success).toBe(false);
  });
});

describe("lesson notes", () => {
  const note = { courseId: "AX23-D", date: "2026-12-15", note: "Gruppenarbeit lief gut." };
  it("accepts one note per course and day", () => {
    expect(lessonNotesSchema.safeParse([note, { ...note, date: "2026-12-16" }]).success).toBe(true);
  });
  it.each([
    ["two notes for the same lesson", [note, note]],
    ["an empty note", [{ ...note, note: "" }]],
    ["a note longer than 2000 characters", [{ ...note, note: "x".repeat(2001) }]],
    ["an invalid date", [{ ...note, date: "15.12.2026" }]],
  ])("rejects %s", (_name, list) => {
    expect(lessonNotesSchema.safeParse(list).success).toBe(false);
  });
});

describe("remarks per student and lesson", () => {
  const remark = { studentId: "KX482", courseId: "AX23-D", date: "2026-12-15", note: "Sehr gute Erklärung an der Tafel." };
  it("accepts one remark per student and lesson, also for different students on the same day", () => {
    expect(remarksSchema.safeParse([remark, { ...remark, studentId: "AB123" }, { ...remark, date: "2026-12-16" }]).success).toBe(true);
  });
  it.each([
    ["two remarks for the same student and lesson", [remark, remark]],
    ["an empty remark", [{ ...remark, note: "" }]],
    ["a remark longer than 500 characters", [{ ...remark, note: "x".repeat(501) }]],
    ["an invalid student ID", [{ ...remark, studentId: "Max" }]],
  ])("rejects %s", (_name, list) => {
    expect(remarksSchema.safeParse(list).success).toBe(false);
  });
});

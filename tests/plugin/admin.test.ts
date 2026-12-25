import { describe, expect, it } from "vitest";
import {
  AdminError,
  addStudents,
  courseIdFor,
  leaveClass,
  moveStudent,
  nameProblem,
  newCourse,
  normalizeClassName,
  removeCourse,
} from "../../plugin/src/admin.js";
import type { Person } from "../../plugin/src/key-file.js";
import { classMembersSchema, coursesSchema, hasValidCheckDigit, settingsSchema, studentIdRegisterSchema } from "../../src/core/index.js";
import { read } from "../support/fixtures.js";

const courses = coursesSchema.parse(JSON.parse(read("fixtures/store/courses.json")));
const seeded = (seed: number) => {
  let state = seed;
  return () => ((state = (state * 1664525 + 1013904223) >>> 0) / 2 ** 32);
};

describe("plugin admin: students", () => {
  const empty = { members: [], register: [], people: new Map<string, Person>() };

  it("adds students with new IDs: class list, register and key file, never an ID that is taken", () => {
    const taken = ["KX487"];
    const result = addStudents(empty, ["Anna Beispiel", " Muster, Ben Karl "], "2027-02-01", taken, seeded(1));
    expect(result.ids).toHaveLength(2);
    expect(result.ids.every(hasValidCheckDigit)).toBe(true);
    expect(result.ids).not.toContain("KX487");
    expect(result.members).toEqual(result.ids.map((studentId) => ({ studentId, from: "2027-02-01" })));
    expect(result.register).toEqual(result.ids.map((studentId) => ({ studentId, issuedOn: "2027-02-01" })));
    expect([...result.people.values()]).toEqual([{ firstName: "Anna", lastName: "Beispiel" }, { firstName: "Ben Karl", lastName: "Muster" }]);
    expect(classMembersSchema.safeParse(result.members).success).toBe(true);
    expect(studentIdRegisterSchema.safeParse(result.register).success).toBe(true);
  });

  it("refuses names that would break the key file", () => {
    expect(nameProblem("Anna Beispiel")).toBeNull();
    expect(nameProblem("   ")).not.toBeNull();
    expect(nameProblem("Anna; Beispiel")).not.toBeNull();
    expect(nameProblem("Anna\nBeispiel")).not.toBeNull();
    expect(() => addStudents(empty, ["a;b"], "2027-02-01", [], seeded(1))).toThrow();
  });

  it("enters a leaving date and keeps the student and the ID", () => {
    const members = [{ studentId: "KX487", from: "2026-08-01" }, { studentId: "AB120", from: "2026-08-01" }];
    expect(leaveClass(members, "KX487", "2026-12-18")).toEqual([
      { studentId: "KX487", from: "2026-08-01", to: "2026-12-18" },
      { studentId: "AB120", from: "2026-08-01" },
    ]);
    expect(() => leaveClass(members, "KX487", "2026-07-01")).toThrow();
    expect(() => leaveClass(members, "ZZ999", "2026-12-18")).toThrow();
  });

  it("moves a student to another class with the same ID: leaves the day before", () => {
    const from = [{ studentId: "KX487", from: "2026-08-01" }];
    const moved = moveStudent(from, [], "KX487", "2027-02-01");
    expect(moved.from).toEqual([{ studentId: "KX487", from: "2026-08-01", to: "2027-01-31" }]);
    expect(moved.to).toEqual([{ studentId: "KX487", from: "2027-02-01" }]);
  });
});

describe("plugin admin: classes and subjects", () => {
  it("accepts class names of letters and digits, in capitals", () => {
    expect(normalizeClassName(" ax24 ")).toBe("AX24");
    expect(normalizeClassName("FISI 24")).toBeNull();
    expect(normalizeClassName("")).toBeNull();
  });

  it("builds a course ID from class and subject, with the term when it is taken", () => {
    expect(courseIdFor(courses, "AX23", "Deutsch/Kommunikation", "2026/27-1")).toBe("AX23-DEUTSCH-KOMMUNIKATION");
    expect(courseIdFor(courses, "AX23", "E", "2026/27-2")).toBe("AX23-E-26-27-2");
    expect(courseIdFor(courses, "BY25", "Mathe", "2026/27-1")).toBe("BY25-MATHE");
  });

  it("adds a subject with its grading key and refuses the same subject twice in a term", () => {
    const { courses: next, course } = newCourse(courses, { className: "AX23", subject: "Deutsch", program: "AV", gradeKeyId: "anlage-b-c", term: "2026/27-1" });
    expect(course).toEqual({ id: "AX23-DEUTSCH", className: "AX23", subject: "Deutsch", program: "AV", term: "2026/27-1", gradeKeyId: "anlage-b-c" });
    expect(next.courses).toHaveLength(courses.courses.length + 1);
    expect(coursesSchema.safeParse(next).success).toBe(true);
    expect(() => newCourse(next, { className: "AX23", subject: "Deutsch", program: "AV", gradeKeyId: "anlage-b-c", term: "2026/27-1" })).toThrow();
    expect(newCourse(courses, { className: "CZ24", subject: "Physik", gradeKeyId: "anlage-d-q", term: "2026/27-1" }).course).toEqual({ id: "CZ24-PHYSIK", className: "CZ24", subject: "Physik", term: "2026/27-1", gradeKeyId: "anlage-d-q" });
  });
});

describe("plugin admin: removing a subject from a class", () => {
  const courses = coursesSchema.parse(JSON.parse(read("fixtures/store/courses.json")));
  const settings = settingsSchema.parse(JSON.parse(read("fixtures/store/settings.json")));
  it("takes the course out of the list together with its own settings", () => {
    const own = { ...settings, courses: { ...settings.courses, "AX23-D": { categories: { written: { weight: 60 } } } } };
    const result = removeCourse(courses, own, "AX23-D");
    expect(result.courses.courses.some((c) => c.id === "AX23-D")).toBe(false);
    expect(result.courses.courses).toHaveLength(courses.courses.length - 1);
    expect(result.settings.courses["AX23-D"]).toBeUndefined();
    expect(settingsSchema.safeParse(result.settings).success).toBe(true);
  });
  it("refuses an unknown course", () => {
    expect(() => removeCourse(courses, settings, "NOPE")).toThrow(AdminError);
  });
});


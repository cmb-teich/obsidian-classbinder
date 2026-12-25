import { describe, expect, it } from "vitest";
import { generateStore } from "../scripts/dummy-store.js";
import {
  coursesSchema,
  entriesSchema,
  manualGradesSchema,
  classMembersSchema,
  membershipsSchema,
  previousGradesSchema,
  settingsSchema,
  STUDENT_ID_PATTERN,
} from "../src/core/index.js";
import { read } from "./support/fixtures.js";

describe("dummy data store (N2)", () => {
  const { files, keyFile } = generateStore();
  const json = (path: string) => JSON.parse(files[path]!);
  const classMembers = (className: string) => classMembersSchema.parse(json(`classes/${className}/members.json`));

  it("creates the same store twice; the test run writes it to fixtures/store/ (not in the repository)", () => {
    expect(generateStore()).toEqual({ files, keyFile });
    for (const [path, content] of Object.entries(files)) expect(read(`fixtures/store/${path}`)).toBe(content);
  });

  it("has courses of different grading keys and classes, each with its own folder", () => {
    const { courses } = coursesSchema.parse(json("courses.json"));
    expect(courses.map((c) => [c.id, c.className, c.subject, c.gradeKeyId])).toEqual([
      ["AX23-D", "AX23", "D", "anlage-b-c"],
      ["AX23-E", "AX23", "E", "anlage-b-c"],
      ["BY25-M", "BY25", "M", "anlage-b-c"],
      ["CZ24-IF", "CZ24", "IF", "anlage-d-q"],
      ["AX23-D-26-27-2", "AX23", "D", "anlage-b-c"],
    ]);
    expect(() => settingsSchema.parse(json("settings.json"))).not.toThrow();
    for (const { id } of courses) {
      expect(() => entriesSchema.parse(json(`courses/${id}/entries.json`))).not.toThrow();
      expect(() => manualGradesSchema.parse(json(`courses/${id}/manual-grades.json`))).not.toThrow();
      expect(() => previousGradesSchema.parse(json(`courses/${id}/previous-grades.json`))).not.toThrow();
    }
  });

  it("keeps one student list per class and a deviating list only for the support course", () => {
    expect(Object.keys(files).filter((path) => path.endsWith("memberships.json"))).toEqual(["courses/AX23-E/memberships.json"]);
    const support = membershipsSchema.parse(json("courses/AX23-E/memberships.json"));
    const ax23 = new Set(classMembers("AX23").map((m) => m.studentId));
    expect(support.length).toBeGreaterThan(0);
    expect(support.length).toBeLessThan(ax23.size);
    expect(support.every((m) => ax23.has(m.studentId) && m.courseId === "AX23-E")).toBe(true);
  });

  it("uses random IDs of the pattern, unique across both classes, not S01 and so on", () => {
    const ids = [...classMembers("AX23"), ...classMembers("BY25")].map((m) => m.studentId);
    expect(ids).toHaveLength(24 + 20);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => STUDENT_ID_PATTERN.test(id) && !/^S\d\d$/.test(id))).toBe(true);
  });

  it("has a member without any grade yet", () => {
    const graded = new Set(entriesSchema.parse(json("courses/BY25-M/entries.json")).entries.map((e) => e.studentId));
    expect(classMembers("BY25").some((m) => !graded.has(m.studentId))).toBe(true);
  });

  it("keeps names only in the separate key file, never in the store", () => {
    const lines = keyFile.trim().split("\n");
    expect(lines[0]).toBe("studentId;name");
    expect(lines).toHaveLength(1 + 60);
    expect(lines.slice(1).every((l) => /^[A-Z]{2}\d{3};Testperson \d\d$/.test(l))).toBe(true);
    const numbers = lines.slice(1).map((l) => Number(l.slice(-2)));
    expect(Math.max(...numbers)).toBeLessThanOrEqual(30);
    expect(Object.values(files).some((content) => content.includes("Testperson"))).toBe(false);
  });
});

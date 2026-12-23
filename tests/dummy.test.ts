import { describe, expect, it } from "vitest";
import { generate } from "../scripts/dummy.js";
import { coursesSchema, entriesSchema, previousGradesSchema, settingsSchema, STUDENT_ID_PATTERN } from "../src/core/index.js";
import { read } from "./support/fixtures.js";

describe("dummy generator", () => {
  const files = generate();
  const { entries } = entriesSchema.parse(JSON.parse(files["entries.json"]!));
  const students = [...new Set(entries.map((e) => e.studentId))].sort();

  it("creates the same output twice", () => expect(generate()).toEqual(files));
  it("is what the test run writes to fixtures/dummy/ (not in the repository)", () => {
    for (const [name, content] of Object.entries(files)) expect(read(`fixtures/dummy/${name}`)).toBe(content);
  });
  it("fulfils the schemas", () => {
    expect(() => settingsSchema.parse(JSON.parse(files["settings.json"]!))).not.toThrow();
    expect(() => coursesSchema.parse(JSON.parse(files["courses.json"]!))).not.toThrow();
  });
  it("has the 24 IDs S01 to S24", () => {
    expect(students).toEqual(Array.from({ length: 24 }, (_, i) => `S${String(i + 1).padStart(2, "0")}`));
    expect(students.every((s) => STUDENT_ID_PATTERN.test(s))).toBe(true);
  });
  it("has all categories, gaps and entries that are not graded", () => {
    expect(new Set(entries.map((e) => e.categoryId))).toEqual(
      new Set(["written", "participation", "assessment1", "assessment2"]),
    );
    expect(students.some((s) => !entries.some((e) => e.studentId === s && e.categoryId === "assessment2"))).toBe(true);
    expect(entries.some((e) => e.status === "notGraded")).toBe(true);
  });
  it("contains a previous term grade for every student, one of them set by hand", () => {
    const previous = previousGradesSchema.parse(JSON.parse(files["previous-grades.json"]!));
    expect(previous.map((g) => g.studentId)).toEqual(students);
    expect(previous.filter((g) => g.manual !== undefined)).toHaveLength(1);
  });
  it("contains one manual grade", () => {
    const manual = JSON.parse(files["manual-grades.json"]!) as { grade: number; level: string }[];
    expect(manual).toHaveLength(1);
    expect(manual[0]).toMatchObject({ level: "overall" });
  });
});

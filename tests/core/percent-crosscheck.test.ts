import { describe, expect, it } from "vitest";
import { calculateStudent, type Entry, type GradeKey } from "../../src/core/index.js";
import { gradeKey, profile, readJson } from "../support/fixtures.js";

interface PercentCase {
  id: string;
  areas: Record<string, Record<string, unknown>[]>;
  manual: Record<string, number>;
  previous: number | null;
  lenient: boolean;
  share: number;
  half: "better" | "worse";
  expected: { total: string | null; grade: number | null };
}

/** The independent Python reference (scripts/reference_percent.py) against the core, for the percent way. */
describe("cross-check of the percent way (Python)", () => {
  const { cases } = readJson<{ cases: PercentCase[] }>("fixtures/crosscheck/percent.json");
  it("has the cases", () => expect(cases.length).toBeGreaterThanOrEqual(400));

  it.each(cases.map((c) => [c.id, c] as const))("%s matches exactly", (_id, c) => {
    const rules = profile();
    rules.gradeKeyId = "ihk";
    rules.allowsDecimalGrades = true;
    rules.previousTerm = { isActive: c.previous !== null, mode: "share", value: c.share, basis: "final", isLenient: c.lenient };
    const key = { ...gradeKey("ihk"), halfToBetter: c.half === "better" } as GradeKey;
    let n = 0;
    const entries = Object.entries(c.areas).flatMap(([categoryId, list]) =>
      list.map((e) => ({ id: `e${++n}`, studentId: "S01", courseId: "AX23-D", categoryId, ...e }) as Entry),
    );
    const manualGrades = Object.entries(c.manual).map(([level, grade], i) => ({ id: `m${i}`, studentId: "S01", courseId: "AX23-D", level, grade }));
    const result = calculateStudent({ profile: rules, gradeKey: key, entries, previousGrade: c.previous ?? undefined, manualGrades: manualGrades as never });
    expect({ total: result.total?.toString() ?? null, grade: result.suggestedGrade }).toEqual(c.expected);
  });
});

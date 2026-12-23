import { describe, expect, it } from "vitest";
import { calculateStudent, Fraction, gradeForPercent, GradingError, type GradeKey } from "../../src/core/index.js";
import { gradeKey, profile } from "../support/fixtures.js";
import { entry } from "../support/grading.js";

const gradeAt = (id: "anlage-a" | "anlage-b-c", percent: number) => gradeForPercent(Fraction.fromNumber(percent), gradeKey(id));

describe("T-SCH grade key bounds", () => {
  describe.each(["anlage-a", "anlage-b-c"] as const)("%s", (id) => {
    it.each(gradeKey(id).steps.slice(0, 5))("bound for grade $grade at $minPercent %", ({ grade, minPercent }) => {
      expect([gradeAt(id, minPercent - 0.01), gradeAt(id, minPercent), gradeAt(id, minPercent + 0.01)]).toEqual([
        grade + 1, grade, grade,
      ]);
    });
    it("0 % is a 6, 100 % is a 1", () => expect([gradeAt(id, 0), gradeAt(id, 100)]).toEqual([6, 1]));
  });
  it("does not round 74.5 % up", () => expect(gradeAt("anlage-b-c", 74.5)).toBe(3));
  it.each([
    ["with a gap", (key: GradeKey) => ({ ...key, steps: key.steps.slice(0, 5) })],
    ["that is not falling", (key: GradeKey) => ({ ...key, steps: key.steps.map((s) => ({ ...s, minPercent: 0 })) })],
  ])("reports E05 for a key %s", (_n, broken) => {
    const run = () => calculateStudent({ profile: profile(), gradeKey: broken(gradeKey("anlage-b-c")), entries: [entry({})] });
    expect(run).toThrow(GradingError);
    expect(run).toThrow(/E05/);
  });
  it("reports E05 if the key does not match the profile", () => {
    expect(() => calculateStudent({ profile: profile(), gradeKey: gradeKey("anlage-a"), entries: [] })).toThrow(/E05/);
  });
  it("names the grade label", () => {
    const r = calculateStudent({ profile: profile(), gradeKey: gradeKey("anlage-b-c"), entries: [entry({ value: 2 })] });
    expect([r.suggestedGradeLabel, r.totalDisplay]).toEqual(["gut", "2.00"]);
  });
});

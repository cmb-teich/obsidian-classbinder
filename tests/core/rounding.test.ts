import { describe, expect, it } from "vitest";
import { Fraction, gradeFromAverage } from "../../src/core/index.js";
import { GRADE_SCALE } from "../../src/core/grading/grade-scale.js";
import { applyPreviousTerm } from "../../src/core/grading/previous-term.js";

const f = (n: number, d = 1) => Fraction.of(n, d);
const standard = (average: Fraction) => {
  const r = gradeFromAverage(average, "truncateDecimal");
  return [r.decimalGrade, r.grade];
};

describe("T-RUN rounding", () => {
  it.each([
    [1.0, "1.0", 1], [1.5, "1.5", 1], [1.59, "1.5", 1], [1.6, "1.6", 2], [2.5, "2.5", 2], [2.59, "2.5", 2],
    [2.6, "2.6", 3], [5.5, "5.5", 5], [5.59, "5.5", 5], [5.6, "5.6", 6], [6.0, "6.0", 6],
  ])("default rule: average %s → %s → %i", (average, decimal, grade) => {
    expect(standard(Fraction.fromNumber(average))).toEqual([decimal, grade]);
  });
  it("truncates periodic fractions too", () => {
    expect(standard(f(7, 3))).toEqual(["2.3", 2]);
    expect(standard(f(1, 3).plus(f(1)))).toEqual(["1.3", 1]);
    expect(standard(f(59999, 10000))).toEqual(["5.9", 6]);
    expect(standard(f(49, 20))).toEqual(["2.4", 2]);
    expect(standard(f(51, 20))).toEqual(["2.5", 2]);
  });
  it.each([
    ["truncateDecimal", [1, 1, 2, 2]],
    ["halfToBetter", [1, 2, 2, 3]],
    ["commercial", [2, 2, 3, 3]],
    ["alwaysBetter", [1, 1, 2, 2]],
    ["alwaysWorse", [2, 2, 3, 3]],
  ] as const)("%s on 1.5 / 1.51 / 2.5 / 2.59", (rule, grades) => {
    expect([1.5, 1.51, 2.5, 2.59].map((a) => gradeFromAverage(Fraction.fromNumber(a), rule).grade)).toEqual(grades);
  });
  it("switch “exactly x,5 to the better grade” on is today's behaviour, off sends the cut decimal x,5 to the worse grade", () => {
    const at = (halfToBetter: boolean) => [1.4, 1.49, 1.5, 1.59, 1.6, 2.5, 5.5].map((a) => gradeFromAverage(Fraction.fromNumber(a), "truncateDecimal", undefined, halfToBetter).grade);
    expect(at(true)).toEqual([1, 1, 1, 1, 2, 2, 5]);
    expect(at(false)).toEqual([1, 1, 2, 2, 2, 3, 6]);
    expect(gradeFromAverage(f(24999, 10000), "truncateDecimal", undefined, false).grade).toBe(2);
    expect(gradeFromAverage(f(2501, 1000), "truncateDecimal", undefined, false).grade).toBe(3);
  });
  it("the switch leaves the rules that do not depend on it alone", () => {
    for (const rule of ["commercial", "alwaysBetter", "alwaysWorse"] as const) {
      expect([1.5, 2.59].map((a) => gradeFromAverage(Fraction.fromNumber(a), rule, undefined, false).grade)).toEqual([1.5, 2.59].map((a) => gradeFromAverage(Fraction.fromNumber(a), rule).grade));
    }
  });
  it("clamps to 1 to 6", () => {
    expect(gradeFromAverage(f(1, 2), "alwaysBetter").grade).toBe(1);
    expect(gradeFromAverage(f(13, 2), "alwaysWorse").grade).toBe(6);
  });
});

describe("a lenient previous term follows the switch “exactly x,5 counts to the better grade”", () => {
  // current 3, previous 2, half each: exactly 2,5. On: grade 2, which improves the 3, so it counts. Off: grade 3, no gain, so it does not.
  const input = (halfToBetter: boolean) => ({
    currentAverage: f(3), countingWeight: f(100), previousGrade: 2, previousValue: f(2), scale: GRADE_SCALE,
    gradeOf: (total: Fraction) => gradeFromAverage(total, "truncateDecimal", GRADE_SCALE, halfToBetter).grade,
    rule: { isActive: true, mode: "share" as const, value: 50, basis: "final" as const, isLenient: true },
  });
  it("on: the previous term counts", () => {
    const r = applyPreviousTerm(input(true));
    expect([r.previousTerm.path, r.total.toString()]).toEqual(["included", "5/2"]);
  });
  it("off: the previous term does not count", () => {
    const r = applyPreviousTerm(input(false));
    expect([r.previousTerm.path, r.total.toString()]).toEqual(["excluded", "3"]);
  });
});

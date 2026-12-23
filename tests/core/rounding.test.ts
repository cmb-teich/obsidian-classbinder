import { describe, expect, it } from "vitest";
import { Fraction, gradeFromAverage } from "../../src/core/index.js";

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
  it("clamps to 1 to 6", () => {
    expect(gradeFromAverage(f(1, 2), "alwaysBetter").grade).toBe(1);
    expect(gradeFromAverage(f(13, 2), "alwaysWorse").grade).toBe(6);
  });
});

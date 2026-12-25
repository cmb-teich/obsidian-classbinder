import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { calculateStudent, Fraction, gradeForPercent, gradeFromAverage, POINT_SCALE, pointsOfGrade, resolveProfile, type Course, type Settings } from "../../src/core/index.js";
import { gradeKey, pointsProfile, profile, TERM } from "../support/fixtures.js";
import { entry, graded } from "../support/grading.js";

const key = gradeKey("anlage-d-q");
const pointsAt = (percent: number) => gradeForPercent(Fraction.fromNumber(percent), key);
const inPoints = (entries: Parameters<typeof calculateStudent>[0]["entries"], previousGrade?: number, rules = pointsProfile()) =>
  calculateStudent({ profile: rules, gradeKey: key, entries, previousGrade });

describe("T-PKT points 15 to 0 (Anlage D, Q1/Q2)", () => {
  it.each(key.steps.slice(0, 15))("bound for $grade points at $minPercent %", ({ grade, minPercent }) => {
    expect([pointsAt(minPercent - 0.01), pointsAt(minPercent), pointsAt(minPercent + 0.01)]).toEqual([grade - 1, grade, grade]);
  });
  it("0 % is 0 points, 100 % is 15 points, labels with tendency", () => {
    expect([pointsAt(0), pointsAt(100)]).toEqual([0, 15]);
    expect([key.labels["15"], key.labels["8"], key.labels["0"]]).toEqual(["sehr gut plus", "befriedigend", "ungenügend"]);
  });

  it.each([
    ["halfToBetter", [10, 11, 11, 11]],
    ["commercial", [10, 11, 11, 11]],
    ["alwaysBetter", [11, 11, 11, 11]],
    ["alwaysWorse", [10, 10, 10, 11]],
  ] as const)("%s on 10.4 / 10.5 / 10.6 / 11", (rule, points) => {
    expect([10.4, 10.5, 10.6, 11].map((a) => gradeFromAverage(Fraction.fromNumber(a), rule, POINT_SCALE).grade)).toEqual(points);
  });
  it("with the switch off, exactly x,5 points goes to the worse (lower) point and everything else stays", () => {
    const off = [10.4, 10.49, 10.5, 10.51, 10.6, 11].map((a) => gradeFromAverage(Fraction.fromNumber(a), "halfToBetter", POINT_SCALE, false).grade);
    expect(off).toEqual([10, 10, 10, 11, 11, 11]);
    const on = [10.4, 10.49, 10.5, 10.51, 10.6, 11].map((a) => gradeFromAverage(Fraction.fromNumber(a), "halfToBetter", POINT_SCALE, true).grade);
    expect(on).toEqual([10, 10, 11, 11, 11, 11]);
  });
  it("shows the average with one decimal, truncated, and stays within 0 to 15", () => {
    expect(gradeFromAverage(Fraction.of(32, 3), "halfToBetter", POINT_SCALE)).toEqual({ decimalGrade: "10.6", grade: 11 });
    expect(gradeFromAverage(Fraction.of(31, 2), "alwaysBetter", POINT_SCALE).grade).toBe(15);
    expect(gradeFromAverage(Fraction.of(-1, 2), "alwaysWorse", POINT_SCALE).grade).toBe(0);
  });

  it("turns a grade into its middle point: P = 17 − 3·N, within 0 to 15, exact", () => {
    expect([1, 2, 3, 4, 5, 6].map((n) => Number(pointsOfGrade(Fraction.of(n)).toDecimal(0)))).toEqual([14, 11, 8, 5, 2, 0]);
    expect(pointsOfGrade(Fraction.of(7, 3)).compare(Fraction.of(10)) === 0).toBe(true);
    expect(pointsOfGrade(Fraction.of(29, 5)).compare(Fraction.of(0)) === 0).toBe(true);
  });

  it("averages Klausuren in percent and lesson grades as points, weighted as everywhere", () => {
    const r = inPoints([
      graded("written", 87, { scale: "percent" }), // 13
      graded("written", 72, { scale: "percent" }), // 10
      graded("participation", 2), // 11
      graded("participation", 3), // 8
    ]);
    // Klausuren 23/2, Mitarbeit 19/2; weights 50 and 20 renormalised: (23/2·50 + 19/2·20) / 70 = 153/14 = 10.93
    expect(r.total!.compare(Fraction.of(153, 14)) === 0).toBe(true);
    expect([r.decimalGrade, r.suggestedGrade, r.finalGradeLabel]).toEqual(["10.9", 11, "gut"]);
  });

  it("takes lesson grades 1 to 6 only, whole unless the profile allows decimals", () => {
    expect(inPoints([graded("participation", 1), graded("participation", 6)]).total!.compare(Fraction.of(7)) === 0).toBe(true);
    expect(() => inPoints([graded("participation", 7)])).toThrow(/E00/);
    expect(() => inPoints([graded("participation", 0)])).toThrow(/E00/);
    expect(() => inPoints([graded("participation", 2.5)])).toThrow(/E00/);
  });
  it("takes a part assessment in points 0 to 15 directly (Notenpunkte), decimals as the profile allows", () => {
    const r = inPoints([graded("assessment1", 11, { scale: "mark" }), graded("assessment1", 12, { scale: "mark" })]);
    expect(r.categories.find((c) => c.categoryId === "assessment1")!.value!.compare(Fraction.of(23, 2)) === 0).toBe(true);
    expect(() => inPoints([graded("assessment1", 16, { scale: "mark" })])).toThrow();
    expect(() => inPoints([graded("assessment1", 10.5, { scale: "mark" })])).toThrow(/E00/);
    const decimals = { ...pointsProfile(), allowsDecimalGrades: true };
    expect(inPoints([graded("assessment1", 10.5, { scale: "mark" })], undefined, decimals).categories.find((c) => c.categoryId === "assessment1")!.value!.toDecimal(1)).toBe("10.5");
  });
  it("a part assessment given as a grade with one decimal becomes exact points: 2,3 is 10.1", () => {
    const decimals = { ...pointsProfile(), allowsDecimalGrades: true };
    const r = inPoints([graded("assessment1", 2.3)], undefined, decimals);
    expect(r.categories.find((c) => c.categoryId === "assessment1")!.value!.toDecimal(1)).toBe("10.1");
  });
  it("Notenpunkte belong to Q1/Q2 only: in a course with grades they are E05", () => {
    expect(() => calculateStudent({ profile: profile(), gradeKey: gradeKey("anlage-b-c"), entries: [graded("assessment1", 11, { scale: "mark" })] })).toThrow(/E05/);
  });
  it("a set category value stays in points and may be any value from 0 to 15", () => {
    const manual = { studentId: "S01", courseId: "AX23-D", term: TERM, level: "participation", grade: 12.5, setOn: "2027-01-20" };
    const r = calculateStudent({ profile: pointsProfile(), gradeKey: key, entries: [graded("participation", 4)], manualGrades: [manual] });
    expect(r.total!.compare(Fraction.of(25, 2)) === 0).toBe(true);
  });
  it("still rejects a grade 0 in a course with grades", () => {
    expect(() => calculateStudent({ profile: profile(), gradeKey: gradeKey("anlage-b-c"), entries: [graded("participation", 0)] })).toThrow(/E00/);
  });
  it("rejects an entry graded with a key of the other system", () => {
    const run = () => calculateStudent({
      profile: pointsProfile(), gradeKey: key, additionalGradeKeys: [gradeKey("anlage-b-c")],
      entries: [entry({ categoryId: "written", scale: "percent", value: 80, gradeKeyId: "anlage-b-c" })],
    });
    expect(run).toThrow(/E05/);
  });
  it("checks set grades and the previous term against 0 to 15", () => {
    const manual = (level: string, grade: number) => ({ studentId: "S01", courseId: "AX23-D", term: TERM, level, grade, setOn: "2027-01-20" });
    const r = calculateStudent({ profile: pointsProfile(), gradeKey: key, entries: [graded("participation", 3)], manualGrades: [manual("overall", 12)] });
    expect(r.finalGrade).toBe(12);
    expect(() => calculateStudent({ profile: pointsProfile(), gradeKey: key, entries: [], manualGrades: [manual("participation", 15.5)] })).toThrow(/E00/);
    const withPrevious = { ...pointsProfile(), previousTerm: { ...pointsProfile().previousTerm, isActive: true } };
    expect(inPoints([graded("participation", 3)], 13, withPrevious).previousTerm?.grade).toBe(13);
    expect(() => inPoints([graded("participation", 3)], 16, withPrevious)).toThrow(/E00/);
  });
  it("a lenient previous term counts only if it raises the points", () => {
    const lenient = { ...pointsProfile(), previousTerm: { isActive: true, mode: "share" as const, value: 20, basis: "final" as const, isLenient: true } };
    expect(inPoints([graded("participation", 3)], 14, lenient).previousTerm?.path).toBe("included");
    expect(inPoints([graded("participation", 3)], 3, lenient).previousTerm?.path).toBe("excluded");
  });

  it("a course with the points key gets Klausuren as written work and rounding to the better point from the key, the duty from its settings", () => {
    const written = { ...profile().categories[0]!, isRequired: true };
    const settings: Settings = { schema: 3, defaults: { ...profile(), categories: [written, ...profile().categories.slice(1)] }, courses: {}, students: {} };
    const course: Course = { id: "CZ24-IF", className: "CZ24", subject: "IF", term: TERM, gradeKeyId: "anlage-d-q" };
    const { profile: p } = resolveProfile(settings, course, "S01", [gradeKey("anlage-d-q")]);
    expect([p.gradeKeyId, p.rounding.gradeFromAverage]).toEqual(["anlage-d-q", "halfToBetter"]);
    expect(p.categories.find((c) => c.id === "written")).toMatchObject({ name: "Klausuren", isRequired: true });
  });
});

describe("T-PRO points: properties", () => {
  const RULES = ["truncateDecimal", "halfToBetter", "commercial", "alwaysBetter", "alwaysWorse"] as const;
  const marks = fc.array(fc.record({ categoryId: fc.constantFrom("participation", "assessment1", "assessment2"), value: fc.integer({ min: 1, max: 6 }) }), { minLength: 1, maxLength: 10 });
  const withRule = (rule: (typeof RULES)[number], lenient = false, previous = false) => ({
    ...pointsProfile(),
    rounding: { gradeFromAverage: rule },
    previousTerm: { isActive: previous, mode: "share" as const, value: 30, basis: "final" as const, isLenient: lenient },
  });
  const run = (list: { categoryId: string; value: number }[], rules = pointsProfile(), previous?: number) =>
    inPoints(list.map((m) => graded(m.categoryId, m.value)), previous, rules);

  it("gives whole points from 0 to 15, at most one point away from the exact average", () => {
    fc.assert(fc.property(marks, fc.constantFrom(...RULES), (list, rule) => {
      const r = run(list, withRule(rule));
      expect(Number.isInteger(r.suggestedGrade) && r.suggestedGrade! >= 0 && r.suggestedGrade! <= 15).toBe(true);
      const gap = r.total!.minus(Fraction.of(r.suggestedGrade!));
      expect(gap.compare(Fraction.of(1)) <= 0 && gap.compare(Fraction.of(-1)) >= 0).toBe(true);
    }), { numRuns: 300 });
  });
  it("a better grade in one entry never lowers the points", () => {
    fc.assert(fc.property(marks, fc.nat(), fc.constantFrom(...RULES), (list, at, rule) => {
      const i = at % list.length;
      const raised = list.map((m, j) => (j === i ? { ...m, value: Math.max(1, m.value - 1) } : m));
      expect(run(raised, withRule(rule)).suggestedGrade!).toBeGreaterThanOrEqual(run(list, withRule(rule)).suggestedGrade!);
    }), { numRuns: 300 });
  });
  it("a lenient previous term never lowers the points", () => {
    fc.assert(fc.property(marks, fc.integer({ min: 0, max: 15 }), fc.constantFrom(...RULES), (list, previous, rule) => {
      const without = run(list, withRule(rule)).suggestedGrade!;
      expect(run(list, withRule(rule, true, true), previous).suggestedGrade!).toBeGreaterThanOrEqual(without);
    }), { numRuns: 300 });
  });
});

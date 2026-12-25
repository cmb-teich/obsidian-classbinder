import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { calculateStudent, Fraction, percentOfGrade, type Entry, type GradeKey } from "../../src/core/index.js";
import { gradeKey, profile, read } from "../support/fixtures.js";
import { graded } from "../support/grading.js";

const ihk = gradeKey("ihk");
const anlageA = gradeKey("anlage-a");
const worse: GradeKey = { ...ihk, percentHalf: "worse" } as GradeKey;

const percent = (categoryId: string, value: number) => graded(categoryId, value, { scale: "percent" });
const calc = (entries: Entry[], options: { previousGrade?: number; key?: GradeKey; manual?: { level: string; grade: number }[]; previous?: boolean } = {}) => {
  const rules = profile();
  rules.gradeKeyId = (options.key ?? ihk).id;
  rules.previousTerm.isActive = options.previous ?? options.previousGrade !== undefined;
  rules.allowsDecimalGrades = true;
  return calculateStudent({
    profile: rules,
    gradeKey: options.key ?? ihk,
    entries,
    previousGrade: options.previousGrade,
    manualGrades: (options.manual ?? []).map((m, i) => ({ id: `m${i}`, studentId: "S01", courseId: "AX23-D", ...m })) as never,
  });
};

describe("percent path: note to percent from the bounds of the key", () => {
  const table = parse(read("fixtures/grade-key-yaml/ihk.yaml")) as { noten: { stufen: [string, number][] }[] };
  const rows = table.noten.flatMap((n) => n.stufen.map(([note, percent]) => [Number(note.replace(",", ".")), percent] as const));
  const halves = new Map([[1.5, 92], [2.5, 81], [3.5, 67], [4.5, 50], [5.5, 30]]);

  it("has the 51 values of the IHK table", () => {
    expect(rows).toHaveLength(51);
  });
  it.each(rows)("setting “worse” (as the IHK table): grade %s is %s %%", (note, expected) => {
    expect(percentOfGrade(Fraction.fromNumber(note), worse)).toBe(expected);
  });
  it.each(rows)("setting “better” (default): grade %s is %s %%, a half goes to the lower bound of the better grade", (note, expected) => {
    expect(percentOfGrade(Fraction.fromNumber(note), ihk)).toBe(halves.get(note) ?? expected);
  });
  it("is the default “better” without the field", () => {
    expect((ihk as { percentHalf?: string }).percentHalf).toBeUndefined();
    expect(percentOfGrade(Fraction.fromNumber(2.5), ihk)).toBe(81);
    expect(percentOfGrade(Fraction.fromNumber(2.5), worse)).toBe(80);
  });
  it("treats 2,59 as 2,5 only after cutting to one decimal (that is done by the mean, not here)", () => {
    expect(percentOfGrade(Fraction.fromNumber(2.6), ihk)).toBe(79);
  });
});

describe("percent path: worked examples (IHK, weights 50/20/20/10)", () => {
  const cases: [string, Entry[], object, string, number][] = [
    ["1", [percent("written", 91), percent("written", 80)], {}, "85.5", 2],
    ["2", [percent("written", 91), percent("written", 80), graded("participation", 2), percent("assessment1", 90), percent("assessment2", 78)], {}, "85.55", 2],
    ["3", [percent("written", 66), graded("participation", 3), percent("assessment1", 70), percent("assessment2", 62)], {}, "67.8", 3],
    ["4", [graded("participation", 2), graded("participation", 2), graded("participation", 3)], {}, "82", 2],
    ["5", [graded("participation", 2), graded("participation", 3)], {}, "80", 3],
    ["6", [percent("written", 81), percent("written", 80.9)], {}, "80.95", 3],
    ["7", [percent("written", 78)], { previousGrade: 1 }, "82.4", 2],
    ["8", [percent("written", 66), graded("participation", 3)], {}, "68", 3],
    ["9", [graded("assessment1", 2), percent("assessment1", 70)], {}, "77.5", 3],
    ["10", [], { manual: [{ level: "written", grade: 2.3 }] }, "82", 2],
  ];
  it.each(cases)("example %s", (n, entries, options, total, grade) => {
    const result = calc(entries, options);
    expect(result.basis).toBe("percent");
    expect(result.total?.toDecimal(2).replace(/\.?0+$/, "")).toBe(n === "5" ? "81" : total);
    expect(result.finalGrade).toBe(n === "5" ? 2 : grade);
  });
  it.each(cases)("example %s with the setting “worse”", (_n, entries, options, total, grade) => {
    const result = calc(entries, { ...options, key: worse });
    expect(result.total?.toDecimal(2).replace(/\.?0+$/, "")).toBe(total);
    expect(result.finalGrade).toBe(grade);
  });

  it("example 5 with Anlage A (grades) gives a 2", () => {
    const result = calc([graded("participation", 2), graded("participation", 3)], { key: anlageA });
    expect(result.basis).toBe("grades");
    expect(result.finalGrade).toBe(2);
  });
  it("example 7 without the previous term gives a 3", () => {
    expect(calc([percent("written", 78)], { previous: false }).finalGrade).toBe(3);
  });
});

describe("percent path: details", () => {
  it("keeps points and percent exact, without rounding in between", () => {
    const entries = [graded("written", 17, { scale: "points", max: 30 })];
    expect(calc(entries).total?.toString()).toBe("170/3");
  });
  it("shows the mean of the grades of an area truncated to one decimal, and the percent with one decimal truncated", () => {
    const result = calc([graded("participation", 2), graded("participation", 2), graded("participation", 3)]);
    const participation = result.categories.find((c) => c.categoryId === "participation")!;
    expect(participation.gradeMean?.toString()).toBe("23/10");
    expect(result.decimalGrade).toBe("82.0");
  });
  it("weights grade entries by their own weight", () => {
    const result = calc([graded("participation", 1, { weight: 3 }), graded("participation", 4)]);
    // (3·1 + 4) / 4 = 1,75 → 1,7 → grade 2 band: 81 + (2,4 − 1,7) / 0,9 · 10 = 88,8 → 89 %
    expect(result.total?.toString()).toBe("89");
  });
  it("takes a final grade that was set as it is", () => {
    const result = calc([percent("written", 95)], { manual: [{ level: "overall", grade: 4 }] });
    expect([result.suggestedGrade, result.manualGrade, result.finalGrade]).toEqual([1, 4, 4]);
  });
  it("counts a lenient previous term only if it makes the grade better", () => {
    const rules = profile();
    rules.gradeKeyId = "ihk";
    rules.previousTerm = { isActive: true, mode: "share", value: 20, basis: "final", isLenient: true };
    const run = (previousGrade: number) => calculateStudent({ profile: rules, gradeKey: ihk, entries: [percent("written", 78)], previousGrade });
    expect(run(1).finalGrade).toBe(2);
    expect(run(5).finalGrade).toBe(3);
  });
  it("leaves keys without the percent path alone", () => {
    expect(calc([graded("participation", 2)], { key: anlageA }).basis).toBe("grades");
  });
});

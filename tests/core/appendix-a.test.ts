import { describe, expect, it } from "vitest";
import { calculateStudent, type Entry, type Profile, type RoundingRule } from "../../src/core/index.js";
import { gradeKey, profile, readJson, withProfile } from "../support/fixtures.js";
import { calculate, entry, graded } from "../support/grading.js";

interface Case {
  id: string;
  written?: ({ percent: number } | { grade: number })[];
  participation?: number[];
  assessment1?: number[];
  assessment2?: number[];
  previousGrade?: number;
  total: string | null;
  decimalGrade: string | null;
  grade: number | null;
  halfToBetter?: number;
  commercial?: number;
  mode?: "weight";
  lenient?: boolean;
  path?: "included" | "excluded";
}
const { cases } = readJson<{ cases: Case[] }>("fixtures/cases/appendix-a.json");

const entriesOf = (c: Case): Entry[] => [
  ...(c.written ?? []).map((w) =>
    entry({ categoryId: "written", ...("percent" in w ? { scale: "percent", value: w.percent } : { value: w.grade }) }),
  ),
  ...(["participation", "assessment1", "assessment2"] as const).flatMap((id) => (c[id] ?? []).map((v) => graded(id, v))),
];

const rulesFor = (c: Case, rule?: RoundingRule): Profile =>
  withProfile((p) => {
    if (c.mode) p.previousTerm.mode = c.mode;
    if (c.lenient) p.previousTerm.isLenient = true;
    if (rule) p.rounding.gradeFromAverage = rule;
  });

describe("hand-calculated cases, default rule", () => {
  it.each(cases)("$id", (c) => {
    const r = calculate(entriesOf(c), rulesFor(c), c.previousGrade);
    expect([r.total?.toString() ?? null, r.decimalGrade, r.suggestedGrade]).toEqual([c.total, c.decimalGrade, c.grade]);
    if (c.path) expect(r.previousTerm?.path).toBe(c.path);
  });
  it.each(cases.filter((c) => c.halfToBetter))("$id with halfToBetter and commercial", (c) => {
    const grade = (rule: RoundingRule) => calculate(entriesOf(c), rulesFor(c, rule), c.previousGrade).suggestedGrade;
    expect([grade("halfToBetter"), grade("commercial")]).toEqual([c.halfToBetter, c.commercial]);
  });
  it("covers A1 to A14", () => {
    expect(new Set(cases.map((c) => c.id.split("-")[0])).size).toBe(14);
  });
});

describe("categories and renormalisation", () => {
  const full = cases[0]!;

  it("reports count, value and effective weight per category", () => {
    const r = calculate(entriesOf({ ...full, assessment1: [], assessment2: [] }));
    expect(
      r.categories.map((c) => [c.categoryId, c.entryCount, c.value?.toString() ?? null, c.effectiveWeight?.toString() ?? null]),
    ).toEqual([
      ["written", 1, "3", "500/7"],
      ["participation", 4, "5/2", "200/7"],
      ["assessment1", 0, null, null],
      ["assessment2", 0, null, null],
    ]);
  });
  it("weights entries", () => {
    expect(calculate([graded("participation", 1, { weight: 2 }), graded("participation", 4)]).total?.toString()).toBe("2");
  });
  it("converts points with the key: 37 of 50 is a 3", () => {
    expect(calculate([entry({ categoryId: "written", scale: "points", value: 37, max: 50 })]).suggestedGrade).toBe(3);
  });
  it("counts graded entries only", () => {
    const ignored = ["notGraded", "excused", "pending"].map((status) => graded("assessment1", 6, { status }));
    expect(calculate([graded("participation", 2), ...ignored]).total?.toString()).toBe("2");
  });
  it("leaves out inactive categories and weight 0", () => {
    const rules = withProfile((p) => {
      p.categories[2]!.isActive = false;
      p.categories[3]!.weight = 0;
    });
    const r = calculate([graded("participation", 2), graded("assessment1", 6), graded("assessment2", 6)], rules);
    expect(r.total?.toString()).toBe("2");
  });
  it("ignores a switched off previous term", () => {
    const rules = withProfile((p) => (p.previousTerm.isActive = false));
    expect(calculate([graded("participation", 2)], rules, 5).total?.toString()).toBe("2");
  });
});

describe("stops instead of calculating wrongly", () => {
  const one = [graded("participation", 2)];
  it("for an unknown category", () => expect(() => calculate([graded("xy", 2)])).toThrow(/Kategorie/));
  it("for mixed students", () =>
    expect(() => calculate([...one, graded("assessment1", 2, { studentId: "S02" })])).toThrow(/Schüler/));
  it("for a decimal grade without permission", () => expect(() => calculate([graded("assessment1", 2.5)])).toThrow(/ganze/));
  it("allows a decimal grade if the profile says so", () => {
    const rules = withProfile((p) => (p.allowsDecimalGrades = true));
    expect(calculate([graded("assessment1", 2.5)], rules).total?.toString()).toBe("5/2");
  });
  it("for an unknown grade key of an entry", () =>
    expect(() => calculate([graded("assessment1", 2, { gradeKeyId: "anlage-a" })])).toThrow(/E05/));
  it("for a previous grade outside 1 to 6", () => expect(() => calculate(one, profile(), 7)).toThrow(/Vorhalbjahr/));
});

describe("cross-check (Python)", () => {
  interface CrossCase {
    id: string;
    entries: Entry[];
    previousGrade: number | null;
    expected: Record<string, unknown>;
  }
  const start = readJson<{ cases: CrossCase[] }>("fixtures/crosscheck/start.json");
  it.each(start.cases)("$id matches exactly", (c) => {
    const r = calculateStudent({
      profile: profile(),
      gradeKey: gradeKey("anlage-b-c"),
      entries: c.entries,
      previousGrade: c.previousGrade ?? undefined,
    });
    expect({
      average: r.currentAverage?.toString() ?? null,
      total: r.total?.toString() ?? null,
      decimalGrade: r.decimalGrade,
      grade: r.suggestedGrade,
    }).toEqual(c.expected);
  });
});

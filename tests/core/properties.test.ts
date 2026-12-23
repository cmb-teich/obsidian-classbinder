import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { calculateCourse } from "../../src/core/index.js";
import { COURSE, courseRun, first, type Scenario } from "../support/course.js";
import { gradeKey } from "../support/fixtures.js";

/** T-PRO: properties of the whole calculation, checked with fast-check. */

const CATEGORY_IDS = ["written", "participation", "assessment1", "assessment2"] as const;
const RULES = ["truncateDecimal", "halfToBetter", "commercial", "alwaysBetter", "alwaysWorse"] as const;
const NOT_COUNTED = ["notGraded", "excused", "pending"] as const;
const BEST = 1;
const WORST = 6;
const RUNS = { numRuns: 300 };

interface Ratio {
  numerator: bigint;
  denominator: bigint;
}
const text = (r: Ratio | null) => (r === null ? null : `${r.numerator}/${r.denominator}`);
/** a ≤ b for exact fractions with positive denominators. */
const atMost = (a: Ratio, b: bigint) => a.numerator <= b * a.denominator;
const atLeast = (a: Ratio, b: bigint) => a.numerator >= b * a.denominator;

type Entry = { id: string; studentId: string; courseId: string; categoryId: string; scale: string; value: number } & Record<string, unknown>;

const gradeEntry = fc.record({
  categoryId: fc.constantFrom(...CATEGORY_IDS),
  value: fc.integer({ min: BEST, max: WORST }),
  weight: fc.integer({ min: 1, max: 3 }),
});
const entriesArb = fc.array(gradeEntry, { minLength: 1, maxLength: 12 }).map((list) =>
  list.map((e, i): Entry => ({ id: `e${i + 1}`, studentId: "S01", courseId: COURSE, scale: "grade", ...e })),
);
const settingsArb = fc.record({
  rule: fc.constantFrom(...RULES),
  mode: fc.constantFrom("share", "weight"),
  value: fc.integer({ min: 0, max: 60 }),
  isLenient: fc.boolean(),
  previous: fc.option(fc.integer({ min: BEST, max: WORST }), { nil: undefined }),
});
type Settings = typeof settingsArb extends fc.Arbitrary<infer T> ? T : never;

function scenario(entries: Entry[], s: Settings, categories: object = {}): Scenario {
  return {
    entries,
    previousGrades: s.previous === undefined ? [] : [{ studentId: "S01", suggested: s.previous }],
    patch: {
      categories,
      rounding: { gradeFromAverage: s.rule },
      previousTerm: { mode: s.mode, value: s.value, isLenient: s.isLenient },
    },
  };
}

/** The part of a result that must not change under the transformations below. */
function outcome(sc: Scenario) {
  const s = first(sc);
  return { total: text(s.total), decimalGrade: s.decimalGrade, suggested: s.suggestedGrade, final: s.finalGrade };
}

describe("T-PRO properties", () => {
  it("total lies between the smallest and the largest input grade", () => {
    fc.assert(
      fc.property(entriesArb, settingsArb, (entries, s) => {
        const total = first(scenario(entries, s)).total;
        if (total === null) return;
        const grades = entries.map((e) => e.value).concat(s.previous ?? []);
        expect(atLeast(total, BigInt(Math.min(...grades)))).toBe(true);
        expect(atMost(total, BigInt(Math.max(...grades)))).toBe(true);
      }),
      RUNS,
    );
  });

  it("final grade is always 1 to 6 or empty", () => {
    fc.assert(
      fc.property(entriesArb, settingsArb, (entries, s) => {
        const grade = first(scenario(entries, s)).finalGrade;
        expect(grade === null || (Number.isInteger(grade) && grade >= BEST && grade <= WORST)).toBe(true);
      }),
      RUNS,
    );
  });

  it("the order of the entries does not matter", () => {
    fc.assert(
      fc.property(entriesArb, settingsArb, fc.integer(), (entries, s, seed) => {
        const shuffled = [...entries].sort((a, b) => ((a.value * 31 + seed) % 7) - ((b.value * 31 + seed) % 7));
        expect(outcome(scenario(shuffled, s))).toEqual(outcome(scenario(entries, s)));
      }),
      RUNS,
    );
  });

  it("an entry that is not graded, excused or pending changes nothing", () => {
    fc.assert(
      fc.property(entriesArb, settingsArb, gradeEntry, fc.constantFrom(...NOT_COUNTED), (entries, s, extra, status) => {
        const more = [...entries, { id: "e99", studentId: "S01", courseId: COURSE, scale: "grade", ...extra, status }];
        expect(outcome(scenario(more, s))).toEqual(outcome(scenario(entries, s)));
      }),
      RUNS,
    );
  });

  it("doubling every entry weight changes nothing", () => {
    fc.assert(
      fc.property(entriesArb, settingsArb, (entries, s) => {
        const doubled = entries.map((e) => ({ ...e, weight: 2 * (e.weight as number) }));
        expect(outcome(scenario(doubled, s))).toEqual(outcome(scenario(entries, s)));
      }),
      RUNS,
    );
  });

  it("multiplying all category weights by k changes nothing (share mode)", () => {
    const standard = { written: 50, participation: 20, assessment1: 20, assessment2: 10 };
    fc.assert(
      fc.property(entriesArb, settingsArb, fc.integer({ min: 2, max: 5 }), (entries, s, k) => {
        const shareMode: Settings = { ...s, mode: "share" };
        const scaled = Object.fromEntries(Object.entries(standard).map(([id, w]) => [id, { weight: w * k }]));
        expect(outcome(scenario(entries, shareMode, scaled))).toEqual(outcome(scenario(entries, shareMode)));
      }),
      RUNS,
    );
  });

  it("a better input grade never makes the final grade worse (monotony)", () => {
    fc.assert(
      fc.property(entriesArb, settingsArb, fc.nat(), (entries, s, pick) => {
        const index = pick % entries.length;
        const target = entries[index]!;
        fc.pre(target.value > BEST);
        const better = entries.map((e, i) => (i === index ? { ...e, value: e.value - 1 } : e));
        const before = first(scenario(entries, s)).finalGrade;
        const after = first(scenario(better, s)).finalGrade;
        if (before !== null && after !== null) expect(after).toBeLessThanOrEqual(before);
      }),
      RUNS,
    );
  });

  it("a better previous-term grade never makes the final grade worse", () => {
    fc.assert(
      fc.property(entriesArb, settingsArb, fc.integer({ min: BEST + 1, max: WORST }), (entries, s, previous) => {
        const worse = first(scenario(entries, { ...s, previous })).finalGrade;
        const better = first(scenario(entries, { ...s, previous: previous - 1 })).finalGrade;
        if (worse !== null && better !== null) expect(better).toBeLessThanOrEqual(worse);
      }),
      RUNS,
    );
  });

  it("the same input gives the same output, also with reordered object keys", () => {
    fc.assert(
      fc.property(entriesArb, settingsArb, (entries, s) => {
        const reversedKeys = entries.map((e) => Object.fromEntries(Object.entries(e).reverse()) as Entry);
        const once = JSON.stringify(calculateCourse(courseRun(scenario(entries, s))), bigintText);
        const again = JSON.stringify(calculateCourse(courseRun(scenario(entries, s))), bigintText);
        const reordered = JSON.stringify(calculateCourse(courseRun(scenario(reversedKeys, s))), bigintText);
        expect(again).toBe(once);
        expect(reordered).toBe(once);
      }),
      { numRuns: 100 },
    );
  });
});

function bigintText(_: string, value: unknown) {
  return typeof value === "bigint" ? value.toString() : value;
}

/**
 * Participation-only entries whose exact weighted mean is `tenths/10` (or a finer `hundredths/100`):
 * grade k with weight (k+1−m)·100 and grade k+1 with weight (m−k)·100.
 */
function entriesWithMean(hundredths: number): Entry[] {
  const lower = Math.floor(hundredths / 100);
  const above = hundredths - 100 * lower;
  const entry = (value: number, weight: number, id: string): Entry =>
    ({ id, studentId: "S01", courseId: COURSE, categoryId: "participation", scale: "grade", value, weight });
  if (above === 0) return [entry(lower, 1, "e1")];
  return [entry(lower, 100 - above, "e1"), entry(lower + 1, above, "e2")];
}

const gradeFor = (hundredths: number, rule: string) =>
  first({ entries: entriesWithMean(hundredths), patch: { rounding: { gradeFromAverage: rule } } });

describe("T-RUN rounding bounds through the whole calculation", () => {
  it.each([
    [100, "1.0", 1], [150, "1.5", 1], [159, "1.5", 1], [160, "1.6", 2], [250, "2.5", 2], [259, "2.5", 2],
    [260, "2.6", 3], [550, "5.5", 5], [559, "5.5", 5], [560, "5.6", 6], [600, "6.0", 6],
  ])("mean %i/100 gives decimal grade %s and grade %i (truncateDecimal)", (hundredths, decimal, grade) => {
    const s = gradeFor(hundredths, "truncateDecimal");
    expect(text(s.total)).toBe(text(reduced(hundredths, 100)));
    expect([s.decimalGrade, s.suggestedGrade]).toEqual([decimal, grade]);
  });

  // Hand-derived from the rounding rules.
  it.each([
    ["truncateDecimal", [1, 1, 2, 2]],
    ["halfToBetter", [1, 2, 2, 3]],
    ["commercial", [2, 2, 3, 3]],
    ["alwaysBetter", [1, 1, 2, 2]],
    ["alwaysWorse", [2, 2, 3, 3]],
  ] as const)("%s on 1.5 / 1.51 / 2.5 / 2.59", (rule, expected) => {
    expect([150, 151, 250, 259].map((m) => gradeFor(m, rule).suggestedGrade)).toEqual(expected);
  });
});

function reduced(numerator: number, denominator: number): Ratio {
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const d = gcd(numerator, denominator);
  return { numerator: BigInt(numerator / d), denominator: BigInt(denominator / d) };
}

describe("T-SCH grade key bounds through the whole calculation", () => {
  const KEY_IDS = ["anlage-a", "anlage-b-c"] as const;
  const STEP = 0.01;
  const expectedGrade = (keyId: (typeof KEY_IDS)[number], percent: number) =>
    gradeKey(keyId).steps.find((s) => s.minPercent <= percent)!.grade;
  const writtenGrade = (keyId: string, percent: number) =>
    first({ entries: [{ id: "e1", studentId: "S01", courseId: COURSE, categoryId: "written", scale: "percent", value: percent, gradeKeyId: keyId }] })
      .suggestedGrade;

  it.each(KEY_IDS)("%s: on, just below and just above every bound", (keyId) => {
    for (const { minPercent } of gradeKey(keyId).steps) {
      for (const percent of [minPercent - STEP, minPercent, minPercent + STEP].filter((p) => p >= 0 && p <= 100)) {
        const rounded = Math.round(percent * 100) / 100;
        expect(writtenGrade(keyId, rounded), `${keyId} at ${rounded} %`).toBe(expectedGrade(keyId, rounded));
      }
    }
  });

  it("a higher percentage never gives a worse grade, for both keys", () => {
    const percent = fc.integer({ min: 0, max: 10000 }).map((n) => n / 100);
    fc.assert(
      fc.property(fc.constantFrom(...KEY_IDS), percent, percent, (keyId, a, b) => {
        const [low, high] = a <= b ? [a, b] : [b, a];
        expect(writtenGrade(keyId, high)!).toBeLessThanOrEqual(writtenGrade(keyId, low)!);
        expect(writtenGrade(keyId, low)).toBe(expectedGrade(keyId, low));
      }),
      RUNS,
    );
  });
});

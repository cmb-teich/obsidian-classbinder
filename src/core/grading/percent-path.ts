import { Fraction } from "../math/fraction.js";
import { HUNDRED, sum, weightedMean } from "../math/statistics.js";
import { OVERALL_LEVEL } from "../schemas/common.js";
import type { Entry, GradedEntry } from "../schemas/entries.js";
import type { GradeKey } from "../schemas/grade-key.js";
import type { Category } from "../schemas/profile.js";
import { categoryHints, isGraded, toCategoryResults, type CategoryContext, type CategoryEvaluation, type EntryGrade } from "./category.js";
import { gradeOfEntry } from "./entry-grade.js";
import { gradeForPercent, labelOf } from "./grade-key.js";
import { GRADE_SCALE, isBetter } from "./grade-scale.js";
import { countExcluded, missingResultHints, pendingWorkHints, weightSumHints } from "./hints.js";
import { previousShare, type PreviousTermResult, type Variant } from "./previous-term.js";
import type { StudentInput, StudentResult } from "./types.js";
import { sortHints, type Hint } from "../errors.js";

const BEST = 1;
const WORST = 6;
const WHOLE_GRADE_STEPS = 2;
/** Lower end of a grade's band of decimal grades: 1,0 for the best, otherwise g − 0,5 (x,5 belongs to the worse grade). */
const bandTop = (grade: number) => (grade === BEST ? Fraction.of(1) : Fraction.of(2 * grade - 1, WHOLE_GRADE_STEPS));
/** Upper end of the band as it is cut to one decimal: g + 0,4, 6,0 for the worst. */
const bandBottom = (grade: number) => (grade === WORST ? Fraction.of(6) : Fraction.of(10 * grade + 4, 10));

const boundOf = (key: GradeKey, grade: number): number => key.steps.find((s) => s.grade === grade)!.minPercent;

/**
 * Turns a grade (also a decimal one, e.g. a mean cut to one decimal) into whole percent from the bounds of the key:
 * the band of the grade g runs from its own bound up to the bound of the next better grade minus 1;
 * inside the band the percent falls in a straight line from the top to the bottom of the grade's decimals.
 */
export function percentOfGrade(grade: Fraction, key: GradeKey): number {
  const half = key.type === "percentSteps" ? (key.percentHalf ?? "better") : "better";
  const worseBand = Math.min(WORST, Math.max(BEST, Number(grade.plus(Fraction.of(1, 2)).floor())));
  const isHalf = grade.times(Fraction.of(2)).denominator === 1n && grade.denominator !== 1n;
  // "Better": exactly x,5 gets the lower bound of the better grade x.
  if (half === "better" && isHalf && worseBand > BEST) return boundOf(key, worseBand - 1);
  const lo = boundOf(key, worseBand);
  const hi = worseBand === BEST ? 100 : boundOf(key, worseBand - 1) - 1;
  const top = bandTop(worseBand);
  const bottom = bandBottom(worseBand);
  const exact = Fraction.of(lo).plus(bottom.minus(grade).dividedBy(bottom.minus(top)).times(Fraction.of(hi - lo)));
  return Math.min(hi, Math.max(lo, Number(exact.round(0).numerator)));
}

type PercentEntry = Extract<GradedEntry, { scale: "points" | "percent" }>;

const percentOfEntry = (entry: PercentEntry): Fraction =>
  entry.scale === "points" ? Fraction.fromNumber(entry.value).dividedBy(Fraction.fromNumber(entry.max)).times(HUNDRED) : Fraction.fromNumber(entry.value);

const isPercentEntry = (entry: GradedEntry): entry is PercentEntry => entry.scale === "points" || entry.scale === "percent";

function evaluate(category: Category, context: CategoryContext, key: GradeKey): CategoryEvaluation {
  const own = context.entries.filter((e: Entry) => e.categoryId === category.id);
  const entries: EntryGrade[] = own.filter(isGraded).map((entry) => ({
    entry,
    grade: gradeOfEntry(entry, context.gradeKeys, context.allowsDecimalGrades),
    percent: isPercentEntry(entry) ? percentOfEntry(entry) : null,
  }));
  const weightOf = (e: EntryGrade) => Fraction.fromNumber(e.entry.weight ?? 1);
  const given = entries.filter((e) => e.percent);
  const notes = entries.filter((e) => !e.percent);
  // The grades of the area are averaged first, cut to one decimal and only then turned into percent.
  const gradeMean = weightedMean(notes.map((e) => ({ weight: weightOf(e), value: e.grade })))?.truncate(1) ?? null;
  const items = given.map((e) => ({ weight: weightOf(e), value: e.percent! }));
  if (gradeMean) items.push({ weight: sum(notes.map(weightOf)), value: Fraction.of(percentOfGrade(gradeMean, key)) });
  const calculatedValue = weightedMean(items);
  const manual = context.manualGrades.find((g) => g.level === category.id);
  const value = manual ? Fraction.of(percentOfGrade(Fraction.fromNumber(manual.grade), key)) : calculatedValue;
  const counts = value !== null && category.isActive && category.weight > 0;
  return {
    categoryId: category.id,
    entries,
    entryCount: entries.length,
    value,
    calculatedValue,
    isManual: manual !== undefined,
    countingWeight: counts ? Fraction.fromNumber(category.weight) : null,
    hints: categoryHints(category, own.length > 0 || manual !== undefined, value !== null),
    gradeMean,
    setGrade: manual ? Fraction.fromNumber(manual.grade) : null,
  };
}

interface Total {
  currentAverage: Fraction | null;
  total: Fraction | null;
  previousTerm: PreviousTermResult | null;
  hints: Hint[];
}

function combine(evaluations: CategoryEvaluation[], input: StudentInput): Total {
  const { profile, gradeKey } = input;
  const counting = evaluations.flatMap((e) => (e.countingWeight && e.value ? [{ weight: e.countingWeight, value: e.value }] : []));
  const currentAverage = weightedMean(counting);
  const rule = profile.previousTerm;
  const previousGrade = rule.isActive ? input.previousGrade : undefined;
  const uncounted = (grade: number): PreviousTermResult => ({ grade, mode: rule.mode, share: Fraction.of(0), path: "excluded", variants: null });
  if (!currentAverage) {
    return { currentAverage, total: null, previousTerm: previousGrade === undefined ? null : uncounted(previousGrade), hints: missingResultHints(previousGrade !== undefined) };
  }
  if (previousGrade === undefined) return { currentAverage, total: currentAverage, previousTerm: null, hints: [] };

  const share = previousShare(rule, sum(counting.map((c) => c.weight)));
  const previousPercent = Fraction.of(percentOfGrade(Fraction.of(previousGrade), gradeKey));
  const variant = (total: Fraction): Variant => ({ total, grade: gradeForPercent(total, gradeKey) });
  const included = variant(share.times(previousPercent).plus(Fraction.of(1).minus(share).times(currentAverage)));
  const excluded = variant(currentAverage);
  const path = rule.isLenient && !isBetter(GRADE_SCALE, included.grade, excluded.grade) ? "excluded" : "included";
  return {
    currentAverage,
    total: path === "included" ? included.total : excluded.total,
    previousTerm: { grade: previousGrade, mode: rule.mode, share: share.times(HUNDRED), path, variants: rule.isLenient ? { included, excluded } : null },
    hints: [],
  };
}

/** The way of the IHK: exact percent all the way, the grade only at the end. */
export function calculatePercentStudent(input: StudentInput): StudentResult {
  const { profile, gradeKey, additionalGradeKeys = [], entries, manualGrades = [] } = input;
  const evaluations = profile.categories.map((category) =>
    evaluate(category, { entries, manualGrades, gradeKeys: { primary: gradeKey, additional: additionalGradeKeys }, allowsDecimalGrades: profile.allowsDecimalGrades }, gradeKey),
  );
  const { currentAverage, total, previousTerm, hints } = combine(evaluations, input);
  const suggestedGrade = total ? gradeForPercent(total, gradeKey) : null;
  const manualGrade = manualGrades.find((g) => g.level === OVERALL_LEVEL)?.grade ?? null;
  const finalGrade = manualGrade ?? suggestedGrade;
  return {
    basis: "percent",
    categories: toCategoryResults(evaluations),
    currentAverage,
    previousTerm,
    total,
    totalDisplay: total?.toDecimal(2) ?? null,
    decimalGrade: total?.truncate(1).toDecimal(1) ?? null,
    suggestedGrade,
    suggestedGradeLabel: labelOf(suggestedGrade, gradeKey),
    manualGrade,
    finalGrade,
    finalGradeLabel: labelOf(finalGrade, gradeKey),
    excludedCounts: countExcluded(entries),
    hints: sortHints([...weightSumHints(profile.categories), ...evaluations.flatMap((e) => e.hints), ...pendingWorkHints(entries), ...hints]),
  };
}

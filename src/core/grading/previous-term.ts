import { Fraction } from "../math/fraction.js";
import { HUNDRED } from "../math/statistics.js";
import type { PreviousTermRule } from "../schemas/profile.js";
import { isBetter, type GradeScale } from "./grade-scale.js";

export interface Variant {
  total: Fraction;
  grade: number;
}

export interface PreviousTermResult {
  grade: number;
  mode: PreviousTermRule["mode"];
  /** Share of the previous term in the total in percent, if it is included. */
  share: Fraction;
  path: "included" | "excluded";
  /** Only for lenient rules: both ways of calculating. */
  variants: { included: Variant; excluded: Variant } | null;
}

export interface PreviousTermInput {
  currentAverage: Fraction;
  /** Sum of the weights of all counting categories. */
  countingWeight: Fraction;
  previousGrade: number;
  /** The previous grade in the unit of the average: the grade itself, or its percent (calculating in percent). */
  previousValue: Fraction;
  rule: PreviousTermRule;
  /** The grade a total gives; the way of calculating (grades or percent) decides how. */
  gradeOf: (total: Fraction) => number;
  scale: GradeScale;
}

/** Share of the previous term in the total (0 to 1). */
export function previousShare(rule: PreviousTermRule, countingWeight: Fraction): Fraction {
  const value = Fraction.fromNumber(rule.value);
  return value.dividedBy(rule.mode === "share" ? HUNDRED : countingWeight.plus(value));
}

/** A previous term without current work cannot count (W03), but stays visible (decision 24). */
export function uncountedPreviousTerm(grade: number, mode: PreviousTermRule["mode"]): PreviousTermResult {
  return { grade, mode, share: Fraction.of(0), path: "excluded", variants: null };
}

/** Blends the previous term into the current average; a lenient rule lets it count only if it improves the grade. */
export function applyPreviousTerm(input: PreviousTermInput): { total: Fraction; previousTerm: PreviousTermResult } {
  const { currentAverage, previousGrade, previousValue, rule, gradeOf, scale } = input;
  const share = previousShare(rule, input.countingWeight);
  const variant = (total: Fraction): Variant => ({ total, grade: gradeOf(total) });
  const included = variant(share.times(previousValue).plus(Fraction.of(1).minus(share).times(currentAverage)));
  const excluded = variant(currentAverage);
  const path = rule.isLenient && !isBetter(scale, included.grade, excluded.grade) ? "excluded" : "included";
  return {
    total: path === "included" ? included.total : excluded.total,
    previousTerm: {
      grade: previousGrade,
      mode: rule.mode,
      share: share.times(HUNDRED),
      path,
      variants: rule.isLenient ? { included, excluded } : null,
    },
  };
}

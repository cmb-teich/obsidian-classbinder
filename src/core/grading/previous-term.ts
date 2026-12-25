import { Fraction } from "../math/fraction.js";
import { HUNDRED } from "../math/statistics.js";
import type { PreviousTermRule, RoundingRule } from "../schemas/profile.js";
import { isBetter, type GradeScale } from "./grade-scale.js";
import { gradeFromAverage } from "./rounding.js";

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
  rule: PreviousTermRule;
  roundingRule: RoundingRule;
  /** Exactly x,5 counts to the better grade (the rule of the key). */
  halfToBetter?: boolean;
  scale: GradeScale;
}

/** Share of the previous term in the total (0 to 1). */
export function previousShare(rule: PreviousTermRule, countingWeight: Fraction): Fraction {
  const value = Fraction.fromNumber(rule.value);
  return value.dividedBy(rule.mode === "share" ? HUNDRED : countingWeight.plus(value));
}

const shareOfPreviousTerm = ({ rule, countingWeight }: PreviousTermInput): Fraction => previousShare(rule, countingWeight);

/** A previous term without current work cannot count (W03), but stays visible (decision 24). */
export function uncountedPreviousTerm(grade: number, mode: PreviousTermRule["mode"]): PreviousTermResult {
  return { grade, mode, share: Fraction.of(0), path: "excluded", variants: null };
}

/** blends the previous term into the current average. */
export function applyPreviousTerm(input: PreviousTermInput): { total: Fraction; previousTerm: PreviousTermResult } {
  const { currentAverage, previousGrade, rule, roundingRule, scale, halfToBetter = true } = input;
  const share = shareOfPreviousTerm(input);
  const variant = (total: Fraction): Variant => ({ total, grade: gradeFromAverage(total, roundingRule, scale, halfToBetter).grade });
  const included = variant(
    share.times(Fraction.of(previousGrade)).plus(Fraction.of(1).minus(share).times(currentAverage)),
  );
  const excluded = variant(currentAverage);
  // A lenient previous term only counts if it improves the grade.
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

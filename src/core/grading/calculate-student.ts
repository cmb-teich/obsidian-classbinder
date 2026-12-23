import { sortHints, type Hint } from "../errors.js";
import type { Fraction } from "../math/fraction.js";
import { HUNDRED, sum, weightedMean } from "../math/statistics.js";
import { OVERALL_LEVEL } from "../schemas/common.js";
import { evaluateCategory, type CategoryEvaluation } from "./category.js";
import { labelOf } from "./grade-key.js";
import { scaleOf } from "./grade-scale.js";
import { countExcluded, missingResultHints, pendingWorkHints, weightSumHints } from "./hints.js";
import { applyPreviousTerm, uncountedPreviousTerm, type PreviousTermResult } from "./previous-term.js";
import { gradeFromAverage } from "./rounding.js";
import type { CategoryResult, StudentInput, StudentResult } from "./types.js";
import { assertValidStudentInput } from "./validation.js";

interface Total {
  currentAverage: Fraction | null;
  total: Fraction | null;
  previousTerm: PreviousTermResult | null;
  hints: Hint[];
}

function combine(evaluations: CategoryEvaluation[], input: StudentInput): Total {
  const counting = evaluations.flatMap((e) =>
    e.countingWeight && e.value ? [{ weight: e.countingWeight, value: e.value }] : [],
  );
  const currentAverage = weightedMean(counting);
  const rule = input.profile.previousTerm;
  const previousGrade = rule.isActive ? input.previousGrade : undefined;

  if (!currentAverage) {
    const hints = missingResultHints(previousGrade !== undefined);
    const previousTerm = previousGrade === undefined ? null : uncountedPreviousTerm(previousGrade, rule.mode);
    return { currentAverage, total: null, previousTerm, hints };
  }
  if (previousGrade === undefined) {
    return { currentAverage, total: currentAverage, previousTerm: null, hints: [] };
  }
  const blended = applyPreviousTerm({
    currentAverage,
    countingWeight: sum(counting.map((c) => c.weight)),
    previousGrade,
    rule,
    roundingRule: input.profile.rounding.gradeFromAverage,
    scale: scaleOf(input.gradeKey),
  });
  return { currentAverage, ...blended, hints: [] };
}

function toCategoryResults(evaluations: CategoryEvaluation[]): CategoryResult[] {
  const countingSum = sum(evaluations.flatMap((e) => e.countingWeight ?? []));
  return evaluations.map(({ countingWeight, hints: _hints, ...category }) => ({
    ...category,
    effectiveWeight: countingWeight ? countingWeight.dividedBy(countingSum).times(HUNDRED) : null,
  }));
}

export function calculateStudent(input: StudentInput): StudentResult {
  assertValidStudentInput(input);
  const { profile, gradeKey, additionalGradeKeys = [], entries, manualGrades = [] } = input;

  const evaluations = profile.categories.map((category) =>
    evaluateCategory(category, {
      entries,
      manualGrades,
      gradeKeys: { primary: gradeKey, additional: additionalGradeKeys },
      allowsDecimalGrades: profile.allowsDecimalGrades,
    }),
  );
  const { currentAverage, total, previousTerm, hints } = combine(evaluations, input);
  const rounded = total ? gradeFromAverage(total, profile.rounding.gradeFromAverage, scaleOf(gradeKey)) : null;
  const suggestedGrade = rounded?.grade ?? null;
  const manualGrade = manualGrades.find((g) => g.level === OVERALL_LEVEL)?.grade ?? null;
  const finalGrade = manualGrade ?? suggestedGrade;

  return {
    categories: toCategoryResults(evaluations),
    currentAverage,
    previousTerm,
    total,
    totalDisplay: total?.toDecimal(2) ?? null,
    decimalGrade: rounded?.decimalGrade ?? null,
    suggestedGrade,
    suggestedGradeLabel: labelOf(suggestedGrade, gradeKey),
    manualGrade,
    finalGrade,
    finalGradeLabel: labelOf(finalGrade, gradeKey),
    excludedCounts: countExcluded(entries),
    hints: sortHints([
      ...weightSumHints(profile.categories),
      ...evaluations.flatMap((e) => e.hints),
      ...pendingWorkHints(entries),
      ...hints,
    ]),
  };
}

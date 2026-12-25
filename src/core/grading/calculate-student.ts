import { sortHints, type Hint } from "../errors.js";
import { Fraction } from "../math/fraction.js";
import { sum, weightedMean } from "../math/statistics.js";
import { OVERALL_LEVEL } from "../schemas/common.js";
import { evaluateCategory, toCategoryResults, type CategoryEvaluation } from "./category.js";
import { halfToBetterOf, labelOf, usesPercent } from "./grade-key.js";
import { scaleOf } from "./grade-scale.js";
import { countExcluded, missingResultHints, pendingWorkHints, weightSumHints } from "./hints.js";
import { percentWay } from "./percent-path.js";
import { applyPreviousTerm, uncountedPreviousTerm, type PreviousTermResult } from "./previous-term.js";
import { gradeFromAverage } from "./rounding.js";
import type { StudentInput, StudentResult } from "./types.js";
import { assertValidStudentInput } from "./validation.js";
import type { Way } from "./way.js";

interface Total {
  currentAverage: Fraction | null;
  total: Fraction | null;
  previousTerm: PreviousTermResult | null;
  hints: Hint[];
}

/** The way of the Anlagen and of points: every area is a grade; the rounding rule of the course turns the total into a grade. */
function gradesWay({ profile, gradeKey }: StudentInput): Way {
  const scale = scaleOf(gradeKey);
  return {
    basis: "grades",
    scale,
    evaluate: evaluateCategory,
    previousValue: (grade) => Fraction.of(grade),
    gradeOf: (total) => gradeFromAverage(total, profile.rounding.gradeFromAverage, scale, halfToBetterOf(gradeKey)),
  };
}

function combine(evaluations: CategoryEvaluation[], input: StudentInput, way: Way): Total {
  const counting = evaluations.flatMap((e) => (e.countingWeight && e.value ? [{ weight: e.countingWeight, value: e.value }] : []));
  const currentAverage = weightedMean(counting);
  const rule = input.profile.previousTerm;
  const previousGrade = rule.isActive ? input.previousGrade : undefined;

  if (!currentAverage) {
    const hints = missingResultHints(previousGrade !== undefined);
    const previousTerm = previousGrade === undefined ? null : uncountedPreviousTerm(previousGrade, rule.mode);
    return { currentAverage, total: null, previousTerm, hints };
  }
  if (previousGrade === undefined) return { currentAverage, total: currentAverage, previousTerm: null, hints: [] };
  const blended = applyPreviousTerm({
    currentAverage,
    countingWeight: sum(counting.map((c) => c.weight)),
    previousGrade,
    previousValue: way.previousValue(previousGrade),
    rule,
    gradeOf: (total) => way.gradeOf(total).grade,
    scale: way.scale,
  });
  return { currentAverage, ...blended, hints: [] };
}

export function calculateStudent(input: StudentInput): StudentResult {
  assertValidStudentInput(input);
  const { profile, gradeKey, gradeLabels, additionalGradeKeys = [], entries, manualGrades = [] } = input;
  const way = usesPercent(gradeKey) ? percentWay(gradeKey) : gradesWay(input);
  const context = { entries, manualGrades, gradeKeys: { primary: gradeKey, additional: additionalGradeKeys }, allowsDecimalGrades: profile.allowsDecimalGrades };
  const evaluations = profile.categories.map((category) => way.evaluate(category, context));
  const { currentAverage, total, previousTerm, hints } = combine(evaluations, input, way);
  const rounded = total ? way.gradeOf(total) : null;
  const suggestedGrade = rounded?.grade ?? null;
  const manualGrade = manualGrades.find((g) => g.level === OVERALL_LEVEL)?.grade ?? null;
  const finalGrade = manualGrade ?? suggestedGrade;

  return {
    basis: way.basis,
    halfToBetter: halfToBetterOf(gradeKey),
    categories: toCategoryResults(evaluations),
    currentAverage,
    previousTerm,
    total,
    totalDisplay: total?.toDecimal(2) ?? null,
    decimalGrade: rounded?.decimalGrade ?? null,
    suggestedGrade,
    suggestedGradeLabel: labelOf(suggestedGrade, gradeKey, gradeLabels),
    manualGrade,
    finalGrade,
    finalGradeLabel: labelOf(finalGrade, gradeKey, gradeLabels),
    excludedCounts: countExcluded(entries),
    hints: sortHints([...weightSumHints(profile.categories), ...evaluations.flatMap((e) => e.hints), ...pendingWorkHints(entries), ...hints]),
  };
}

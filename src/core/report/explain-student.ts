import type { Fraction } from "../math/fraction.js";
import type { CourseStudentResult } from "../course/calculate-course.js";
import type { EntryGrade } from "../grading/category.js";
import type { CategoryResult } from "../grading/types.js";
import { categoryLabel, messages } from "../messages.js";
import type { Category } from "../schemas/profile.js";
import { formatDecimalString, formatFraction, formatNumber, formatPercent, formatSetGrade, formatShare } from "./format.js";

const steps = messages.steps;

function describeEntry({ entry, grade }: EntryGrade): string {
  // Whole grades stay whole; only decimal grades (if the profile allows them) get places.
  const gradeText = grade.denominator === 1n ? grade.toString() : formatFraction(grade);
  const input =
    entry.scale === "percent"
      ? steps.percentEntry(formatNumber(entry.value), gradeText)
      : entry.scale === "points"
        ? steps.pointsEntry(formatNumber(entry.value), formatNumber(entry.max), gradeText)
        : gradeText;
  const weight = entry.weight ?? 1;
  return weight === 1 ? input : steps.weightedEntry(input, formatNumber(weight));
}

/** An entry in the percent way: a percent as it is, points with their percent, a grade as it is. */
function describePercentEntry({ entry, grade, percent }: EntryGrade): string {
  const input =
    entry.scale === "points" && percent ? steps.percentEntryPoints(formatNumber(entry.value), formatNumber(entry.max), formatPercent(percent))
    : entry.scale === "percent" ? `${formatNumber(entry.value)} %`
    : grade.denominator === 1n ? grade.toString() : formatFraction(grade);
  const weight = entry.weight ?? 1;
  return weight === 1 ? input : steps.weightedEntry(input, formatNumber(weight));
}

function describePercentCategory(category: Category, result: CategoryResult): string {
  const { name, weight } = category;
  if (!category.isActive) return steps.inactiveCategory(name);
  if (weight === 0) return steps.zeroWeightCategory(name);
  if (!result.value || !result.effectiveWeight) return steps.emptyCategory(name);
  const share = formatShare(result.effectiveWeight);
  if (result.isManual && result.setGrade) {
    const calculated = result.calculatedValue ? formatPercent(result.calculatedValue) : steps.nothing;
    return steps.percentManualArea(name, formatSetGrade(result.setGrade), formatPercent(result.value), calculated, formatNumber(weight), share);
  }
  const entries = result.entries.map(describePercentEntry).join(", ");
  const fromGradesOnly = result.gradeMean && result.entries.every((e) => !e.percent);
  return fromGradesOnly
    ? steps.percentAreaGrades(name, entries, formatDecimalString(result.gradeMean!.toDecimal(1)), formatPercent(result.value), formatNumber(weight), share)
    : steps.percentAreaPercent(name, entries, formatPercent(result.value), formatNumber(weight), share);
}

function describeCategory(category: Category, result: CategoryResult): string {
  const { name, weight } = category;
  if (!category.isActive) return steps.inactiveCategory(name);
  if (weight === 0) return steps.zeroWeightCategory(name);
  if (!result.value || !result.effectiveWeight) return steps.emptyCategory(name);
  const share = formatShare(result.effectiveWeight);
  if (result.isManual) {
    const calculated = result.calculatedValue ? formatFraction(result.calculatedValue) : steps.nothing;
    return steps.manualCategory(name, formatSetGrade(result.value), calculated, formatNumber(weight), share);
  }
  const entries = result.entries.map(describeEntry).join(", ");
  return steps.countedCategory(name, entries, formatFraction(result.value), formatNumber(weight), share);
}

function categorySteps(student: CourseStudentResult): string[] {
  const describe = student.basis === "percent" ? describePercentCategory : describeCategory;
  const lines = student.profile.categories.map((category) => describe(category, student.categories.find((c) => c.categoryId === category.id)!));
  // Where an area is made of grades, the rule for exactly x,5 decides its percent.
  const fromGrades = student.basis === "percent" && student.categories.some((c) => c.gradeMean);
  return fromGrades ? [...lines, student.halfToBetter ? steps.percentHalfBetter : steps.percentHalfTable] : lines;
}

function previousTermStep({ profile, previousTerm, total, basis }: CourseStudentResult): string {
  const shown = (value: Fraction) => (basis === "percent" ? formatPercent(value) : formatFraction(value));
  if (!profile.previousTerm.isActive) return steps.previousTermInactive();
  if (previousTerm && !total) return steps.previousTermWithoutCurrentWork(previousTerm.grade);
  if (!previousTerm || !total) return steps.previousTermMissing();
  const { variants } = previousTerm;
  if (variants) {
    return steps.previousTermLenient(
      shown(variants.included.total),
      variants.included.grade,
      shown(variants.excluded.total),
      variants.excluded.grade,
      previousTerm.path === "included",
    );
  }
  return steps.previousTermIncluded(previousTerm.grade, formatShare(previousTerm.share), shown(total));
}

function totalSteps(student: CourseStudentResult): string[] {
  if (!student.currentAverage) return [steps.noAverage(), ...(student.previousTerm ? [previousTermStep(student)] : [])];
  const average = student.basis === "percent"
    ? steps.percentCurrent(formatPercent(student.currentAverage), student.currentAverage.toString())
    : steps.currentAverage(formatFraction(student.currentAverage), student.currentAverage.toString());
  return [average, previousTermStep(student)];
}

function roundingStep(student: CourseStudentResult): string[] {
  const { suggestedGrade, suggestedGradeLabel, decimalGrade } = student;
  if (suggestedGrade === null || decimalGrade === null) return [];
  if (student.basis === "percent") return [steps.percentToGrade(formatPercent(student.total!), suggestedGrade, suggestedGradeLabel!)];
  const rule = student.profile.rounding.gradeFromAverage;
  return rule === "truncateDecimal"
    ? [(student.halfToBetter ? steps.truncatedDecimal : steps.truncatedDecimalHalfWorse)(formatDecimalString(decimalGrade), suggestedGrade, suggestedGradeLabel!)]
    : [steps.otherRounding(rule === "halfToBetter" && !student.halfToBetter ? steps.halfToWorseRule : messages.roundingRules[rule], suggestedGrade, suggestedGradeLabel!)];
}

function finalStep({ manualGrade, suggestedGrade, finalGrade, finalGradeLabel }: CourseStudentResult): string {
  if (manualGrade !== null) return steps.manualFinal(manualGrade, finalGradeLabel!, suggestedGrade);
  if (finalGrade === null) return steps.noFinal();
  return steps.suggestedFinal(finalGrade, finalGradeLabel!);
}

const CATEGORY_PATH = /^categories\.([^.]+)\.(.+)$/;

/** A settings path in words; a path without a text stays as it is, so nothing is hidden. */
function settingLabel(path: string, categories: Category[]): string {
  const match = CATEGORY_PATH.exec(path);
  if (!match) return (messages.settingNames as Record<string, string>)[path] ?? path;
  const [, id, field] = match;
  const name = categories.find((c) => c.id === id)?.name ?? id!;
  const fieldName = (messages.categorySettingNames as Record<string, string>)[field!] ?? field!;
  return messages.categorySetting(fieldName, categoryLabel(name));
}

function originStep({ origins, profile }: CourseStudentResult): string[] {
  const changed = Object.entries(origins).filter(([, level]) => level !== "default");
  if (changed.length === 0) return [];
  const origin = ([path, level]: [string, keyof typeof messages.levels]) =>
    steps.origin(settingLabel(path, profile.categories), messages.levels[level]);
  return [steps.changedSettings(changed.map(origin))];
}

/** "Wie kommt die Note zustande?" as plain-text steps in order. */
export function explainStudent(student: CourseStudentResult): string[] {
  return [
    ...originStep(student),
    ...categorySteps(student),
    ...totalSteps(student),
    ...roundingStep(student),
    finalStep(student),
  ];
}

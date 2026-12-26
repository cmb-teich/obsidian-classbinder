import type { Hint } from "../errors.js";
import { Fraction } from "../math/fraction.js";
import { HUNDRED, sum, weightedMean } from "../math/statistics.js";
import { messages } from "../messages.js";
import type { Entry, GradedEntry } from "../schemas/entries.js";
import type { Category } from "../schemas/profile.js";
import type { ManualGrade } from "../schemas/records.js";
import { gradeOfEntry, type GradeKeys } from "./entry-grade.js";

export interface EntryGrade {
  entry: GradedEntry;
  grade: Fraction;
  /** Percent path only: the exact percent of an entry given in percent or points; null for an entry given as a grade. */
  percent?: Fraction | null;
}

export interface CategoryEvaluation {
  categoryId: string;
  /** Grade of every counting entry, in input order; makes the result traceable. */
  entries: EntryGrade[];
  /** Graded entries that make up the calculated value. */
  entryCount: number;
  /** Effective value: the manual category grade, otherwise the calculated one. */
  value: Fraction | null;
  calculatedValue: Fraction | null;
  isManual: boolean;
  /** Weight this category brings into the average, null if it does not count. */
  countingWeight: Fraction | null;
  hints: Hint[];
  /** Percent path only, see CategoryResult. */
  gradeMean?: Fraction | null;
  /** Percent path only: the grade the teacher set for the area, which then counts as its percent. */
  setGrade?: Fraction | null;
  /** Percent path only: the whole grade the percent of the area gives in the key ("1 (92 %)"). */
  areaGrade?: number | null;
}

export interface CategoryContext {
  entries: readonly Entry[];
  manualGrades: readonly ManualGrade[];
  gradeKeys: GradeKeys;
  allowsDecimalGrades: boolean;
}

export const isGraded = (entry: Entry): entry is GradedEntry =>
  (entry.status ?? "graded") === "graded" && entry.value !== undefined;

export function evaluateCategory(category: Category, context: CategoryContext): CategoryEvaluation {
  const own = context.entries.filter((e) => e.categoryId === category.id);
  const entries = own.filter(isGraded).map((entry) => ({
    entry,
    grade: gradeOfEntry(entry, context.gradeKeys, context.allowsDecimalGrades),
  }));
  const calculatedValue = weightedMean(
    entries.map(({ entry, grade }) => ({ weight: Fraction.fromNumber(entry.weight ?? 1), value: grade })),
  );
  const manual = context.manualGrades.find((g) => g.level === category.id);
  const value = manual ? Fraction.fromNumber(manual.grade) : calculatedValue;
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
  };
}

export function categoryHints(category: Category, hasInput: boolean, hasValue: boolean): Hint[] {
  if (!category.isActive) {
    return hasInput ? [{ code: "W08", message: messages.hints.inactiveCategory(category.name) }] : [];
  }
  if (category.isRequired && !hasValue) {
    return [{ code: "W07", message: messages.hints.missingRequired(category.name) }];
  }
  return [];
}

/** Shares of the counting categories in the average, in percent; used by both ways of calculating. */
export function toCategoryResults(evaluations: CategoryEvaluation[]) {
  const countingSum = sum(evaluations.flatMap((e) => e.countingWeight ?? []));
  return evaluations.map(({ countingWeight, hints: _hints, ...category }) => ({
    ...category,
    effectiveWeight: countingWeight ? countingWeight.dividedBy(countingSum).times(HUNDRED) : null,
  }));
}

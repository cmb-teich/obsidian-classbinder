import type { Hint } from "../errors.js";
import type { Fraction } from "../math/fraction.js";
import type { Entry, EntryStatus } from "../schemas/entries.js";
import type { GradeKey } from "../schemas/grade-key.js";
import type { GradeLabels } from "../schemas/grade-labels.js";
import type { Profile } from "../schemas/profile.js";
import type { ManualGrade } from "../schemas/records.js";
import type { EntryGrade } from "./category.js";
import type { PreviousTermResult } from "./previous-term.js";

export interface StudentInput {
  /** Effective profile, hierarchy already resolved. */
  profile: Profile;
  gradeKey: GradeKey;
  /** Names of the grades 1 to 6; missing: the usual wording. */
  gradeLabels?: GradeLabels;
  additionalGradeKeys?: readonly GradeKey[];
  /** Entries of one student in one course and term. */
  entries: readonly Entry[];
  /** Manual grades of this student in this course and term. */
  manualGrades?: readonly ManualGrade[];
  /** Final grade of the previous term. */
  previousGrade?: number | undefined;
}

export interface CategoryResult {
  categoryId: string;
  /** Grade of every counting entry. */
  entries: EntryGrade[];
  entryCount: number;
  value: Fraction | null;
  calculatedValue: Fraction | null;
  isManual: boolean;
  /** Percent path only: mean of the grade entries, truncated to one decimal (the number shown as "2,0 (85 %)"). */
  gradeMean?: Fraction | null;
  /** Percent path only: the grade the teacher set for the area. */
  setGrade?: Fraction | null;
  /** Percent path only: the whole grade the percent of the area gives in the key ("1 (92 %)"). */
  areaGrade?: number | null;
  /** Share in the current average in percent, after renormalisation. */
  effectiveWeight: Fraction | null;
}

export type ExcludedCounts = Record<Exclude<EntryStatus, "graded">, number>;

export interface StudentResult {
  /** "grades": calculated in grades or points; "percent": calculated in exact percent, the grade only at the end. */
  basis: "grades" | "percent";
  /** The rule of the key: exactly x,5 counts to the better grade. */
  halfToBetter: boolean;
  categories: CategoryResult[];
  currentAverage: Fraction | null;
  previousTerm: PreviousTermResult | null;
  total: Fraction | null;
  /** Two decimal places, for display only. */
  totalDisplay: string | null;
  decimalGrade: string | null;
  suggestedGrade: number | null;
  suggestedGradeLabel: string | null;
  /** Manual overall grade; the suggestion stays visible next to it. */
  manualGrade: number | null;
  finalGrade: number | null;
  finalGradeLabel: string | null;
  excludedCounts: ExcludedCounts;
  hints: Hint[];
}

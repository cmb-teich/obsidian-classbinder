import { z } from "zod";
import type { CourseResult, CourseStudentResult } from "../course/calculate-course.js";
import type { Fraction } from "../math/fraction.js";
import { SCHEMA_VERSION } from "../schemas/common.js";
import type { ManualGrade } from "../schemas/records.js";
import { DISPLAY_PLACES } from "./format.js";
import { explainStudent } from "./explain-student.js";

/** An exact value as a fraction plus its rounded decimal for display. */
const exactValue = z.strictObject({ exact: z.string(), decimal: z.string() });
const grade = z.number().int();
const hint = z.strictObject({ code: z.string(), message: z.string() });
const variant = z.strictObject({ total: exactValue, grade });

const categorySchema = z.strictObject({
  categoryId: z.string(),
  name: z.string(),
  nominalWeight: z.number(),
  effectiveWeight: exactValue.nullable(),
  entryCount: z.number().int(),
  entries: z.array(z.strictObject({ entryId: z.string(), grade: exactValue })),
  value: exactValue.nullable(),
  calculatedValue: exactValue.nullable(),
  isManual: z.boolean(),
});

const studentSchema = z.strictObject({
  studentId: z.string(),
  categories: z.array(categorySchema),
  currentAverage: exactValue.nullable(),
  previousTerm: z
    .strictObject({
      grade,
      mode: z.enum(["share", "weight"]),
      share: exactValue,
      path: z.enum(["included", "excluded"]),
      variants: z.strictObject({ included: variant, excluded: variant }).nullable(),
    })
    .nullable(),
  total: exactValue.nullable(),
  decimalGrade: z.string().nullable(),
  suggestedGrade: grade.nullable(),
  suggestedGradeLabel: z.string().nullable(),
  manualGrade: grade.nullable(),
  finalGrade: grade.nullable(),
  finalGradeLabel: z.string().nullable(),
  /** Reason per level ("overall" or a category); only in this file, never in the Markdown list. */
  manualReasons: z.record(z.string(), z.string()),
  excludedCounts: z.strictObject({ notGraded: z.number(), excused: z.number(), pending: z.number() }),
  origins: z.record(z.string(), z.enum(["default", "course", "student"])),
  steps: z.array(z.string()),
  hints: z.array(hint),
});

/** the structure of result.json. */
export const jsonReportSchema = z.strictObject({
  schema: z.literal(SCHEMA_VERSION),
  courseId: z.string(),
  term: z.string(),
  hints: z.array(hint),
  students: z.array(studentSchema),
});

export type JsonReport = z.infer<typeof jsonReportSchema>;
type JsonStudent = z.infer<typeof studentSchema>;
type ExactValue = z.infer<typeof exactValue>;

const exact = (value: Fraction): ExactValue => ({ exact: value.toString(), decimal: value.toDecimal(DISPLAY_PLACES) });
const exactOrNull = (value: Fraction | null): ExactValue | null => (value ? exact(value) : null);

function categoriesOf(student: CourseStudentResult): JsonStudent["categories"] {
  return student.categories.map((result) => {
    const category = student.profile.categories.find((c) => c.id === result.categoryId)!;
    return {
      categoryId: result.categoryId,
      name: category.name,
      nominalWeight: category.weight,
      effectiveWeight: exactOrNull(result.effectiveWeight),
      entryCount: result.entryCount,
      entries: result.entries.map((e) => ({ entryId: e.entry.id, grade: exact(e.grade) })),
      value: exactOrNull(result.value),
      calculatedValue: exactOrNull(result.calculatedValue),
      isManual: result.isManual,
    };
  });
}

function previousTermOf({ previousTerm }: CourseStudentResult): JsonStudent["previousTerm"] {
  if (!previousTerm) return null;
  const { variants } = previousTerm;
  const toJson = (v: { total: Fraction; grade: number }) => ({ total: exact(v.total), grade: v.grade });
  return {
    grade: previousTerm.grade,
    mode: previousTerm.mode,
    share: exact(previousTerm.share),
    path: previousTerm.path,
    variants: variants ? { included: toJson(variants.included), excluded: toJson(variants.excluded) } : null,
  };
}

function reasonsOf(studentId: string, manualGrades: readonly ManualGrade[]): Record<string, string> {
  const withReason = manualGrades.filter((g) => g.studentId === studentId && g.reason !== undefined);
  return Object.fromEntries(withReason.map((g) => [g.level, g.reason!]));
}

function studentOf(student: CourseStudentResult, manualGrades: readonly ManualGrade[]): JsonStudent {
  return {
    studentId: student.studentId,
    categories: categoriesOf(student),
    currentAverage: exactOrNull(student.currentAverage),
    previousTerm: previousTermOf(student),
    total: exactOrNull(student.total),
    decimalGrade: student.decimalGrade,
    suggestedGrade: student.suggestedGrade,
    suggestedGradeLabel: student.suggestedGradeLabel,
    manualGrade: student.manualGrade,
    finalGrade: student.finalGrade,
    finalGradeLabel: student.finalGradeLabel,
    manualReasons: reasonsOf(student.studentId, manualGrades),
    excludedCounts: student.excludedCounts,
    origins: student.origins,
    steps: explainStudent(student),
    hints: student.hints,
  };
}

/** Plain data for result.json; manual grades are needed for their reasons only. */
export function buildJsonReport(result: CourseResult, manualGrades: readonly ManualGrade[]): JsonReport {
  const ofCourse = manualGrades.filter((g) => g.courseId === result.courseId && g.term === result.term);
  return {
    schema: SCHEMA_VERSION,
    courseId: result.courseId,
    term: result.term,
    hints: result.hints,
    students: result.students.map((student) => studentOf(student, ofCourse)),
  };
}

const INDENT = 2;
export const renderJsonReport = (report: JsonReport): string => JSON.stringify(report, null, INDENT) + "\n";

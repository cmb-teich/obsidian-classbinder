/** Public surface of the core: functions and types only, no side effects on import. */
export { calculateCourse, type CourseRun, type CourseResult, type CourseStudentResult } from "./course/calculate-course.js";
export { resolveProfile, type Level, type Origins, type ResolvedProfile } from "./course/resolve-profile.js";
export { selectEntries, type Selection } from "./course/select-entries.js";
export {
  checkStudentIds,
  createStudentIds,
  hasValidCheckDigit,
  REGISTER_FILE,
  takenStudentIds,
  type RandomSource,
  type StudentIdProblem,
  type StudentIdUse,
} from "./course/student-ids.js";
export { GradingError, type ErrorCode, type Hint, type InputSource } from "./errors.js";
export { calculateStudent } from "./grading/calculate-student.js";
export { gradeForPercent, halfToBetterOf, labelOf, usesPercent } from "./grading/grade-key.js";
export { percentOfGrade } from "./grading/percent-path.js";
export { gradeFromAverage, type RoundedGrade } from "./grading/rounding.js";
export { GRADE_SCALE, isBetter, isWholeIn, isWithin, POINT_SCALE, pointsOfGrade, scaleOf, type GradeScale } from "./grading/grade-scale.js";
export type { EntryGrade } from "./grading/category.js";
export type { CategoryResult, ExcludedCounts, StudentInput, StudentResult } from "./grading/types.js";
export { Fraction } from "./math/fraction.js";
export { categoryLabel, inLanguage, keyLabel, languageInUse, LANGUAGES, messages, pickLanguage, shownDecimal, translations, useLanguage, type Language, type Messages } from "./messages.js";
export { explainStudent } from "./report/explain-student.js";
export { buildJsonReport, jsonReportSchema, renderJsonReport, type JsonReport } from "./report/json-report.js";
export { renderMarkdownReport } from "./report/markdown-report.js";
export { formatDecimalString, formatFraction, formatNumber, formatPercent, formatSetGrade, formatShare } from "./report/format.js";
export * from "./schemas/common.js";
export * from "./schemas/courses.js";
export * from "./schemas/entries.js";
export * from "./schemas/grade-key.js";
export * from "./schemas/grade-labels.js";
export * from "./schemas/profile.js";
export * from "./schemas/records.js";
export * from "./schemas/settings.js";
export { migrateToV3, type StoreV2, type StoreV3 } from "./migrate/v3.js";

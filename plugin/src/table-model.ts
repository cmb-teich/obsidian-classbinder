/** What the course table shows, computed from the core result; no DOM here, so it can be tested. */
import {
  Fraction,
  formatDecimalString,
  formatFraction,
  formatNumber,
  formatPercent,
  formatSetGrade,
  isBetter,
  messages,
  resolveProfile,
  type GradeScale,
  type CourseResult,
  type CategoryResult,
  type CourseStudentResult,
  type Entry,
  type Hint,
} from "../../src/core/index.js";
import type { CourseData, StoreData } from "./store.js";
import { courseScale, markIndex, marksOf } from "./marks.js";
import { resultForAll } from "./previous-term.js";
import { formatRange, plannedOf, type Range } from "./assessment-plan.js";
import { PARTICIPATION } from "./grade-book.js";
import { categoryTopic, topicOfEntry } from "./topic.js";

const text = messages.plugin;

export interface Column {
  id: string;
  name: string;
  /** The addition of the only assessment held, e.g. "Präsentation"; shown as "Teilleistung 1 (Präsentation)". */
  topic: string | null;
  weight: string;
  /** The weight as a number, in percent. */
  weightValue: number;
  /** Inactive or without weight: shown muted. */
  counts: boolean;
  /** Assessments held so far (one per date) and planned; progress "1 von 2" only when a number is planned. */
  held: number;
  planned: Range | null;
  progress: string | null;
  /** Tooltip when more were written than planned. */
  progressNote: string | null;
  /** One column per assessment held, oldest first, then one open column per assessment still planned; none for lesson grades. */
  details: Detail[];
}

export interface Detail {
  key: string;
  /** "SL 1", "SL 2", "T1.1", …: short name of the category and the number. */
  label: string;
  /** Date of the assessment; null for one still planned. */
  date: string | null;
  /** Its addition (topic.ts), null without one or for an open column. */
  topic: string | null;
}

export interface Cell {
  text: string;
  isManual: boolean;
  /** Exact value for sorting; null when empty. */
  sortValue: number | null;
}

export interface Row {
  studentId: string;
  label: string;
  /** "Nachname Vorname" (or the label), for sorting. */
  sortKey: string;
  cells: Map<string, Cell>;
  /**
   * counts: it goes into the grade (ticked, and with a lenient rule only if it helps); isTicked: the student's setting.
   * withGrade/withoutGrade: suggested grade with and without it; isBetter: with it the suggestion would be better.
   */
  previousTerm: { grade: number; text: string; counts: boolean; isTicked: boolean; withGrade: number | null; withoutGrade: number | null; isBetter: boolean } | null;
  decimal: string;
  decimalValue: number | null;
  final: { grade: number | null; isManual: boolean; suggested: number | null };
  hints: Hint[];
  /** Nothing entered yet (e.g. joined late): one clear line instead of several warnings. */
  hasNoEntries: boolean;
  /** Text per detail column (Detail.key): the grade of that assessment, "–" without one, empty for an open column. */
  details: Map<string, string>;
  student: CourseStudentResult;
}

export interface Averages {
  cells: Map<string, string>;
  decimal: string;
  final: string;
}

export interface Table {
  columns: Column[];
  previousTerm: { weight: string } | null;
  rows: Row[];
  /** Course average per column, over the students with a value. */
  averages: Averages;
  /** Number of final grades, best first: 1 to 6, or 15 to 0 points in Q1/Q2. */
  distribution: number[];
  /** Grades or points (Anlage D, Q1/Q2). */
  scale: GradeScale;
  /** "percent": the areas and the total are percent, the grade comes at the end (IHK). */
  basis: "grades" | "percent";
}

const toNumber = (value: Fraction) => Number(value.toDecimal(6));

/**
 * What an area shows. With grades: its mean (a set grade as set). In the percent way always "grade (percent)": "1 (92 %)" from percent,
 * "3,0 (73 %)" from the mean of grades, "4,0 (57 %)" where the grade was set.
 */
export function areaShown(basis: CourseStudentResult["basis"], result: CategoryResult | undefined): string {
  if (!result?.value) return text.empty;
  if (basis === "grades") return result.isManual ? formatSetGrade(result.value) : formatFraction(result.value);
  const percent = formatPercent(result.value);
  if (result.isManual && result.setGrade) return `${formatDecimalString(result.setGrade.toDecimal(1))} (${percent})`;
  const onlyGrades = result.gradeMean && result.entries.every((e) => !e.percent);
  if (onlyGrades) return `${formatDecimalString(result.gradeMean!.toDecimal(1))} (${percent})`;
  // Percent or points (also mixed with grades): the whole grade the percent gives, "1 (92 %)".
  return result.areaGrade ? `${result.areaGrade} (${percent})` : percent;
}

/** What the area calculates, ignoring a grade set by the teacher: its text and the grade alone (the placeholder of the field "own grade"). */
export function calculatedShown(basis: CourseStudentResult["basis"], result: CategoryResult | undefined): { grade: string; text: string } {
  const value = result?.calculatedValue;
  if (!result || !value) return { grade: "", text: text.empty };
  if (basis === "grades") {
    const grade = formatFraction(value);
    return { grade, text: grade };
  }
  const onlyGrades = result.gradeMean && result.entries.every((e) => !e.percent);
  if (!onlyGrades) return { grade: "", text: formatPercent(value) };
  const grade = formatDecimalString(result.gradeMean!.toDecimal(1));
  return { grade, text: `${grade} (${formatPercent(value)})` };
}

function cellOf(student: CourseStudentResult, categoryId: string): Cell {
  const result = student.categories.find((c) => c.categoryId === categoryId);
  if (!result?.value) return { text: text.empty, isManual: false, sortValue: null };
  return { text: areaShown(student.basis, result), isManual: result.isManual, sortValue: toNumber(result.value) };
}

/** The total of a student: the decimal grade, or in the percent way the percent. */
export function totalShown(student: CourseStudentResult): string {
  if (student.total === null || student.decimalGrade === null) return text.empty;
  return student.basis === "percent" ? formatPercent(student.total) : formatDecimalString(student.decimalGrade);
}

/** The previous term of a student: shown always, counted where ticked; with the suggested grade it gives and the one without. */
function previousTermOf(student: CourseStudentResult, withAll: CourseResult, withNone: CourseResult, scale: GradeScale): Row["previousTerm"] {
  const on = withAll.students.find((s) => s.studentId === student.studentId);
  const grade = on?.previousTerm?.grade;
  if (grade === undefined) return null;
  const counts = student.previousTerm?.path === "included";
  const withGrade = on!.suggestedGrade;
  const withoutGrade = withNone.students.find((s) => s.studentId === student.studentId)?.suggestedGrade ?? null;
  return {
    grade,
    text: counts ? String(grade) : text.notCounted(grade),
    counts,
    isTicked: student.profile.previousTerm.isActive,
    withGrade,
    withoutGrade,
    isBetter: withGrade !== null && withoutGrade !== null && isBetter(scale, withGrade, withoutGrade),
  };
}

/** The hints that say a performance is missing: no grade without any entry (W02, W03). W07, the required area, comes from the same switch in the core. */
const MISSING_HINTS: ReadonlySet<string> = new Set(["W02", "W03"]);

/** `sortKeys`: "Nachname Vorname" per student, so the list sorts like the class book while it shows "Vorname Nachname". */
export function buildTable(
  store: StoreData,
  data: CourseData,
  names: ReadonlyMap<string, string>,
  showNames: boolean,
  sortKeys: ReadonlyMap<string, string> = new Map(),
): Table {
  const { profile } = resolveProfile(store.settings, data.course, "", store.gradeKeys);
  const scale = courseScale(store, data);
  const courseEntries = data.entries.entries.filter((e) => e.courseId === data.course.id);
  const plans = plannedOf(profile, PARTICIPATION);
  // Participation stands last, right before the grade, set apart by lines.
  const ordered = [...profile.categories.filter((c) => c.id !== PARTICIPATION), ...profile.categories.filter((c) => c.id === PARTICIPATION)];
  const columns = ordered.map((c): Column => {
    const own = courseEntries.filter((e) => e.categoryId === c.id);
    const occasions = occasionsOf(own);
    const planned = plans[c.id] ?? null;
    const isLessons = c.id === PARTICIPATION;
    return {
      id: c.id,
      name: c.name,
      topic: isLessons ? null : categoryTopic(own),
      weight: text.weight(formatNumber(c.weight)),
      weightValue: c.weight,
      counts: c.isActive && c.weight > 0,
      held: occasions.length,
      planned,
      progress: planned === null ? null : occasions.length > planned.max ? text.progressOver(occasions.length, formatRange(planned)) : text.progress(occasions.length, formatRange(planned)),
      progressNote: planned !== null && occasions.length > planned.max ? text.progressOverNote(occasions.length - planned.max) : null,
      details: isLessons ? [] : detailsOf(c.id, c.name, occasions, planned, own),
    };
  });
  const rule = profile.previousTerm;
  const ids = data.result.students.map((s) => s.studentId);
  const withAll = resultForAll(data.run, ids, true);
  const withNone = resultForAll(data.run, ids, false);
  // The column shows whenever a student has a previous grade, ticked or not.
  const hasPrevious = withAll.students.some((s) => s.previousTerm !== null);
  const previousTerm = hasPrevious
    ? { weight: rule.mode === "share" ? text.weight(formatNumber(rule.value)) : text.weightFactor(formatNumber(rule.value)) }
    : null;
  const withEntries = new Set(courseEntries.map((e) => e.studentId));
  // One switch per subject ("Auf fehlende Leistungen hinweisen"): off, and nothing about missing performances shows.
  const warnsMissing = profile.categories.some((c) => c.isRequired === true);
  const rows = data.result.students.map((student): Row => ({
    studentId: student.studentId,
    label: (showNames && names.get(student.studentId)) || student.studentId,
    sortKey: (showNames && (sortKeys.get(student.studentId) ?? names.get(student.studentId))) || student.studentId,
    cells: new Map(columns.map((c) => [c.id, cellOf(student, c.id)])),
    previousTerm: previousTermOf(student, withAll, withNone, scale),
    decimal: totalShown(student),
    decimalValue: student.total === null ? null : toNumber(student.total),
    final: { grade: student.finalGrade, isManual: student.manualGrade !== null, suggested: student.suggestedGrade },
    hints: warnsMissing ? student.hints : student.hints.filter((h) => !MISSING_HINTS.has(h.code)),
    hasNoEntries: warnsMissing && !withEntries.has(student.studentId),
    details: detailCells(student, columns, courseEntries),
    student,
  }));
  const basis = rows.some((r) => r.student.basis === "percent") ? "percent" : "grades";
  return { columns, previousTerm, rows, averages: averagesOf(rows, columns, basis), distribution: distributionOf(rows, scale), scale, basis };
}

/** One assessment is all entries of a category on one date (entries without a date stand alone), oldest first. */
function occasionsOf(entries: readonly Entry[]): string[] {
  return [...new Set(entries.map(occasionKey))].sort();
}

export const occasionKey = (e: Entry) => e.date ?? e.id;

/** Initials of the words, numbers kept: "Schriftliche Leistung" → "SL", "Teilleistung 1" → "T1". */
export function shortName(name: string): string {
  return name
    .split(/\s+/)
    .map((word) => (/^\d+$/.test(word) ? word : word.charAt(0).toUpperCase()))
    .join("");
}

/** "SL 2", "T1.3": the n-th single assessment of a category. */
export const detailLabel = (categoryName: string, n: number): string => {
  const short = shortName(categoryName);
  return `${short}${/\d$/.test(short) ? "." : " "}${n}`;
};

function detailsOf(categoryId: string, name: string, occasions: readonly string[], planned: Range | null, entries: readonly Entry[]): Detail[] {
  const label = (n: number) => detailLabel(name, n);
  const open = Math.max(0, (planned?.min ?? 0) - occasions.length);
  const topic = (key: string) => topicOfEntry(entries.find((e) => occasionKey(e) === key));
  const held = occasions.map((key, i): Detail => ({ key: `${categoryId}#${key}`, label: label(i + 1), date: key, topic: topic(key) }));
  const later = Array.from({ length: open }, (_, i): Detail => ({ key: `${categoryId}#open${i}`, label: label(occasions.length + i + 1), date: null, topic: null }));
  return [...held, ...later];
}

function detailCells(student: CourseStudentResult, columns: readonly Column[], entries: readonly Entry[]): Map<string, string> {
  const cells = new Map<string, string>();
  const own = entries.filter((e) => e.studentId === student.studentId);
  for (const column of columns) {
    const grades = student.categories.find((c) => c.categoryId === column.id)?.entries ?? [];
    for (const detail of column.details) {
      if (detail.date === null) {
        cells.set(detail.key, "");
        continue;
      }
      const entry = own.find((e) => e.categoryId === column.id && occasionKey(e) === detail.date);
      const grade = entry && grades.find((g) => g.entry.id === entry.id)?.grade;
      cells.set(detail.key, grade ? formatFraction(grade) : entry?.status === "excused" ? text.detailExcused : text.empty);
    }
  }
  return cells;
}

/** Exact mean, shown with two places (or as percent); a dash when nobody has a value. */
function mean(values: readonly Fraction[], basis: Table["basis"] = "grades"): string {
  if (values.length === 0) return text.empty;
  const sum = values.reduce((a, b) => a.plus(b), Fraction.of(0));
  const exact = sum.dividedBy(Fraction.of(values.length));
  return basis === "percent" ? formatPercent(exact) : formatFraction(exact);
}

function averagesOf(rows: readonly Row[], columns: readonly Column[], basis: Table["basis"]): Averages {
  const present = <T>(values: (T | null | undefined)[]) => values.filter((v): v is T => v !== null && v !== undefined);
  return {
    cells: new Map(columns.map((c) => [c.id, mean(present(rows.map((r) => r.student.categories.find((x) => x.categoryId === c.id)?.value)), basis)])),
    decimal: mean(present(rows.map((r) => r.student.total)), basis),
    final: mean(present(rows.map((r) => r.final.grade)).map((g) => Fraction.of(g))),
  };
}

function distributionOf(rows: readonly Row[], scale: GradeScale): number[] {
  const counts = marksOf(scale).map(() => 0);
  for (const r of rows) if (r.final.grade !== null) counts[markIndex(scale, r.final.grade)]! += 1;
  return counts;
}

export interface Sort {
  /** "name", "decimal", "final" or a category ID. */
  column: string;
  ascending: boolean;
}

function sortValue(row: Row, column: string): number | null {
  if (column === "final") return row.final.grade;
  if (column === "decimal") return row.decimalValue;
  return row.cells.get(column)?.sortValue ?? null;
}

/** Empty values stay at the end in both directions. */
export function sortRows(rows: readonly Row[], { column, ascending }: Sort): Row[] {
  const direction = ascending ? 1 : -1;
  const byName = (a: Row, b: Row) => a.sortKey.localeCompare(b.sortKey, "de", { numeric: true });
  return [...rows].sort((a, b) => {
    if (column === "name") return direction * byName(a, b);
    const [x, y] = [sortValue(a, column), sortValue(b, column)];
    if (x === null || y === null) return x === y ? byName(a, b) : x === null ? 1 : -1;
    return direction * (x - y) || byName(a, b);
  });
}

export interface TrendPoint {
  date: string;
  grade: number;
  /** Mean of all graded lessons up to this one (unweighted, for the picture only). */
  mean: number;
}

/** Graded lesson marks of one student in date order, for the chart in the side panel. */
export function participationTrend(entries: readonly Entry[], studentId: string, courseId: string, categoryId: string): TrendPoint[] {
  const graded = entries
    .filter((e) => e.studentId === studentId && e.courseId === courseId && e.categoryId === categoryId)
    .filter((e) => (e.status ?? "graded") === "graded" && e.value !== undefined && e.date !== undefined)
    .sort((a, b) => a.date!.localeCompare(b.date!));
  let sum = 0;
  return graded.map((e, i) => {
    sum += e.value!;
    return { date: e.date!, grade: e.value!, mean: sum / (i + 1) };
  });
}

/**
 * The data sheet of one student in one course: everything the printed page shows, already formatted.
 * Pure, so that the page (Typst) only lays out and the content is tested here.
 */
import { categoryTopic, topicOfEntry, withTopic } from "./topic.js";
import { categoryLabel, explainStudent, formatFraction, formatNumber, formatPercent, messages, type Entry, type Fraction, shownDecimal } from "../../src/core/index.js";
import { PARTICIPATION } from "./grade-book.js";
import { courseScale } from "./marks.js";
import type { CourseData, StoreData } from "./store.js";
import { areaShown, participationTrend, totalShown, type Row } from "./table-model.js";

const text = messages.plugin;
const sheetText = messages.plugin.dataSheet;

/** What the printed sheet holds besides name, final grade and category grades (chosen per export or mail). */
export interface SheetContents {
  /** Every single assessment, under its category and as the full list. */
  assessments: boolean;
  participationTrend: boolean;
  /** The lines from the weighted average to the decimal grade. */
  calculation: boolean;
  remarks: boolean;
  courseAverage: boolean;
}

/** The sheet as it was before the choice existed; remarks and course average are opt-in. */
export const DEFAULT_SHEET_CONTENTS: SheetContents = { assessments: true, participationTrend: true, calculation: true, remarks: false, courseAverage: false };
export const ALL_SHEET_CONTENTS: SheetContents = { assessments: true, participationTrend: true, calculation: true, remarks: true, courseAverage: true };
export const SHEET_CONTENT_KEYS = Object.keys(DEFAULT_SHEET_CONTENTS) as (keyof SheetContents)[];

export interface DataSheetOptions {
  teacher: string;
  /** ISO date of the export, printed on the sheet. */
  exportDate: string;
  contents: SheetContents;
  /** The course average as shown, e.g. "2,97"; printed only with contents.courseAverage. */
  courseAverage?: string;
}

export interface DataSheet {
  name: string;
  studentId: string;
  className: string;
  subject: string;
  term: string;
  teacher: string;
  exportDate: string;
  /** label: the grade in words from the grade key, e.g. "befriedigend". */
  final: { grade: string; label: string; isManual: boolean; decimal: string; decimalLabel: string; suggested: string };
  /** Grades 1 to 6 or points 15 to 0 (Q1/Q2). */
  unit: "grade" | "points";
  /** How grades become points; only in a course with points. */
  note: string | null;
  /** items: every assessment of the area (each written test, not only the mean); none for participation, which has its own chart. */
  /** weight: as set (share of all active categories); share: as counted now, after empty categories gave theirs away. */
  categories: { id: string; name: string; mean: string; weight: string; counts: boolean; share: string; items: { date: string; kind: string; result: string }[] }[];
  lines: { label: string; value: string }[];
  /** The derivation in sentences, as in the side panel. */
  steps: string[];
  /** from/to: dates of the first and last graded lesson, under the chart; null when the trend is not chosen. */
  participation: { points: { grade: number; mean: number }[]; summary: string; from: string; to: string } | null;
  /** category: with the addition, "Teilleistung 1 (Präsentation)"; kind: a class test or exam; topic: the addition alone. */
  entries: { isoDate: string; date: string; categoryId: string; category: string; kind: string; topic: string; result: string; grade: string }[];
  remarks: { date: string; note: string }[];
}

const germanDate = (iso: string) => messages.format.date(iso);
const percent = (f: Fraction) => `${shownDecimal(f.toDecimal(1).replace(/\.0$/, ""))} %`;

/** "29/50 → 4", "78 % → 2" or "3"; in a course with points a grade shows its points, "3 → 8 P."; the same short form as in the side panel. */
export function entryShort(entry: Entry, grade: Fraction, unit: "grade" | "points" = "grade"): string {
  const value = formatNumber(Number(grade.toDecimal(1)));
  if (entry.scale === "points") return `${formatNumber(entry.value!)}/${formatNumber(entry.max)} → ${value}`;
  if (entry.scale === "percent") return `${formatNumber(entry.value!)} % → ${value}`;
  if (entry.scale === "mark") return text.previewMark(value);
  return unit === "points" ? text.gradeAsPoints(formatNumber(entry.value!), value) : value;
}

function entriesOf(store: StoreData, data: CourseData, row: Row, unit: "grade" | "points"): DataSheet["entries"] {
  const names = new Map(row.student.profile.categories.map((c) => [c.id, categoryLabel(c.name)]));
  const grades = new Map(row.student.categories.flatMap((c) => c.entries.map(({ entry, grade }) => [entry.id, grade] as const)));
  return data.entries.entries
    .filter((e) => e.studentId === row.studentId && e.courseId === data.course.id)
    .sort((a, b) => (a.date ?? "").localeCompare(b.date ?? "") || a.id.localeCompare(b.id))
    .map((e) => {
      const status = e.status ?? "graded";
      const grade = grades.get(e.id);
      const result = status !== "graded" ? text.status[status] : grade === undefined ? text.empty : entryShort(e, grade, unit);
      const shown = grade === undefined ? text.empty : formatNumber(Number(grade.toDecimal(1)));
      // An addition names the assessment: "Teilleistung 1 (Präsentation)"; a class test or exam stays its kind.
      const topic = topicOfEntry(e);
      const category = withTopic(names.get(e.categoryId) ?? e.categoryId, topic);
      return { isoDate: e.date ?? "", date: e.date ? germanDate(e.date) : text.empty, categoryId: e.categoryId, category, kind: topic ? "" : (e.kind ?? ""), topic: topic ?? "", result, grade: shown };
    });
}

function participationOf(data: CourseData, row: Row): DataSheet["participation"] {
  const trend = participationTrend(data.entries.entries, row.studentId, data.course.id, PARTICIPATION);
  const all = data.entries.entries.filter((e) => e.studentId === row.studentId && e.courseId === data.course.id && e.categoryId === PARTICIPATION);
  const excused = all.filter((e) => e.status === "excused").length;
  const notGraded = all.filter((e) => e.status === "notGraded").length;
  const mean = trend.at(-1)?.mean;
  return {
    points: trend.map((p) => ({ grade: p.grade, mean: p.mean })),
    from: trend[0] ? germanDate(trend[0].date) : "",
    to: trend.at(-1) ? germanDate(trend.at(-1)!.date) : "",
    summary: sheetText.participationSummary(trend.length, mean === undefined ? null : formatNumber(Math.round(mean * 100) / 100), excused, notGraded),
  };
}

export function buildDataSheet(store: StoreData, data: CourseData, row: Row, options: DataSheetOptions): DataSheet {
  const student = row.student;
  const course = data.course;
  const contents = options.contents;
  const unit = courseScale(store, data).unit;
  const entries = contents.assessments ? entriesOf(store, data, row, unit) : [];
  const activeWeight = student.profile.categories.filter((c) => c.isActive).reduce((sum, c) => sum + c.weight, 0);
  const categories = student.profile.categories.map((category) => {
    const result = student.categories.find((c) => c.categoryId === category.id);
    const mean = areaShown(student.basis, result);
    // One assessment with an addition names the whole area; with several each item keeps its own.
    const topic = category.id === PARTICIPATION ? null : categoryTopic(data.entries.entries.filter((e) => e.courseId === course.id && e.categoryId === category.id));
    const items = entries
      .filter((e) => e.categoryId === category.id && e.categoryId !== PARTICIPATION)
      .map((e) => ({ date: e.date, kind: topic ? "" : e.topic || e.kind, result: e.result }));
    const weight = activeWeight > 0 ? `${shownDecimal(String(Math.round((category.weight / activeWeight) * 1000) / 10))} %` : text.empty;
    return { id: category.id, name: withTopic(categoryLabel(category.name), topic), mean, weight, counts: Boolean(result?.effectiveWeight), share: result?.effectiveWeight ? percent(result.effectiveWeight) : text.categoryNotCounted, items };
  });
  const isPercent = student.basis === "percent";
  const shownTotal = (f: Fraction) => (isPercent ? formatPercent(f) : formatFraction(f));
  const lines: DataSheet["lines"] = [{ label: isPercent ? text.lineMeanPercent : text.lineMean, value: student.currentAverage ? shownTotal(student.currentAverage) : text.empty }];
  if (student.previousTerm && student.previousTerm.path === "included" && student.total) {
    lines.push({ label: text.linePrevious(student.previousTerm.grade, percent(student.previousTerm.share)), value: shownTotal(student.total) });
  } else if (row.previousTerm) {
    lines.push({ label: text.linePreviousNotIncluded(row.previousTerm.grade), value: text.empty });
  }
  lines.push({ label: text.lineDecimal[isPercent ? "percent" : unit], value: student.decimalGrade === null ? text.empty : `${totalShown(student)} → ${student.suggestedGrade ?? text.empty}` });
  if (contents.courseAverage && options.courseAverage) lines.push({ label: text.average, value: options.courseAverage });
  if (!contents.calculation) lines.splice(0, lines.length, ...lines.filter((l) => l.label === text.average));
  lines.push({ label: text.lineFinal, value: student.finalGrade === null ? text.empty : student.manualGrade !== null ? text.finalSet(student.finalGrade) : String(student.finalGrade) });
  const remarks = contents.remarks
    ? data.remarks.filter((r) => r.studentId === row.studentId && r.courseId === course.id).sort((a, b) => a.date.localeCompare(b.date)).map((r) => ({ date: germanDate(r.date), note: r.note }))
    : [];
  return {
    name: row.label,
    studentId: row.studentId,
    className: course.className,
    subject: course.subject,
    term: text.term(course.term),
    teacher: options.teacher,
    exportDate: germanDate(options.exportDate),
    final: {
      grade: row.final.grade === null ? text.empty : String(row.final.grade),
      label: student.finalGradeLabel ?? "",
      isManual: row.final.isManual,
      decimal: row.decimal,
      decimalLabel: text.decimalLabel[isPercent ? "percent" : unit],
      suggested: row.final.suggested === null ? text.empty : String(row.final.suggested),
    },
    unit,
    note: unit === "points" ? text.pointsNote : null,
    categories,
    lines,
    steps: explainStudent(student),
    participation: contents.participationTrend ? participationOf(data, row) : null,
    entries,
    remarks,
  };
}

const UNSAFE = /[\\/:*?"<>|]/g;

/** One student, or the whole course when name is null; names only end up in local files (PDFs stay outside the vault). */
export function dataSheetFileName(className: string, subject: string, term: string, name: string | null): string {
  const parts = [className, subject, term.replace("/", "-")];
  const base = name === null ? `${sheetText.filePlural} ${parts.join(" ")}` : `${sheetText.fileSingular} ${parts.join(" ")} ${name}`;
  return `${base.replace(UNSAFE, "-")}.pdf`;
}

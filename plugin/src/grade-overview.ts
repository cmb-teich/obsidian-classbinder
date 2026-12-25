/**
 * The grade overview of a course: one sheet with every person, the single assessments by area,
 * the area averages, the previous term, the decimal grade and the final grade.
 * Everything comes ready from the table of the view (the calculating core); nothing is calculated again here.
 * Pure, so the content is tested without Obsidian; the layout is in grade-overview-layout.ts, the page in grade-overview-html.ts.
 */
import { messages } from "../../src/core/index.js";
import { marksOf } from "./marks.js";
import type { Table } from "./table-model.js";
import { withTopic } from "./topic.js";
import { ISO_DATE } from "./view-helpers.js";

const text = messages.plugin;

export interface OverviewCell {
  text: string;
  /** Set by the teacher instead of calculated; printed with a star. */
  manual: boolean;
}

export interface OverviewArea {
  id: string;
  /** With the addition of the only assessment held, e.g. "Teilleistung 1 (Präsentation)". */
  name: string;
  /** "50 %", or a dash while the area does not count. */
  weight: string;
  /** The weight in percent; an area that does not count has none, whatever it is set to. */
  weightValue: number;
  counts: boolean;
  /** The assessments held, oldest first; none for participation. */
  items: { label: string; date: string }[];
}

export interface OverviewRow {
  number: number;
  /** The name, or the code while names are hidden. */
  name: string;
  /** Per area the result of each of its items, in the order of `OverviewArea.items`. */
  items: string[][];
  /** Per area the average. */
  mean: OverviewCell[];
  /** The previous grade where it counts, else empty. */
  previous: string;
  decimal: string;
  final: OverviewCell;
}

export interface GradeOverview {
  className: string;
  subject: string;
  term: string;
  teacher: string;
  asOf: string;
  display: "names" | "ids";
  unit: "grade" | "points";
  /** What the column before the final grade is: grades, points or percent (IHK). */
  decimalUnit: "grade" | "points" | "percent";
  areas: OverviewArea[];
  /** Null when nobody has a previous grade counted: no column. */
  previous: { weight: string } | null;
  rows: OverviewRow[];
  courseAverage: string;
  finalAverage: string;
  /** Best mark first: every mark 1 to 6, but of the points 15 to 0 only those that were given. */
  distribution: { mark: string; count: number }[];
}

export interface OverviewHeader {
  className: string;
  subject: string;
  /** The term as stored, e.g. "2026/27-1". */
  term: string;
  teacher: string;
  /** ISO date of the day the sheet is made. */
  exportDate: string;
  display: "names" | "ids";
  closed: boolean;
}

/** "12.10." for the head of a single assessment; an assessment without a date has none. */
const shortDay = (date: string | null) => (date !== null && ISO_DATE.test(date) ? messages.format.shortDate(date) : "");

/** The rows keep the order of the table given; sort it before, as the view does. */
export function buildGradeOverview(table: Table, header: OverviewHeader): GradeOverview {
  const areas = table.columns.map(
    (c): OverviewArea => ({
      id: c.id,
      name: withTopic(c.name, c.topic),
      weight: c.counts ? c.weight : text.empty,
      weightValue: c.counts ? c.weightValue : 0,
      counts: c.counts,
      items: c.details.filter((d) => d.date !== null).map((d) => ({ label: d.label, date: shortDay(d.date) })),
    }),
  );
  const rows = table.rows.map(
    (row, index): OverviewRow => ({
      number: index + 1,
      name: header.display === "ids" ? row.studentId : row.label,
      items: table.columns.map((c) => c.details.filter((d) => d.date !== null).map((d) => row.details.get(d.key) ?? text.empty)),
      mean: table.columns.map((c) => {
        const cell = row.cells.get(c.id);
        return { text: cell?.text ?? text.empty, manual: cell?.isManual ?? false };
      }),
      previous: row.previousTerm?.counts ? String(row.previousTerm.grade) : "",
      decimal: row.decimal,
      final: { text: row.final.grade === null ? text.empty : String(row.final.grade), manual: row.final.isManual },
    }),
  );
  const term = text.term(header.term);
  return {
    className: header.className,
    subject: header.subject,
    term: header.closed ? text.closedTerm(term) : term,
    teacher: header.teacher,
    asOf: messages.format.date(header.exportDate),
    display: header.display,
    unit: table.scale.unit,
    decimalUnit: table.basis === "percent" ? "percent" : table.scale.unit,
    areas,
    previous: table.previousTerm && table.rows.some((r) => r.previousTerm?.counts) ? { weight: table.previousTerm.weight } : null,
    rows,
    courseAverage: table.averages.decimal,
    finalAverage: table.averages.final,
    distribution: marksOf(table.scale)
      .map((mark, i) => ({ mark: String(mark), count: table.distribution[i] ?? 0 }))
      .filter((d) => table.scale.unit === "grade" || d.count > 0),
  };
}

const UNSAFE = /[\\/:*?"<>|]/g;

export function gradeOverviewFileName(className: string, subject: string, term: string): string {
  return `${text.gradeOverview.fileName} ${className} ${subject} ${term.replace("/", "-")}.pdf`.replace(UNSAFE, "-");
}

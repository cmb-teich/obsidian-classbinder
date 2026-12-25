/**
 * The evaluation of a course as one printed sheet: the same numbers as the view "Auswertung" (statistics.ts), nothing is
 * calculated again here. No names and no codes: the sheet only has aggregates. Pure, so it is tested without Obsidian;
 * the page is in stats-sheet-html.ts.
 */
import { messages } from "../../src/core/index.js";
import { decimal } from "./charts.js";
import { marksOf } from "./marks.js";
import { buildStatistics, categoryAxis, type CategoryAxis } from "./statistics.js";
import type { OverviewHeader } from "./grade-overview.js";
import type { Table } from "./table-model.js";
import { topicOfEntry, withTopic } from "./topic.js";
import { shortDate } from "./view-helpers.js";

const text = messages.plugin;

export interface StatsSheet {
  className: string;
  subject: string;
  term: string;
  teacher: string;
  asOf: string;
  unit: "grade" | "points";
  /** The ends of the scale: 1 and 6, or 15 and 0. */
  best: number;
  worst: number;
  people: number;
  decimalAverage: string;
  /** The axis of the area bars: grades, points or percent. */
  categoryAxis: CategoryAxis;
  /** What the average above is: grades, points or percent (IHK). */
  decimalUnit: "grade" | "points" | "percent";
  finalAverage: string;
  /** No grade at all: no charts. */
  empty: boolean;
  /** Every mark, best first. */
  marks: string[];
  /** Final grades per mark, in the order of `marks`. */
  finals: number[];
  categories: { name: string; mean: number | null; text: string }[];
  /** Mean of each graded lesson; lessons are graded 1 to 6 everywhere. */
  participation: { date: string; mean: number; text: string }[];
  assessments: { title: string; sub: string; counts: number[]; total: number }[];
}

export type StatsHeader = Omit<OverviewHeader, "display">;

export function buildStatsSheet(table: Table, lessonCategoryId: string | undefined, header: StatsHeader): StatsSheet {
  const stats = buildStatistics(table, lessonCategoryId);
  const term = text.term(header.term);
  return {
    className: header.className,
    subject: header.subject,
    term: header.closed ? text.closedTerm(term) : term,
    teacher: header.teacher,
    asOf: messages.format.date(header.exportDate),
    unit: table.scale.unit,
    best: table.scale.best,
    worst: table.scale.worst,
    people: table.rows.length,
    decimalAverage: table.averages.decimal,
    decimalUnit: table.basis === "percent" ? "percent" : table.scale.unit,
    categoryAxis: categoryAxis(table.scale, table.basis === "percent"),
    finalAverage: table.averages.final,
    empty: stats.finals.every((n) => n === 0) && stats.assessments.length === 0 && stats.participation.length === 0,
    marks: marksOf(table.scale).map(String),
    finals: stats.finals,
    categories: stats.categories.map((c) => ({ name: c.name, mean: c.mean, text: c.mean === null ? text.noValue : c.isPercent ? `${decimal(Math.trunc(c.mean * 10) / 10)} %` : decimal(c.mean) })),
    participation: stats.participation.map((p) => ({ date: shortDate(p.date), mean: p.mean, text: decimal(p.mean) })),
    assessments: stats.assessments.map((a) => {
      const total = a.counts.reduce((x, y) => x + y, 0);
      // An addition names the category: "Teilleistung 1 (Präsentation)"; a class test or exam stands for itself.
      const topic = topicOfEntry(a);
      const title = topic ? withTopic(a.categoryName, topic) : a.categoryName;
      return {
        title: text.assessmentLabel(title, a.date ? shortDate(a.date) : "", topic ? undefined : a.kind),
        sub: [a.kind && !topic ? a.categoryName : "", text.assessmentMean(decimal(a.mean), total)].filter(Boolean).join(" · "),
        counts: a.counts,
        total,
      };
    }),
  };
}

export function statsSheetFileName(className: string, subject: string, term: string): string {
  return `${text.statsSheet.fileName} ${className} ${subject} ${term.replace("/", "-")}.pdf`.replace(/[\\/:*?"<>|]/g, "-");
}

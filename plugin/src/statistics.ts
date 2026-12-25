/** Numbers for the charts of "Auswertung", taken from the course table (pure, no DOM). */
import { withTopic } from "./topic.js";
import type { Fraction, GradeScale } from "../../src/core/index.js";
import { markIndex, marksOf } from "./marks.js";
import type { Table } from "./table-model.js";

export interface CategoryMean {
  id: string;
  name: string;
  mean: number | null;
  /** Percent way: `mean` is the mean of the area in percent (0 to 100, higher is better), not a grade. */
  isPercent?: boolean;
}

/** The axis of the area chart: where the bar starts and ends, and the marks along it. */
export interface CategoryAxis {
  origin: number;
  end: number;
  unit: "grade" | "points" | "percent";
  ticks: number[];
}

export const PERCENT_TICKS = [0, 25, 50, 75, 100];

/** Grades and points run from the best to the worst mark; percent from 0 to 100 %, a higher value better and further right. */
export function categoryAxis(scale: GradeScale, isPercent: boolean): CategoryAxis {
  if (isPercent) return { origin: 0, end: 100, unit: "percent", ticks: PERCENT_TICKS };
  return { origin: scale.best, end: scale.worst, unit: scale.unit, ticks: marksOf(scale) };
}

export interface LessonMean {
  date: string;
  mean: number;
  count: number;
}

export interface AssessmentSpread {
  key: string;
  categoryId: string;
  categoryName: string;
  date: string | undefined;
  kind: string | undefined;
  addition: string | undefined;
  /** Number per grade, best first (1 to 6, or 15 to 0 points). */
  counts: number[];
  mean: number;
}

export interface Statistics {
  finals: number[];
  categories: CategoryMean[];
  participation: LessonMean[];
  assessments: AssessmentSpread[];
}

/** Charts only need a few places; the exact values stay in the table. */
const toNumber = (f: Fraction) => Number(f.toDecimal(4));
const average = (values: readonly number[]) => (values.length === 0 ? null : values.reduce((a, b) => a + b, 0) / values.length);
/** Nearest whole mark, as its position from the best. */
const bucket = (scale: GradeScale, value: number) => {
  const marks = marksOf(scale);
  const nearest = Math.min(Math.max(Math.round(value), Math.min(scale.best, scale.worst)), Math.max(scale.best, scale.worst));
  return Math.min(marks.length - 1, markIndex(scale, nearest));
};

export function buildStatistics(table: Table, lessonCategoryId: string | undefined): Statistics {
  const results = table.rows.flatMap((r) => r.student.categories);
  const categories = table.columns.map((c): CategoryMean => {
    const mean = average(results.filter((x) => x.categoryId === c.id && x.value !== null).map((x) => toNumber(x.value!)));
    const name = withTopic(c.name, c.topic);
    return table.basis === "percent" ? { id: c.id, name, mean, isPercent: true } : { id: c.id, name, mean };
  });

  const byDate = new Map<string, number[]>();
  const byAssessment = new Map<string, AssessmentSpread>();
  for (const result of results) {
    for (const { entry, grade } of result.entries) {
      const value = toNumber(grade);
      if (result.categoryId === lessonCategoryId) {
        // Lessons are graded 1 to 6 everywhere; in Q1/Q2 the chart still shows the grade given, not its points.
        const given = entry.scale === "grade" ? entry.value : value;
        if (entry.date) byDate.set(entry.date, [...(byDate.get(entry.date) ?? []), given]);
        continue;
      }
      const key = [result.categoryId, entry.date ?? "", entry.kind ?? "", entry.addition ?? ""].join("|");
      const spread = byAssessment.get(key) ?? {
        key,
        categoryId: result.categoryId,
        categoryName: table.columns.find((c) => c.id === result.categoryId)?.name ?? result.categoryId,
        date: entry.date,
        kind: entry.kind,
        addition: entry.addition,
        counts: marksOf(table.scale).map(() => 0),
        mean: 0,
      };
      spread.counts[bucket(table.scale, value)]! += 1;
      spread.mean += value;
      byAssessment.set(key, spread);
    }
  }
  const participation = [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, values]) => ({ date, mean: average(values)!, count: values.length }));
  const assessments = [...byAssessment.values()]
    .map((a) => ({ ...a, mean: a.mean / a.counts.reduce((x, y) => x + y, 0) }))
    .sort((a, b) => (a.date ?? "").localeCompare(b.date ?? "") || a.categoryName.localeCompare(b.categoryName, "de"));
  return { finals: table.distribution, categories, participation, assessments };
}

/**
 * Data for the conversation view: the grade sheet of each student as a screen page, one person at a time.
 * Uses the same sheet as the PDF, so screen and paper never tell different stories.
 */
import { messages } from "../../src/core/index.js";
import { ALL_SHEET_CONTENTS, buildDataSheet, type DataSheet } from "./data-sheet.js";
import { PARTICIPATION } from "./grade-book.js";
import type { CourseData, StoreData } from "./store.js";
import { buildTable, participationTrend, sortRows, type TrendPoint } from "./table-model.js";

const text = messages.plugin;

export interface ConversationData {
  /** Class, subject and term, without any name. */
  course: string;
  sheets: DataSheet[];
  /** Per student: participation per lesson with the running mean. */
  trends: ReadonlyMap<string, TrendPoint[]>;
  /** Course average, shown only on request. */
  average: { decimal: string; final: string };
}

export function conversationData(store: StoreData, data: CourseData, names: ReadonlyMap<string, string>, showNames: boolean): ConversationData {
  const table = buildTable(store, data, names, showNames);
  const rows = sortRows(table.rows, { column: "name", ascending: true });
  // Remarks are always read; the view shows them only when asked to.
  const options = { teacher: "", exportDate: "", contents: ALL_SHEET_CONTENTS };
  const { course } = data;
  return {
    course: `${course.className} · ${course.subject} · ${text.term(course.term)}`,
    sheets: rows.map((row) => buildDataSheet(store, data, row, options)),
    trends: new Map(rows.map((row) => [row.studentId, participationTrend(data.entries.entries, row.studentId, course.id, PARTICIPATION)])),
    average: { decimal: table.averages.decimal, final: table.averages.final },
  };
}

/** The next (step 1) or previous (step -1) id, wrapping around; the first one for an unknown id. */
export function neighbour(ids: readonly string[], current: string, step: 1 | -1): string | undefined {
  const index = ids.indexOf(current);
  if (index < 0) return ids[0];
  return ids[(index + step + ids.length) % ids.length];
}

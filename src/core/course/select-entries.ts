import type { Hint } from "../errors.js";
import { messages } from "../messages.js";
import type { Entries, Entry } from "../schemas/entries.js";

export interface Selection {
  /** Sorted by student ID. */
  byStudent: Map<string, Entry[]>;
  hints: Hint[];
}

/** Entries of one course and term. An entry without its own term belongs to the term of the file. */
export function selectEntries(file: Pick<Entries, "term" | "entries">, courseId: string, term: string): Selection {
  const inCourse = file.entries.filter((e) => e.courseId === courseId);
  const matching = inCourse.filter((e) => (e.term ?? file.term) === term);
  const studentIds = [...new Set(matching.map((e) => e.studentId))].sort();
  const skipped = inCourse.length - matching.length;
  return {
    byStudent: new Map(studentIds.map((id) => [id, matching.filter((e) => e.studentId === id)])),
    hints: skipped > 0 ? [{ code: "W05", message: messages.hints.otherTerm(skipped) }] : [],
  };
}

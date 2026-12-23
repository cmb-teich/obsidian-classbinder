/** Taking over the conversation notes of earlier versions (notes/<code>.json) into the Markdown notes, once and without loss. */
import type { ConversationNote, Course } from "../../src/core/index.js";

export interface LegacyImport {
  /** Marks the note as taken over, so it is never added twice. */
  key: string;
  studentId: string;
  className: string;
  term: string;
  date: string;
  /** Where the text came from, e.g. "D · 1. Halbjahr 2026/27". */
  origin: string;
  text: string;
}

export const legacyKey = (studentId: string, courseId: string): string => `${studentId}/${courseId}`;

/** The notes still to take over: with text, of a course that still exists, not taken over before. */
export function legacyImports(
  people: readonly { studentId: string; notes: readonly ConversationNote[] }[],
  courses: readonly Course[],
  done: readonly string[],
  describe: (course: Course) => string,
): LegacyImport[] {
  return people.flatMap(({ studentId, notes }) =>
    notes.flatMap((note): LegacyImport[] => {
      const course = courses.find((c) => c.id === note.courseId);
      const key = legacyKey(studentId, note.courseId);
      if (!course || note.text.trim() === "" || done.includes(key)) return [];
      return [{ key, studentId, className: course.className, term: course.term, date: note.updatedOn, origin: describe(course), text: note.text.trim() }];
    }),
  );
}

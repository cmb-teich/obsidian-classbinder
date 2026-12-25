/** Taking a class into the next term: the same subjects, their own settings, and the final grades as the previous term. */
import { messages, type Course, type CourseResult, type Courses, type PreviousGrade, type Settings } from "../../src/core/index.js";
import { AdminError, courseIdFor, newCourse } from "./admin.js";
import { nextTerm } from "./grade-book.js";

const text = messages.plugin.admin;

export interface TermTransfer {
  courses: Courses;
  settings: Settings;
  /** from: the course of the same subject in the term before; null for a subject that is new in the class. */
  created: { from: Course | null; to: Course }[];
}

const byName = (a: string, b: string) => a.localeCompare(b, "de");

/**
 * The subjects of the class for the next term. Without `subjects`: every subject of `term` that is not there yet.
 * With `subjects` (after the change of term a subject may go or a new one come): exactly these;
 * one the class had in `term` is taken over with its own settings, any other is new with the grading key of the class (`info`).
 */
export function nextTermCourses(
  courses: Courses,
  settings: Settings,
  className: string,
  term: string,
  subjects?: readonly string[],
  info?: { program?: string | undefined; gradeKeyId: string },
): TermTransfer {
  const target = nextTerm(term);
  if (target === null) throw new AdminError(text.nextTermUnknown(term));
  const source = courses.courses.filter((c) => c.className === className && c.term === term);
  if (subjects === undefined && source.length === 0) throw new AdminError(text.nextTermNoSubjects(className));
  const existing = new Set(courses.courses.filter((c) => c.className === className && c.term === target).map((c) => c.subject));
  const wanted = subjects ?? source.map((c) => c.subject).filter((s) => !existing.has(s));
  if (wanted.length === 0) throw new AdminError(subjects === undefined ? text.nextTermDone(className) : text.nextTermNoneChosen);
  const twice = wanted.find((s) => existing.has(s));
  if (twice !== undefined) throw new AdminError(text.subjectTwice(twice));

  let next = courses;
  const patches = { ...settings.courses };
  const created: TermTransfer["created"] = [];
  const order = [...wanted].sort((a, b) => Number(!source.some((c) => c.subject === a)) - Number(!source.some((c) => c.subject === b)) || byName(a, b));
  for (const subject of order) {
    const from = source.find((c) => c.subject === subject) ?? null;
    if (from) {
      const to: Course = { ...from, id: courseIdFor(next, className, from.subject, target), term: target };
      next = { ...next, courses: [...next.courses, to] };
      const patch = settings.courses[from.id];
      if (patch !== undefined) patches[to.id] = structuredClone(patch);
      created.push({ from, to });
    } else {
      const base = info ?? source[0];
      if (!base) throw new AdminError(text.nextTermNoSubjects(className));
      const added = newCourse(next, { className, subject, program: base.program, gradeKeyId: base.gradeKeyId, term: target });
      next = added.courses;
      created.push({ from: null, to: added.course });
    }
  }
  return { courses: next, settings: { ...settings, courses: patches }, created };
}

/** For the dialog: the subjects of `term` checked, the rest of the subject list unchecked; subjects already in the next term are left out. */
export function nextTermChoices(courses: Courses, className: string, term: string, catalog: readonly { code: string }[]) {
  const target = nextTerm(term);
  const existing = courses.courses.filter((c) => c.className === className && c.term === target).map((c) => c.subject).sort(byName);
  const checked = courses.courses.filter((c) => c.className === className && c.term === term && !existing.includes(c.subject)).map((c) => c.subject).sort(byName);
  const rest = catalog.map((s) => s.code).filter((s) => !checked.includes(s) && !existing.includes(s));
  return { options: [...checked, ...rest], checked, existing };
}

/** The final grades of a course as the previous term of the next one: the suggestion, and an own grade where it was set. */
export function previousGradesOf(result: CourseResult): PreviousGrade[] {
  return result.students.flatMap((s): PreviousGrade[] => {
    if (s.suggestedGrade === null && s.manualGrade === null) return [];
    return [{ studentId: s.studentId, ...(s.suggestedGrade === null ? {} : { suggested: s.suggestedGrade }), ...(s.manualGrade === null ? {} : { manual: s.manualGrade }) }];
  });
}

/** From the first to the second half of a school year the final grades count as the previous term; across school years not (assumption,). */
export const carriesPreviousGrades = (term: string) => term.endsWith("-1");

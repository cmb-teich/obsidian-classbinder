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
  info?: { gradeKeyId: string },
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
      const added = newCourse(next, { className, subject, gradeKeyId: base.gradeKeyId, term: target });
      next = added.courses;
      created.push({ from: null, to: added.course });
    }
  }
  return { courses: next, settings: { ...settings, courses: patches }, created };
}

/** A class as the next-term step needs it: its name and, once set up, its key and whether it is archived. */
export interface TermClass {
  name: string;
  info: { gradeKeyId: string; isArchived?: boolean } | null;
}

/** The term to continue from: the newest one that has subjects. */
export const newestTermWithSubjects = (courses: Courses): string | null => courses.courses.map((c) => c.term).sort().at(-1) ?? null;

export interface NextTermPick {
  /** "class|subject". */
  value: string;
  label: string;
  checked: boolean;
}

const SEPARATOR = "|";

/** For the dialog: every subject of every active class in `term` that the next term does not have yet, all ticked. */
export function nextTermPicks(courses: Courses, classes: readonly TermClass[], term: string): NextTermPick[] {
  const target = nextTerm(term);
  return [...classes]
    .filter((c) => !c.info?.isArchived)
    .sort((a, b) => byName(a.name, b.name))
    .flatMap((c) => {
      const existing = new Set(courses.courses.filter((x) => x.className === c.name && x.term === target).map((x) => x.subject));
      return courses.courses
        .filter((x) => x.className === c.name && x.term === term && !existing.has(x.subject))
        .map((x) => x.subject)
        .sort(byName)
        .map((subject) => ({ value: `${c.name}${SEPARATOR}${subject}`, label: `${c.name} · ${subject}`, checked: true }));
    });
}

/** The chosen subjects ("class|subject") of all classes into the next term, class by class; settings come along, grades do not, nothing existing changes. */
export function nextTermAll(courses: Courses, settings: Settings, classes: readonly TermClass[], term: string, chosen: readonly string[]): TermTransfer {
  if (chosen.length === 0) throw new AdminError(text.nextTermNoneChosen);
  const byClass = new Map<string, string[]>();
  for (const value of chosen) {
    const [className = "", subject = ""] = value.split(SEPARATOR);
    byClass.set(className, [...(byClass.get(className) ?? []), subject]);
  }
  let transfer: TermTransfer = { courses, settings, created: [] };
  for (const [className, subjects] of byClass) {
    const info = classes.find((c) => c.name === className)?.info ?? undefined;
    const step = nextTermCourses(transfer.courses, transfer.settings, className, term, subjects, info);
    transfer = { courses: step.courses, settings: step.settings, created: [...transfer.created, ...step.created] };
  }
  return transfer;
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

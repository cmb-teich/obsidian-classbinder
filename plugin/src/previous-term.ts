/**
 * The previous term per student: shown for everyone, counted only where it is ticked.
 * A tick is a student patch `previousTerm.isActive`; the grades with and without it come from two extra runs of the core.
 */
import { calculateCourse, type CourseResult, type CourseRun, type ProfilePatch, type Settings } from "../../src/core/index.js";

/** Whether the previous term counts for a student without own patch: course patch, else defaults. */
export const courseIncludesPrevious = (settings: Settings, courseId: string) =>
  settings.courses[courseId]?.previousTerm?.isActive ?? settings.defaults.previousTerm.isActive;

function withPatch(patch: ProfilePatch | undefined, included: boolean | null): ProfilePatch | undefined {
  const { isActive: _old, ...previousRest } = patch?.previousTerm ?? {};
  const previousTerm = included === null ? previousRest : { ...previousRest, isActive: included };
  const { previousTerm: _p, ...rest } = patch ?? {};
  const next: ProfilePatch = { ...rest, ...(Object.keys(previousTerm).length > 0 ? { previousTerm } : {}) };
  return Object.keys(next).length > 0 ? next : undefined;
}

/** Ticks or unticks one student; a value equal to the course setting needs no patch. */
export function setPreviousIncluded(settings: Settings, courseId: string, studentId: string, included: boolean): Settings {
  const value = included === courseIncludesPrevious(settings, courseId) ? null : included;
  const { [studentId]: current, ...others } = settings.students[courseId] ?? {};
  const patch = withPatch(current, value);
  const course = patch === undefined ? others : { ...others, [studentId]: patch };
  const { [courseId]: _old, ...otherCourses } = settings.students;
  return { ...settings, students: Object.keys(course).length > 0 ? { ...otherCourses, [courseId]: course } : otherCourses };
}

/** The course as if every student were ticked (true) or none (false). */
export function resultForAll(run: CourseRun, studentIds: readonly string[], included: boolean): CourseResult {
  const current = run.settings.students[run.courseId] ?? {};
  const course = Object.fromEntries(studentIds.map((id) => [id, withPatch(current[id], included)!]));
  return calculateCourse({ ...run, settings: { ...run.settings, students: { ...run.settings.students, [run.courseId]: course } } });
}

/** Students not ticked yet whose suggested grade would be better with the previous term. */
export const improvingStudents = (rows: readonly { studentId: string; previousTerm: { isBetter: boolean; counts: boolean } | null }[]) =>
  rows.filter((r) => r.previousTerm?.isBetter && !r.previousTerm.counts).map((r) => r.studentId);

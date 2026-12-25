import { GradingError, sortHints, type Hint, type InputSource } from "../errors.js";
import { calculateStudent } from "../grading/calculate-student.js";
import type { StudentResult } from "../grading/types.js";
import { messages } from "../messages.js";
import type { Course, Courses } from "../schemas/courses.js";
import type { Entries } from "../schemas/entries.js";
import type { GradeKey } from "../schemas/grade-key.js";
import type { PreviousTermRule, Profile } from "../schemas/profile.js";
import type { ManualGrade, Membership, PreviousGrade } from "../schemas/records.js";
import type { Settings } from "../schemas/settings.js";
import { membershipHints } from "./membership.js";
import { resolveProfile, type Origins } from "./resolve-profile.js";
import { selectEntries } from "./select-entries.js";

export interface CourseRun {
  courseId: string;
  term: string;
  settings: Settings;
  courses: Courses;
  entries: Entries;
  gradeKeys: readonly GradeKey[];
  manualGrades?: readonly ManualGrade[];
  /** Results of the previous run of this course. */
  previousGrades?: readonly PreviousGrade[];
  memberships?: readonly Membership[];
}

export interface CourseStudentResult extends StudentResult {
  studentId: string;
  /** Effective profile after the hierarchy, needed to explain the result. */
  profile: Profile;
  origins: Origins;
}

export interface CourseResult {
  courseId: string;
  term: string;
  students: CourseStudentResult[];
  /** Hints about the whole run. */
  hints: Hint[];
}

function findCourse({ courseId, courses, entries, settings }: CourseRun): Course {
  const known = new Set(courses.courses.map((c) => c.id));
  const mentioned: [InputSource, string[]][] = [
    ["courses", [courseId]],
    ["entries", entries.entries.map((e) => e.courseId)],
    ["settings", [...Object.keys(settings.courses), ...Object.keys(settings.students)]],
  ];
  for (const [source, ids] of mentioned) {
    const unknown = ids.find((id) => !known.has(id));
    if (unknown !== undefined) throw new GradingError("E06", messages.errors.unknownCourse(unknown), source);
  }
  return courses.courses.find((c) => c.id === courseId)!;
}

function previousGradeOf(previous: PreviousGrade | undefined, basis: PreviousTermRule["basis"]): number | undefined {
  return basis === "final" ? (previous?.manual ?? previous?.suggested) : previous?.suggested;
}

/** Calculates all students of a course. Any error stops the whole run. */
export function calculateCourse(run: CourseRun): CourseResult {
  const { term, settings, gradeKeys, manualGrades = [], previousGrades = [], memberships = [] } = run;
  const course = findCourse(run);
  const selection = selectEntries(run.entries, course.id, term);
  const courseManualGrades = manualGrades.filter((g) => g.courseId === course.id && g.term === term);
  const studentIds = [
    ...new Set([
      ...selection.byStudent.keys(),
      ...courseManualGrades.map((g) => g.studentId),
      ...previousGrades.map((g) => g.studentId),
      // Members of the course get a row even before their first grade (decision 26).
      ...memberships.filter((m) => m.courseId === course.id).map((m) => m.studentId),
    ]),
  ].sort();

  const calculate = (studentId: string): CourseStudentResult => {
    const { profile, origins } = resolveProfile(settings, course, studentId, gradeKeys);
    const gradeKey = gradeKeys.find((key) => key.id === profile.gradeKeyId);
    if (!gradeKey) throw new GradingError("E05", messages.errors.missingGradeKey(profile.gradeKeyId), "gradeKeys");
    const entries = selection.byStudent.get(studentId) ?? [];
    const result = calculateStudent({
      profile,
      gradeKey,
      ...(settings.gradeLabels ? { gradeLabels: settings.gradeLabels } : {}),
      additionalGradeKeys: gradeKeys,
      entries,
      manualGrades: courseManualGrades.filter((g) => g.studentId === studentId),
      previousGrade: previousGradeOf(
        previousGrades.find((g) => g.studentId === studentId),
        profile.previousTerm.basis,
      ),
    });
    const periods = memberships.filter((m) => m.studentId === studentId && m.courseId === course.id);
    const hints = sortHints([...result.hints, ...membershipHints(entries, periods)]);
    return { studentId, ...result, hints, profile, origins };
  };

  return { courseId: course.id, term, students: studentIds.map(calculate), hints: selection.hints };
}

import {
  calculateCourse,
  coursesSchema,
  entriesSchema,
  manualGradesSchema,
  membershipsSchema,
  previousGradesSchema,
  settingsSchema,
  type CourseRun,
} from "../../src/core/index.js";
import { avCourse, gradeKey, profile, TERM } from "./fixtures.js";

export const COURSE = avCourse.id;
export const other = { id: "BY25-M", className: "BY25", subject: "M", term: TERM, gradeKeyId: "anlage-b-c" };

export interface Scenario {
  entries?: object[];
  manualGrades?: object[];
  previousGrades?: object[];
  memberships?: object[];
  patch?: object;
  courseId?: string;
  /** Replaces the keys of the run (the course names its key itself). */
  gradeKeys?: object[];
}

export function courseRun(s: Scenario): CourseRun {
  return {
    courseId: s.courseId ?? COURSE,
    term: TERM,
    settings: settingsSchema.parse({ schema: 3, defaults: profile(), courses: s.patch ? { [COURSE]: s.patch } : {} }),
    courses: coursesSchema.parse({ schema: 3, courses: [avCourse, other] }),
    entries: entriesSchema.parse({ schema: 3, term: TERM, entries: s.entries ?? [] }),
    manualGrades: manualGradesSchema.parse(s.manualGrades ?? []),
    previousGrades: previousGradesSchema.parse(s.previousGrades ?? []),
    memberships: membershipsSchema.parse(s.memberships ?? []),
    gradeKeys: (s.gradeKeys as never) ?? [gradeKey("anlage-a"), gradeKey("anlage-b-c"), gradeKey("ihk")],
  };
}
export const first = (s: Scenario) => calculateCourse(courseRun(s)).students[0]!;
export const manual = (level: string, grade: number, fields: object = {}) => ({
  studentId: "S01", courseId: COURSE, term: TERM, level, grade, setOn: "2026-12-18", ...fields,
});


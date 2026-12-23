/** Pure changes for the administration: classes, students and subjects. Names only go into the key file. */
import {
  createStudentIds,
  messages,
  TRACKS,
  type ClassMember,
  type Course,
  type Courses,
  type RandomSource,
  type Settings,
  type StudentIdRegister,
} from "../../src/core/index.js";
import { splitName, type Person } from "./key-file.js";

const text = messages.plugin.admin;
const NAME_MAX = 100;
const CLASS_NAME = /^[A-Z0-9][A-Z0-9-]{0,15}$/;
const DAY_MS = 86_400_000;

export class AdminError extends Error {}

/** Why a name cannot go into the key file, or null. */
export function nameProblem(name: string): string | null {
  const trimmed = name.trim();
  if (trimmed === "") return text.nameEmpty;
  if (/[;\r\n]/.test(trimmed)) return text.nameSeparator;
  if (trimmed.length > NAME_MAX) return text.nameTooLong(NAME_MAX);
  return null;
}

export interface ClassState {
  members: readonly ClassMember[];
  register: StudentIdRegister;
  people: ReadonlyMap<string, Person>;
}

/** New students get fresh IDs that avoid every taken one; the class list, the register and the key file grow. */
export function addStudents(state: ClassState, people: readonly string[], from: string, taken: readonly string[], random: RandomSource) {
  for (const name of people) {
    const problem = nameProblem(name);
    if (problem) throw new AdminError(problem);
  }
  const ids = createStudentIds(people.length, taken, random);
  const all = new Map(state.people);
  ids.forEach((id, i) => all.set(id, splitName(people[i]!)));
  return {
    ids,
    members: [...state.members, ...ids.map((studentId) => ({ studentId, from }))],
    register: [...state.register, ...ids.map((studentId) => ({ studentId, issuedOn: from }))],
    people: all,
  };
}

/** Ends the open membership of a student; grades and ID stay. */
export function leaveClass(members: readonly ClassMember[], studentId: string, to: string): ClassMember[] {
  const index = members.findIndex((m) => m.studentId === studentId && m.to === undefined);
  if (index < 0) throw new AdminError(text.notInClass(studentId));
  if (to < members[index]!.from) throw new AdminError(text.leaveBeforeStart);
  return members.map((m, i) => (i === index ? { ...m, to } : m));
}

const dayBefore = (iso: string) => new Date(Date.parse(`${iso}T00:00:00Z`) - DAY_MS).toISOString().slice(0, 10);

/** Class change with the same ID: leaves the old class the day before joining the new one. */
export function moveStudent(from: readonly ClassMember[], to: readonly ClassMember[], studentId: string, date: string) {
  return { from: leaveClass(from, studentId, dayBefore(date)), to: [...to, { studentId, from: date }] };
}

/** "ax24" → "AX24"; null for anything but letters, digits and hyphens. */
export function normalizeClassName(name: string): string | null {
  const upper = name.trim().toUpperCase();
  return CLASS_NAME.test(upper) ? upper : null;
}

const SPELLING: Record<string, string> = { Ä: "AE", Ö: "OE", Ü: "UE", ß: "SS" };

/** Folder-safe part of an ID: capitals, digits and hyphens. */
const slug = (value: string) =>
  value
    .toUpperCase()
    .replace(/[ÄÖÜß]/g, (c) => SPELLING[c] ?? c)
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/** "AX23-D"; when that exists already (another term), "AX23-D-26-27-2". */
export function courseIdFor(courses: Courses, className: string, subject: string, term: string): string {
  const base = `${className}-${slug(subject)}`;
  const taken = new Set(courses.courses.map((c) => c.id));
  return taken.has(base) ? `${base}-${slug(term.replace(/^\d{2}/, ""))}` : base;
}

export interface NewCourse {
  className: string;
  subject: string;
  program: string;
  track: Course["track"];
  term: string;
}

/** A subject of a class in one term, with the profile of its track. */
export function newCourse(courses: Courses, input: NewCourse): { courses: Courses; course: Course } {
  const subject = input.subject.trim();
  if (subject === "") throw new AdminError(text.subjectEmpty);
  const template = TRACKS[input.track];
  if (!template) throw new AdminError(text.trackUnsupported(input.track));
  const twice = courses.courses.some((c) => c.className === input.className && c.term === input.term && c.subject === subject);
  if (twice) throw new AdminError(text.subjectTwice(subject));
  const id = courseIdFor(courses, input.className, subject, input.term);
  if (courses.courses.some((c) => c.id === id)) throw new AdminError(text.subjectTwice(subject));
  const course: Course = { id, className: input.className, subject, program: input.program, track: input.track, term: input.term, profileId: template.profileId };
  return { courses: { ...courses, courses: [...courses.courses, course] }, course };
}

/** Takes a subject out of a class (one course): the course and its own settings go; its files are moved into the backup by the caller. */
export function removeCourse(courses: Courses, settings: Settings, courseId: string): { courses: Courses; settings: Settings } {
  if (!courses.courses.some((c) => c.id === courseId)) throw new AdminError(text.courseUnknown(courseId));
  const { [courseId]: _course, ...coursePatches } = settings.courses;
  const { [courseId]: _students, ...studentPatches } = settings.students;
  return {
    courses: { ...courses, courses: courses.courses.filter((c) => c.id !== courseId) },
    settings: { ...settings, courses: coursePatches, students: studentPatches },
  };
}


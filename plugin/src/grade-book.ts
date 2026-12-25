/** Pure changes to the data files: every function returns a new value and leaves its input alone. */
import { messages, type Course, type Courses, type Entries, type Entry, type EntryStatus, type ManualGrade, type Remark } from "../../src/core/index.js";

const text = messages.plugin;

export const PARTICIPATION = "participation";
const LESSON_PREFIX = "lesson-";
const ENTRY_PREFIX = "e";
const ID_DIGITS = 3;
const OVERALL = "overall";

/** A whole grade, a status without value, or null to remove the mark. */
export type Mark = number | Exclude<EntryStatus, "graded" | "pending">;

/** Terms like "2026/27-1" sort as text; the newest comes first. */
export const termsOf = (courses: Courses): string[] => [...new Set(courses.courses.map((c) => c.term))].sort().reverse();

const FIRST_HALF_START = "08-01";
const SECOND_HALF_START = "02-01";

/** First day of a term "2026/27-1" (1 August 2026) or "2026/27-2" (1 February 2027); null for other names. */
function termStart(term: string): string | null {
  const match = /^(\d{4})\/\d{2}-([12])$/.exec(term);
  if (!match) return null;
  const year = Number(match[1]);
  return match[2] === "1" ? `${year}-${FIRST_HALF_START}` : `${year + 1}-${SECOND_HALF_START}`;
}

/** The newest term that has started by `today` (ISO date); otherwise the oldest one. Terms come newest first. */
export const currentTerm = (terms: readonly string[], today: string): string =>
  terms.find((t) => (termStart(t) ?? "") <= today) ?? terms[terms.length - 1] ?? "";

/** The term a day (ISO date) falls in: August to January the first half, February to July the second. */
export function termOfDate(today: string): string {
  const year = Number(today.slice(0, 4));
  const day = today.slice(5);
  const [start, half] = day >= FIRST_HALF_START ? [year, 1] : day >= SECOND_HALF_START ? [year - 1, 2] : [year - 1, 1];
  return `${start}/${String((start + 1) % 100).padStart(2, "0")}-${half}`;
}

/** "2026/27-1" → "2026/27-2" → "2027/28-1"; null for other names. */
export function nextTerm(term: string): string | null {
  const match = /^(\d{4})\/\d{2}-([12])$/.exec(term);
  if (!match) return null;
  const year = Number(match[1]);
  if (match[2] === "1") return `${year}/${String((year + 1) % 100).padStart(2, "0")}-2`;
  return `${year + 1}/${String((year + 2) % 100).padStart(2, "0")}-1`;
}

const byName = (a: string, b: string) => a.localeCompare(b, "de");

const namesIn = (courses: Courses, term: string): string[] => [...new Set(courses.courses.filter((c) => c.term === term).map((c) => c.className))].sort(byName);

/** The classes of a term: the active ones, then the archived ones, so an archived class can still be looked at but is never what a choice falls back to. */
export const classesOf = (courses: Courses, term: string, archived: ReadonlySet<string> = new Set()): string[] => {
  const all = namesIn(courses, term);
  return [...all.filter((c) => !archived.has(c)), ...all.filter((c) => archived.has(c))];
};

export const activeClassesOf = (courses: Courses, term: string, archived: ReadonlySet<string>): string[] => namesIn(courses, term).filter((c) => !archived.has(c));

/** The class to show when none is chosen: the first active one, else the first archived one, else none (""). */
export const firstClassOf = (courses: Courses, term: string, archived: ReadonlySet<string>): string => classesOf(courses, term, archived)[0] ?? "";

export const subjectsOf = (courses: Courses, className: string, term: string): Course[] =>
  courses.courses
    .filter((c) => c.className === className && c.term === term)
    .sort((a, b) => a.subject.localeCompare(b.subject, "de"));

/** Next free ID after the highest "e<number>", e.g. e041 → e042. */
function nextIds(entries: readonly Entry[], count: number): string[] {
  const numbers = entries.map((e) => (e.id.startsWith(ENTRY_PREFIX) ? Number(e.id.slice(ENTRY_PREFIX.length)) : NaN));
  const highest = Math.max(0, ...numbers.filter(Number.isInteger));
  return Array.from({ length: count }, (_, i) => `${ENTRY_PREFIX}${String(highest + 1 + i).padStart(ID_DIGITS, "0")}`);
}

/** The value or the status of an entry: a status entry carries no value (decision 32). */
const valueOrStatus = (mark: Mark | number) => (typeof mark === "number" ? { value: mark } : { status: mark });

export interface Lesson {
  courseId: string;
  categoryId: string;
  /** ISO date; one graded lesson per course and day until the planner delivers lesson IDs. */
  date: string;
}

const lessonId = (date: string) => `${LESSON_PREFIX}${date}`;
const isOfLesson = (e: Entry, { courseId, categoryId, date }: Lesson) =>
  e.courseId === courseId && e.categoryId === categoryId && e.lessonId === lessonId(date);

export function setLessonMark(file: Entries, change: Lesson & { studentId: string; mark: Mark | null }): Entries {
  const existing = file.entries.find((e) => isOfLesson(e, change) && e.studentId === change.studentId);
  const others = file.entries.filter((e) => e !== existing);
  if (change.mark === null) return { ...file, entries: others };
  const id = existing?.id ?? nextIds(file.entries, 1)[0]!;
  const entry = {
    id, studentId: change.studentId, courseId: change.courseId, categoryId: change.categoryId,
    scale: "grade", ...valueOrStatus(change.mark), date: change.date, lessonId: lessonId(change.date),
  } as Entry;
  const entries = existing ? file.entries.map((e) => (e === existing ? entry : e)) : [...file.entries, entry];
  return { ...file, entries };
}

export function lessonMarks(file: Entries, lesson: Lesson): Map<string, Mark> {
  const marks = new Map<string, Mark>();
  for (const e of file.entries) {
    if (!isOfLesson(e, lesson)) continue;
    const mark = e.status === "notGraded" || e.status === "excused" ? e.status : e.value;
    if (mark !== undefined) marks.set(e.studentId, mark);
  }
  return marks;
}

export interface Assessment {
  courseId: string;
  categoryId: string;
  kind?: string | undefined;
  /** Only for an addition that reads like an automatic word (topic.ts). */
  addition?: string | undefined;
  date: string;
  scale: Entry["scale"];
  /** Highest points, only for the scale "points". */
  max?: number | undefined;
  results: ReadonlyMap<string, Mark | number>;
}

export function addAssessment(file: Entries, a: Assessment): Entries {
  const ids = nextIds(file.entries, a.results.size);
  const added = [...a.results].map(([studentId, result], i) => {
    const { value, status } = valueOrStatus(result);
    return {
      id: ids[i]!, studentId, courseId: a.courseId, categoryId: a.categoryId,
      ...(a.kind === undefined ? {} : { kind: a.kind }),
      ...(a.addition === undefined ? {} : { addition: a.addition }),
      scale: a.scale,
      ...(value === undefined ? {} : { value }),
      ...(a.scale === "points" ? { max: a.max } : {}),
      date: a.date,
      ...(status === undefined ? {} : { status }),
    } as Entry;
  });
  return { ...file, entries: [...file.entries, ...added] };
}

/** Where a result is added later: the assessment of a category on one date (or the entry ID for one without a date). */
export interface Occasion {
  courseId: string;
  categoryId: string;
  occasion: string;
}

/** Template of an assessment held: its kind, scale and maximum, taken from the first entry of that date. */
export function occasionTemplate(file: Entries, at: Occasion): Omit<Assessment, "results"> | null {
  const first = file.entries.find((e) => e.courseId === at.courseId && e.categoryId === at.categoryId && (e.date ?? e.id) === at.occasion);
  // An entry without a date stands alone; there is nothing to add to.
  if (!first?.date) return null;
  return {
    courseId: first.courseId,
    categoryId: first.categoryId,
    kind: first.kind,
    addition: first.addition,
    date: first.date,
    scale: first.scale,
    max: first.scale === "points" ? first.max : undefined,
  };
}

/** A student who was missing or joined later gets a result for an assessment already held. */
export function addLateResult(file: Entries, at: Occasion, studentId: string, result: Mark | number): Entries {
  const template = occasionTemplate(file, at);
  if (!template) throw new Error(`No assessment ${at.categoryId} on ${at.occasion}`);
  return addAssessment(file, { ...template, results: new Map([[studentId, result]]) });
}

const isAt = (e: Entry, at: Occasion) => e.courseId === at.courseId && e.categoryId === at.categoryId && (e.date ?? e.id) === at.occasion;

export class OccasionError extends Error {}

/**
 * New date (and, for points, new maximum) for every result of one assessment. Two assessments of a category
 * on the same day would merge into one, so that date is refused; a maximum below a result would make it invalid.
 */
export function changeOccasion(file: Entries, at: Occasion, change: { date: string; max?: number }): Entries {
  if (change.date !== at.occasion && file.entries.some((e) => isAt(e, { ...at, occasion: change.date }))) {
    throw new OccasionError(text.occasionTaken(change.date));
  }
  const max = change.max;
  if (max !== undefined) {
    const above = file.entries.find((e) => isAt(e, at) && e.scale === "points" && (e.value ?? 0) > max);
    if (above) throw new OccasionError(text.occasionMaxBelow(String(above.value)));
  }
  return {
    ...file,
    entries: file.entries.map((e) =>
      !isAt(e, at) ? e : { ...e, date: change.date, ...(e.scale === "points" && max !== undefined ? { max } : {}) },
    ),
  };
}

/** Results typed into the list for an assessment already held: existing entries change, missing ones are added. */
export function setOccasionResults(file: Entries, at: Occasion, results: ReadonlyMap<string, Mark | number>): Entries {
  const template = occasionTemplate(file, at);
  if (!template) throw new OccasionError(text.occasionMissing);
  const missing = new Map(results);
  const entries = file.entries.map((e) => {
    const result = isAt(e, at) ? results.get(e.studentId) : undefined;
    if (result === undefined) return e;
    missing.delete(e.studentId);
    const { value: _value, status: _status, ...rest } = e;
    const { value, status } = valueOrStatus(result) as { value?: number; status?: EntryStatus };
    return { ...rest, ...(value === undefined ? {} : { value }), ...(status === undefined ? {} : { status }) };
  });
  return missing.size === 0 ? { ...file, entries } : addAssessment({ ...file, entries }, { ...template, results: missing });
}

/** The addition of one assessment for all its results: `kind` and, only where needed, `addition`; empty removes both. */
export function setOccasionTopic(file: Entries, at: Occasion, fields: { kind?: string; addition?: string }): Entries {
  return {
    ...file,
    entries: file.entries.map((e) => {
      if (!isAt(e, at)) return e;
      const { kind: _kind, addition: _addition, ...rest } = e;
      return { ...rest, ...(fields.kind ? { kind: fields.kind } : {}), ...(fields.addition ? { addition: fields.addition } : {}) };
    }),
  };
}

/** Takes an assessment out with all its results (undo brings it back). */
export const removeOccasion = (file: Entries, at: Occasion): Entries => ({ ...file, entries: file.entries.filter((e) => !isAt(e, at)) });

/** How many results an assessment has, for the question before removing it. */
export const resultsAt = (file: Entries, at: Occasion): number => file.entries.filter((e) => isAt(e, at)).length;

/** How an entry looks after editing: graded with value (and maximum for points), or a status without value. */
export interface EntryChange {
  status: "graded" | "notGraded" | "excused";
  scale: Entry["scale"];
  value?: number;
  /** Only for points. */
  max?: number;
}

/** Current state of an entry for editing. A value stored next to "not graded" does not count, so it is not offered. */
export function editStateOf(entry: Entry): EntryChange {
  const status = entry.status === "notGraded" || entry.status === "excused" ? entry.status : "graded";
  return {
    status,
    scale: entry.scale,
    value: status === "graded" ? entry.value : undefined,
    max: entry.scale === "points" ? entry.max : undefined,
  };
}

/** Replaces status, input and value of one entry; null deletes it. Date, kind and category stay. */
export function changeEntry(file: Entries, entryId: string, change: EntryChange | null): Entries {
  if (change === null) return { ...file, entries: file.entries.filter((e) => e.id !== entryId) };
  const entries = file.entries.map((e) => {
    if (e.id !== entryId) return e;
    const { value: _value, status: _status, max: _max, scale: _scale, ...rest } = e as Entry & { max?: number };
    const max = change.scale === "points" ? { max: change.max } : {};
    const result = change.status === "graded" ? { value: change.value } : { status: change.status };
    return { ...rest, scale: change.scale, ...result, ...max } as Entry;
  });
  return { ...file, entries };
}

export interface ManualGradeChange {
  /** "overall" (default) or a category ID. */
  level?: string;
  studentId: string;
  courseId: string;
  term: string;
  grade: number | null;
  reason?: string | undefined;
  setOn: string;
}

/** Sets or removes the own overall grade; the suggestion of the core stays visible next to it. */
export function setManualGrade(list: readonly ManualGrade[], c: ManualGradeChange): ManualGrade[] {
  const level = c.level ?? OVERALL;
  const isSame = (g: ManualGrade) => g.studentId === c.studentId && g.courseId === c.courseId && g.term === c.term && g.level === level;
  const others = list.filter((g) => !isSame(g));
  if (c.grade === null) return others;
  const reason = c.reason?.trim();
  return [...others, {
    studentId: c.studentId, courseId: c.courseId, term: c.term, level, grade: c.grade,
    ...(reason ? { reason } : {}), setOn: c.setOn,
  }];
}

/** One remark per student and lesson; an empty remark removes it. */
export function setRemark(list: readonly Remark[], change: Remark): Remark[] {
  const isSame = (r: Remark) => r.studentId === change.studentId && r.courseId === change.courseId && r.date === change.date;
  const note = change.note.trim();
  if (note === "") return list.filter((r) => !isSame(r));
  const updated = { ...change, note };
  return list.some(isSame) ? list.map((r) => (isSame(r) ? updated : r)) : [...list, updated];
}

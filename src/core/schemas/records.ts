/** Lists without envelope: manual grades, grades of the previous term, course memberships. */
import { z } from "zod";
import { messages } from "../messages.js";
import { gradeWithOneDecimal, hasUniqueKeys, id, OVERALL_LEVEL, schemaVersion, studentId, wholeGrade } from "./common.js";

/** The overall grade is whole; the grade of a category may have one decimal. */
const manualGradeSchema = z
  .strictObject({
    studentId,
    courseId: id,
    term: id,
    /** "overall" or a category ID. */
    level: id,
    grade: gradeWithOneDecimal,
    reason: z.string().max(200).optional(),
    setOn: z.iso.date(),
  })
  .refine((g) => g.level !== OVERALL_LEVEL || wholeGrade.safeParse(g.grade).success, {
    message: messages.validation.wholeOverallGrade,
    path: ["grade"],
  });

export const manualGradesSchema = z
  .array(manualGradeSchema)
  .refine(
    (list) => hasUniqueKeys(list, (g) => [g.studentId, g.courseId, g.term, g.level]),
    messages.validation.duplicateManualGrade,
  );

const previousGradeSchema = z
  .strictObject({ studentId, suggested: wholeGrade.optional(), manual: wholeGrade.optional() })
  .refine((g) => g.suggested !== undefined || g.manual !== undefined, messages.validation.emptyPreviousGrade);

export const previousGradesSchema = z
  .array(previousGradeSchema)
  .refine((list) => hasUniqueKeys(list, (g) => [g.studentId]), messages.validation.duplicatePreviousGrade);

const membershipSchema = z
  .strictObject({ studentId, courseId: id, from: z.iso.date(), to: z.iso.date().optional() })
  .refine((m) => m.to === undefined || m.from <= m.to, messages.validation.endBeforeStart);

export const OPEN_END = "9999-12-31";

const overlaps = (a: z.infer<typeof membershipSchema>, b: z.infer<typeof membershipSchema>) =>
  a.studentId === b.studentId && a.courseId === b.courseId && a.from <= (b.to ?? OPEN_END) && b.from <= (a.to ?? OPEN_END);

export const membershipsSchema = z
  .array(membershipSchema)
  .refine((list) => list.every((a, i) => list.slice(i + 1).every((b) => !overlaps(a, b))), messages.validation.overlappingMembership);

/** Student list of a class, shared by all its subjects; a course with its own memberships.json deviates (support course). */
const classMemberSchema = z
  .strictObject({ studentId, from: z.iso.date(), to: z.iso.date().optional() })
  .refine((m) => m.to === undefined || m.from <= m.to, messages.validation.endBeforeStart);

export const classMembersSchema = z
  .array(classMemberSchema)
  .refine(
    (list) => list.every((a, i) => list.slice(i + 1).every((b) => !overlaps({ ...a, courseId: "" }, { ...b, courseId: "" }))),
    messages.validation.overlappingMembership,
  );

export type ClassMember = z.infer<typeof classMemberSchema>;

/** The class list read as the memberships of one of its courses. */
export const membershipsOfClass = (members: readonly ClassMember[], courseId: string): Membership[] =>
  members.map(({ studentId, from, to }) => ({ studentId, courseId, from, ...(to === undefined ? {} : { to }) }));

/** Free note per lesson (course and day), kept locally; never part of a report for students. */
export const LESSON_NOTE_MAX = 2000;

const lessonNoteSchema = z.strictObject({ courseId: id, date: z.iso.date(), note: z.string().min(1).max(LESSON_NOTE_MAX) });

export const lessonNotesSchema = z
  .array(lessonNoteSchema)
  .refine((list) => hasUniqueKeys(list, (n) => [n.courseId, n.date]), messages.validation.duplicateLessonNote);

export type LessonNote = z.infer<typeof lessonNoteSchema>;

/** Short remark on one student in one lesson ("explained very well"); kept locally, never in a report for students. */
export const REMARK_MAX = 500;

const remarkSchema = z.strictObject({ studentId, courseId: id, date: z.iso.date(), note: z.string().min(1).max(REMARK_MAX) });

export const remarksSchema = z
  .array(remarkSchema)
  .refine((list) => hasUniqueKeys(list, (r) => [r.studentId, r.courseId, r.date]), messages.validation.duplicateRemark);

export type Remark = z.infer<typeof remarkSchema>;

/** Longer free text per student and course, kept for talks and read again in later terms. */
export const CONVERSATION_NOTE_MAX = 20000;
const conversationNoteSchema = z.strictObject({ courseId: id, updatedOn: z.iso.date(), text: z.string().min(1).max(CONVERSATION_NOTE_MAX) });

/** All notes of one student, one per course; stored under the student ID, so they follow the student across classes and years. */
export const conversationNotesSchema = z
  .array(conversationNoteSchema)
  .refine((list) => hasUniqueKeys(list, (n) => [n.courseId]), messages.validation.duplicateConversationNote);

export type ConversationNote = z.infer<typeof conversationNoteSchema>;

/** Sets the note of one course; an empty text removes it. Sorted by course for stable files. */
export function setConversationNote(notes: readonly ConversationNote[], courseId: string, text: string, date: string): ConversationNote[] {
  const others = notes.filter((n) => n.courseId !== courseId);
  const next = text.trim() === "" ? others : [...others, { courseId, updatedOn: date, text }];
  return next.sort((a, b) => a.courseId.localeCompare(b.courseId));
}

export type ManualGrade = z.infer<typeof manualGradeSchema>;
export type PreviousGrade = z.infer<typeof previousGradeSchema>;
export type Membership = z.infer<typeof membershipSchema>;

/** Every student ID ever issued, without names; IDs are never removed, so none is issued twice (N2). */
export const studentIdRegisterSchema = z
  .array(z.strictObject({ studentId, issuedOn: z.iso.date() }))
  .refine((list) => hasUniqueKeys(list, (r) => [r.studentId]), messages.validation.duplicateRegisteredId);

export type StudentIdRegister = z.infer<typeof studentIdRegisterSchema>;

/** classes/<Klasse>/class.json: program and track of a class, so new subjects get the right profile; archived classes stay readable. */
export const classInfoSchema = z.strictObject({
  program: id,
  track: z.enum(["A", "A-AV", "B", "C", "D-EF", "D-Q"]),
  isArchived: z.boolean().optional(),
});

export type ClassInfo = z.infer<typeof classInfoSchema>;

/** Most subject codes are short (IF, D, E); the limit keeps table columns readable. */
export const SUBJECT_CODE_MAX = 12;

/** subjects.json: every subject once, so classes only pick from the list (no typos); `code` is what courses show. */
export const subjectCatalogSchema = z.strictObject({
  schema: schemaVersion,
  subjects: z
    .array(z.strictObject({ code: z.string().trim().min(1).max(SUBJECT_CODE_MAX), name: z.string().min(1).optional() }))
    .refine((list) => hasUniqueKeys(list, (s) => [s.code.toLocaleLowerCase("de")]), messages.validation.duplicateSubject),
});

export type SubjectCatalog = z.infer<typeof subjectCatalogSchema>;

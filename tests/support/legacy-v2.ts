/**
 * Frozen copy of how Classbinder 1.4 (data form 2) worked out the settings of a course and calculated it:
 * the track of the course sets the grade key and the rules, the settings add to that.
 * The migration tests calculate a store like this before the migration and with the real code after it;
 * the grades must be identical. Do not "improve" this file: it is the reference for the old behaviour.
 */
import { calculateStudent, categoryLabel, type CourseResult, type GradeKey, type Profile } from "../../src/core/index.js";
import { profileSchema } from "../../src/core/schemas/profile.js";

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

interface Template {
  profileId: string;
  gradeKeyId: string;
  isWrittenWorkRequired: boolean;
  writtenName?: string;
  rounding?: string;
}

export const LEGACY_TRACKS: Record<string, Template> = {
  A: { profileId: "track-a", gradeKeyId: "anlage-a", isWrittenWorkRequired: true },
  "A-AV": { profileId: "av", gradeKeyId: "anlage-b-c", isWrittenWorkRequired: false },
  B: { profileId: "track-b", gradeKeyId: "anlage-b-c", isWrittenWorkRequired: true },
  C: { profileId: "track-c", gradeKeyId: "anlage-b-c", isWrittenWorkRequired: true },
  "D-EF": { profileId: "track-d-ef", gradeKeyId: "anlage-b-c", isWrittenWorkRequired: true },
  "D-Q": { profileId: "track-d-q", gradeKeyId: "anlage-d-q", isWrittenWorkRequired: true, writtenName: "Klausuren", rounding: "halfToBetter" },
};

const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

const categoryPatches = ({ categories = [] }: Json): Json[] =>
  Array.isArray(categories) ? categories : Object.entries(categories as Json).map(([id, fields]) => ({ ...(fields as Json), id }));

function applyPatch(profile: Json, patch: Json): void {
  const { categories: _categories, previousTerm = {}, rounding = {}, ...scalars } = patch;
  Object.assign(profile, scalars);
  Object.assign(profile.previousTerm, previousTerm);
  Object.assign(profile.rounding, rounding);
  for (const change of categoryPatches(patch)) {
    const target = profile.categories.find((c: Json) => c.id === change.id);
    if (target) Object.assign(target, change);
    else profile.categories.push(change);
  }
}

/** defaults (with the template of the track) + course patch + student patch, as 1.4 did. */
export function legacyProfile(settings: Json, course: Json, studentId: string): Profile {
  const template = LEGACY_TRACKS[course.track]!;
  const profile = copy(settings.defaults) as Json;
  profile.gradeKeyId = settings.trackGradeKeys?.[course.track] ?? template.gradeKeyId;
  const written = profile.categories.find((c: Json) => c.id === "written");
  if (written) written.isRequired = template.isWrittenWorkRequired;
  if (written && template.writtenName) written.name = template.writtenName;
  if (template.rounding) profile.rounding.gradeFromAverage = template.rounding;
  for (const patch of [settings.courses?.[course.id], settings.students?.[course.id]?.[studentId]]) if (patch) applyPatch(profile, copy(patch));
  for (const category of profile.categories) category.name = categoryLabel(category.name);
  delete profile.hoursPerWeek; // only fed the suggested planned numbers
  return profileSchema.parse({ ...profile, schema: 3 });
}

/** The results of one course in the old data form (the same selection of entries as the new code). */
export function legacyCalculate(
  input: { settings: Json; course: Json; entries: Json[]; manualGrades: Json[]; previousGrades: Json[]; gradeKeys: readonly GradeKey[] },
): Pick<CourseResult, "students"> {
  const { settings, course, gradeKeys } = input;
  const ids = [...new Set([...input.entries.map((e) => e.studentId), ...input.manualGrades.map((g) => g.studentId), ...input.previousGrades.map((g) => g.studentId)])].sort();
  const students = ids.map((studentId) => {
    const profile = legacyProfile(settings, course, studentId);
    const gradeKey = gradeKeys.find((k) => k.id === profile.gradeKeyId)!;
    const previous = input.previousGrades.find((g) => g.studentId === studentId);
    const result = calculateStudent({
      profile,
      gradeKey,
      additionalGradeKeys: gradeKeys,
      entries: input.entries.filter((e) => e.studentId === studentId && e.courseId === course.id) as never,
      manualGrades: input.manualGrades.filter((g) => g.studentId === studentId && g.courseId === course.id) as never,
      previousGrade: profile.previousTerm.basis === "final" ? (previous?.manual ?? previous?.suggested) : previous?.suggested,
    });
    return { studentId, ...result, profile, origins: {} };
  });
  return { students };
}

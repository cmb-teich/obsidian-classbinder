import { GradingError } from "../errors.js";
import { categoryLabel, messages } from "../messages.js";
import type { GradeKey } from "../schemas/grade-key.js";
import type { Course } from "../schemas/courses.js";
import { profileSchema, type Category, type Profile, type ProfilePatch } from "../schemas/profile.js";
import type { Settings } from "../schemas/settings.js";

export type Level = "default" | "course" | "student";
/** For each path, e.g. "categories.assessment2.weight", the level its value comes from. */
export type Origins = Record<string, Level>;

export interface ResolvedProfile {
  profile: Profile;
  origins: Origins;
}

/** Deep copy of plain JSON data (structuredClone is not part of the language itself). */
const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** The written area: its name and duty depend on the key and the subject, see resolveProfile. */
const WRITTEN_CATEGORY_ID = "written";

/** Defaults of the course: its key, and what that key brings along (rounding, name of the written area). */
function applyKey(defaults: Profile, gradeKeyId: string, keys: readonly GradeKey[]): Profile {
  const profile = copy(defaults);
  profile.gradeKeyId = gradeKeyId;
  const key = keys.find((k) => k.id === gradeKeyId);
  if (key?.rounding) profile.rounding.gradeFromAverage = key.rounding;
  const written = profile.categories.find((c) => c.id === WRITTEN_CATEGORY_ID);
  if (written && key?.writtenName) written.name = key.writtenName;
  return profile;
}

function record(origins: Origins, prefix: string, fields: object, level: Level): void {
  for (const field of Object.keys(fields)) if (field !== "id") origins[prefix + field] = level;
}

function defaultOrigins(profile: Profile): Origins {
  const origins: Origins = {};
  const { schema: _schema, categories, previousTerm, rounding, ...scalars } = profile;
  record(origins, "", scalars, "default");
  record(origins, "previousTerm.", previousTerm, "default");
  record(origins, "rounding.", rounding, "default");
  for (const category of categories) record(origins, `categories.${category.id}.`, category, "default");
  return origins;
}

/** Category patches as a list, whichever of the two forms they arrive in. */
function categoryPatches({ categories = [] }: ProfilePatch) {
  return Array.isArray(categories) ? categories : Object.entries(categories).map(([id, fields]) => ({ ...fields, id }));
}

/** Merges one patch into the profile and notes where the changed values come from. */
function applyPatch({ profile, origins }: ResolvedProfile, patch: ProfilePatch, level: Level): void {
  const { categories: _categories, previousTerm = {}, rounding = {}, ...scalars } = patch;
  Object.assign(profile, scalars);
  Object.assign(profile.previousTerm, previousTerm);
  Object.assign(profile.rounding, rounding);
  record(origins, "", scalars, level);
  record(origins, "previousTerm.", previousTerm, level);
  record(origins, "rounding.", rounding, level);
  for (const change of categoryPatches(patch)) {
    const target = profile.categories.find((c) => c.id === change.id);
    if (target) Object.assign(target, change);
    else profile.categories.push(change as Category);
    record(origins, `categories.${change.id}.`, change, level);
  }
}

/** A merged profile may be incomplete, e.g. a new category with missing fields. */
function validated(profile: Profile, courseId: string, studentId: string): Profile {
  const result = profileSchema.safeParse(profile);
  if (result.success) return result.data;
  const path = result.error.issues[0]!.path;
  const category = path[0] === "categories" ? profile.categories[Number(path[1])] : undefined;
  const field = category ? `categories.${category.id}.${String(path[2] ?? "")}` : path.join(".");
  throw new GradingError("E00", messages.errors.invalidSettings(courseId, studentId, field), "settings");
}

/**
 * effective = defaults (with the key of the course) ⊕ course patch ⊕ student patch.
 * `keys`: the grading keys; without them the key brings no rounding or name along.
 */
export function resolveProfile(settings: Settings, course: Course, studentId: string, keys: readonly GradeKey[] = []): ResolvedProfile {
  const profile = applyKey(settings.defaults, course.gradeKeyId, keys);
  const resolved = { profile, origins: defaultOrigins(profile) };
  const patches: [Level, ProfilePatch | undefined][] = [
    ["course", settings.courses[course.id]],
    ["student", settings.students[course.id]?.[studentId]],
  ];
  for (const [level, patch] of patches) if (patch) applyPatch(resolved, patch, level);
  // Shown only: the stored settings keep the German names of the shipped categories.
  for (const category of resolved.profile.categories) category.name = categoryLabel(category.name);
  return { profile: validated(resolved.profile, course.id, studentId), origins: resolved.origins };
}

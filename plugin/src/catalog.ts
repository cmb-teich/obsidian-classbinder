import { categoryLabel, messages, SUBJECT_CODE_MAX, type Category, type Course, type Courses, type GradeKey, resolveProfile, type ProfilePatch, type Settings, type SubjectCatalog } from "../../src/core/index.js";
import { AdminError } from "./admin.js";
import type { Range } from "./assessment-plan.js";

const WRITTEN = "written";

const text = messages.plugin.admin;
type Subject = SubjectCatalog["subjects"][number];

const sameCode = (a: string, b: string) => a.toLocaleLowerCase("de") === b.toLocaleLowerCase("de");
const sorted = (subjects: Subject[]): Subject[] => [...subjects].sort((a, b) => a.code.localeCompare(b.code, "de"));
const subjectOf = (code: string, name: string): Subject => (name.trim() === "" ? { code } : { code, name: name.trim() });

function checkedCode(code: string): string {
  const trimmed = code.trim();
  if (trimmed === "") throw new AdminError(text.subjectCodeEmpty);
  if (trimmed.length > SUBJECT_CODE_MAX) throw new AdminError(text.subjectCodeTooLong(SUBJECT_CODE_MAX));
  return trimmed;
}

/** The catalog plus every subject code that courses use but the catalog lacks (stores from before the catalog). */
export function catalogOf(catalog: SubjectCatalog | null, courses: Courses): SubjectCatalog {
  const subjects = [...(catalog?.subjects ?? [])];
  for (const course of courses.courses) {
    if (!subjects.some((s) => sameCode(s.code, course.subject))) subjects.push({ code: course.subject });
  }
  return { schema: 3, subjects: sorted(subjects) };
}

export function addCatalogSubject(catalog: SubjectCatalog, code: string, name: string): SubjectCatalog {
  const checked = checkedCode(code);
  if (catalog.subjects.some((s) => sameCode(s.code, checked))) throw new AdminError(text.subjectExists(checked));
  return { ...catalog, subjects: sorted([...catalog.subjects, subjectOf(checked, name)]) };
}

/** Course IDs stay (they are folder names); only the code the courses show follows the catalog. */
export function changeCatalogSubject(catalog: SubjectCatalog, courses: Courses, oldCode: string, code: string, name: string) {
  const checked = checkedCode(code);
  if (!catalog.subjects.some((s) => s.code === oldCode)) throw new AdminError(text.subjectUnknown(oldCode));
  if (catalog.subjects.some((s) => s.code !== oldCode && sameCode(s.code, checked))) throw new AdminError(text.subjectExists(checked));
  return {
    catalog: { ...catalog, subjects: sorted(catalog.subjects.map((s) => (s.code === oldCode ? subjectOf(checked, name) : s))) },
    courses: { ...courses, courses: courses.courses.map((c) => (c.subject === oldCode ? { ...c, subject: checked } : c)) },
  };
}

/** A number sets the value; null means "as the defaults" (only for a course). */
export interface WeightChange {
  categories: Record<string, number | null>;
  previousShare: number | null;
  /** Planned number of assessments per category (shown as "1 von 2"), a number or a range "2–3"; null removes it. */
  planned?: Record<string, number | Range | null>;
  /** Course only: the written grade is expected (a hint appears while it is missing); null follows the defaults. */
  writtenRequired?: boolean | null;
  /** Course only: subject with written work; false switches the written category off, null follows the defaults. */
  isWritten?: boolean | null;
  /** Own name of an area, e.g. "Projektarbeit"; null keeps the default (course) or the name as it is. */
  names?: Record<string, string | null>;
  /** Defaults only: whether the previous term counts for students without a tick of their own. */
  previousIncluded?: boolean;
}

const MAX_SHARE = 100;

function check(settings: Settings, change: WeightChange): void {
  for (const [id, weight] of Object.entries(change.categories)) {
    const name = categoryLabel(settings.defaults.categories.find((c) => c.id === id)?.name ?? id);
    if (weight !== null && weight < 0) throw new AdminError(text.weightNegative(name));
  }
  for (const [id, planned] of Object.entries(change.planned ?? {})) {
    const name = categoryLabel(settings.defaults.categories.find((c) => c.id === id)?.name ?? id);
    if (planned === null) continue;
    const { min, max } = asRange(planned);
    if (!Number.isInteger(min) || !Number.isInteger(max) || min < 1 || max < min) throw new AdminError(text.plannedInvalid(name));
  }
  if (change.previousShare !== null && (change.previousShare < 0 || change.previousShare > MAX_SHARE)) throw new AdminError(text.shareRange);
}

const asRange = (planned: number | Range): Range => (typeof planned === "number" ? { min: planned, max: planned } : planned);

/** plannedCount, and plannedMax only for a real range. */
function plannedFields(planned: number | Range | null): Partial<Category> {
  if (planned === null) return {};
  const { min, max } = asRange(planned);
  return max > min ? { plannedCount: min, plannedMax: max } : { plannedCount: min };
}

type CategoryPatches = Record<string, Partial<Omit<Category, "id">>>;

function categoriesAsRecord(patch: ProfilePatch["categories"]): CategoryPatches {
  if (patch === undefined) return {};
  if (!Array.isArray(patch)) return { ...patch };
  return Object.fromEntries(patch.map(({ id, ...rest }) => [id, rest]));
}

function patchCourse(patch: ProfilePatch, change: WeightChange): ProfilePatch | undefined {
  const categories = categoriesAsRecord(patch.categories);
  const setFields = (id: string, remove: readonly (keyof Category)[], add: Partial<Category>) => {
    const rest = Object.fromEntries(Object.entries(categories[id] ?? {}).filter(([k]) => !remove.includes(k as keyof Category)));
    const next = { ...rest, ...add };
    if (Object.keys(next).length === 0) delete categories[id];
    else categories[id] = next;
  };
  for (const [id, weight] of Object.entries(change.categories)) setFields(id, ["weight"], weight === null ? {} : { weight });
  for (const [id, planned] of Object.entries(change.planned ?? {})) setFields(id, ["plannedCount", "plannedMax"], plannedFields(planned));
  for (const [id, name] of Object.entries(change.names ?? {})) setFields(id, ["name"], name === null ? {} : { name });
  if (change.writtenRequired !== undefined) setFields(WRITTEN, ["isRequired"], change.writtenRequired === null ? {} : { isRequired: change.writtenRequired });
  if (change.isWritten !== undefined) setFields(WRITTEN, ["isActive"], change.isWritten === false ? { isActive: false } : {});
  const { value: _oldShare, ...previousRest } = patch.previousTerm ?? {};
  const previousTerm = change.previousShare === null ? previousRest : { ...previousRest, value: change.previousShare };
  const { categories: _c, previousTerm: _p, ...others } = patch;
  const result: ProfilePatch = {
    ...others,
    ...(Object.keys(categories).length > 0 ? { categories } : {}),
    ...(Object.keys(previousTerm).length > 0 ? { previousTerm } : {}),
  };
  return Object.keys(result).length > 0 ? result : undefined;
}

/** Weights of the defaults (courseId null) or of one course; changes apply to the whole open term. */
export function setWeights(settings: Settings, courseId: string | null, change: WeightChange): Settings {
  check(settings, change);
  if (courseId === null) {
    const categories = settings.defaults.categories.map((c) => {
      const weight = change.categories[c.id];
      const name = change.names?.[c.id];
      const named = name ? { ...c, name } : c;
      const withWeight = weight === undefined || weight === null ? named : { ...named, weight };
      const planned = change.planned?.[c.id];
      if (planned === undefined) return withWeight;
      const { plannedCount: _old, plannedMax: _oldMax, ...rest } = withWeight;
      return { ...rest, ...plannedFields(planned) };
    });
    const withShare = change.previousShare === null ? settings.defaults.previousTerm : { ...settings.defaults.previousTerm, value: change.previousShare };
    const previousTerm = change.previousIncluded === undefined ? withShare : { ...withShare, isActive: change.previousIncluded };
    return { ...settings, defaults: { ...settings.defaults, categories, previousTerm } };
  }
  const { [courseId]: current, ...rest } = settings.courses;
  const patch = patchCourse(current ?? {}, change);
  return { ...settings, courses: patch === undefined ? rest : { ...rest, [courseId]: patch } };
}

const CATEGORY_FIELDS = ["weight", "isActive", "isRequired"] as const;
const PREVIOUS_FIELDS = ["isActive", "mode", "value", "basis", "isLenient"] as const;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * A change of the defaults must not move the grades of a closed term. For every subject of a closed term the value
 * that was in force before is written to the subject (weights, which areas count, the note on a missing written
 * grade, every field of the previous-term rule, the rounding), unless the subject has its own. The values stay
 * with the subject when the term is opened again, until they are changed at the subject. Names are labels and move.
 */
export function holdClosedTerms(before: Settings, after: Settings, courses: readonly Course[], closedTerms: readonly string[], keys: readonly GradeKey[]): Settings {
  const held: Record<string, ProfilePatch> = {};
  for (const course of courses) {
    if (!closedTerms.includes(course.term)) continue;
    const patch = after.courses[course.id] ?? {};
    const categories = categoriesAsRecord(patch.categories);
    for (const old of before.defaults.categories) {
      const now = after.defaults.categories.find((c) => c.id === old.id);
      if (now === undefined) continue;
      for (const field of CATEGORY_FIELDS) {
        const was = field === "isRequired" ? (old.isRequired ?? false) : old[field];
        const is = field === "isRequired" ? (now.isRequired ?? false) : now[field];
        if (same(was, is) || categories[old.id]?.[field] !== undefined) continue;
        categories[old.id] = { ...categories[old.id], [field]: was };
      }
    }
    const previousTerm: Record<string, unknown> = { ...patch.previousTerm };
    for (const field of PREVIOUS_FIELDS) {
      if (!same(before.defaults.previousTerm[field], after.defaults.previousTerm[field]) && previousTerm[field] === undefined) previousTerm[field] = before.defaults.previousTerm[field];
    }
    // The key of the subject brings its own rounding; only what is really in force is held.
    const was = resolveProfile(before, course, "", keys).profile.rounding;
    const rounding = same(was, resolveProfile(after, course, "", keys).profile.rounding) ? patch.rounding : { ...patch.rounding, ...was };
    const decimals = same(before.defaults.allowsDecimalGrades, after.defaults.allowsDecimalGrades) ? patch.allowsDecimalGrades : (patch.allowsDecimalGrades ?? before.defaults.allowsDecimalGrades);
    const { categories: _c, previousTerm: _p, rounding: _r, allowsDecimalGrades: _d, ...others } = patch;
    const next: ProfilePatch = {
      ...others,
      ...(Object.keys(categories).length > 0 ? { categories } : {}),
      ...(Object.keys(previousTerm).length > 0 ? { previousTerm } : {}),
      ...(rounding === undefined ? {} : { rounding }),
      ...(decimals === undefined ? {} : { allowsDecimalGrades: decimals }),
    };
    if (!same(next, patch) && Object.keys(next).length > 0) held[course.id] = next;
  }
  return Object.keys(held).length === 0 ? after : { ...after, courses: { ...after.courses, ...held } };
}

/** Only a subject no class has any more; otherwise the classes are named. */
export function removeCatalogSubject(catalog: SubjectCatalog, courses: Courses, code: string): SubjectCatalog {
  if (!catalog.subjects.some((s) => s.code === code)) throw new AdminError(text.subjectUnknown(code));
  const classes = [...new Set(courses.courses.filter((c) => c.subject === code).map((c) => c.className))].sort();
  if (classes.length > 0) throw new AdminError(text.subjectInUse(code, classes.join(", ")));
  return { ...catalog, subjects: catalog.subjects.filter((s) => s.code !== code) };
}


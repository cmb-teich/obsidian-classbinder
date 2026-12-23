import { categoryLabel, MAX_HOURS_PER_WEEK, messages, SUBJECT_CODE_MAX, type Category, type Courses, type ProfilePatch, type Settings, type SubjectCatalog } from "../../src/core/index.js";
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
  return { schema: 2, subjects: sorted(subjects) };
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
  /** Course only: lessons per week, from which the plugin suggests the planned numbers; null removes it. */
  hoursPerWeek?: number | null;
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
  const hours = change.hoursPerWeek;
  if (hours !== undefined && hours !== null && !(hours > 0 && hours <= MAX_HOURS_PER_WEEK)) throw new AdminError(text.hoursInvalid);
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
  if (change.isWritten !== undefined) setFields(WRITTEN, ["isActive"], change.isWritten === false ? { isActive: false } : {});
  const { value: _oldShare, ...previousRest } = patch.previousTerm ?? {};
  const previousTerm = change.previousShare === null ? previousRest : { ...previousRest, value: change.previousShare };
  const { categories: _c, previousTerm: _p, hoursPerWeek: oldHours, ...others } = patch;
  const hoursPerWeek = change.hoursPerWeek === undefined ? oldHours : (change.hoursPerWeek ?? undefined);
  const result: ProfilePatch = {
    ...others,
    ...(hoursPerWeek === undefined ? {} : { hoursPerWeek }),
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

/** Only a subject no class has any more; otherwise the classes are named. */
export function removeCatalogSubject(catalog: SubjectCatalog, courses: Courses, code: string): SubjectCatalog {
  if (!catalog.subjects.some((s) => s.code === code)) throw new AdminError(text.subjectUnknown(code));
  const classes = [...new Set(courses.courses.filter((c) => c.subject === code).map((c) => c.className))].sort();
  if (classes.length > 0) throw new AdminError(text.subjectInUse(code, classes.join(", ")));
  return { ...catalog, subjects: catalog.subjects.filter((s) => s.code !== code) };
}


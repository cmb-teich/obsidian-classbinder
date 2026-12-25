/**
 * Editable grading keys: the shipped keys, own keys in the data store, and which classes and subjects use which key.
 * A change can leave existing courses on the old version, so that no grade changes unnoticed.
 */
import { gradeKeySchema, halfToBetterOf, keyLabel, messages, resolveProfile, usesPercent, type ClassInfo, type Course, type Courses, type GradeKey, type Settings } from "../../src/core/index.js";

const admin = messages.plugin.admin;

/** "all": existing courses follow the change; "newOnly": they keep the key they use now. */
export type ChangeScope = "all" | "newOnly";

export const GRADE_KEY_FOLDER = "grade-keys";
const ID_PREFIX = "key-";

export const keyPath = (root: string, id: string) => `${root}/${GRADE_KEY_FOLDER}/${id}.json`;

/** Own keys replace shipped ones with the same id; further own keys follow, by name. */
export function mergeGradeKeys(shipped: readonly GradeKey[], own: readonly GradeKey[]): GradeKey[] {
  const byId = new Map(own.map((k) => [k.id, k]));
  const replaced = shipped.map((k) => byId.get(k.id) ?? k);
  const added = own.filter((k) => !shipped.some((s) => s.id === k.id)).sort((a, b) => a.name.localeCompare(b.name, "de"));
  return [...replaced, ...added];
}

function newKeyId(keys: readonly GradeKey[]): string {
  const taken = new Set(keys.map((k) => k.id));
  let n = 1;
  while (taken.has(`${ID_PREFIX}${n}`)) n++;
  return `${ID_PREFIX}${n}`;
}

export const copyKey = (key: GradeKey, keys: readonly GradeKey[], name: string): GradeKey => ({ ...structuredClone(key), id: newKeyId(keys), name });

const parsePercent = (value: string) => {
  const trimmed = value.trim().replace(",", ".");
  return /^\d+(\.\d+)?$/.test(trimmed) ? Number(trimmed) : null;
};

/**
 * How a key calculates: "calc" is "marks" (grades are averaged) or "percent" (areas are percent, the grade comes at the end; grades 1–6 only).
 * "halfMarks", "halfPercent" and "halfPoints" are the switch "exactly x,5 counts to the better grade" for the way in use.
 * The switch is stored only where it differs from the default of the way (on for grades and points, off for percent).
 */
function withCalculation(base: GradeKey, values: Record<string, string>): Record<string, unknown> {
  const { calc: _calc, halfToBetter: _half, ...plain } = base as Record<string, unknown>;
  const percent = base.type === "percentSteps" && (values.calc ?? (usesPercent(base) ? "percent" : "marks")) === "percent";
  const field = percent ? values.halfPercent : base.type === "pointSteps" ? values.halfPoints : values.halfMarks;
  // Without the field in the form the key keeps its switch.
  const half = field === undefined ? halfToBetterOf(base) : field === "on";
  const isDefault = half === !percent;
  const calc = base.type === "percentSteps" && values.calc === undefined ? { ...(usesPercent(base) ? { calc: "percent" } : {}) } : percent ? { calc: "percent" } : {};
  return { ...plain, ...calc, ...(isDefault ? {} : { halfToBetter: half }) };
}

/** The grade of the first limit that breaks the order (not below the one before, or the last not 0), to mark its field. */
function misplacedStep(steps: readonly { grade: number; minPercent: number }[]): number | undefined {
  const later = steps.findIndex((s, i) => i > 0 && s.minPercent >= steps[i - 1]!.minPercent);
  if (later >= 0) return steps[later]!.grade;
  const last = steps[steps.length - 1];
  return last && last.minPercent !== 0 ? last.grade : steps[0]?.grade;
}

/** Form fields: "name", "step:<grade>" (from … percent) and "label:<grade>". Returns the key or a message with the field it belongs to. */
export function keyFromForm(base: GradeKey, values: Record<string, string>): GradeKey | { field: string; message: string } {
  const name = (values.name ?? base.name).trim();
  if (name === "") return { field: "name", message: admin.keyNameMissing };
  const steps = [];
  for (const step of base.steps) {
    const minPercent = parsePercent(values[`step:${step.grade}`] ?? String(step.minPercent));
    if (minPercent === null || minPercent > 100) return { field: `step:${step.grade}`, message: admin.keyStepInvalid(step.grade) };
    steps.push({ grade: step.grade, minPercent });
  }
  const labels = Object.fromEntries(Object.entries(base.labels).map(([grade, label]) => [grade, (values[`label:${grade}`] ?? label).trim()]));
  const parsed = gradeKeySchema.safeParse({ ...withCalculation(base, values), name, steps, labels });
  return parsed.success ? parsed.data : { field: `step:${misplacedStep(steps)}`, message: admin.keyStepsOrder };
}

/** A class as the administration holds it. */
export interface KeyedClass {
  name: string;
  info: ClassInfo | null;
}

export const classesUsing = (classes: readonly KeyedClass[], keyId: string): KeyedClass[] => classes.filter((c) => c.info?.gradeKeyId === keyId);

export const coursesUsing = (settings: Settings, courses: readonly Course[], keyId: string): Course[] =>
  courses.filter((c) => resolveProfile(settings, c, "").profile.gradeKeyId === keyId);

/** Who uses a key: the classes with it as their key, and the subjects with it in classes that have another key. */
export function keyUsage(settings: Settings, courses: readonly Course[], classes: readonly KeyedClass[], keyId: string) {
  const own = classesUsing(classes, keyId).map((c) => c.name);
  const classKey = new Map(classes.map((c) => [c.name, c.info?.gradeKeyId]));
  const subjects = coursesUsing(settings, courses, keyId).filter((c) => classKey.get(c.className) !== keyId);
  return { classes: own, subjects: [...new Set(subjects.map((c) => `${c.className} ${c.subject}`))] };
}

/**
 * Saves an edited key. With "newOnly" and subjects using it, the change becomes a new key that the classes take over
 * (so new subjects get it); the old version keeps its id for the existing subjects, which carry it themselves.
 * With "all" the key changes in place, except for the subjects of closed terms: their grades were given with the old
 * version, so they move to a copy of it (`previous`, `courses` are those subjects with their new key).
 */
export function saveKey(
  settings: Settings,
  courses: readonly Course[],
  classes: readonly KeyedClass[],
  keys: readonly GradeKey[],
  edited: GradeKey,
  scope: ChangeScope,
  closedTerms: readonly string[] = [],
) {
  const using = coursesUsing(settings, courses, edited.id);
  const none = { classInfos: {} as Record<string, ClassInfo>, courses: [] as Course[] };
  const old = keys.find((k) => k.id === edited.id);
  if (using.length === 0 || old === undefined) return { key: edited, previous: null, ...none };
  if (scope === "all") {
    const closed = using.filter((c) => closedTerms.includes(c.term) && c.gradeKeyId === edited.id);
    if (closed.length === 0) return { key: edited, previous: null, ...none };
    const previous = { ...old, id: newKeyId(keys), name: admin.previousVersion(old.name) };
    return { key: edited, previous, classInfos: none.classInfos, courses: closed.map((c) => ({ ...c, gradeKeyId: previous.id })) };
  }
  const key = { ...edited, id: newKeyId(keys) };
  // The old version keeps its id for the existing subjects; its name tells the two apart in the list.
  const previous = { ...old, name: admin.previousVersion(old.name) };
  const classInfos = Object.fromEntries(classesUsing(classes, edited.id).map((c) => [c.name, { ...c.info!, gradeKeyId: key.id }]));
  return { key, previous, classInfos, courses: [] as Course[] };
}

/**
 * Changes the key of a class. New subjects take it; with "all" the subjects the class has in `term` take it too
 * (a closed term keeps its key, its grades have been given with it).
 */
export function setClassKey(info: ClassInfo, courses: Courses, className: string, term: string, keyId: string, scope: ChangeScope): { info: ClassInfo; courses: Courses } {
  const next = { ...info, gradeKeyId: keyId };
  if (scope === "newOnly") return { info: next, courses };
  const change = (c: Course) => (c.className === className && c.term === term ? { ...c, gradeKeyId: keyId } : c);
  return { info: next, courses: { ...courses, courses: courses.courses.map(change) } };
}

/** Why a key cannot be deleted, or null: shipped keys stay; used keys hold grades. */
export function deleteProblem(settings: Settings, courses: readonly Course[], classes: readonly KeyedClass[], key: GradeKey, shippedIds: readonly string[]): string | null {
  if (shippedIds.includes(key.id)) return admin.keyShipped(keyLabel(key.name));
  if (classesUsing(classes, key.id).length > 0 || coursesUsing(settings, courses, key.id).length > 0) return admin.keyInUse(keyLabel(key.name));
  return null;
}

/** A new key of the given kind, with the steps of the first key of that kind to start from. */
export function newKey(keys: readonly GradeKey[], name: string, type: GradeKey["type"]): GradeKey {
  return copyKey(keys.find((k) => k.type === type)!, keys, name);
}

const FILE_FORMAT = "classbinder-grade-key";
const FILE_VERSION = 1;

/** One key as a file for passing on: without its id, which belongs to the data store it came from. */
export function exportKey(key: GradeKey): string {
  const { id: _id, ...rest } = key;
  return JSON.stringify({ format: FILE_FORMAT, version: FILE_VERSION, key: rest }, null, 2) + "\n";
}

function uniqueName(name: string, keys: readonly GradeKey[]): string {
  const taken = new Set(keys.map((k) => k.name));
  let candidate = taken.has(name) ? admin.importedName(name) : name;
  for (let n = 2; taken.has(candidate); n++) candidate = admin.importedName(`${name} ${n}`);
  return candidate;
}

/** Reads an exported key as a new key; never replaces an existing one. Returns the key or a message. */
export function importKey(content: string, keys: readonly GradeKey[]): GradeKey | string {
  let data: unknown;
  try {
    data = JSON.parse(content.replace(/^\uFEFF/, ""));
  } catch {
    return admin.importNoJson;
  }
  const file = data as { format?: unknown; version?: unknown; key?: unknown };
  if (file?.format !== FILE_FORMAT || typeof file.key !== "object" || file.key === null) return admin.importNoKey;
  if (typeof file.version !== "number" || file.version > FILE_VERSION) return admin.importNewer;
  const raw = file.key as { name?: unknown; schema?: unknown };
  // A key file of 1.4 carries the data form 2; the key itself is the same.
  const parsed = gradeKeySchema.safeParse({ ...raw, schema: raw.schema === 2 ? 3 : raw.schema, id: newKeyId(keys), name: typeof raw.name === "string" ? uniqueName(raw.name.trim(), keys) : raw.name });
  return parsed.success ? parsed.data : admin.importInvalid(parsed.error.issues[0]?.message ?? "");
}

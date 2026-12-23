/**
 * Editable grading keys: the shipped keys, own keys in the data store, and which track uses which key.
 * A change can leave existing courses on the old version, so that no grade changes unnoticed.
 */
import { gradeKeySchema, keyLabel, messages, resolveProfile, TRACKS, type Course, type GradeKey, type Settings } from "../../src/core/index.js";

const admin = messages.plugin.admin;

export type Track = Course["track"];
/** "all": existing courses follow the change; "newOnly": they keep the key they use now. */
export type ChangeScope = "all" | "newOnly";

export const GRADE_KEY_FOLDER = "grade-keys";
const ID_PREFIX = "key-";
const ALL_TRACKS = Object.keys(TRACKS) as Track[];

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

/** Form fields: "name", "step:<grade>" (from … percent) and "label:<grade>". Returns the key or a message. */
export function keyFromForm(base: GradeKey, values: Record<string, string>): GradeKey | string {
  const name = (values.name ?? base.name).trim();
  if (name === "") return admin.keyNameMissing;
  const steps = [];
  for (const step of base.steps) {
    const minPercent = parsePercent(values[`step:${step.grade}`] ?? String(step.minPercent));
    if (minPercent === null || minPercent > 100) return admin.keyStepInvalid(step.grade);
    steps.push({ grade: step.grade, minPercent });
  }
  const labels = Object.fromEntries(Object.entries(base.labels).map(([grade, label]) => [grade, (values[`label:${grade}`] ?? label).trim()]));
  const parsed = gradeKeySchema.safeParse({ ...base, name, steps, labels });
  return parsed.success ? parsed.data : admin.keyStepsOrder;
}

const keyOfTrack = (settings: Settings, track: Track) => settings.trackGradeKeys?.[track] ?? TRACKS[track]!.gradeKeyId;

export const keyUsedBy = (settings: Settings, keyId: string): Track[] => ALL_TRACKS.filter((t) => keyOfTrack(settings, t) === keyId);

export const coursesUsing = (settings: Settings, courses: readonly Course[], keyId: string): Course[] =>
  courses.filter((c) => resolveProfile(settings, c, "").profile.gradeKeyId === keyId);

/** Gives each course the key it uses now as its own, unless it already has its own key. */
function pin(settings: Settings, courses: readonly Course[]): Settings {
  const patches = { ...settings.courses };
  for (const course of courses) {
    if (patches[course.id]?.gradeKeyId !== undefined) continue;
    patches[course.id] = { ...patches[course.id], gradeKeyId: resolveProfile(settings, course, "").profile.gradeKeyId };
  }
  return { ...settings, courses: patches };
}

/** Writes the track assignment, leaving out tracks that follow their template. */
function withAssignment(settings: Settings, assignment: Partial<Record<Track, string>>): Settings {
  const merged = { ...settings.trackGradeKeys, ...assignment };
  const own = Object.fromEntries(Object.entries(merged).filter(([track, id]) => id !== TRACKS[track as Track]?.gradeKeyId));
  return { ...settings, trackGradeKeys: own };
}

/** Saves an edited key. With "newOnly" and courses using it, the change becomes a new key for the tracks. */
export function saveKey(settings: Settings, courses: readonly Course[], keys: readonly GradeKey[], edited: GradeKey, scope: ChangeScope) {
  const using = coursesUsing(settings, courses, edited.id);
  if (scope === "all" || using.length === 0) return { key: edited, previous: null, settings };
  const key = { ...edited, id: newKeyId(keys) };
  const old = keys.find((k) => k.id === edited.id)!;
  // The old version keeps its id for the existing courses; its name tells the two apart in the list.
  const previous = { ...old, name: admin.previousVersion(old.name) };
  const tracks = keyUsedBy(settings, edited.id);
  const pinned = pin(settings, using);
  return { key, previous, settings: withAssignment(pinned, Object.fromEntries(tracks.map((t) => [t, key.id]))) };
}

/** Changes which key each track uses; with "newOnly" the courses of a changed track keep their key. */
export function assignKeys(settings: Settings, courses: readonly Course[], assignment: Partial<Record<Track, string>>, scope: ChangeScope): Settings {
  const changed = ALL_TRACKS.filter((t) => assignment[t] !== undefined && assignment[t] !== keyOfTrack(settings, t));
  const affected = courses.filter((c) => changed.includes(c.track));
  const base = scope === "newOnly" ? pin(settings, affected) : settings;
  return withAssignment(base, assignment);
}

/** Why a key cannot be deleted, or null: shipped keys back the track templates; used keys hold grades. */
export function deleteProblem(settings: Settings, courses: readonly Course[], key: GradeKey): string | null {
  if (Object.values(TRACKS).some((t) => t!.gradeKeyId === key.id)) return admin.keyShipped(keyLabel(key.name));
  if (keyUsedBy(settings, key.id).length > 0 || coursesUsing(settings, courses, key.id).length > 0) return admin.keyInUse(keyLabel(key.name));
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
  const raw = file.key as { name?: unknown };
  const parsed = gradeKeySchema.safeParse({ ...raw, id: newKeyId(keys), name: typeof raw.name === "string" ? uniqueName(raw.name.trim(), keys) : raw.name });
  return parsed.success ? parsed.data : admin.importInvalid(parsed.error.issues[0]?.message ?? "");
}

/**
 * Data form 2 (Classbinder 1.4) → 3 (1.5): pure, on the JSON as it is stored.
 * 1.4 had a track (Anlage) per subject that set the grade key and a few rules; 1.5 has the grade key on the subject
 * and the class, and the rules the track used to set are plain settings. The grades must not change:
 * wherever the key and the settings would give another value than the track did, the subject gets that value as its own setting.
 */
import { resolveProfile } from "../course/resolve-profile.js";
import type { Course } from "../schemas/courses.js";
import type { GradeKey } from "../schemas/grade-key.js";
import { gradeLabelsSchema, isDefaultGradeLabels } from "../schemas/grade-labels.js";
import type { Settings } from "../schemas/settings.js";
import { legacyPlannedOf, type LegacyTrack } from "./legacy-plan.js";

export interface StoreV2 {
  /** courses.json */
  courses: unknown;
  /** settings.json */
  settings: unknown;
  /** classes/<Klasse>/class.json by class name; null where there is none. */
  classes: Record<string, unknown>;
  /** The grade keys the store has (shipped and own, own replacing shipped by id), as the 1.4 code saw them. */
  gradeKeys: readonly GradeKey[];
  /** The "labels" the key files of 1.4 carried, by key id (own keys; the shipped ones have the usual wording). */
  keyLabels?: Record<string, unknown>;
}

type Fields = Record<string, unknown>;

export interface StoreV3 {
  courses: Fields;
  settings: Fields;
  classes: Record<string, Fields>;
}

interface Template {
  gradeKeyId: string;
  isWrittenWorkRequired: boolean;
  writtenName?: string;
  rounding?: string;
}

/** What each track of 1.4 set (the Anlagen of the APO-BK), frozen here for the migration. */
const TRACKS: Record<LegacyTrack, Template> = {
  A: { gradeKeyId: "anlage-a", isWrittenWorkRequired: true },
  "A-AV": { gradeKeyId: "anlage-b-c", isWrittenWorkRequired: false },
  B: { gradeKeyId: "anlage-b-c", isWrittenWorkRequired: true },
  C: { gradeKeyId: "anlage-b-c", isWrittenWorkRequired: true },
  "D-EF": { gradeKeyId: "anlage-b-c", isWrittenWorkRequired: true },
  "D-Q": { gradeKeyId: "anlage-d-q", isWrittenWorkRequired: true, writtenName: "Klausuren", rounding: "halfToBetter" },
};

/** The parts of the files the migration reads; everything else is carried along untouched. */
interface OldCourse extends Fields {
  id: string;
  track: LegacyTrack;
  term: string;
}
interface Area extends Fields {
  id?: string;
  name?: string;
  isRequired?: boolean;
}
interface Patch extends Fields {
  gradeKeyId?: string;
  hoursPerWeek?: number;
  rounding?: { gradeFromAverage?: string };
  categories?: Record<string, Area> | Area[];
}
interface OldSettings extends Fields {
  defaults: { schema: number; categories: Area[]; rounding: { gradeFromAverage: string }; hoursPerWeek?: number };
  courses?: Record<string, Patch>;
  students?: Record<string, unknown>;
  trackGradeKeys?: Record<string, string>;
}
interface OldClass extends Fields {
  track: LegacyTrack;
  /** The programme (Bildungsgang) is dropped in 1.5. */
  program?: string;
}

const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const PARTICIPATION = "participation";

/** The category patches of a course, as an object by id (the list form is turned into it). */
function categoryObject(patch: Patch): Record<string, Area> {
  const { categories } = patch;
  if (Array.isArray(categories)) {
    patch.categories = Object.fromEntries(categories.map(({ id, ...fields }) => [id ?? "", fields]));
  } else if (categories === undefined) {
    patch.categories = {};
  }
  return patch.categories as Record<string, Area>;
}

/** 1.4 named the grades in every key; now they are named once. The first used key whose names differ from the usual wording gives them (point keys are derived). */
function legacyGradeLabels(input: StoreV2, used: ReadonlySet<unknown>) {
  for (const key of input.gradeKeys) {
    if (key.type !== "percentSteps" || !used.has(key.id)) continue;
    const parsed = gradeLabelsSchema.safeParse(input.keyLabels?.[key.id]);
    if (parsed.success && !isDefaultGradeLabels(parsed.data)) return parsed.data;
  }
  return undefined;
}

export function migrateToV3(input: StoreV2): StoreV3 {
  const settings = copy(input.settings) as OldSettings;
  const courseFile = copy(input.courses) as { schema: number; courses: OldCourse[] } & Fields;
  const assignment = settings.trackGradeKeys ?? {};
  delete settings.trackGradeKeys;
  settings.schema = 3;
  settings.defaults.schema = 3;
  const patches = (settings.courses ??= {});
  settings.students ??= {};
  const defaultsWritten = settings.defaults.categories.find((c) => c.id === "written");
  // 1.4 set the duty by track (the default value was never used); now it is the default and a subject may say otherwise.
  if (defaultsWritten) defaultsWritten.isRequired = true;
  const keyOf = (id: string) => input.gradeKeys.find((k) => k.id === id);
  const tracks = new Map<string, LegacyTrack>();

  courseFile.schema = 3;
  const migratedCourses = courseFile.courses.map((old) => {
    const track = old.track;
    const template = TRACKS[track];
    tracks.set(old.id, track);
    const patch = patches[old.id];
    const gradeKeyId = patch?.gradeKeyId ?? assignment[track] ?? template.gradeKeyId;
    if (patch) delete patch.gradeKeyId;
    const { track: _track, profileId: _profileId, program: _programme, ...rest } = old;
    return { ...rest, gradeKeyId };
  });

  // The values the track used to set, kept where the key and the defaults would give another value.
  for (const course of migratedCourses) {
    const template = TRACKS[tracks.get(course.id)!];
    const key = keyOf(course.gradeKeyId);
    const patch = (patches[course.id] ??= {});
    const categories = categoryObject(patch);
    const defaultRounding = settings.defaults.rounding.gradeFromAverage;
    const oldRounding = template.rounding ?? defaultRounding;
    const newRounding = key?.rounding ?? defaultRounding;
    if (oldRounding !== newRounding && patch.rounding?.gradeFromAverage === undefined) patch.rounding = { ...patch.rounding, gradeFromAverage: oldRounding };
    if (defaultsWritten) {
      const oldName = template.writtenName ?? defaultsWritten.name;
      const newName = key?.writtenName ?? defaultsWritten.name;
      if (oldName !== newName && categories.written?.name === undefined) categories.written = { ...categories.written, name: oldName };
      if (!template.isWrittenWorkRequired && categories.written?.isRequired === undefined) categories.written = { ...categories.written, isRequired: false };
    }
  }

  // Lessons per week only fed the suggested numbers; they go, and the numbers become the subject's own (own numbers stay).
  const hoursOf = new Map<string, number | undefined>();
  const defaultHours = settings.defaults.hoursPerWeek;
  delete settings.defaults.hoursPerWeek;
  for (const course of migratedCourses) {
    const patch = patches[course.id]!;
    hoursOf.set(course.id, patch.hoursPerWeek ?? defaultHours);
    delete patch.hoursPerWeek;
  }
  for (const course of migratedCourses) {
    const track = tracks.get(course.id)!;
    const { profile } = resolveProfile(settings as unknown as Settings, course as unknown as Course, "", input.gradeKeys);
    const plan = legacyPlannedOf({ ...profile, hoursPerWeek: hoursOf.get(course.id) }, { track, term: course.term }, PARTICIPATION);
    const categories = categoryObject(patches[course.id]!);
    for (const category of profile.categories) {
      const range = plan[category.id];
      if (!range || category.plannedCount !== undefined) continue;
      categories[category.id] = { ...categories[category.id], plannedCount: range.min, ...(range.max > range.min ? { plannedMax: range.max } : {}) };
    }
  }

  // A subject that needs nothing of its own has no patch.
  for (const [id, patch] of Object.entries(patches)) {
    if (Object.keys(patch.categories ?? {}).length === 0) delete patch.categories;
    if (Object.keys(patch).length === 0) delete patches[id];
  }

  const classes: Record<string, Fields> = {};
  for (const [name, raw] of Object.entries(input.classes)) {
    if (raw === null || raw === undefined) continue;
    const { track, program: _programme, ...rest } = raw as OldClass;
    classes[name] = { gradeKeyId: assignment[track] ?? TRACKS[track].gradeKeyId, ...rest };
  }
  const used = new Set([...migratedCourses.map((c) => c.gradeKeyId), ...Object.values(classes).map((c) => c.gradeKeyId)]);
  const labels = legacyGradeLabels(input, used);
  if (labels) settings.gradeLabels = labels;
  return { courses: { ...courseFile, courses: migratedCourses }, settings, classes };
}

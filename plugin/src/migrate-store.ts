/**
 * Brings a data store of Classbinder 1.4 (data form 2) to 1.5 (data form 3) when it is opened.
 * Order: read and check everything in memory → complete backup (checked) → write file by file, settings.json last.
 * A failure before the first write changes nothing; an interrupted run continues from the backup the next time.
 */
import { classInfoSchema, coursesSchema, entriesSchema, gradeKeySchema, messages, migrateToV3, settingsSchema, type GradeKey } from "../../src/core/index.js";
import { BACKUP_FOLDER, snapshotsOf, storeFilesOf, takeSnapshot } from "./backup.js";
import type { FileAccess } from "./file-access.js";
import { GRADE_KEY_FOLDER, mergeGradeKeys } from "./grade-keys.js";
import { upgradeKeyIds } from "./legacy-ids.js";
import { SHIPPED_GRADE_KEYS, StoreError } from "./store.js";

const text = messages.plugin.migration;
const SNAPSHOT_PREFIX = "vor-1-5";
const FROM = 2;
const TO = 3;

/** How long the notice about the conversion stays (a click closes it earlier); never 0, which would keep it until closed. */
export const MIGRATION_NOTICE_MS = 15_000;

export interface MigrationReport {
  migrated: boolean;
  /** Name of the backup folder inside .backups. */
  backup?: string;
}

/** A JSON file as read: only the version number is looked at here. */
interface Json extends Record<string, unknown> {
  schema?: unknown;
}

const reason = (error: unknown) => (error instanceof Error ? error.message : String(error));
const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;

async function readRaw(files: FileAccess, path: string, isKey = false): Promise<Json | null> {
  const content = await files.read(path);
  if (content === null) return null;
  try {
    return upgradeKeyIds(JSON.parse(content.replace(/^\uFEFF/, "")), isKey) as Json;
  } catch (error) {
    throw new StoreError(text.unreadable(path, reason(error)));
  }
}

const bumped = (raw: Json): Json => (raw.schema === FROM ? { ...raw, schema: TO } : raw);

function checked<T>(path: string, parse: () => T): T {
  try {
    return parse();
  } catch (error) {
    throw new StoreError(text.unreadable(path, reason(error)));
  }
}

export async function migrateStoreIfNeeded(files: FileAccess, root: string): Promise<MigrationReport> {
  const settingsRaw = await readRaw(files, `${root}/settings.json`);
  if (settingsRaw === null) return { migrated: false };
  if (typeof settingsRaw.schema === "number" && settingsRaw.schema > TO) throw new StoreError(text.newerStore);
  if (settingsRaw.schema !== FROM) return { migrated: false };

  // An interrupted run has written class.json files or courses.json already (the files the conversion reads);
  // the old files are then taken from the backup made before. A class.json of 1.4 has a track, one of 1.5 has not.
  const liveCourses = await readRaw(files, `${root}/courses.json`);
  const classFolders = (await files.folders(`${root}/classes`)).map((f) => f.slice(f.lastIndexOf("/") + 1));
  const liveClasses = await Promise.all(classFolders.map((name) => readRaw(files, `${root}/classes/${name}/class.json`)));
  const interrupted = liveCourses?.schema === TO || liveClasses.some((c) => c !== null && c.track === undefined);
  let backup = (await snapshotsOf(files, root)).find((s) => s.name.startsWith(SNAPSHOT_PREFIX) && s.fileCount > 0)?.name;
  let sourceRoot = root;
  if (interrupted) {
    if (backup === undefined) throw new StoreError(text.noBackupToContinue);
    sourceRoot = `${root}/${BACKUP_FOLDER}/${backup}`;
  }

  const sourceSettings = (await readRaw(files, `${sourceRoot}/settings.json`))!;
  const sourceCourses = (await readRaw(files, `${sourceRoot}/courses.json`)) ?? {};
  const classes: Record<string, unknown> = {};
  for (const name of classFolders) classes[name] = await readRaw(files, `${sourceRoot}/classes/${name}/class.json`);

  // Other files only get the new version number; they are checked with the new schema.
  const keyPaths = (await files.list(`${root}/${GRADE_KEY_FOLDER}`)).filter((p) => p.endsWith(".json")).sort();
  const ownKeys: GradeKey[] = [];
  const rewritten = new Map<string, string>();
  for (const path of keyPaths) {
    const raw = await readRaw(files, path, true);
    if (raw === null) continue;
    const key = checked(path, () => gradeKeySchema.parse(bumped(raw)));
    ownKeys.push(key);
    if (raw.schema === FROM) rewritten.set(path, json(key));
  }
  const gradeKeys = mergeGradeKeys(SHIPPED_GRADE_KEYS, ownKeys);

  // The names of the grades come from the key files as 1.4 wrote them (the backup, where a run was interrupted).
  const keyLabels: Record<string, unknown> = {};
  for (const path of (await files.list(`${sourceRoot}/${GRADE_KEY_FOLDER}`)).filter((p) => p.endsWith(".json"))) {
    const raw = await readRaw(files, path, true);
    if (typeof raw?.id === "string") keyLabels[raw.id] = raw.labels;
  }
  const migrated = checked(`${root}/courses.json`, () => migrateToV3({ courses: sourceCourses, settings: sourceSettings, classes, gradeKeys, keyLabels }));
  const courses = checked(`${root}/courses.json`, () => coursesSchema.parse(migrated.courses));
  checked(`${root}/settings.json`, () => settingsSchema.parse(migrated.settings));
  for (const [name, info] of Object.entries(migrated.classes)) checked(`${root}/classes/${name}/class.json`, () => classInfoSchema.parse(info));
  for (const course of courses.courses) {
    const path = `${root}/courses/${course.id}/entries.json`;
    const raw = await readRaw(files, path);
    if (raw === null || raw.schema !== FROM) continue;
    rewritten.set(path, json(checked(path, () => entriesSchema.parse(bumped(raw)))));
  }
  const subjectsPath = `${root}/subjects.json`;
  const subjects = await readRaw(files, subjectsPath);
  if (subjects?.schema === FROM) rewritten.set(subjectsPath, json(bumped(subjects)));

  // A complete copy first; where it cannot be made, nothing is changed.
  if (!interrupted) {
    backup = await freeSnapshotName(files, root);
    try {
      await takeSnapshot(files, root, backup);
      for (const path of await storeFilesOf(files, root)) {
        const copy = await files.read(`${root}/${BACKUP_FOLDER}/${backup}/${path.slice(root.length + 1)}`);
        if (copy === null || copy !== (await files.read(path))) throw new Error(path);
      }
    } catch (error) {
      throw new StoreError(text.backupFailed(reason(error)));
    }
  }

  const writes: [string, string][] = [
    ...Object.entries(migrated.classes).map(([name, info]): [string, string] => [`${root}/classes/${name}/class.json`, json(info)]),
    ...rewritten,
    [`${root}/courses.json`, json(migrated.courses)],
    [`${root}/settings.json`, json(migrated.settings)],
  ];
  for (const [path, content] of writes) {
    try {
      await files.write(path, content);
    } catch (error) {
      throw new StoreError(text.failedWriting(path, backup!, reason(error)));
    }
  }
  return { migrated: true, backup: backup! };
}

async function freeSnapshotName(files: FileAccess, root: string): Promise<string> {
  const taken = new Set((await snapshotsOf(files, root)).map((s) => s.name));
  let name = SNAPSHOT_PREFIX;
  for (let n = 2; taken.has(name); n++) name = `${SNAPSHOT_PREFIX}-${n}`;
  return name;
}

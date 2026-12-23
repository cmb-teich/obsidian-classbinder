/**
 * Notes as plain Markdown files in the vault: where they live, how a new file starts, and the one fixed form
 * of a day in them (`## 2026-12-23 Mi`, newest on top). Pure functions without Obsidian, so the rules are tested;
 * the weekly planner reads the same form later. Text that is not ours is never changed, moved or deleted:
 * every function only inserts, or removes a day it was asked to remove while that day is still empty.
 */

export type NoteKind = "general" | "subject" | "student" | "own";

export interface NoteTarget {
  kind: NoteKind;
  /** Subject code, student code or the name of an own note; empty for the general note. */
  key: string;
  className: string;
  /** "2026-27" */
  year: string;
}

/** The folder and file names of one language: German "Allgemein", "Fächer", "Schüler". */
export interface FolderNames {
  general: string;
  subjects: string;
  students: string;
}

/** "2026/27-1" → "2026-27"; anything else is made safe for a folder name. */
export function schoolYearOf(term: string): string {
  const match = /^(\d{4})\/(\d{2})-[12]$/.exec(term);
  return match ? `${match[1]}-${match[2]}` : term.replace(/[\\/:*?"<>|]/g, "-");
}

/** An own note's title as a file name: no characters that a file system or a link would take amiss. */
export function safeFileName(title: string): string {
  return title
    .replace(/\//g, "-")
    .replace(/[\\:*?"<>|#^[\]]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export interface PathOptions {
  root: string;
  year: string;
  className: string;
  kind: NoteKind;
  key?: string;
  names: FolderNames;
}

/** The file of a note; the class name appears once, as the folder. */
export function notePath({ root, year, className, kind, key = "", names }: PathOptions): string {
  const folder = `${root.replace(/\/+$/, "")}/${year}/${className}`;
  switch (kind) {
    case "general":
      return `${folder}/${names.general}.md`;
    case "subject":
      return `${folder}/${names.subjects}/${key}.md`;
    case "student":
      return `${folder}/${names.students}/${key}.md`;
    case "own":
      return `${folder}/${safeFileName(key)}.md`;
  }
}

/**
 * The head (frontmatter) of a new file. Year, class and code are in the path and the file name, so a file has no head
 * of its own; only a subject note gets the alias "AX23 D", so Obsidian's link search finds it by class and subject.
 */
export function headFor({ kind, key, className }: NoteTarget): string {
  return kind === "subject" ? `---\naliases:\n  - ${className} ${key}\n---\n` : "";
}

// ── The day sections ───────────────────────────────────────────────────────

const DAY = /^##[ \t]+(\d{4}-\d{2}-\d{2})(?:[ \t]+\S{1,12})?[ \t]*$/;
const FENCE = /^\s*(```|~~~)/;
const LINE_BREAK = /\r?\n/;

export const dayHeading = (date: string, weekday: string): string => `## ${date}${weekday === "" ? "" : ` ${weekday}`}`;

const eolOf = (text: string): string => (text.includes("\r\n") ? "\r\n" : "\n");
const linesOf = (text: string): string[] => text.split(LINE_BREAK);

/** The index of the line after the head, or 0 without a head. */
function headEnd(lines: readonly string[]): number {
  if (lines[0]?.trim() !== "---") return 0;
  for (let i = 1; i < lines.length; i++) if (lines[i]!.trim() === "---" || lines[i]!.trim() === "...") return i + 1;
  return 0;
}

export interface Day {
  date: string;
  /** Index of the heading line. */
  line: number;
}

/** The days of a text in the order they stand there; headings in the head or in code fences are no days. */
export function findDays(text: string): Day[] {
  const lines = linesOf(text);
  const days: Day[] = [];
  let inFence = false;
  for (let i = headEnd(lines); i < lines.length; i++) {
    const line = lines[i]!;
    if (FENCE.test(line)) inFence = !inFence;
    if (inFence) continue;
    const match = DAY.exec(line);
    if (match) days.push({ date: match[1]!, line: i });
  }
  return days;
}

export function lastEntryDate(text: string): string | null {
  const dates = findDays(text).map((d) => d.date);
  return dates.length === 0 ? null : dates.reduce((a, b) => (a >= b ? a : b));
}

const sectionEnd = (days: readonly Day[], day: Day, total: number): number => days.find((d) => d.line > day.line)?.line ?? total;

export interface AddedDay {
  text: string;
  /** Line of the new text where the cursor goes (the end of what is already written for that day). */
  line: number;
}

/**
 * The text with a section for `date`. A day that exists is kept as it is and the cursor goes to its end;
 * a new day is inserted above the next older one (newest on top), or below everything for the oldest.
 */
export function addDay(text: string, date: string, weekday: string): AddedDay {
  const eol = eolOf(text);
  const lines = linesOf(text);
  const days = findDays(text);
  const own = days.find((d) => d.date === date);
  if (own) {
    const end = sectionEnd(days, own, lines.length);
    let last = -1;
    for (let i = own.line + 1; i < end; i++) if (lines[i]!.trim() !== "") last = i;
    if (last >= 0) return { text, line: last };
    if (own.line + 1 >= lines.length) {
      lines.push("");
      return { text: lines.join(eol), line: own.line + 1 };
    }
    return { text, line: own.line + 1 };
  }
  const older = days.find((d) => d.date < date);
  const heading = dayHeading(date, weekday);
  if (older) {
    const spaced = older.line > 0 && lines[older.line - 1]!.trim() !== "";
    const block = [...(spaced ? [""] : []), heading, "", ""];
    lines.splice(older.line, 0, ...block);
    return { text: lines.join(eol), line: older.line + (spaced ? 1 : 0) + 1 };
  }
  const end = lines[lines.length - 1] === "" ? lines.length - 1 : lines.length;
  const spaced = end > 0 && lines[end - 1]!.trim() !== "";
  const block = [...(spaced ? [""] : []), heading, ""];
  lines.splice(end, 0, ...block);
  return { text: lines.join(eol), line: end + (spaced ? 1 : 0) + 1 };
}

/** The text without the day if that day holds nothing at all; null when it holds anything or is not there. */
export function removeEmptyDay(text: string, date: string): string | null {
  const days = findDays(text);
  const day = days.find((d) => d.date === date);
  if (!day) return null;
  const lines = linesOf(text);
  const end = sectionEnd(days, day, lines.length);
  for (let i = day.line + 1; i < end; i++) if (lines[i]!.trim() !== "") return null;
  const eol = eolOf(text);
  lines.splice(day.line, end - day.line);
  const result = lines.join(eol);
  if (result.trim() === "") return "";
  return text.endsWith("\n") && !result.endsWith("\n") ? result + eol : result;
}

/** Where a note of `fromYear` lies in `toYear`: same class, same file name. Null for a path outside that class folder. */
export function carriedPath(path: string, root: string, fromYear: string, toYear: string, className: string): string | null {
  const prefix = `${root.replace(/\/+$/, "")}/${fromYear}/${className}/`;
  return path.startsWith(prefix) ? `${root.replace(/\/+$/, "")}/${toYear}/${className}/${path.slice(prefix.length)}` : null;
}

/** The folders between a file and the notes folder (deepest first), the ones to look at for removal once the file is gone. Never the notes folder. */
export function foldersBelow(filePath: string, root: string): string[] {
  const base = root.replace(/\/+$/, "");
  if (!filePath.startsWith(`${base}/`)) return [];
  const parts = filePath.slice(base.length + 1).split("/");
  parts.pop();
  const folders: string[] = [];
  for (let i = parts.length; i > 0; i--) folders.push(`${base}/${parts.slice(0, i).join("/")}`);
  return folders;
}

// ── Taking over text ───────────────────────────────────────────────────────

export interface ImportedNote {
  date: string;
  weekday: string;
  /** The line that says where the text comes from. */
  intro: string;
  note: string;
}

/** An old conversation note as a day of its date; text that is already there stays, the old text is added below. */
export function importedText(text: string, { date, weekday, intro, note }: ImportedNote): string {
  const added = addDay(text, date, weekday);
  const eol = eolOf(text);
  const lines = linesOf(added.text);
  const body = linesOf(note.trimEnd());
  if (lines[added.line]!.trim() === "") lines.splice(added.line, 1, intro, ...body);
  else lines.splice(added.line + 1, 0, "", intro, ...body);
  return lines.join(eol);
}

/** A note file copied into the next school year: a line of origin below the head and above the first day, every day unchanged. */
export function carryOver(text: string, originLine: string): string {
  const eol = eolOf(text);
  const lines = linesOf(text);
  lines.splice(headEnd(lines), 0, originLine, "");
  return lines.join(eol);
}

/**
 * The line where the cursor goes when a note is opened: the last text of the newest day (below its heading if that is empty),
 * or the last text of a file without days. Nothing is written.
 */
export function latestDayEnd(text: string): number {
  const lines = linesOf(text);
  const days = findDays(text);
  const newest = days.reduce<Day | null>((best, d) => (best === null || d.date > best.date ? d : best), null);
  const from = newest === null ? headEnd(lines) : newest.line + 1;
  const to = newest === null ? lines.length : sectionEnd(days, newest, lines.length);
  let last = -1;
  for (let i = from; i < to; i++) if (lines[i]!.trim() !== "") last = i;
  if (last >= 0) return last;
  return newest === null ? 0 : Math.min(newest.line + 1, lines.length - 1);
}

/** What Obsidian does with a deleted file, from its setting "trashOption": system trash, its own .trash folder, or gone for good. */
export type TrashKind = "system" | "local" | "none" | "unknown";
export const trashKindOf = (option: unknown): TrashKind => (option === "system" || option === "local" || option === "none" ? option : "unknown");

/** The short weekday for the heading, without the dot some languages add: "Mi", "Wed". */
export function weekdayOf(date: string, locale: string): string {
  const day = new Date(`${date}T12:00:00Z`);
  return new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" }).format(day).replace(/\.$/, "");
}

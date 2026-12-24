import { STUDENT_ID_PATTERN } from "../../src/core/index.js";

const ID_COLUMN = "studentId";
const SEPARATOR = ";";
const HEADER = "studentId;lastName;firstName;email";
/** The column is added only while somebody has a nickname, so files without one stay as they are (and readable by older versions). */
const HEADER_WITH_NICKNAME = `${HEADER};nickname`;
export const NICKNAME_MAX = 30;

/** One student in the key file (personal data, never in the store). */
export interface Person {
  lastName: string;
  firstName: string;
  email?: string;
  /** What the person likes to be called; shown in brackets behind the name where the user chooses. */
  nickname?: string;
}

/** One line of at most NICKNAME_MAX characters: blanks and line breaks become single spaces, ";" (the separator) goes. */
export const cleanNickname = (raw: string): string => raw.replace(/;/g, " ").replace(/\s+/g, " ").trim().slice(0, NICKNAME_MAX).trim();

/** "Anna Lena Beispiel", as in class books and on data sheets. */
export const displayName = (p: Pick<Person, "firstName" | "lastName">): string => `${p.firstName} ${p.lastName}`.trim();

/** "Alexander Beispiel (Alex)": the one place that puts the nickname behind the name; sorting and the sheets use the official name. */
export const shownName = (p: Pick<Person, "firstName" | "lastName" | "nickname">): string => (p.nickname ? `${displayName(p)} (${p.nickname})` : displayName(p));

/** Key for sorting like the class book: last name first. */
export const sortName = (p: Pick<Person, "firstName" | "lastName">): string => `${p.lastName} ${p.firstName}`.trim();

/** "Muster, Ben" as typed; otherwise the last word is the last name ("Ben Karl Muster"). */
export function splitName(full: string): Pick<Person, "firstName" | "lastName"> {
  const clean = full.replace(/\s+/g, " ").trim();
  const comma = clean.indexOf(",");
  if (comma >= 0) return { lastName: clean.slice(0, comma).trim(), firstName: clean.slice(comma + 1).trim() };
  const space = clean.lastIndexOf(" ");
  return space < 0 ? { lastName: clean, firstName: "" } : { lastName: clean.slice(space + 1), firstName: clean.slice(0, space) };
}

/**
 * Key file "studentId;lastName;firstName;email" (docs/data-storage.md). Older files "studentId;name[;email]"
 * stay readable: the full name is split at the last word until it is saved again. Lines without a valid ID
 * or name are skipped; names cannot contain ";" (admin.nameProblem).
 */
export function parseKeyFilePeople(content: string): Map<string, Person> {
  const lines = content.replace(/^\uFEFF/, "").split(/\r?\n/);
  const isSplit = (lines[0] ?? "").split(SEPARATOR).map((c) => c.trim()).includes("lastName");
  const people = new Map<string, Person>();
  for (const line of lines) {
    const cells = line.split(SEPARATOR).map((part) => part.trim());
    const id = cells[0] ?? "";
    if (id === ID_COLUMN || !STUDENT_ID_PATTERN.test(id)) continue;
    const name = isSplit ? { lastName: cells[1] ?? "", firstName: cells[2] ?? "" } : splitName(cells[1] ?? "");
    const email = (isSplit ? cells[3] : cells[2]) ?? "";
    if (displayName(name) === "") continue;
    const nickname = isSplit ? cleanNickname(cells[4] ?? "") : "";
    people.set(id, { ...name, ...(email === "" ? {} : { email }), ...(nickname === "" ? {} : { nickname }) });
  }
  return people;
}

export function formatKeyFile(people: ReadonlyMap<string, Person>): string {
  const nicknameOf = (p: Person) => cleanNickname(p.nickname ?? "");
  const withNickname = [...people.values()].some((p) => nicknameOf(p) !== "");
  const line = ([id, p]: [string, Person]) => [id, p.lastName, p.firstName, p.email ?? "", ...(withNickname ? [nicknameOf(p)] : [])].join(SEPARATOR);
  return [withNickname ? HEADER_WITH_NICKNAME : HEADER, ...[...people].map(line)].join("\n") + "\n";
}

/** Shown names, "Vorname Nachname". */
export const parseKeyFile = (content: string): Map<string, string> =>
  new Map([...parseKeyFilePeople(content)].map(([id, p]) => [id, displayName(p)]));

/** E-mail addresses, for later use (e.g. sending grade sheets); empty ones are left out. */
export const parseKeyFileEmails = (content: string): Map<string, string> =>
  new Map([...parseKeyFilePeople(content)].flatMap(([id, p]) => (p.email ? [[id, p.email] as const] : [])));

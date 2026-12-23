import { STUDENT_ID_PATTERN } from "../../src/core/index.js";

const ID_COLUMN = "studentId";
const SEPARATOR = ";";
const HEADER = "studentId;lastName;firstName;email";

/** One student in the key file (personal data, never in the store). */
export interface Person {
  lastName: string;
  firstName: string;
  email?: string;
}

/** "Anna Lena Beispiel", as in class books and on data sheets. */
export const displayName = (p: Pick<Person, "firstName" | "lastName">): string => `${p.firstName} ${p.lastName}`.trim();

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
    people.set(id, { ...name, ...(email === "" ? {} : { email }) });
  }
  return people;
}

export const formatKeyFile = (people: ReadonlyMap<string, Person>): string =>
  [HEADER, ...[...people].map(([id, p]) => [id, p.lastName, p.firstName, p.email ?? ""].join(SEPARATOR))].join("\n") + "\n";

/** Shown names, "Vorname Nachname". */
export const parseKeyFile = (content: string): Map<string, string> =>
  new Map([...parseKeyFilePeople(content)].map(([id, p]) => [id, displayName(p)]));

/** E-mail addresses, for later use (e.g. sending grade sheets); empty ones are left out. */
export const parseKeyFileEmails = (content: string): Map<string, string> =>
  new Map([...parseKeyFilePeople(content)].flatMap(([id, p]) => (p.email ? [[id, p.email] as const] : [])));

/**
 * Class list from Untis ("Unterricht > Klasse > Berichte > Schüler*innen im Unterricht", CSV).
 * Kept: last and first name, class, entry and leaving date, e-mail address. Gender and phone numbers are never read
 * into any object, so they cannot be stored by mistake.
 */
import { messages, type ClassMember, type StudentIdRegister } from "../../src/core/index.js";
import { nameProblem } from "./admin.js";
import { displayName, type Person } from "./key-file.js";

const text = messages.plugin.admin;

export interface ImportRow {
  line: number;
  lastName: string;
  firstName: string;
  className: string;
  /** ISO dates; null when the column is empty. */
  from: string | null;
  to: string | null;
  email: string | null;
}

/** Column names in the report; alternatives cover other exports with the same content. */
const COLUMNS = {
  lastName: ["Langname", "Nachname", "Name"],
  firstName: ["Vorname"],
  className: ["Klasse"],
  from: ["Eintrittsdatum", "Eintritt"],
  to: ["Austrittsdatum", "Austritt"],
  email: ["E-Mail Adresse", "E-Mail-Adresse", "E-Mail", "Email"],
} as const;
const REQUIRED = ["lastName", "firstName", "className"] as const;
const SEPARATORS = ["\t", ";", ","] as const;
const EMAIL = /^[^\s@;]+@[^\s@;]+\.[^\s@;]+$/;
export const isEmail = (value: string) => EMAIL.test(value);
const GERMAN_DATE = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/;

/** UTF-8 if the bytes are valid UTF-8, otherwise Windows-1252 (older Untis exports); a byte order mark is dropped. */
export function decodeCsv(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/^\uFEFF/, "");
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** Splits one line; quotes may hold the separator ("Ben, Karl"), two quotes are one. */
function cells(line: string, separator: string): string[] {
  const out: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i]!;
    if (quoted) {
      if (char === '"' && line[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"' && cell === "") quoted = true;
    else if (char === separator) {
      out.push(cell.trim());
      cell = "";
    } else cell += char;
  }
  out.push(cell.trim());
  return out;
}

/** The date as ISO text, null if empty, and the text "invalid" if it is no date. */
function isoDate(value: string): string | null {
  if (value === "") return null;
  const match = GERMAN_DATE.exec(value);
  if (!match) return "invalid";
  const [, day, month, year] = match;
  const iso = `${year}-${month!.padStart(2, "0")}-${day!.padStart(2, "0")}`;
  const date = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso ? "invalid" : iso;
}

export function parseUntisCsv(content: string): { rows: ImportRow[]; problems: string[] } {
  const lines = content.replace(/^\uFEFF/, "").split(/\r?\n/);
  const header = lines[0] ?? "";
  const separator = SEPARATORS.find((s) => header.includes(s)) ?? "\t";
  const names = cells(header, separator).map((n) => n.toLocaleLowerCase("de"));
  const index = Object.fromEntries(
    Object.entries(COLUMNS).map(([key, options]) => [key, names.findIndex((n) => options.some((o) => o.toLocaleLowerCase("de") === n))]),
  ) as Record<keyof typeof COLUMNS, number>;
  const missing = REQUIRED.filter((key) => index[key] < 0).map((key) => COLUMNS[key][0]);
  if (missing.length > 0) return { rows: [], problems: [text.importColumnsMissing(missing.join(", "))] };

  const rows: ImportRow[] = [];
  const problems: string[] = [];
  lines.slice(1).forEach((raw, i) => {
    if (raw.trim() === "") return;
    const line = i + 2;
    const parts = cells(raw, separator);
    const get = (key: keyof typeof COLUMNS) => (index[key] < 0 ? "" : (parts[index[key]] ?? ""));
    const [lastName, firstName, className] = [get("lastName"), get("firstName"), get("className")];
    const from = isoDate(get("from"));
    const to = isoDate(get("to"));
    const name = `${firstName} ${lastName}`;
    const problem =
      lastName === "" || firstName === "" ? text.importNameMissing(line)
      : className === "" ? text.importClassMissing(line)
      : from === "invalid" || to === "invalid" ? text.importDateInvalid(line)
      : nameProblem(name) === null ? null
      : `${text.importLine(line)} ${nameProblem(name)}`;
    if (problem) return void problems.push(problem);
    const email = get("email");
    const isEmail = EMAIL.test(email);
    if (email !== "" && !isEmail) problems.push(text.importEmailInvalid(line));
    rows.push({ line, lastName, firstName, className, from, to, email: isEmail ? email : null });
  });
  return { rows, problems };
}

export interface ClassPeople {
  members: readonly ClassMember[];
  people: ReadonlyMap<string, Person>;
}

export interface ImportPlan {
  className: string;
  added: { name: string; firstName: string; lastName: string; from: string | null; to: string | null; email: string | null }[];
  known: { studentId: string; name: string; email: string | null; isEmailChange: boolean }[];
  /** Known students with a leaving date whose membership is still open. */
  leaving: { studentId: string; name: string; to: string }[];
  otherClass: ImportRow[];
}

const key = (name: string) => name.normalize("NFC").replace(/\s+/g, " ").trim().toLocaleLowerCase("de");
export const importName = (row: Pick<ImportRow, "firstName" | "lastName">) => `${row.firstName} ${row.lastName}`.replace(/\s+/g, " ").trim();

/** Who is new, who is known (same name in this class, e-mail filled in), who has left, and lines of other classes. */
export function planImport(rows: readonly ImportRow[], people: ClassPeople, className: string): ImportPlan {
  const nameOf = (id: string) => {
    const person = people.people.get(id);
    return person ? displayName(person) : "";
  };
  const emailOf = (id: string) => people.people.get(id)?.email ?? null;
  const byName = new Map(people.members.map((m) => [key(nameOf(m.studentId)), m]));
  const plan: ImportPlan = { className, added: [], known: [], leaving: [], otherClass: [] };
  for (const row of rows) {
    if (key(row.className) !== key(className)) {
      plan.otherClass.push(row);
      continue;
    }
    const name = importName(row);
    const member = byName.get(key(name));
    if (!member) {
      plan.added.push({ name, firstName: row.firstName, lastName: row.lastName, from: row.from, to: row.to, email: row.email });
      continue;
    }
    const email = row.email ?? emailOf(member.studentId);
    plan.known.push({ studentId: member.studentId, name, email, isEmailChange: email !== emailOf(member.studentId) });
    if (row.to !== null && member.to === undefined && row.to >= member.from) plan.leaving.push({ studentId: member.studentId, name, to: row.to });
  }
  return plan;
}

export interface ImportResult {
  members: ClassMember[];
  register: StudentIdRegister;
  people: Map<string, Person>;
}

/** Writes the plan into class list, register and key file; `ids` are fresh IDs, one per new student. */
export function applyImport(
  plan: ImportPlan,
  people: ClassPeople,
  state: { members: readonly ClassMember[]; register: StudentIdRegister },
  ids: readonly string[],
  today = "",
): ImportResult {
  const all = new Map(people.people);
  const leaving = new Map(plan.leaving.map((l) => [l.studentId, l.to]));
  const members: ClassMember[] = state.members.map((m) => (leaving.has(m.studentId) && m.to === undefined ? { ...m, to: leaving.get(m.studentId)! } : m));
  const register = [...state.register];
  plan.added.forEach((person, i) => {
    const studentId = ids[i]!;
    const from = person.from ?? today;
    all.set(studentId, { lastName: person.lastName, firstName: person.firstName, ...(person.email ? { email: person.email } : {}) });
    members.push({ studentId, from, ...(person.to !== null && person.to >= from ? { to: person.to } : {}) });
    register.push({ studentId, issuedOn: from });
  });
  for (const k of plan.known) if (k.email) all.set(k.studentId, { ...all.get(k.studentId)!, email: k.email });
  return { members, register, people: all };
}

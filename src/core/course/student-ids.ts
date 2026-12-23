import { messages } from "../messages.js";
import type { StudentIdRegister } from "../schemas/records.js";

/**
 * Two letters, two digits and a check digit (e.g. KX487): inside STUDENT_ID_PATTERN, never derived from a name.
 * The check digit is the weighted sum (weights 1 to 4, letters A=0 … Z=25) modulo 31; only sums below 10 are
 * used, so roughly 21 800 IDs exist. Because 31 is prime and larger than every difference of two signs, every
 * single wrong sign and every swap of two neighbours gives a wrong check digit.
 */
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const DIGIT_COUNT = 2;
const NUMBER_RANGE = 10 ** DIGIT_COUNT;
const CHECK_MODULUS = 31;
const CHECK_LIMIT = 10;
const ID_FORM = /^([A-Z]{2}[0-9]{2})([0-9])$/;
/** Stops a broken random source from looping forever. */
const MAX_ATTEMPTS_PER_ID = 1000;

/** A function returning numbers in [0, 1), e.g. Math.random; the core itself has no randomness. */
export type RandomSource = () => number;

function pick(random: RandomSource, size: number): number {
  const value = random();
  if (!(value >= 0 && value < 1)) throw new RangeError(messages.errors.invalidRandomSource());
  return Math.floor(value * size);
}

const valueOf = (sign: string) => (/[A-Z]/.test(sign) ? LETTERS.indexOf(sign) : Number(sign));

function checkSum(base: string): number {
  return [...base].reduce((sum, sign, i) => sum + (i + 1) * valueOf(sign), 0) % CHECK_MODULUS;
}

/** True for IDs of the form two letters, two digits and the right check digit. */
export function hasValidCheckDigit(id: string): boolean {
  const match = ID_FORM.exec(id);
  return match !== null && checkSum(match[1]!) === Number(match[2]);
}

/** A random ID, or null when the drawn base has no single-digit check digit (then the caller draws again). */
function drawId(random: RandomSource): string | null {
  const first = LETTERS[pick(random, LETTERS.length)]!;
  const second = LETTERS[pick(random, LETTERS.length)]!;
  const base = `${first}${second}${String(pick(random, NUMBER_RANGE)).padStart(DIGIT_COUNT, "0")}`;
  const check = checkSum(base);
  return check < CHECK_LIMIT ? `${base}${check}` : null;
}

/** N2: `count` new random student IDs that differ from each other and from `taken`. */
export function createStudentIds(count: number, taken: readonly string[], random: RandomSource): string[] {
  const used = new Set(taken);
  const created: string[] = [];
  while (created.length < count) {
    let id = drawId(random);
    for (let attempt = 1; id === null || used.has(id); attempt++) {
      if (attempt >= MAX_ATTEMPTS_PER_ID) throw new RangeError(messages.errors.noFreeStudentId());
      id = drawId(random);
    }
    used.add(id);
    created.push(id);
  }
  return created;
}

export const REGISTER_FILE = "student-ids.json";

export interface StudentIdUse {
  studentId: string;
  /** File that uses the ID, for the message. */
  where: string;
}

export interface StudentIdProblem {
  studentId: string;
  kind: "checkDigit" | "notRegistered";
  where: string;
}

/** Registered IDs need a valid check digit; every ID in use must be registered. */
export function checkStudentIds(register: StudentIdRegister, uses: readonly StudentIdUse[]): StudentIdProblem[] {
  const registered = new Set(register.map((r) => r.studentId));
  const badDigits = register
    .filter((r) => !hasValidCheckDigit(r.studentId))
    .map((r): StudentIdProblem => ({ studentId: r.studentId, kind: "checkDigit", where: REGISTER_FILE }));
  const missing = uses
    .filter((u, i) => !registered.has(u.studentId) && uses.findIndex((v) => v.studentId === u.studentId) === i)
    .map((u): StudentIdProblem => ({ studentId: u.studentId, kind: "notRegistered", where: u.where }));
  return [...badDigits, ...missing];
}

/** Every ID a new one must differ from: registered, in use anywhere, or in the key file. */
export const takenStudentIds = (register: StudentIdRegister, inUse: readonly string[], inKeyFile: readonly string[]): string[] => [
  ...new Set([...register.map((r) => r.studentId), ...inUse, ...inKeyFile]),
];

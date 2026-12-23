import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { checkStudentIds, createStudentIds, hasValidCheckDigit, STUDENT_ID_PATTERN, studentIdRegisterSchema, takenStudentIds } from "../../src/core/index.js";

/** Deterministic stand-in for a random source: cycles through the given numbers in [0, 1). */
const sequence = (...values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length]!;
};

describe("random student IDs (N2)", () => {
  it("creates IDs of two letters and three digits that fit the pattern", () => {
    const ids = createStudentIds(30, [], Math.random);
    expect(ids).toHaveLength(30);
    expect(ids.every((id) => /^[A-Z]{2}[0-9]{3}$/.test(id) && STUDENT_ID_PATTERN.test(id))).toBe(true);
  });

  it("ends every new ID with a check digit", () => {
    expect(createStudentIds(200, [], Math.random).every(hasValidCheckDigit)).toBe(true);
  });

  it("notices every single wrong character and every swap of two neighbours", () => {
    const signs = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    for (const id of createStudentIds(150, [], Math.random)) {
      for (let i = 0; i < id.length; i++) {
        for (const sign of signs) {
          const typo = id.slice(0, i) + sign + id.slice(i + 1);
          if (typo !== id) expect(hasValidCheckDigit(typo), `${id} → ${typo}`).toBe(false);
        }
        const swapped = id.slice(0, i) + id[i + 1] + id[i] + id.slice(i + 2);
        if (i < id.length - 1 && swapped !== id) expect(hasValidCheckDigit(swapped), `${id} → ${swapped}`).toBe(false);
      }
    }
  });

  it("rejects IDs of another form", () => {
    expect(hasValidCheckDigit("AB12")).toBe(false);
    expect(hasValidCheckDigit("ab120")).toBe(false);
    expect(hasValidCheckDigit("A1234")).toBe(false);
  });

  it("never repeats an ID and never reuses a taken one", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 200 }), fc.integer(), (count, seed) => {
        let state = seed >>> 0;
        const random = () => ((state = (state * 1664525 + 1013904223) >>> 0) / 2 ** 32);
        const taken = createStudentIds(20, [], random);
        const ids = createStudentIds(count, taken, random);
        expect(new Set([...taken, ...ids]).size).toBe(taken.length + count);
      }),
      { numRuns: 50 },
    );
  });

  it("depends only on the random source, so the same source gives the same IDs", () => {
    const source = () => {
      let state = 42;
      return () => ((state = (state * 1664525 + 1013904223) >>> 0) / 2 ** 32);
    };
    const ids = createStudentIds(3, [], source());
    expect(ids).toEqual(createStudentIds(3, [], source()));
    expect(ids[0]).toMatch(/^[A-Z]{2}[0-9]{3}$/);
  });

  it("draws again when it hits a taken ID", () => {
    // 0 → "AA000" every time until the source moves on.
    const [id] = createStudentIds(1, ["AA000"], sequence(0, 0, 0, 0, 0, 0.5, 0.5, 0.5, 0.5, 0.5));
    expect(id).not.toBe("AA000");
  });

  it("refuses a random source outside [0, 1)", () => {
    expect(() => createStudentIds(1, [], () => 1)).toThrow();
  });
});

describe("register of all student IDs ever issued (N2)", () => {
  const [a, b, c] = createStudentIds(3, [], Math.random) as [string, string, string];
  const register = [{ studentId: a, issuedOn: "2026-08-01" }, { studentId: b, issuedOn: "2026-08-01" }];

  it("accepts a list without names and refuses an ID twice", () => {
    expect(studentIdRegisterSchema.safeParse(register).success).toBe(true);
    expect(studentIdRegisterSchema.safeParse([...register, register[0]]).success).toBe(false);
    expect(studentIdRegisterSchema.safeParse([{ studentId: a, issuedOn: "2026-08-01", name: "x" }]).success).toBe(false);
  });

  it("finds IDs that are used but not registered, and registered IDs with a wrong check digit", () => {
    const wrong = `${a.slice(0, 4)}${(Number(a[4]) + 1) % 10}`;
    const problems = checkStudentIds([...register, { studentId: wrong, issuedOn: "2026-08-01" }], [
      { studentId: a, where: "classes/AX23/members.json" },
      { studentId: c, where: "classes/AX23/members.json" },
    ]);
    expect(problems).toEqual([
      { studentId: wrong, kind: "checkDigit", where: "student-ids.json" },
      { studentId: c, kind: "notRegistered", where: "classes/AX23/members.json" },
    ]);
    expect(checkStudentIds(register, [{ studentId: b, where: "x" }])).toEqual([]);
  });

  it("gives all IDs a new one must avoid: registered, in use and in the key file", () => {
    expect(takenStudentIds(register, [c], ["KX487"]).sort()).toEqual([a, b, c, "KX487"].sort());
  });
});

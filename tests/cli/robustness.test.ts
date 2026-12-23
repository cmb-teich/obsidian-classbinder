import { cpSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { EXIT, run } from "../../src/cli/main.js";
import { temporaryFolder } from "../support/temporary.js";

/**
 * T-EIN robustness: whatever a file contains, the CLI answers with exit 0 or 1 and a German message
 * naming the file; it never crashes (exit 2) and never writes a partial result.
 */

const DUMMY = "fixtures/dummy";
const COURSE_ID = "AX23-D";
const FUZZ_RUNS = { numRuns: 150 };
const INPUT_FILES = ["settings.json", "courses.json", "entries.json", "manual-grades.json", "previous-grades.json"] as const;

type Json = Record<string, unknown>;

function copyOfDummy(): string {
  const folder = temporaryFolder("classbinder-robust-");
  cpSync(DUMMY, folder, { recursive: true });
  return folder;
}

function calculate(data: string) {
  const out = join(data, "out");
  let stderr = "";
  const code = run(["calculate", "--data", data, "--course", COURSE_ID, "--out", out], {
    stdout: () => undefined,
    stderr: (t) => void (stderr += t),
  });
  return { code, stderr, wroteResult: existsSync(join(out, "result.json")) };
}

function withFile(file: string, change: (content: Json) => unknown): string {
  const data = copyOfDummy();
  const content = JSON.parse(readFileSync(join(data, file), "utf8"));
  const changed = change(content);
  writeFileSync(join(data, file), typeof changed === "string" ? changed : JSON.stringify(changed));
  return data;
}

/** Either a clean run, or an input error that names the file and writes nothing. */
function expectHandled(data: string, file: string) {
  const r = calculate(data);
  expect([EXIT.ok, EXIT.input]).toContain(r.code);
  if (r.code === EXIT.input) {
    expect(r.stderr).toContain(file);
    expect(r.wroteResult).toBe(false);
  }
  return r;
}

const ENTRY_FIELDS = ["id", "studentId", "courseId", "categoryId", "scale", "value", "max", "weight", "status", "term", "gradeKeyId", "origin"];

describe("T-EIN fuzzing: random values never crash the CLI", () => {
  it("any value in any field of an entry", () => {
    fc.assert(
      fc.property(fc.nat(), fc.constantFrom(...ENTRY_FIELDS), fc.jsonValue(), (pick, field, value) => {
        const data = withFile("entries.json", (file) => {
          const entries = file.entries as Json[];
          entries[pick % entries.length]![field] = value;
          return file;
        });
        expectHandled(data, "entries.json");
      }),
      FUZZ_RUNS,
    );
  });

  it.each(INPUT_FILES)("any JSON document as %s", (file) => {
    fc.assert(
      fc.property(fc.jsonValue(), (document) => {
        expectHandled(withFile(file, () => document), file);
      }),
      { numRuns: 60 },
    );
  });

  it("any value in a field of a manual or previous grade", () => {
    const targets = [
      ["manual-grades.json", ["studentId", "courseId", "term", "level", "grade", "reason", "setOn"]],
      ["previous-grades.json", ["studentId", "suggested", "manual"]],
    ] as const;
    fc.assert(
      fc.property(fc.constantFrom(...targets), fc.nat(), fc.jsonValue(), (target, pick, value) => {
        const [file, fields] = target;
        const field = fields[pick % fields.length]!;
        expectHandled(withFile(file, (list) => ((list as unknown as Json[])[0]![field] = value, list)), file);
      }),
      FUZZ_RUNS,
    );
  });

  it("any value in a field of the default profile", () => {
    const fields = ["name", "gradeKeyId", "allowsDecimalGrades", "categories", "previousTerm", "rounding"];
    fc.assert(
      fc.property(fc.constantFrom(...fields), fc.jsonValue(), (field, value) => {
        expectHandled(withFile("settings.json", (s) => ((s.defaults as Json)[field] = value, s)), "settings.json");
      }),
      FUZZ_RUNS,
    );
  });
});

describe("T-EIN single cases not covered elsewhere", () => {
  const firstManual = (change: Json) => (list: Json) => [{ ...(list as unknown as Json[])[0], ...change }];
  it.each([
    ["entries.json", "entry of an unknown course", (f: Json) => ((f.entries as Json[])[0]!.courseId = "ZZ99-XX", f)],
    ["entries.json", "points without maximum", (f: Json) => ((f.entries as Json[])[1]!.max = undefined, f)],
    ["entries.json", "entry weight 0", (f: Json) => ((f.entries as Json[])[0]!.weight = 0, f)],
    ["entries.json", "unknown status", (f: Json) => ((f.entries as Json[])[0]!.status = "graded?", f)],
    ["entries.json", "free text field", (f: Json) => ((f.entries as Json[])[0]!.comment = "war krank", f)],
    ["manual-grades.json", "manual grade 2.5", firstManual({ grade: 2.5 })],
    ["manual-grades.json", "manual grade 7", firstManual({ grade: 7 })],
    ["manual-grades.json", "reason over 200 characters", firstManual({ reason: "x".repeat(201) })],
    ["manual-grades.json", "two manual grades on one level", (l: Json) => [...(l as unknown as Json[]), (l as unknown as Json[])[0]]],
    ["previous-grades.json", "previous grade 7", (l: Json) => [{ studentId: "S01", suggested: 7 }, ...(l as unknown as Json[]).slice(1)]],
    ["courses.json", "track that does not fit the profile (E06)", (f: Json) => ((f.courses as Json[])[0]!.profileId = "track-a", f)],
    // Found by fuzzing: an object with a "toString" key could not be turned into text for the message.
    ["manual-grades.json", "student id that is an object with a toString key", firstManual({ studentId: { toString: {} } })],
    ["entries.json", "entry id that is an object with a toString key", (f: Json) => ((f.entries as Json[])[0]!.id = { toString: {} }, f)],
    ["settings.json", "typo in a course patch", (s: Json) => ({ ...s, courses: { [COURSE_ID]: { rouding: {} } } })],
  ])("%s: %s is an input error", (file, _name, change) => {
    const r = calculate(withFile(file, change as (c: Json) => unknown));
    expect(r.code).toBe(EXIT.input);
    expect(r.stderr).toContain(file);
    expect(r.wroteResult).toBe(false);
  });

  it("an empty category list is reported in settings.json, not in entries.json", () => {
    const r = calculate(withFile("settings.json", (s) => ((s.defaults as Json).categories = [], s)));
    expect(r.code).toBe(EXIT.input);
    expect(r.stderr).toContain("settings.json");
    expect(r.stderr).toContain("categories");
  });

  it("a file with a byte order mark is read or rejected cleanly", () => {
    const data = copyOfDummy();
    const path = join(data, "entries.json");
    writeFileSync(path, "\uFEFF" + readFileSync(path, "utf8"));
    expectHandled(data, "entries.json");
  });

  it("calculates a large course (24 students, 6000 entries) quickly and exactly", () => {
    const data = withFile("entries.json", (f) => {
      const entries = Array.from({ length: 6000 }, (_, i) => ({
        id: `e${i + 1}`, studentId: `S${String((i % 24) + 1).padStart(2, "0")}`, courseId: COURSE_ID,
        categoryId: "participation", scale: "grade", value: i % 48 < 24 ? 2 : 3,
      }));
      return { ...f, entries };
    });
    const started = performance.now();
    expect(calculate(data).code).toBe(EXIT.ok);
    expect(performance.now() - started).toBeLessThan(5000);
    const report = JSON.parse(readFileSync(join(data, "out", "result.json"), "utf8"));
    const s01 = report.students.find((s: Json) => s.studentId === "S01");
    expect(s01.currentAverage.exact).toBe("5/2");
  });
});

import { checkAll } from "../support/table.js";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EXIT, run } from "../../src/cli/main.js";
import { temporaryFolder } from "../support/temporary.js";

/**
 * T-GEG: the CLI must reproduce every result of the independent Python reference
 * (scripts/crosscheck.py, written from the grading rules without reading src/core).
 * Regenerate the fixture with `python3 scripts/crosscheck.py`.
 */

const MIN_STUDENT_CASES = 500;
const NOT_COUNTED_WEIGHT = "0";

interface ExpectedCategory {
  value: string | null;
  effectiveWeight: string;
  isManual: boolean;
}

interface ExpectedStudent {
  studentId: string;
  categories: Record<string, ExpectedCategory>;
  currentAverage: string | null;
  previousGrade: number | null;
  previousPath: string;
  total: string | null;
  decimalGrade: string | null;
  suggestedGrade: number | null;
  manualGrade: number | null;
  finalGrade: number | null;
  hints: string[];
  origins: Record<string, string>;
}

interface Dataset {
  seed: number;
  /** The switch “exactly x,5 counts to the better grade” of the key of the course. */
  halfToBetter: boolean;
  course: { id: string; gradeKeyId: string };
  settings: unknown;
  courses: unknown;
  entries: unknown;
  manualGrades: unknown;
  previousGrades: unknown;
  expected: ExpectedStudent[];
  expectedCourseHints: string[];
}

type Exact = { exact: string } | null;
type Hint = { code: string };
// Shape of result.json as far as the cross-check compares it.
interface ReportStudent {
  studentId: string;
  categories: { categoryId: string; value: Exact; effectiveWeight: Exact; isManual: boolean }[];
  currentAverage: Exact;
  previousTerm: { grade: number; path: string } | null;
  total: Exact;
  decimalGrade: string | null;
  suggestedGrade: number | null;
  manualGrade: number | null;
  finalGrade: number | null;
  hints: Hint[];
  origins: Record<string, string>;
}

const fixture: { datasets: Dataset[] } = JSON.parse(readFileSync("fixtures/crosscheck/random.json", "utf8"));

function writeInput(dataset: Dataset): string {
  const folder = temporaryFolder("classbinder-crosscheck-");
  const files: Record<string, unknown> = {
    "settings.json": dataset.settings,
    "courses.json": dataset.courses,
    "entries.json": dataset.entries,
    "manual-grades.json": dataset.manualGrades,
    "previous-grades.json": dataset.previousGrades,
  };
  for (const [name, content] of Object.entries(files)) writeFileSync(join(folder, name), JSON.stringify(content));
  // The shipped keys, the one of the course with the switch the dataset was calculated with.
  const keys = join(folder, "keys");
  mkdirSync(keys);
  for (const name of readdirSync("fixtures/grade-keys")) {
    const key = JSON.parse(readFileSync(join("fixtures/grade-keys", name), "utf8")) as { id: string };
    writeFileSync(join(keys, name), JSON.stringify(key.id === dataset.course.gradeKeyId ? { ...key, halfToBetter: dataset.halfToBetter } : key));
  }
  return folder;
}

const hintCodes = (hints: Hint[]) => [...new Set(hints.map((h) => h.code))].sort();

function calculate(dataset: Dataset): { code: number; stderr: string; students: ReportStudent[]; hints: Hint[] } {
  const data = writeInput(dataset);
  const out = join(data, "out");
  let stderr = "";
  const code = run(["calculate", "--data", data, "--course", dataset.course.id, "--out", out, "--grade-keys", join(data, "keys")], {
    stdout: () => undefined,
    stderr: (text) => void (stderr += text),
  });
  const report = code === EXIT.ok ? JSON.parse(readFileSync(join(out, "result.json"), "utf8")) : { students: [], hints: [] };
  return { code, stderr, students: report.students, hints: report.hints };
}

const exactOf = (value: Exact) => value?.exact ?? null;

/** Brings one result.json student into the shape the Python reference writes. */
function comparable(student: ReportStudent): ExpectedStudent {
  return {
    studentId: student.studentId,
    categories: Object.fromEntries(
      student.categories.map((c) => [
        c.categoryId,
        { value: exactOf(c.value), effectiveWeight: exactOf(c.effectiveWeight) ?? NOT_COUNTED_WEIGHT, isManual: c.isManual },
      ]),
    ),
    currentAverage: exactOf(student.currentAverage),
    previousGrade: student.previousTerm?.grade ?? null,
    previousPath: student.previousTerm?.path ?? "none",
    total: exactOf(student.total),
    decimalGrade: student.decimalGrade,
    suggestedGrade: student.suggestedGrade,
    manualGrade: student.manualGrade,
    finalGrade: student.finalGrade,
    hints: hintCodes(student.hints),
    origins: Object.fromEntries(Object.entries(student.origins).filter(([, level]) => level !== "default").sort()),
  };
}

describe("T-GEG cross-check against the independent Python reference", () => {
  it(`covers at least ${MIN_STUDENT_CASES} random student cases`, () => {
    const cases = fixture.datasets.reduce((sum, d) => sum + d.expected.length, 0);
    expect(cases).toBeGreaterThanOrEqual(MIN_STUDENT_CASES);
  });

  it("has datasets with the switch on and off", () => {
    expect(new Set(fixture.datasets.map((d) => d.halfToBetter))).toEqual(new Set([true, false]));
  });

  it("every dataset matches the Python reference exactly (grades, totals, weights, hints, origins)", () => {
    const failures = checkAll(fixture.datasets, (d) => `dataset seed ${d.seed}`, (dataset) => {
      const result = calculate(dataset);
      expect(result.stderr).toBe("");
      expect(result.code).toBe(EXIT.ok);
      const students = result.students.map(comparable);
      const wrong = students.findIndex((s, i) => JSON.stringify(s) !== JSON.stringify(dataset.expected[i]));
      if (wrong >= 0 || students.length !== dataset.expected.length) throw new Error(`student ${dataset.expected[wrong]?.studentId ?? "count"}: ${JSON.stringify(students[wrong])} instead of ${JSON.stringify(dataset.expected[wrong])}`);
      expect(hintCodes(result.hints)).toEqual(dataset.expectedCourseHints);
    });
    expect(failures).toEqual([]);
  });
});

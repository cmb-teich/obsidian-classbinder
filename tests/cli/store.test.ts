import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EXIT, run } from "../../src/cli/main.js";
import { temporaryFolder } from "../support/temporary.js";

/** N2: the CLI reads a data store with one folder per course (docs/data-storage.md). */

const STORE = "fixtures/store";

function cli(...argv: string[]) {
  let stdout = "";
  let stderr = "";
  const code = run(argv, { stdout: (t) => void (stdout += t), stderr: (t) => void (stderr += t) });
  return { code, stdout, stderr };
}

const temporary = () => temporaryFolder("classbinder-store-");

function calculate(store: string, courseId: string) {
  const out = temporary();
  const result = cli("calculate", "--store", store, "--course", courseId, "--out", out);
  const report = result.code === EXIT.ok ? JSON.parse(readFileSync(join(out, "result.json"), "utf8")) : null;
  return { ...result, report };
}

describe("CLI with a data store", () => {
  it("calculates each course from its own folder", () => {
    const ax23 = calculate(STORE, "AX23-D");
    const by25 = calculate(STORE, "BY25-M");
    expect([ax23.code, by25.code]).toEqual([EXIT.ok, EXIT.ok]);
    expect(ax23.report.students).toHaveLength(24);
    expect(by25.report.students).toHaveLength(20);
  });

  it("shares the class list between subjects unless a course has its own list", () => {
    const mi = calculate(STORE, "AX23-D");
    const support = calculate(STORE, "AX23-E");
    expect(support.code).toBe(EXIT.ok);
    const ids = (r: typeof mi) => r.report.students.map((s: { studentId: string }) => s.studentId);
    expect(ids(support).length).toBeLessThan(ids(mi).length);
    expect(ids(support).every((id: string) => ids(mi).includes(id))).toBe(true);
  });

  it("names the class list when it is broken", () => {
    const store = temporary();
    cpSync(STORE, store, { recursive: true });
    writeFileSync(join(store, "classes", "AX23", "members.json"), '[{"studentId":"AB123"}]');
    const r = cli("check", "--store", store, "--course", "AX23-D");
    expect(r.code).toBe(EXIT.input);
    expect(r.stderr).toContain(join(store, "classes", "AX23", "members.json"));
  });

  it("lists a member without grades as a row without a final grade", () => {
    const { report } = calculate(STORE, "BY25-M");
    expect(report.students.filter((s: { finalGrade: number | null }) => s.finalGrade === null)).toHaveLength(1);
  });

  it("prefers the grade keys of the store over the shipped ones", () => {
    const store = temporary();
    cpSync(STORE, store, { recursive: true });
    mkdirSync(join(store, "grade-keys"));
    const r = calculate(store, "AX23-D");
    expect(r.code).toBe(EXIT.input);
    expect(r.stderr).toContain("anlage-b-c");
  });

  it("names the missing course folder", () => {
    const store = temporary();
    cpSync(STORE, store, { recursive: true });
    writeFileSync(join(store, "courses", "AX23-D", "entries.json"), "");
    const r = cli("check", "--store", store, "--course", "AX23-D");
    expect(r.code).toBe(EXIT.input);
    expect(r.stderr).toContain(join(store, "courses", "AX23-D", "entries.json"));
  });

  it.each([
    ["a course ID that is not a folder name", ["check", "--store", STORE, "--course", "../AX23-D"], "--course"],
    ["store and data folder at once", ["check", "--store", STORE, "--data", "fixtures/dummy", "--course", "AX23-D"], "--store"],
  ])("rejects %s", (_name, argv, text) => {
    const r = cli(...argv);
    expect(r.code).toBe(EXIT.input);
    expect(r.stderr).toContain(text);
  });
});

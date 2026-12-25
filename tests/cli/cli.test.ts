import { cpSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EXIT, run } from "../../src/cli/main.js";
import { jsonReportSchema, STUDENT_ID_PATTERN } from "../../src/core/index.js";
import { temporaryFolder as temporary } from "../support/temporary.js";

const DUMMY = "fixtures/dummy";
const COURSE = ["--course", "AX23-D"];

const temporaryFolder = () => temporary("classbinder-");

function cli(...argv: string[]) {
  let stdout = "";
  let stderr = "";
  const code = run(argv, { stdout: (t) => void (stdout += t), stderr: (t) => void (stderr += t) });
  return { code, stdout, stderr };
}

/** Copy of the dummy data with a changed entries.json. */
function dataWith(entries: (file: { entries: Record<string, unknown>[] }) => unknown): string {
  const folder = temporaryFolder();
  cpSync(DUMMY, folder, { recursive: true });
  const file = JSON.parse(readFileSync(join(folder, "entries.json"), "utf8"));
  const changed = entries(file);
  writeFileSync(join(folder, "entries.json"), typeof changed === "string" ? changed : JSON.stringify(changed));
  return folder;
}

const changeEntry = (id: string, change: Record<string, unknown>) => (file: { entries: Record<string, unknown>[] }) => {
  file.entries = file.entries.map((e) => (e.id === id ? { ...e, ...change } : e));
  return file;
};

describe("CLI calculate", () => {
  const out = temporaryFolder();
  const result = cli("calculate", "--data", DUMMY, ...COURSE, "--out", out);
  const markdown = readFileSync(join(out, "result.md"), "utf8");
  const json = readFileSync(join(out, "result.json"), "utf8");

  it("exits with 0 and names the written files", () => {
    expect(result).toMatchObject({ code: EXIT.ok, stderr: "" });
    expect(result.stdout).toContain("24 Schüler");
    expect(result.stdout).toContain(join(out, "result.md"));
  });
  it("writes a valid result.json for all 24 students", () => {
    const report = jsonReportSchema.parse(JSON.parse(json));
    expect(report.students).toHaveLength(24);
  });
  it("uses the previous term, a manual previous grade and the manual overall grade", () => {
    const report = jsonReportSchema.parse(JSON.parse(json));
    const byId = (id: string) => report.students.find((s) => s.studentId === id)!;
    expect(byId("S04").previousTerm?.grade).toBe(2);
    expect(byId("S07").previousTerm).toBeNull();
    expect([byId("S05").manualGrade, byId("S05").finalGrade]).toEqual([2, 2]);
  });
  it("writes a Markdown row and a derivation for every student, IDs only", () => {
    const rows = markdown.split("\n").filter((l) => /^\| S\d\d /.test(l));
    expect(rows).toHaveLength(24);
    expect(rows.every((r) => STUDENT_ID_PATTERN.test(r.slice(2, 5)))).toBe(true);
    expect(markdown.match(/^### S\d\d$/gm)).toHaveLength(24);
  });
  it("writes the same bytes on a second run", () => {
    const again = temporaryFolder();
    cli("calculate", "--data", DUMMY, ...COURSE, "--out", again);
    expect(readFileSync(join(again, "result.md"), "utf8")).toBe(markdown);
    expect(readFileSync(join(again, "result.json"), "utf8")).toBe(json);
  });
});

describe("CLI check and explain", () => {
  it("checks without writing anything", () => {
    const out = join(temporaryFolder(), "result");
    const r = cli("check", "--data", DUMMY, ...COURSE, "--out", out);
    expect(r.code).toBe(EXIT.ok);
    expect(r.stdout).toContain("Alle Dateien sind gültig");
    expect(existsSync(out)).toBe(false);
  });
  it("explains one student", () => {
    const r = cli("explain", "--data", DUMMY, ...COURSE, "--student", "S07");
    expect(r.code).toBe(EXIT.ok);
    expect(r.stdout).toMatch(/^Wie kommt die Note von S07/);
    expect(r.stdout).toContain("Vorhalbjahr: abgeschaltet");
  });
  it("shows the help without a command", () => {
    const r = cli();
    expect([r.code, r.stdout]).toEqual([EXIT.ok, expect.stringContaining("Befehle:")]);
  });
});

describe("CLI exit codes", () => {
  it.each([
    ["unknown command", ["rechne", ...COURSE], "Befehl"],
    ["unknown option", ["calculate", "--kurs", "AX23-D"], "Kommandozeile"],
    ["missing course", ["calculate", "--data", DUMMY], "--course"],
    ["missing student", ["explain", "--data", DUMMY, ...COURSE], "--student"],
    ["unknown course", ["check", "--data", DUMMY, "--course", "XY1"], "XY1"],
    ["unknown student", ["explain", "--data", DUMMY, ...COURSE, "--student", "S99"], "S99"],
    ["missing folder", ["check", "--data", "fixtures/missing", ...COURSE], "fehlt"],
  ])("returns 1 for %s", (_name, argv, text) => {
    const r = cli(...argv);
    expect(r.code).toBe(EXIT.input);
    expect(r.stderr).toContain(text);
  });
  it("returns 2 for an internal error", () => {
    const code = run(["check", "--data", DUMMY, ...COURSE], {
      stdout: () => {
        throw new Error("broken output");
      },
      stderr: () => undefined,
    });
    expect(code).toBe(EXIT.internal);
  });
});

describe("T-EIN input errors name file, entry and field", () => {
  it.each([
    ["grade 7", changeEntry("e003", { value: 7 }), "Eintrag e003, Feld value"],
    ["grade 0", changeEntry("e003", { value: 0 }), "Eintrag e003, Feld value"],
    ["text as grade", changeEntry("e003", { value: "gut" }), "Eintrag e003, Feld value"],
    ["null as grade", changeEntry("e003", { value: null }), "Eintrag e003, Feld value"],
    ["negative points", changeEntry("e002", { value: -1 }), "Eintrag e002, Feld value"],
    ["maximum 0", changeEntry("e002", { max: 0 }), "Eintrag e002, Feld max"],
    ["percent 100.1", changeEntry("e001", { value: 100.1 }), "Eintrag e001, Feld value"],
    ["real name as ID", changeEntry("e003", { studentId: "Mustermann" }), "Eintrag e003, Feld studentId: Kürzel passt nicht zum Muster (E01)"],
    ["duplicate ID", changeEntry("e003", { id: "e001" }), "Eintrag e001, Feld id: Doppelte Eintrags-ID (E03)"],
    ["unknown category", changeEntry("e003", { categoryId: "homework" }), "Eintrag e003, Feld categoryId"],
    ["wrong schema version", (f: object) => ({ ...f, schema: 1 }), "Feld schema"],
    ["empty file", () => "", "ist leer"],
    ["invalid JSON", () => "{ schema: 3", "kein gültiges JSON"],
  ])("%s", (_name, change, location) => {
    const data = dataWith(change);
    const r = cli("check", "--data", data, ...COURSE);
    expect(r.code).toBe(EXIT.input);
    expect(r.stderr).toContain(join(data, "entries.json"));
    expect(r.stderr).toContain(location);
  });
});

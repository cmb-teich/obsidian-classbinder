/**
 * Integration test with the real Typst program; skipped where it is missing.
 * The PDF goes to the system temp folder, never into the project: the privacy guard forbids PDFs there.
 */
import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, promises, readdirSync, readFileSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { ALL_SHEET_CONTENTS, buildDataSheet } from "../../plugin/src/data-sheet.js";
import { findTypst, hasTemplate, writeDataSheets, type Environment } from "../../plugin/src/pdf-export.js";
import { loadCourse, loadStore } from "../../plugin/src/store.js";
import { buildTable } from "../../plugin/src/table-model.js";
import { MemoryFiles } from "./memory-files.js";

const work = mkdtempSync(join(tmpdir(), "classbinder-pdf-test-"));
afterAll(() => rmSync(work, { recursive: true, force: true }));

const env: Environment = {
  fs: { existsSync, promises } as unknown as Environment["fs"],
  home: homedir(),
  tmp: work,
  join,
  run: (file, args) => new Promise((resolve, reject) => execFile(file, args, (error, _out, stderr) => (error ? reject(new Error(stderr || error.message)) : resolve()))),
  showInFolder: () => undefined,
};
const hasTypst = findTypst(env, "") !== null;
const EXAMPLE = join(process.cwd(), "docs", "typst-vorlage");
const pageCount = (pdf: Buffer) => (pdf.toString("latin1").match(/\/Type\s*\/Page(?![s\w])/g) ?? []).length;

describe.skipIf(!hasTypst)("plugin: Benotung PDF with an own Typst template", () => {
  it("compiles the example template from the docs with the documented data", async () => {
    const files = MemoryFiles.fromFolder("fixtures/store", "Classbinder");
    const store = await loadStore(files, "Classbinder");
    const data = await loadCourse(files, store, "AX23-D");
    const rows = buildTable(store, data, new Map(), true).rows.slice(0, 3);
    const sheets = rows.map((row) => buildDataSheet(store, data, row, { teacher: "Lehrkraft Beispiel", exportDate: "2027-01-29", contents: ALL_SHEET_CONTENTS }));
    const target = join(work, "out", "Beispielvorlage.pdf");
    expect(hasTemplate(env, EXAMPLE)).toBe(true);

    await writeDataSheets(env, { typstPath: "", templateFolder: EXAMPLE, school: "Beispielschule", language: "de" }, sheets, target);

    expect(pageCount(readFileSync(target))).toBe(3);
  }, 60_000);

  it("names a folder without benotung.typ instead of guessing", async () => {
    await expect(writeDataSheets(env, { typstPath: "", templateFolder: work, school: "", language: "de" }, [], join(work, "x.pdf"))).rejects.toThrow("benotung.typ");
  });
});

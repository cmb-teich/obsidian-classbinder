import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { STUDENT_ID_PATTERN } from "../src/core/index.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const CORE = "src/core/";

const listFiles = (folder: string): string[] =>
  readdirSync(join(ROOT, folder), { withFileTypes: true }).flatMap((e) => {
    if (e.name === "node_modules" || e.name === ".git") return [];
    const path = join(folder, e.name);
    return e.isDirectory() ? listFiles(path) : [path];
  });

/** What git tracks or would track (ignored folders such as out/ can never reach the repository). */
const gitVisibleFiles = (cwd: string): string[] =>
  execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { cwd, encoding: "utf8" })
    .split("\0")
    .filter(Boolean);

const isForbidden = (path: string) => /\.(xlsx|xls|docx|pdf)$/i.test(path);

/** All text values under "studentId" and all keys of a "students" object per course. */
const studentIdsIn = (x: unknown): string[] => {
  if (Array.isArray(x)) return x.flatMap(studentIdsIn);
  if (typeof x !== "object" || x === null) return [];
  return Object.entries(x).flatMap(([key, value]) => {
    if (key === "studentId") return [String(value)];
    // In settings "students" maps course → ID → patch; in result.json it is a list of students.
    if (key !== "students" || Array.isArray(value)) return studentIdsIn(value);
    return Object.values(value as Record<string, object>).flatMap((perCourse) => Object.keys(perCourse));
  });
};

/** IDs in result.md: first cell of every table row below the header, and every "### " heading. */
const studentIdsInMarkdown = (text: string): string[] => {
  const lines = text.split("\n");
  const rows = lines.filter((l) => l.startsWith("| ")).slice(2);
  const cells = rows.map((r) => r.slice(2, r.indexOf(" |")));
  const headings = lines.filter((l) => l.startsWith("### ")).map((l) => l.slice(4));
  return [...cells, ...headings];
};

/** The core may load zod and its own modules, nothing else. */
const foreignImports = (file: string, source: string) =>
  [...source.matchAll(/(?:from\s+|import\s*\(?\s*|require\s*\(\s*)["']([^"']+)["']/g)]
    .map((m) => m[1]!)
    .filter((target) => target !== "zod")
    .filter((target) => !target.startsWith(".") || !normalize(join(dirname(file), target)).startsWith(CORE));

describe("T-SEC privacy guard", () => {
  const all = listFiles(".");

  it("detects violations", () => {
    expect(isForbidden("a/Noten.XLSX")).toBe(true);
    expect(studentIdsIn({ entries: [{ studentId: "Mustermann" }], students: { K: { "Erika M": {} } } })).toEqual([
      "Mustermann", "Erika M",
    ]);
    expect(studentIdsIn({ students: [{ studentId: "Max", origins: {} }] })).toEqual(["Max"]);
    const markdown = "# T\n\n| Kürzel | A |\n| --- | --- |\n| S01 | 2 |\n| Erika | 3 |\n\n### S01\n\n### Max M\n";
    expect(studentIdsInMarkdown(markdown)).toEqual(["S01", "Erika", "S01", "Max M"]);
    const source = 'import { readFileSync } from "node:fs"; require("path"); import x from "../../cli/x.js";';
    expect(foreignImports("src/core/grading/a.ts", source)).toEqual(["node:fs", "path", "../../cli/x.js"]);
  });
  it("finds no spreadsheets or documents in what git tracks or would track", () =>
    expect(gitVisibleFiles(ROOT).filter(isForbidden)).toEqual([]));
  it("still finds a document in an unignored place and one added by force", () => {
    const repo = mkdtempSync(join(tmpdir(), "guard-"));
    try {
      const git = (...args: string[]) => execFileSync("git", args, { cwd: repo, stdio: "pipe" });
      git("init", "-q");
      writeFileSync(join(repo, ".gitignore"), "out/\n");
      mkdirSync(join(repo, "out"));
      mkdirSync(join(repo, "docs"));
      writeFileSync(join(repo, "out/ignored.pdf"), "x");
      expect(gitVisibleFiles(repo).filter(isForbidden)).toEqual([]);
      writeFileSync(join(repo, "docs/open.pdf"), "x");
      expect(gitVisibleFiles(repo).filter(isForbidden)).toEqual(["docs/open.pdf"]);
      git("add", "-f", "out/ignored.pdf");
      expect(gitVisibleFiles(repo).filter(isForbidden).sort()).toEqual(["docs/open.pdf", "out/ignored.pdf"]);
    } finally {
      rmSync(repo, { recursive: true, force: true });
    }
  });
  it("finds only IDs matching the pattern in fixtures/ and out/", () => {
    const jsonFiles = all.filter((p) => /^(fixtures|out)\/.*\.json$/.test(p));
    expect(jsonFiles.length).toBeGreaterThan(0);
    const wrong = jsonFiles.filter((p) =>
      studentIdsIn(JSON.parse(readFileSync(join(ROOT, p), "utf8"))).some((id) => !STUDENT_ID_PATTERN.test(id)),
    );
    expect(wrong).toEqual([]);
  });
  it("finds only IDs matching the pattern in Markdown under out/", () => {
    const wrong = all
      .filter((p) => /^out\/.*\.md$/.test(p))
      .filter((p) => studentIdsInMarkdown(readFileSync(join(ROOT, p), "utf8")).some((id) => !STUDENT_ID_PATTERN.test(id)));
    expect(wrong).toEqual([]);
  });
  it("lets src/core load only zod and its own modules", () => {
    const violations = all
      .filter((p) => p.startsWith(CORE))
      .flatMap((p) => foreignImports(p, readFileSync(join(ROOT, p), "utf8")).map((target) => `${p}: ${target}`));
    expect(violations).toEqual([]);
  });
});

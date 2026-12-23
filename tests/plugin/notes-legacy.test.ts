import { describe, expect, it } from "vitest";
import { legacyImports, legacyKey } from "../../plugin/src/notes-legacy.js";

const courses = [
  { id: "AX23-D", className: "AX23", subject: "D", term: "2026/27-1" },
  { id: "AX23-E", className: "AX23", subject: "E", term: "2026/27-1" },
];
const people = [
  { studentId: "GV390", notes: [{ courseId: "AX23-D", updatedOn: "2026-11-03", text: "Spricht ungern.\nZweite Zeile" }, { courseId: "AX23-E", updatedOn: "2026-11-10", text: "  " }] },
  { studentId: "AB123", notes: [{ courseId: "GONE-IF", updatedOn: "2026-06-01", text: "Kurs gelöscht" }, { courseId: "AX23-E", updatedOn: "2026-12-01", text: "Fleißig" }] },
];

describe("old conversation notes", () => {
  it("plans one import per note that has text and a known course", () => {
    const plan = legacyImports(people, courses as never, [], (c) => `${c.subject} · ${c.term}`);
    expect(plan.map((p) => [p.studentId, p.className, p.term, p.date, p.origin])).toEqual([
      ["GV390", "AX23", "2026/27-1", "2026-11-03", "D · 2026/27-1"],
      ["AB123", "AX23", "2026/27-1", "2026-12-01", "E · 2026/27-1"],
    ]);
    expect(plan[0]!.text).toBe("Spricht ungern.\nZweite Zeile");
  });
  it("does not import a note twice, so the old file can stay and nothing doubles", () => {
    const done = [legacyKey("GV390", "AX23-D")];
    const plan = legacyImports(people, courses as never, done, (c) => c.subject);
    expect(plan.map((p) => p.studentId)).toEqual(["AB123"]);
    expect(legacyImports(people, courses as never, [...done, legacyKey("AB123", "AX23-E")], (c) => c.subject)).toEqual([]);
  });
  it("does not bring a note back after the person note was deleted: taken-over keys are kept, whatever files exist", () => {
    // The plan only looks at the keys, never at the note files, so deleting a note cannot start a second import.
    const done = people.flatMap((p) => p.notes.map((n) => legacyKey(p.studentId, n.courseId)));
    expect(legacyImports(people, courses as never, done, (c) => c.subject)).toEqual([]);
  });
});

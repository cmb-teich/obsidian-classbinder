import { describe, expect, it } from "vitest";
import { noteHistory, notePath } from "../../plugin/src/conversation-notes.js";

const courses = [
  { id: "AX23-D", className: "AX23", subject: "D", term: "2026-27-1" },
  { id: "AX13-D", className: "AX13", subject: "D", term: "2025-26-2" },
];

describe("plugin: conversation notes", () => {
  it("stores the notes of a student under the student ID", () => {
    expect(notePath("Classbinder", "GV390")).toBe("Classbinder/notes/GV390.json");
  });

  it("lists the other notes newest first with class, subject and term", () => {
    const notes = [
      { courseId: "AX13-D", updatedOn: "2026-05-02", text: "alt" },
      { courseId: "AX23-D", updatedOn: "2026-12-22", text: "jetzt" },
      { courseId: "GONE-IF", updatedOn: "2026-06-01", text: "Kurs gelöscht" },
    ];
    const history = noteHistory(notes, "AX23-D", courses as never);
    expect(history.map((h) => h.text)).toEqual(["Kurs gelöscht", "alt"]);
    expect(history[0]!.course).toBe("GONE-IF");
    expect(history[1]!.course).toMatch(/^AX13 · D · /);
  });
});

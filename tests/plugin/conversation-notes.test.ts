import { describe, expect, it } from "vitest";
import { loadNotes, notePath } from "../../plugin/src/conversation-notes.js";

describe("plugin: conversation notes of earlier versions", () => {
  it("are found under the student ID", () => {
    expect(notePath("Classbinder", "GV390")).toBe("Classbinder/notes/GV390.json");
  });

  it("are read from the file, and no file means no notes", async () => {
    const files = { read: async (path: string) => (path.endsWith("GV390.json") ? JSON.stringify([{ courseId: "AX23-D", updatedOn: "2026-12-22", text: "jetzt" }]) : null) };
    expect(await loadNotes(files as never, "Classbinder", "GV390")).toEqual([{ courseId: "AX23-D", updatedOn: "2026-12-22", text: "jetzt" }]);
    expect(await loadNotes(files as never, "Classbinder", "AB123")).toEqual([]);
  });
});

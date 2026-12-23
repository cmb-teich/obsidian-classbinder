import { describe, expect, it } from "vitest";
import { conversationNotesSchema, setConversationNote } from "../../src/core/index.js";

describe("core: conversation notes", () => {
  it("keeps one note per course and drops an emptied note", () => {
    let notes = setConversationNote([], "AX23-D", "Ziele besprechen", "2026-12-22");
    notes = setConversationNote(notes, "CZ24-IF", "Vorbereitung", "2026-12-20");
    notes = setConversationNote(notes, "AX23-D", "Ziele besprochen", "2026-12-23");
    expect(notes).toEqual([
      { courseId: "AX23-D", updatedOn: "2026-12-23", text: "Ziele besprochen" },
      { courseId: "CZ24-IF", updatedOn: "2026-12-20", text: "Vorbereitung" },
    ]);
    expect(setConversationNote(notes, "CZ24-IF", "  ", "2026-12-24").map((n) => n.courseId)).toEqual(["AX23-D"]);
  });

  it("rejects two notes for the same course", () => {
    const note = { courseId: "AX23-D", updatedOn: "2026-12-22", text: "a" };
    expect(conversationNotesSchema.safeParse([note, note]).success).toBe(false);
  });
});

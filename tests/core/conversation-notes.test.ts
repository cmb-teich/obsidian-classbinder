import { describe, expect, it } from "vitest";
import { conversationNotesSchema } from "../../src/core/index.js";

describe("core: conversation notes", () => {
  it("rejects two notes for the same course", () => {
    const note = { courseId: "AX23-D", updatedOn: "2026-12-22", text: "a" };
    expect(conversationNotesSchema.safeParse([note, note]).success).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { conversationData, neighbour } from "../../plugin/src/conversation.js";
import { loadCourse, loadStore } from "../../plugin/src/store.js";
import { MemoryFiles } from "./memory-files.js";

const ROOT = "Classbinder";

async function data(courseId: string, names: ReadonlyMap<string, string>, showNames: boolean) {
  const files = MemoryFiles.fromFolder("fixtures/store", ROOT);
  const store = await loadStore(files, ROOT);
  return conversationData(store, await loadCourse(files, store, courseId), names, showNames);
}

describe("plugin: conversation view", () => {
  it("gives one sheet per student in name order, with remarks for the toggle and the course average apart", async () => {
    const d = await data("AX23-D", new Map(), true);
    expect(d.sheets.length).toBeGreaterThan(5);
    expect(d.sheets.map((s) => s.name)).toEqual([...d.sheets.map((s) => s.name)].sort((a, b) => a.localeCompare(b, "de")));
    expect(d.average.decimal).toMatch(/^\d,\d/);
    expect(d.course).toContain("AX23");
  });

  it("shows only IDs while names are hidden", async () => {
    const someone = (await data("AX23-D", new Map(), true)).sheets[0]!.studentId;
    const d = await data("AX23-D", new Map([[someone, "Testperson Geheim"]]), false);
    expect(d.sheets.find((s) => s.studentId === someone)!.name).toBe(someone);
    expect(JSON.stringify(d.sheets)).not.toContain("Geheim");
  });

  it("works for a course in points", async () => {
    const d = await data("CZ24-IF", new Map(), true);
    expect(d.sheets[0]!.unit).toBe("points");
  });

  it("steps to the neighbour and wraps around", () => {
    const ids = ["A", "B", "C"];
    expect(neighbour(ids, "B", 1)).toBe("C");
    expect(neighbour(ids, "C", 1)).toBe("A");
    expect(neighbour(ids, "A", -1)).toBe("C");
    expect(neighbour(ids, "X", 1)).toBe("A");
  });
});

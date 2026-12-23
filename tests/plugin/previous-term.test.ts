import { describe, expect, it } from "vitest";
import { improvingStudents, setPreviousIncluded } from "../../plugin/src/previous-term.js";
import { buildTable } from "../../plugin/src/table-model.js";
import { loadCourse, loadStore } from "../../plugin/src/store.js";
import { settingsSchema } from "../../src/core/index.js";
import { MemoryFiles } from "./memory-files.js";

async function course() {
  const files = MemoryFiles.fromFolder("fixtures/store", "K");
  const store = await loadStore(files, "K");
  return { store, data: await loadCourse(files, store, "AX23-D") };
}

describe("plugin: previous term per student", () => {
  it("ticks and unticks a student; a patch equal to the course setting disappears", async () => {
    const { store } = await course();
    const on = setPreviousIncluded(store.settings, "AX23-D", "DF628", true);
    expect(on.students["AX23-D"]!["DF628"]).toEqual({ previousTerm: { isActive: true } });
    const off = setPreviousIncluded(on, "AX23-D", "DF628", false);
    expect(off.students["AX23-D"]!["DF628"]).toBeUndefined();
    expect(settingsSchema.safeParse(on).success).toBe(true);
  });

  it("keeps other fields of a student patch", async () => {
    const { store } = await course();
    const withOther = { ...store.settings, students: { "AX23-D": { DF628: { previousTerm: { isLenient: true } } } } };
    expect(setPreviousIncluded(withOther, "AX23-D", "DF628", true).students["AX23-D"]!["DF628"]).toEqual({ previousTerm: { isLenient: true, isActive: true } });
    expect(setPreviousIncluded(withOther, "AX23-D", "DF628", false).students["AX23-D"]!["DF628"]).toEqual({ previousTerm: { isLenient: true } });
  });

  it("names the students whose grade would improve and who are not ticked yet", async () => {
    const { store, data } = await course();
    const table = buildTable(store, data, new Map(), true);
    const ids = improvingStudents(table.rows);
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) {
      const p = table.rows.find((r) => r.studentId === id)!.previousTerm!;
      expect(p).toMatchObject({ isBetter: true, counts: false });
    }
  });
});

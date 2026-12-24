import { describe, expect, it } from "vitest";
import { buildTable } from "../../plugin/src/table-model.js";
import { addAssessment, changeOccasion, occasionTemplate, setOccasionTopic } from "../../plugin/src/grade-book.js";
import { loadCourse, loadStore } from "../../plugin/src/store.js";
import { fieldsOfTopic, topicOfEntry } from "../../plugin/src/topic.js";
import { entriesSchema, type Entries } from "../../src/core/index.js";
import { buildDataSheet, DEFAULT_SHEET_CONTENTS } from "../../plugin/src/data-sheet.js";
import { buildStatistics } from "../../plugin/src/statistics.js";
import { MemoryFiles } from "./memory-files.js";

const ROOT = "Classbinder";
const first = { courseId: "AX23-D", categoryId: "written", occasion: "2026-11-16" };

async function course(autoKind: string | null) {
  const files = MemoryFiles.fromFolder("fixtures/store", ROOT);
  const store = await loadStore(files, ROOT);
  const data = await loadCourse(files, store, "AX23-D");
  const entries: Entries = autoKind === null ? data.entries : { ...data.entries, entries: data.entries.entries.map((e) => (e.categoryId === "written" && e.date === first.occasion ? { ...e, kind: autoKind } : e)) };
  return { store, data, entries };
}

const topicsOf = async (entries: Entries, c: Awaited<ReturnType<typeof course>>) =>
  buildTable(c.store, { ...c.data, entries }, new Map(), true).columns.find((x) => x.id === "written")!.details.map((d) => [d.date, d.topic]);

const type = (entries: Entries, typed: string, autoKind: string) => setOccasionTopic(entries, first, fieldsOfTopic(typed, autoKind));

describe("plugin: addition typed for the first assessment (class test written by the plugin)", () => {
  for (const word of ["Klassenarbeit", "Klausur", "Exam", "Class test"]) {
    it(`shows "${word}" as an addition and keeps the automatic word apart`, async () => {
      const c = await course("Klassenarbeit");
      const named = type(c.entries, word, "Klassenarbeit");
      expect(await topicsOf(named, c)).toEqual([["2026-11-16", word], ["2026-12-14", null]]);
      const stored = named.entries.find((e) => e.date === first.occasion)!;
      expect(stored.kind).toBe("Klassenarbeit");
      expect(stored.addition).toBe(word);
      expect(entriesSchema.safeParse(named).success).toBe(true);
    });
  }

  it("writes an ordinary addition into kind as before, without the new field", async () => {
    const c = await course("Klassenarbeit");
    const named = type(c.entries, "Aufsatz", "Klassenarbeit");
    expect(await topicsOf(named, c)).toEqual([["2026-11-16", "Aufsatz"], ["2026-12-14", null]]);
    expect(named.entries.some((e) => "addition" in e)).toBe(false);
  });

  it("changes, removes and brings back the addition", async () => {
    const c = await course("Klassenarbeit");
    const a = type(c.entries, "Klausur", "Klassenarbeit");
    const changed = type(a, "Aufsatz", "Klassenarbeit");
    expect(changed.entries.some((e) => "addition" in e)).toBe(false);
    expect(await topicsOf(changed, c)).toEqual([["2026-11-16", "Aufsatz"], ["2026-12-14", null]]);
    const removed = type(a, "", "Klassenarbeit");
    expect(await topicsOf(removed, c)).toEqual([["2026-11-16", null], ["2026-12-14", null]]);
    expect(removed.entries.find((e) => e.date === first.occasion)).toMatchObject({ kind: "Klassenarbeit" });
    expect(removed.entries.some((e) => "addition" in e)).toBe(false);
    // Undo is the snapshot before: the old file gives the old display again.
    expect(await topicsOf(a, c)).toEqual([["2026-11-16", "Klausur"], ["2026-12-14", null]]);
  });

  it("survives a new date, a late result and a reload from JSON", async () => {
    const c = await course("Klassenarbeit");
    const named = type(c.entries, "Klausur", "Klassenarbeit");
    const moved = changeOccasion(named, first, { date: "2026-11-17" });
    const at = { ...first, occasion: "2026-11-17" };
    const template = occasionTemplate(moved, at)!;
    expect(template).toMatchObject({ kind: "Klassenarbeit", addition: "Klausur" });
    const late = addAssessment(moved, { ...template, results: new Map([[c.entries.entries[0]!.studentId, 3]]) });
    const reloaded = entriesSchema.parse(JSON.parse(JSON.stringify(late)));
    const rows = reloaded.entries.filter((e) => e.date === "2026-11-17");
    expect(rows.every((e) => e.addition === "Klausur" && e.kind === "Klassenarbeit")).toBe(true);
    expect(rows.length).toBeGreaterThan(1);
  });

  it("reaches the statistics and the PDF after a reload from the files", async () => {
    const c = await course("Klassenarbeit");
    const named = type(c.entries, "Klausur", "Klassenarbeit");
    const files = MemoryFiles.fromFolder("fixtures/store", ROOT);
    await files.write(`${ROOT}/courses/AX23-D/entries.json`, JSON.stringify(named));
    const store = await loadStore(files, ROOT);
    const data = await loadCourse(files, store, "AX23-D");
    const table = buildTable(store, data, new Map(), true);
    const written = buildStatistics(table, "participation").assessments.filter((a) => a.categoryId === "written");
    expect(written.map((a) => topicOfEntry(a))).toEqual(["Klausur", null]);
    const sheet = buildDataSheet(store, data, table.rows[0]!, { teacher: "T", exportDate: "2027-01-29", contents: DEFAULT_SHEET_CONTENTS, courseAverage: "2,97" });
    const item = sheet.categories.find((x) => x.id === "written")!.items.find((i) => i.date.startsWith("16.11"));
    expect(item?.kind).toBe("Klausur");
  });
});

describe("plugin: old data and invisible characters", () => {
  it("shows the word of a kind that an earlier test build marked with a zero-width character", () => {
    expect(topicOfEntry({ kind: "Klausur\u200b" })).toBe("Klausur");
    expect(topicOfEntry({ kind: "Präsentation" })).toBe("Präsentation");
    expect(topicOfEntry({ kind: "Klausur" })).toBeNull();
    expect(topicOfEntry({ kind: "Klassenarbeit", addition: "Klausur" })).toBe("Klausur");
  });

  it("strips invisible and control characters from what is typed and writes it clean", () => {
    expect(fieldsOfTopic("Klau\u200bsur\u2060", "Klassenarbeit")).toEqual({ kind: "Klassenarbeit", addition: "Klausur" });
    expect(fieldsOfTopic("Auf\u200fsatz\n", "")).toEqual({ kind: "Aufsatz" });
    expect(fieldsOfTopic("\u200b ", "Klausur\u200b")).toEqual({ kind: "Klausur" });
  });

  it("writes no automatic word when there is none", () => {
    expect(fieldsOfTopic("Klausur", "")).toEqual({ addition: "Klausur" });
    expect(fieldsOfTopic("", "")).toEqual({});
  });
});

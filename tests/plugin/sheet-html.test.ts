import { describe, expect, it } from "vitest";
import { ALL_SHEET_CONTENTS, buildDataSheet, DEFAULT_SHEET_CONTENTS, type SheetContents } from "../../plugin/src/data-sheet.js";
import { escapeHtml, sheetsHtml, type SheetLook } from "../../plugin/src/sheet-html.js";
import { inLanguage } from "../../src/core/index.js";
import { loadCourse, loadStore } from "../../plugin/src/store.js";
import { buildTable } from "../../plugin/src/table-model.js";
import { MemoryFiles } from "./memory-files.js";

const ROOT = "Classbinder";
const DEFAULT_LOOK: SheetLook = { title: "", school: "", footer: "", signature: true };

async function sheets(contents: SheetContents, name = "Testperson Beispiel") {
  const files = MemoryFiles.fromFolder("fixtures/store", ROOT);
  const store = await loadStore(files, ROOT);
  const data = await loadCourse(files, store, "AX23-D");
  const table = buildTable(store, data, new Map(table0(data).map((id) => [id, name])), true);
  return table.rows.map((row) => buildDataSheet(store, data, row, { teacher: "Lehrkraft Beispiel", exportDate: "2027-01-29", contents, courseAverage: "2,97" }));
}
const table0 = (data: { entries: { entries: { studentId: string }[] } }) => [...new Set(data.entries.entries.map((e) => e.studentId))];

describe("plugin: standard grade sheet as HTML", () => {
  it("escapes every value, so a name cannot add markup", async () => {
    expect(escapeHtml(`<b>"Jörg" & 'Ann'</b>`)).toBe("&lt;b&gt;&quot;Jörg&quot; &amp; &#39;Ann&#39;&lt;/b&gt;");
    const html = sheetsHtml(await sheets(DEFAULT_SHEET_CONTENTS, `<img src=x onerror=alert(1)>`), { ...DEFAULT_LOOK, school: "<script>x</script>", footer: "a & b" });
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(html).toContain("&lt;script&gt;x&lt;/script&gt;");
    expect(html.match(/<script>/g)).toHaveLength(1);
  });

  it("prints one sheet per student with name, class, subject, term and final grade", async () => {
    const all = await sheets(DEFAULT_SHEET_CONTENTS);
    const html = sheetsHtml(all, DEFAULT_LOOK);
    expect(html.match(/<article class="sheet">/g)).toHaveLength(all.length);
    for (const value of ["AX23", "1. Halbjahr 2026/27", "Endnote", "Benotung", "Lehrkraft Beispiel"]) expect(html).toContain(value);
  });

  it("lists the results in one table over the full width, and in two columns only when the list is long", async () => {
    const base = (await sheets({ ...DEFAULT_SHEET_CONTENTS, assessments: true }))[0]!;
    const withEntries = (n: number) => sheetsHtml([{ ...base, entries: Array.from({ length: n }, (_, i) => ({ ...base.entries[0]!, date: `0${(i % 9) + 1}.01.2027` })) }], DEFAULT_LOOK);
    for (const n of [1, 6, 10]) {
      const html = withEntries(n);
      expect(html, `n=${n}`).not.toContain('<div class="columns">');
      expect(html.match(/<table class="entries/g), `n=${n}`).toHaveLength(1);
    }
    for (const n of [11, 40, 120]) {
      const html = withEntries(n);
      expect(html, `n=${n}`).toContain('<div class="columns">');
      expect(html.match(/<table class="entries/g), `n=${n}`).toHaveLength(2);
    }
    expect(withEntries(0)).not.toContain("Alle Leistungen");
  });

  it("leaves out what is not chosen and never a note", async () => {
    const none = { assessments: false, participationTrend: false, calculation: false, remarks: false, courseAverage: false };
    const short = sheetsHtml((await sheets(none)).slice(0, 1), DEFAULT_LOOK);
    expect(short).not.toContain("Verlauf der Mitarbeit");
    expect(short).not.toContain("Alle Leistungen");
    expect(short).not.toContain("<svg");
    const full = sheetsHtml((await sheets(ALL_SHEET_CONTENTS)).slice(0, 1), DEFAULT_LOOK);
    expect(full).toContain("Verlauf der Mitarbeit");
    expect(full).toContain("Alle Leistungen");
    expect(full).toContain("Kursschnitt");
    expect(full).not.toMatch(/notiz/i);
  });

  it("takes title, school, footer and signature from the settings", async () => {
    const one = (await sheets(DEFAULT_SHEET_CONTENTS)).slice(0, 1);
    const own = sheetsHtml(one, { title: "Leistungsstand", school: "Beispielschule", footer: "Bitte unterschrieben zurückgeben.", signature: false });
    expect(own).toContain("<h1>Leistungsstand</h1>");
    expect(own).toContain("Beispielschule");
    expect(own).toContain("Bitte unterschrieben zurückgeben.");
    expect(own).not.toContain("Unterschrift der Lehrkraft");
    const plain = sheetsHtml(one, DEFAULT_LOOK);
    expect(plain).not.toContain('class="head"');
    expect(plain).toContain("Unterschrift der Lehrkraft");
  });

  it("prints in English when chosen, with the grade words still German", async () => {
    const files = MemoryFiles.fromFolder("fixtures/store", ROOT);
    const store = await loadStore(files, ROOT);
    const data = await loadCourse(files, store, "AX23-D");
    const html = inLanguage("en", () => {
      const row = buildTable(store, data, new Map(), true).rows.find((r) => r.final.grade === 3)!;
      const sheet = buildDataSheet(store, data, row, { teacher: "A. Example", exportDate: "2027-01-29", contents: ALL_SHEET_CONTENTS });
      return sheetsHtml([sheet], DEFAULT_LOOK, "en");
    });
    expect(html).toContain('<html lang="en">');
    for (const value of ["Grade sheet", "Final grade", "Participation trend", "All assessments", "Exams", "befriedigend"]) expect(html).toContain(value);
    expect(html).not.toContain("Endnote");
  });
});

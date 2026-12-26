/** Development aid: writes the standard grade sheet as HTML for a few invented cases into out/sheet-cases (not committed). */
import { mkdirSync, writeFileSync } from "node:fs";
import { ALL_SHEET_CONTENTS, buildDataSheet, DEFAULT_SHEET_CONTENTS, type SheetContents } from "../plugin/src/data-sheet.js";
import { sheetsHtml, type SheetLook } from "../plugin/src/sheet-html.js";
import { loadCourse, loadStore } from "../plugin/src/store.js";
import { buildTable } from "../plugin/src/table-model.js";
import { inLanguage } from "../src/core/index.js";

const DEFAULT_LOOK: SheetLook = { title: "", school: "", footer: "", signature: true };
import { MemoryFiles } from "../tests/plugin/memory-files.js";

const NONE: SheetContents = { assessments: false, participationTrend: false, calculation: false, remarks: false, courseAverage: false };

async function sheets(courseId: string, contents: SheetContents, name?: string) {
  const files = MemoryFiles.fromFolder("fixtures/store", "Classbinder");
  const store = await loadStore(files, "Classbinder");
  const data = await loadCourse(files, store, courseId);
  const table = buildTable(store, data, new Map(), true);
  return table.rows.map((row) => {
    const s = buildDataSheet(store, data, row, { teacher: "A. Beispiel", exportDate: "2027-01-29", contents, courseAverage: table.averages.decimal });
    return name ? { ...s, name } : s;
  });
}

mkdirSync("out/sheet-cases", { recursive: true });
const cases: [string, () => Promise<string>][] = [
  ["punkte", async () => sheetsHtml((await sheets("CZ24-IF", ALL_SHEET_CONTENTS)).slice(0, 1), DEFAULT_LOOK)],
  ["wenig-langer-name", async () => sheetsHtml((await sheets("AX23-D", NONE, "Testperson Maximiliane-Alexandra von Beispielhausen-Musterfeld")).slice(0, 1), { title: "", school: "Beispiel-Berufskolleg der Stadt Musterstadt", footer: "Einsicht genommen am: ____________", signature: true })],
  ["viel-bemerkungen", async () => {
    const [s] = await sheets("AX23-D", ALL_SHEET_CONTENTS);
    const remarks = Array.from({ length: 28 }, (_, i) => ({ date: `${String(i + 1).padStart(2, "0")}.11.2026`, note: `Bemerkung ${i + 1}: arbeitet in der Gruppenphase konzentriert mit und stellt gezielte Rückfragen zum Thema.` }));
    return sheetsHtml([{ ...s!, remarks }], DEFAULT_LOOK);
  }],
  ["standard", async () => sheetsHtml((await sheets("AX23-D", DEFAULT_SHEET_CONTENTS)).slice(0, 1), DEFAULT_LOOK)],
];
for (const [name, make] of cases) writeFileSync(`out/sheet-cases/${name}.html`, await inLanguage("de", make));

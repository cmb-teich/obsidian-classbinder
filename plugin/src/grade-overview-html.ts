/**
 * The grade overview as HTML for the PDF printer of Obsidian (as sheet-html.ts): A4 landscape, black and grey,
 * no logo, fine lines. The numbers come ready from grade-overview.ts, the sizes from grade-overview-layout.ts;
 * this file only writes them down and escapes every value. No script runs: the layout was worked out beforehand.
 */
import { messages } from "../../src/core/index.js";
import type { GradeOverview, OverviewCell } from "./grade-overview.js";
import { CONTENT_HEIGHT_MM, CONTENT_WIDTH_MM, MARGIN_X_MM, MARGIN_Y_MM, dateFont, layoutOverview, type OverviewLayout } from "./grade-overview-layout.js";
import { escapeHtml } from "./sheet-html.js";

const e = escapeHtml;
const mm = (value: number) => `${Math.round(value * 100) / 100}mm`;

const cellText = (cell: OverviewCell) => `${e(cell.text)}${cell.manual ? '<span class="set">*</span>' : ""}`;

function headRows(o: GradeOverview, layout: OverviewLayout): string {
  const t = messages.plugin.gradeOverview;
  const groups = o.areas
    .map((area, a) => `<th class="area gs" colspan="${(layout.itemsShown[a] ? area.items.length : 0) + 1}">${e(area.name)}</th>`)
    .join("");
  const subs = o.areas
    .map((area, a) => {
      const items = layout.itemsShown[a] ? area.items.map((item, i) => `<th class="it${i === 0 ? " gs" : ""}">${e(item.label)}<span class="d">${e(item.date)}</span></th>`).join("") : "";
      return `${items}<th class="avg${items === "" ? " gs" : ""}">${e(t.mean)}<span class="d">${e(area.weight)}</span></th>`;
    })
    .join("");
  const nameHead = o.display === "ids" ? t.code : t.name;
  const previous = o.previous ? `<th rowspan="2" class="prev gs">${e(messages.plugin.columns.previousTerm)}<span class="d">${e(o.previous.weight)}</span></th>` : "";
  return `<tr class="groups"><th rowspan="2" class="nr">${e(t.number)}</th><th rowspan="2" class="name">${e(nameHead)}</th>${groups}${previous}<th rowspan="2" class="dec gs">${e(messages.plugin.decimalLabel[o.decimalUnit])}</th><th rowspan="2" class="final gs">${e(messages.plugin.columns.final)}</th></tr>
<tr class="subs">${subs}</tr>`;
}

function personRow(o: GradeOverview, layout: OverviewLayout, index: number): string {
  const row = o.rows[index]!;
  const cells = o.areas
    .map((area, a) => {
      const items = layout.itemsShown[a] ? area.items.map((_, i) => `<td class="it${i === 0 ? " gs" : ""}">${e(row.items[a]?.[i] ?? "")}</td>`).join("") : "";
      return `${items}<td class="mean${items === "" ? " gs" : ""}">${cellText(row.mean[a]!)}</td>`;
    })
    .join("");
  const previous = o.previous ? `<td class="prev gs">${e(row.previous)}</td>` : "";
  return `<tr class="person" style="height:${mm(layout.rowHeightsMm[index]!)}"><td class="nr">${row.number}</td><td class="name">${e(row.name)}</td>${cells}${previous}<td class="dec gs">${e(row.decimal)}</td><td class="final">${cellText(row.final)}</td></tr>`;
}

function colgroup(o: GradeOverview, layout: OverviewLayout): string {
  const c = layout.columns;
  const cols = [c.nr, c.name, ...o.areas.flatMap((_, a) => [...(layout.itemsShown[a] ? c.areas[a]!.items : []), c.areas[a]!.mean]), ...(o.previous ? [c.previous] : []), c.decimal, c.final];
  return `<colgroup>${cols.map((w) => `<col style="width:${mm(w)}">`).join("")}</colgroup>`;
}

function foot(o: GradeOverview, layout: OverviewLayout, number: number, total: number): string {
  const t = messages.plugin.gradeOverview;
  const hasSet = o.rows.some((r) => r.final.manual || r.mean.some((m) => m.manual));
  const hasExcused = o.rows.some((r) => r.items.some((cells) => cells.includes(messages.plugin.detailExcused)));
  const legend = [t.legend, hasSet ? t.legendSet : "", hasExcused ? t.legendExcused : ""].filter(Boolean).join(" · ");
  const omitted = layout.omitted.length > 0 ? `\n<div class="line"><span>${e(t.itemsOmitted(layout.omitted.join(", ")))}</span></div>` : "";
  const distribution = o.distribution.length > 0 ? o.distribution.map((d) => e(t.distributionEntry(o.unit, d.count, d.mark))).join(" · ") : e(messages.plugin.empty);
  return `<footer class="foot">
<div class="line"><span>${e(legend)}</span>${total > 1 ? `<span class="pages">${e(t.page(number, total))}</span>` : ""}</div>${omitted}
<div class="line"><strong>${e(t.averages(o.decimalUnit, o.courseAverage, o.finalAverage))}</strong></div>
<div class="line"><span><span class="label">${e(t.distribution(o.unit))}:</span> ${distribution}</span></div>
</footer>`;
}

function page(o: GradeOverview, layout: OverviewLayout, first: number, count: number, number: number, total: number): string {
  const t = messages.plugin.gradeOverview;
  const field = (label: string, value: string, cls = "") => `<div class="field ${cls}"><div class="label">${e(label)}</div><div class="value">${e(value)}</div></div>`;
  const rows = Array.from({ length: count }, (_, i) => personRow(o, layout, first + i)).join("\n");
  return `<article class="page">
<h1>${e(t.heading)}</h1>
<div class="fields">${field(t.className, o.className)}${field(t.subject, o.subject)}${field(t.term, o.term, "term")}${field(t.teacher, o.teacher, "teacher")}${field(t.asOf, o.asOf)}</div>
<table class="grid" style="width:${mm(layout.tableWidthMm)}">${colgroup(o, layout)}<thead>${headRows(o, layout)}</thead><tbody>
${rows}
</tbody></table>
${foot(o, layout, number, total)}
</article>`;
}

const style = (layout: OverviewLayout) => {
  const date = dateFont(layout.font);
  return `<style>
@page { size: A4 landscape; margin: ${MARGIN_Y_MM}mm ${MARGIN_X_MM}mm; }
@media screen { body { width: ${CONTENT_WIDTH_MM}mm; padding: ${MARGIN_Y_MM}mm ${MARGIN_X_MM}mm; background: #fff; } }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Helvetica Neue", Arial, sans-serif; font-size: ${layout.font}pt; line-height: 1.25; color: #111; font-variant-numeric: tabular-nums; }
.page { height: ${CONTENT_HEIGHT_MM}mm; display: flex; flex-direction: column; break-after: page; overflow: hidden; }
.page:last-child { break-after: auto; }
h1 { font-size: 14pt; line-height: 6.2mm; height: 7.7mm; font-weight: 600; margin: 0; letter-spacing: -0.01em; }
.label { font-size: 6.5pt; color: #555; text-transform: uppercase; letter-spacing: 0.04em; }
.fields { display: grid; grid-template-columns: 0.7fr 0.7fr 1.6fr 2fr 0.9fr; gap: 5mm; height: 9.7mm; padding-bottom: 2mm; border-bottom: 0.5pt solid #999; margin-bottom: 2.3mm; }
.field .value { font-size: 9.5pt; font-weight: 500; margin-top: 0.6mm; overflow-wrap: anywhere; }
table.grid { border-collapse: collapse; table-layout: fixed; }
.grid th { font-weight: 600; text-align: center; vertical-align: bottom; padding: 0.6mm 0.8mm; border-bottom: 0.75pt solid #111; overflow-wrap: anywhere; line-height: 1.25; }
.grid th.area { border-bottom: 0.4pt solid #999; text-align: left; padding-left: 1.2mm; }
.grid th.nr, .grid th.name { text-align: left; }
.grid th .d { display: block; font-size: ${date}pt; font-weight: 400; color: #555; white-space: nowrap; }
.grid td { padding: 0.55mm 0.8mm; text-align: center; vertical-align: middle; white-space: nowrap; border-bottom: 0.3pt solid #ddd; }
.grid td.nr { text-align: left; color: #555; }
.grid td.name { text-align: left; white-space: normal; overflow-wrap: anywhere; padding-left: 1.2mm; }
.grid .gs { border-left: 0.4pt solid #999; }
.grid td.it { color: #333; }
.grid td.mean, .grid th.avg { background: #f2f2f2; font-weight: 600; }
.grid td.mean { font-weight: 500; }
.grid td.prev, .grid td.dec { color: #111; }
.grid th.final, .grid td.final { border-left: 0.75pt solid #111; }
.grid td.final { font-weight: 700; }
.set { font-weight: 400; margin-left: 0.2mm; }
tr { break-inside: avoid; }
.foot { margin-top: auto; height: ${mm(layout.footMm)}; padding-top: 2mm; font-size: 7.5pt; color: #333; border-top: 0.5pt solid #999; }
.foot .line { display: flex; justify-content: space-between; gap: 6mm; }
.foot .label { text-transform: none; letter-spacing: 0; font-size: 7.5pt; color: #555; }
.foot .pages { white-space: nowrap; }
</style>`;
};

/** The whole document: one page, or more with head, table head and foot repeated. */
export function gradeOverviewHtml(o: GradeOverview, language = "de"): string {
  const layout = layoutOverview(o);
  let first = 0;
  const pages = layout.pages.map((count, i) => {
    const html = page(o, layout, first, count, i + 1, layout.pages.length);
    first += count;
    return html;
  });
  return `<!doctype html><html lang="${e(language)}"><head><meta charset="utf-8"><title>${e(messages.plugin.gradeOverview.heading)}</title>${style(layout)}</head><body>${pages.join("\n")}</body></html>`;
}

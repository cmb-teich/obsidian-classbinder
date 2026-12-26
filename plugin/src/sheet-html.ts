/**
 * The standard grade sheet as HTML for the PDF printer of Obsidian: no extra program,
 * neutral (black and grey, fine lines, system font), one A4 page per student where possible.
 * All numbers come ready from buildDataSheet; this file only lays them out, and escapes every value.
 */
import { messages } from "../../src/core/index.js";
import type { DataSheet } from "./data-sheet.js";

export interface SheetLook {
  /** Empty: "Benotung". */
  title: string;
  /** Empty: left out. */
  school: string;
  /** Small text at the end of every sheet; empty: none. */
  footer: string;
  signature: boolean;
}

export const DEFAULT_LOOK: SheetLook = { title: "", school: "", footer: "", signature: true };

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (c) => ESCAPES[c]!);

/** Grade 1 at the top, 6 at the bottom, as on the Typst sheet and in the side panel. */
const CHART = { width: 640, height: 120, left: 22, right: 6, top: 6, bottom: 20 };

function chart(p: NonNullable<DataSheet["participation"]>): string {
  const t = messages.plugin.dataSheet;
  const inner = CHART.width - CHART.left - CHART.right;
  const plot = CHART.height - CHART.top - CHART.bottom;
  const y = (grade: number) => CHART.top + ((grade - 1) / 5) * plot;
  const n = p.points.length;
  const x = (i: number) => CHART.left + (n <= 1 ? inner / 2 : (inner * i) / (n - 1));
  const r = (v: number) => Math.round(v * 10) / 10;
  const grid = [1, 2, 3, 4, 5, 6]
    .map((g) => `<line x1="${CHART.left}" x2="${CHART.width - CHART.right}" y1="${r(y(g))}" y2="${r(y(g))}" class="grid"/><text x="${CHART.left - 8}" y="${r(y(g) + 3.5)}" class="axis" text-anchor="end">${g}</text>`)
    .join("");
  const mean = n > 1 ? `<polyline class="mean" points="${p.points.map((q, i) => `${r(x(i))},${r(y(q.mean))}`).join(" ")}"/>` : "";
  const dots = p.points.map((q, i) => `<circle cx="${r(x(i))}" cy="${r(y(q.grade))}" r="3.2" class="dot"/>`).join("");
  const dates = `<text x="${CHART.left}" y="${CHART.height - 4}" class="axis">${escapeHtml(p.from)}</text><text x="${CHART.width - CHART.right}" y="${CHART.height - 4}" class="axis" text-anchor="end">${escapeHtml(p.to)}</text>`;
  return `<svg class="chart" viewBox="0 0 ${CHART.width} ${CHART.height}" role="img" aria-label="${escapeHtml(t.trendChart(n))}">${grid}${mean}${dots}${dates}</svg>
<p class="legend"><span class="key-dot"></span>${escapeHtml(t.legendGrade)}<span class="key-line"></span>${escapeHtml(t.legendMean)}</p>`;
}

/** Up to this many results the list stays one table below the rest of the sheet on the page; more are split into two columns. */
const ONE_COLUMN_MAX = 10;

function sheetBody(s: DataSheet, look: SheetLook): string {
  const t = messages.plugin.dataSheet;
  const e = escapeHtml;
  const field = (label: string, value: string, cls = "") => `<div class="field ${cls}"><div class="label">${e(label)}</div><div class="value">${e(value)}</div></div>`;
  const head = look.school ? `<header class="head">${e(look.school)}</header>` : "";
  const final = `<div class="final">
  <div class="label">${e(t.final)}</div>
  <div class="grade">${e(s.final.grade)}</div>
  <div class="small">${e(s.final.decimalLabel)} ${e(s.final.decimal)}</div>
  <div class="word">${e(s.final.label)}</div>
  ${s.final.isManual ? `<div class="small">${e(t.manual(s.final.suggested))}</div>` : ""}
</div>`;
  const areas = s.categories
    .map((c) => {
      const items = c.items.map((i) => `<tr class="item"><td>${e(i.date)}${i.kind ? ` · ${e(i.kind)}` : ""}</td><td class="num">${e(i.result)}</td><td></td></tr>`).join("");
      return `<tbody><tr class="area"><td>${e(c.name)}</td><td class="num">${e(c.mean)}</td><td class="num">${e(c.share)}</td></tr>${items}</tbody>`;
    })
    .join("");
  const lines = s.lines.map((l, i) => `<tr class="${i === s.lines.length - 1 ? "last" : ""}"><td>${e(l.label)}</td><td class="num">${e(l.value)}</td></tr>`).join("");
  const reasons = `<div class="reasons"><div class="label">${e(t.reasons)}</div>
<table class="areas"><thead><tr><th>${e(t.area)}</th><th class="num">${e(t.mean)}</th><th class="num">${e(t.share)}</th></tr></thead>${areas}</table>
<table class="lines">${lines}</table>${s.note ? `<p class="small">${e(s.note)}</p>` : ""}</div>`;
  const trend = s.participation
    ? `<section class="block"><h2>${e(t.trend)}</h2>${s.participation.points.length ? chart(s.participation) : ""}<p class="small">${e(s.participation.summary)}</p></section>`
    : "";
  const half = Math.ceil(s.entries.length / 2);
  const entryTable = (part: DataSheet["entries"]) =>
    `<table class="entries${part.length === s.entries.length ? " full" : ""}"><thead><tr><th>${e(t.date)}</th><th>${e(t.area)}</th><th class="num">${e(t.result)}</th></tr></thead><tbody>${part
      .map((x) => `<tr><td>${e(x.date)}</td><td>${e(x.category)}${x.kind ? ` · ${e(x.kind)}` : ""}</td><td class="num">${e(x.result)}</td></tr>`)
      .join("")}</tbody></table>`;
  // One table over the full width; two columns only when the list is too long for it to fit under the rest of the page.
  const entryBody = s.entries.length <= ONE_COLUMN_MAX
    ? entryTable(s.entries)
    : `<div class="columns">${entryTable(s.entries.slice(0, half))}${entryTable(s.entries.slice(half))}</div>`;
  const entries = s.entries.length ? `<section class="block"><h2>${e(t.allEntries)}</h2>${entryBody}</section>` : "";
  const remarks = s.remarks.length
    ? `<section class="block"><h2>${e(t.remarks)}</h2>${s.remarks.map((r) => `<p class="remark"><span class="date">${e(r.date)}</span>${e(r.note)}</p>`).join("")}</section>`
    : "";
  const signature = look.signature
    ? `<div class="signature"><div><div class="on-line">${e(s.exportDate)}</div><div class="rule"></div><div class="small">${e(t.date)}</div></div><div><div class="on-line"></div><div class="rule"></div><div class="small"><strong>${e(s.teacher)}</strong> ${e(t.signature)}</div></div></div>`
    : "";
  const footer = look.footer ? `<p class="footer">${e(look.footer)}</p>` : "";
  return `<article class="sheet">
<div class="content">${head}
<h1>${e(look.title || t.title)}</h1>
<div class="fields">${field(t.name, s.name, "wide")}${field(t.className, s.className)}${field(t.subject, s.subject)}${field(t.teacher, s.teacher)}${field(t.term, s.term, "term")}</div>
<div class="main">${final}${reasons}</div>
${trend}${entries}${remarks}</div>
<footer class="foot">${signature}${footer}</footer>
</article>`;
}

/**
 * The page content is 267 mm high; a sheet that is only a little longer is scaled down to stay on one page,
 * a longer one flows onto the next page without tearing rows apart. A fixed script without any values.
 */
const FIT = `<script>
for (const sheet of document.querySelectorAll(".sheet")) {
  const room = sheet.clientHeight, used = sheet.scrollHeight;
  if (used > room && used < room * 1.3) sheet.querySelector(".content").style.zoom = String(Math.max(0.77, (room - (used - sheet.querySelector(".content").scrollHeight) - 4) / sheet.querySelector(".content").scrollHeight));
}
</script>`;

const STYLE = `<style>
@page { size: A4; margin: 15mm 16mm 15mm 20mm; }
@media screen { body { width: 210mm; padding: 15mm 16mm 15mm 20mm; background: #fff; } }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Helvetica Neue", Arial, sans-serif; font-size: 9.5pt; line-height: 1.35; color: #111; font-variant-numeric: tabular-nums; }
.sheet { min-height: 267mm; display: flex; flex-direction: column; break-after: page; }
.sheet:last-child { break-after: auto; }
.content { flex: 0 0 auto; }
.head { padding-bottom: 2mm; border-bottom: 0.5pt solid #999; margin-bottom: 6mm; font-size: 8.5pt; color: #444; text-align: right; }
h1 { font-size: 20pt; font-weight: 600; margin: 0 0 5mm; letter-spacing: -0.01em; }
h2 { font-size: 10.5pt; font-weight: 600; margin: 0 0 2mm; break-after: avoid; }
.label { font-size: 7.5pt; color: #555; text-transform: uppercase; letter-spacing: 0.04em; }
.small { font-size: 8pt; color: #555; margin: 1mm 0 0; }
.fields { display: grid; grid-template-columns: 2fr 0.8fr 0.8fr 1.4fr 1.7fr; gap: 5mm; padding-bottom: 4mm; border-bottom: 0.5pt solid #999; }
.field .value { font-size: 11pt; font-weight: 500; margin-top: 1mm; overflow-wrap: anywhere; }
.field.term .value { white-space: nowrap; }
.main { display: grid; grid-template-columns: 40mm 1fr; gap: 7mm; margin-top: 6mm; break-inside: avoid; }
.final { border: 0.75pt solid #111; border-radius: 1mm; padding: 4mm; align-self: start; }
.final .grade { font-size: 34pt; font-weight: 600; line-height: 1; margin: 3mm 0 2.5mm; }
.final .word { font-size: 11pt; font-weight: 600; margin-top: 1.5mm; }
.reasons .label { margin-bottom: 1.5mm; }
table { width: 100%; border-collapse: collapse; }
th { font-weight: 600; text-align: left; font-size: 8pt; padding: 1mm 1.5mm; border-bottom: 0.75pt solid #111; }
td { padding: 0.9mm 1.5mm; vertical-align: top; }
tr { break-inside: avoid; }
.num { text-align: right; white-space: nowrap; }
.areas tbody tr.area td { border-top: 0.4pt solid #bbb; font-weight: 500; }
.areas tbody:first-of-type tr.area td { border-top: none; }
.areas tr.item td { font-size: 8.5pt; color: #444; padding-top: 0.3mm; padding-bottom: 0.3mm; }
.areas tr.item td:first-child { padding-left: 5mm; }
.lines { margin-top: 2mm; border-top: 0.4pt solid #bbb; }
.lines td { color: #444; padding: 0.7mm 1.5mm; }
.lines tr.last td { color: #111; font-weight: 600; border-top: 0.4pt solid #bbb; }
.block { margin-top: 6mm; }
.chart { width: 100%; height: auto; display: block; }
.chart .grid { stroke: #ccc; stroke-width: 0.6; }
.chart .axis { font-size: 9px; fill: #666; }
.chart .mean { fill: none; stroke: #666; stroke-width: 1.6; }
.chart .dot { fill: #111; stroke: #fff; stroke-width: 1; }
.legend { font-size: 8pt; color: #555; margin: 1mm 0 0; display: flex; align-items: center; gap: 1.5mm; }
.key-dot { width: 2.2mm; height: 2.2mm; border-radius: 50%; background: #111; display: inline-block; }
.key-line { width: 5mm; border-top: 1.2pt solid #666; display: inline-block; margin-left: 4mm; }
.columns { display: grid; grid-template-columns: 1fr 1fr; gap: 6mm; align-items: start; }
.entries { font-size: 8pt; }
.entries.full { font-size: 9pt; }
.entries.full td:first-child, .entries.full th:first-child { width: 24mm; }
.entries.full td.num, .entries.full th.num { width: 34mm; }
.entries tbody td { border-top: 0.4pt solid #ddd; }
.entries thead { display: table-header-group; }
.remark { display: grid; grid-template-columns: 20mm 1fr; margin: 0 0 1mm; font-size: 8.5pt; break-inside: avoid; }
.remark .date { color: #666; }
.foot { margin-top: auto; padding-top: 8mm; break-inside: avoid; }
.signature { display: grid; grid-template-columns: 1fr 1.6fr; gap: 10mm; align-items: end; }
.on-line { font-size: 11pt; min-height: 14mm; display: flex; align-items: flex-end; padding-bottom: 1mm; }
.rule { border-top: 0.75pt solid #111; margin-bottom: 1mm; }
.footer { font-size: 7.5pt; color: #666; margin: 5mm 0 0; white-space: pre-line; }
</style>`;

/** The whole document: one sheet per student, in the given order. */
export function sheetsHtml(sheets: readonly DataSheet[], look: SheetLook, language: "de" | "en" = "de"): string {
  const title = escapeHtml(look.title || messages.plugin.dataSheet.title);
  return `<!doctype html><html lang="${language}"><head><meta charset="utf-8"><title>${title}</title>${STYLE}</head><body>${sheets.map((s) => sheetBody(s, look)).join("\n")}${FIT}</body></html>`;
}

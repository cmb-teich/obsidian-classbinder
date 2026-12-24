/**
 * The evaluation sheet as HTML for the PDF printer of Obsidian: A4 landscape, black and grey, the same head as the grade
 * overview. The charts are SVG in millimetres, every value written out. Everything is worked out beforehand (no script runs):
 * the first page has the key figures, three charts and the first single assessments; the others follow on further pages
 * with the head repeated. Text is never smaller than 7.5 pt.
 */
import { messages } from "../../src/core/index.js";
import { CONTENT_HEIGHT_MM, CONTENT_WIDTH_MM, HEAD_MM, MARGIN_X_MM, MARGIN_Y_MM } from "./grade-overview-layout.js";
import { escapeHtml } from "./sheet-html.js";
import type { StatsSheet } from "./stats-sheet.js";

const e = escapeHtml;
const mm = (value: number) => Math.round(value * 100) / 100;

const PT_MM = 0.3528;
const TEXT_PT = 7.5;
/** Text inside the charts, in mm (7.5 pt). */
const CHART_FONT = Math.round(TEXT_PT * PT_MM * 100) / 100;
const CHAR_EM = 0.55;
const LINE_MM = TEXT_PT * PT_MM * 1.25;
const KPI_MM = 11;
const FOOT_MM = 8;
const SAFETY_MM = 1.8;
const HEADING_MM = 5.5;
const GAP_MM = 6;
const PANEL_WIDTH = (CONTENT_WIDTH_MM - 2 * GAP_MM) / 3;
const MIN_TOP_MM = 60;
const CELL_GAP_MM = 4;
const CELL_COLUMNS = 4;
const CELL_WIDTH = (CONTENT_WIDTH_MM - (CELL_COLUMNS - 1) * CELL_GAP_MM) / CELL_COLUMNS;
const CELL_MM = 35;
const MIN_CHART_MM = 14;
const NAME_WIDTH_MM = 34;
const ROW_PAD_MM = 3;
const MAX_LABELLED_LINE = 12;
/** Narrower than this, the point marks are labelled every third. */
const MIN_LABEL_SLOT_MM = 4.6;
const POINT_LABEL_STEP = 3;
const GRAY = { ink: "#111", mid: "#555", light: "#aaa", track: "#ccc", bar: "#555" };

export interface StatsLayout {
  /** Height of the row with the three charts on the first page. */
  topMm: number;
  /** Rows of the legend of the areas. */
  categoryRowMm: number[];
  /** Single assessments per page. */
  cells: number[];
  pageHeightsMm: number[];
}

/** Lines of a text in a box of this width, estimated with a safety margin. */
const linesOf = (value: string, widthMm: number, pt = TEXT_PT) => Math.max(1, Math.ceil(([...value].length * CHAR_EM * pt * PT_MM) / (widthMm * 0.92)));

function categoryRows(sheet: StatsSheet): number[] {
  return sheet.categories.map((c) => linesOf(c.name, NAME_WIDTH_MM) * LINE_MM + ROW_PAD_MM);
}

const AXIS_MM = 7;

function cellTextMm(a: StatsSheet["assessments"][number]): number {
  return (linesOf(a.title, CELL_WIDTH, 8) + linesOf(a.sub, CELL_WIDTH)) * LINE_MM + 0.8;
}

export function layoutStatsSheet(sheet: StatsSheet): StatsLayout {
  const categoryRowMm = categoryRows(sheet);
  const topMm = sheet.empty ? 0 : Math.max(MIN_TOP_MM, HEADING_MM + 2 + categoryRowMm.reduce((a, b) => a + b, 0) + AXIS_MM);
  const rowsFor = (room: number) => Math.max(0, Math.floor((room + CELL_GAP_MM) / (CELL_MM + CELL_GAP_MM)));
  const firstRoom = CONTENT_HEIGHT_MM - HEAD_MM - KPI_MM - topMm - HEADING_MM - FOOT_MM - SAFETY_MM;
  const otherRoom = CONTENT_HEIGHT_MM - HEAD_MM - HEADING_MM - FOOT_MM - SAFETY_MM;
  const total = sheet.empty ? 0 : sheet.assessments.length;
  const cells: number[] = [];
  let left = total;
  let room = firstRoom;
  do {
    const take = Math.min(left, rowsFor(room) * CELL_COLUMNS);
    cells.push(take);
    left -= take;
    room = otherRoom;
    // A first page without room for a row of cells does not stop the others from starting on the next.
  } while (left > 0);
  const pageHeightsMm = cells.map((count, page) => {
    const rows = Math.ceil(count / CELL_COLUMNS);
    const own = count === 0 ? 0 : HEADING_MM + rows * CELL_MM + (rows - 1) * CELL_GAP_MM;
    return HEAD_MM + (page === 0 ? KPI_MM + topMm : 0) + own + FOOT_MM;
  });
  return { topMm, categoryRowMm, cells, pageHeightsMm };
}

// ── SVG parts ──

const text = (x: number, y: number, value: string, attrs = "") => `<text x="${mm(x)}" y="${mm(y)}" font-size="${CHART_FONT}" ${attrs}>${e(value)}</text>`;

/** Bars with the count above each and the mark below; zero counts have no label. */
function bars(sheet: StatsSheet, counts: readonly number[], width: number, height: number): string {
  const top = CHART_FONT + 1.2;
  const bottom = CHART_FONT + 1.2;
  const plot = height - top - bottom;
  const slot = (width - 2) / counts.length;
  const barWidth = slot * 0.62;
  const max = Math.max(1, ...counts);
  const parts = counts.map((count, i) => {
    const cx = 1 + slot * (i + 0.5);
    // Two-digit marks of narrow charts would touch: every third one, as in the view.
    const labelled = slot >= MIN_LABEL_SLOT_MM || i % POINT_LABEL_STEP === 0;
    const h = (plot * count) / max;
    const bar = count > 0 ? `<rect x="${mm(cx - barWidth / 2)}" y="${mm(top + plot - h)}" width="${mm(barWidth)}" height="${mm(h)}" fill="${GRAY.bar}"/>` : "";
    const value = count > 0 ? text(cx, top + plot - h - 0.8, String(count), `text-anchor="middle" fill="${GRAY.ink}" font-weight="600"`) : "";
    return `${bar}${value}${labelled ? text(cx, height - 1.1, sheet.marks[i] ?? "", `text-anchor="middle" fill="${GRAY.mid}"`) : ""}`;
  });
  return `<svg viewBox="0 0 ${mm(width)} ${mm(height)}" width="${mm(width)}mm" height="${mm(height)}mm" role="img"><line x1="1" x2="${mm(width - 1)}" y1="${mm(top + plot)}" y2="${mm(top + plot)}" stroke="${GRAY.light}" stroke-width="0.25"/>${parts.join("")}</svg>`;
}

/** Mean of each lesson as a line, grade 1 at the top; every point is labelled while there are few, else the extremes and the ends. */
function line(sheet: StatsSheet, width: number, height: number): string {
  const points = sheet.participation;
  if (points.length === 0) return `<p class="none">${e(messages.plugin.empty)}</p>`;
  const left = 12;
  const right = 8;
  const top = CHART_FONT + 2;
  const bottom = CHART_FONT + 2;
  const plotW = width - left - right;
  const plotH = height - top - bottom;
  const y = (grade: number) => top + (plotH * (grade - 1)) / 5;
  const x = (i: number) => (points.length === 1 ? left + plotW / 2 : left + (plotW * i) / (points.length - 1));
  const grid = [1, 2, 3, 4, 5, 6].map((g) => `<line x1="${left}" x2="${mm(width - right)}" y1="${mm(y(g))}" y2="${mm(y(g))}" stroke="${GRAY.track}" stroke-width="0.2"/>${text(left - 1.2, y(g) + CHART_FONT / 3, String(g), `text-anchor="end" fill="${GRAY.mid}"`)}`).join("");
  const path = points.map((p, i) => `${mm(x(i))},${mm(y(p.mean))}`).join(" ");
  const means = points.map((p) => p.mean);
  const labelled = new Set(points.length <= MAX_LABELLED_LINE ? points.map((_, i) => i) : [0, points.length - 1, means.indexOf(Math.min(...means)), means.indexOf(Math.max(...means))]);
  const dots = points.map((p, i) => `<circle cx="${mm(x(i))}" cy="${mm(y(p.mean))}" r="0.9" fill="${GRAY.ink}"/>${labelled.has(i) ? text(x(i), y(p.mean) - 1.6, p.text, `class="pv" text-anchor="middle" fill="${GRAY.ink}" font-weight="600"`) : ""}`).join("");
  const dates = `${text(left, height - 1, points[0]!.date, `fill="${GRAY.mid}"`)}${points.length > 1 ? text(width - right, height - 1, points[points.length - 1]!.date, `text-anchor="end" fill="${GRAY.mid}"`) : ""}`;
  return `<svg viewBox="0 0 ${mm(width)} ${mm(height)}" width="${mm(width)}mm" height="${mm(height)}mm" role="img">${grid}<polyline points="${path}" fill="none" stroke="${GRAY.ink}" stroke-width="0.4"/>${dots}${dates}</svg>`;
}

const TRACK_MM = 38;
function scaleX(sheet: StatsSheet, value: number): number {
  return 1 + ((TRACK_MM - 2) * (value - sheet.best)) / (sheet.worst - sheet.best);
}

/** One area: its name, the mean on the scale, the value written out. */
function categoryRow(sheet: StatsSheet, c: StatsSheet["categories"][number], heightMm: number): string {
  const track = c.mean === null
    ? ""
    : `<line x1="${mm(scaleX(sheet, sheet.best))}" x2="${mm(scaleX(sheet, c.mean))}" y1="3" y2="3" stroke="${GRAY.bar}" stroke-width="0.6"/><circle cx="${mm(scaleX(sheet, c.mean))}" cy="3" r="1.3" fill="${GRAY.ink}"/>`;
  return `<div class="crow" style="height:${mm(heightMm)}mm"><span class="cname">${e(c.name)}</span><svg viewBox="0 0 ${TRACK_MM} 6" width="${TRACK_MM}mm" height="6mm" role="img"><line x1="${mm(scaleX(sheet, sheet.best))}" x2="${mm(scaleX(sheet, sheet.worst))}" y1="3" y2="3" stroke="${GRAY.track}" stroke-width="0.6"/>${track}</svg><span class="cval">${e(c.text)}</span></div>`;
}

function axis(sheet: StatsSheet): string {
  const step = sheet.unit === "points" ? 3 : 1;
  const ticks = sheet.marks.map(Number).filter((m) => (sheet.best - m) % step === 0);
  const labels = ticks.map((m) => text(scaleX(sheet, m), 5.4, String(m), `text-anchor="middle" fill="${GRAY.mid}"`)).join("");
  return `<svg class="axis" viewBox="0 0 ${TRACK_MM} ${AXIS_MM}" width="${TRACK_MM}mm" height="${AXIS_MM}mm" role="img">${labels}</svg>`;
}

// ── Page ──

function head(sheet: StatsSheet): string {
  const t = messages.plugin.gradeOverview;
  const field = (label: string, value: string, cls = "") => `<div class="field ${cls}"><div class="label">${e(label)}</div><div class="value">${e(value)}</div></div>`;
  return `<h1>${e(messages.plugin.statsSheet.heading)}</h1>
<div class="fields">${field(t.className, sheet.className)}${field(t.subject, sheet.subject)}${field(t.term, sheet.term, "term")}${field(t.teacher, sheet.teacher, "teacher")}${field(t.asOf, sheet.asOf)}</div>`;
}

function kpis(sheet: StatsSheet): string {
  const t = messages.plugin.statsSheet;
  const item = (label: string, value: string) => `<div class="kpi"><span class="label">${e(label)}</span><span class="num">${e(value)}</span></div>`;
  return `<div class="kpis">${item(t.people, String(sheet.people))}${item(t.decimalAverage[sheet.unit], sheet.decimalAverage)}${item(t.finalAverage, sheet.finalAverage)}</div>`;
}

function topRow(sheet: StatsSheet, layout: StatsLayout): string {
  const p = messages.plugin;
  const chartH = layout.topMm - HEADING_MM - 1;
  const panel = (title: string, body: string) => `<section class="panel"><h2>${e(title)}</h2>${body}</section>`;
  const rows = sheet.categories.map((c, i) => categoryRow(sheet, c, layout.categoryRowMm[i]!)).join("");
  return `<div class="top" style="height:${mm(layout.topMm)}mm">${panel(p.finalsTitle, bars(sheet, sheet.finals, PANEL_WIDTH, chartH))}${panel(p.categoriesTitle, `${rows}<div class="crow axisrow"><span class="cname"></span>${axis(sheet)}<span class="cval"></span></div>`)}${panel(p.participationTitle + (sheet.participation.length > 0 ? ` · ${p.statsSheet.participationCount(sheet.participation.length)}` : ""), line(sheet, PANEL_WIDTH, chartH))}</div>`;
}

function cell(sheet: StatsSheet, a: StatsSheet["assessments"][number]): string {
  const textMm = cellTextMm(a);
  const chartH = Math.max(MIN_CHART_MM, CELL_MM - textMm);
  return `<section class="cell"><div class="ct">${e(a.title)}</div><div class="cs">${e(a.sub)}</div>${bars(sheet, a.counts, CELL_WIDTH, chartH)}</section>`;
}

function foot(sheet: StatsSheet, number: number, total: number): string {
  const t = messages.plugin.statsSheet;
  const note = [t.scaleNote[sheet.unit], sheet.unit === "points" ? t.participationNote : ""].filter(Boolean).join(" · ");
  return `<footer class="foot"><span>${e(note)}</span>${total > 1 ? `<span class="pages">${e(messages.plugin.gradeOverview.page(number, total))}</span>` : ""}</footer>`;
}

function page(sheet: StatsSheet, layout: StatsLayout, index: number, first: number): string {
  const count = layout.cells[index]!;
  const first1 = index === 0;
  const cells = sheet.assessments.slice(first, first + count).map((a) => cell(sheet, a)).join("\n");
  const body = first1 ? `${kpis(sheet)}${sheet.empty ? `<p class="none big">${e(messages.plugin.noStats)}</p>` : topRow(sheet, layout)}` : "";
  const grid = count > 0 ? `<h3>${e(messages.plugin.assessmentsTitle)}</h3><div class="grid">${cells}</div>` : "";
  return `<article class="page">${head(sheet)}${body}${grid}${foot(sheet, index + 1, layout.cells.length)}</article>`;
}

const style = () => `<style>
@page { size: A4 landscape; margin: ${MARGIN_Y_MM}mm ${MARGIN_X_MM}mm; }
@media screen { body { width: ${CONTENT_WIDTH_MM}mm; padding: ${MARGIN_Y_MM}mm ${MARGIN_X_MM}mm; background: #fff; } }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Helvetica Neue", Arial, sans-serif; font-size: ${TEXT_PT}pt; line-height: 1.25; color: #111; font-variant-numeric: tabular-nums; }
.page { height: ${CONTENT_HEIGHT_MM}mm; display: flex; flex-direction: column; break-after: page; overflow: hidden; }
.page:last-child { break-after: auto; }
h1 { font-size: 14pt; line-height: 6.2mm; height: 7.7mm; font-weight: 600; margin: 0; letter-spacing: -0.01em; }
.label { font-size: 6.5pt; color: #555; text-transform: uppercase; letter-spacing: 0.04em; }
.fields { display: grid; grid-template-columns: 0.7fr 0.7fr 1.6fr 2fr 0.9fr; gap: 5mm; height: 9.7mm; padding-bottom: 2mm; border-bottom: 0.5pt solid #999; margin-bottom: 2.3mm; }
.field .value { font-size: 9.5pt; font-weight: 500; margin-top: 0.6mm; overflow-wrap: anywhere; }
.kpis { display: flex; gap: 12mm; height: ${KPI_MM}mm; align-items: baseline; padding-top: 1.5mm; }
.kpi { display: flex; flex-direction: column; }
.kpi .num { font-size: 12pt; font-weight: 700; }
.top { display: grid; grid-template-columns: repeat(3, ${mm(PANEL_WIDTH)}mm); column-gap: ${GAP_MM}mm; }
.panel { min-width: 0; }
h2, h3 { font-size: 9pt; font-weight: 600; margin: 0; height: ${HEADING_MM}mm; line-height: ${HEADING_MM}mm; }
h3 { border-top: 0.4pt solid #999; padding-top: 0; }
svg { display: block; }
.crow { display: flex; align-items: center; gap: 1.5mm; }
.cname { width: ${NAME_WIDTH_MM}mm; font-size: ${TEXT_PT}pt; overflow-wrap: anywhere; }
.cval { font-size: 8pt; font-weight: 700; width: 11mm; text-align: right; }
.axisrow { height: ${AXIS_MM}mm; align-items: flex-start; }
.none { margin: 2mm 0 0; color: #555; }
.none.big { font-size: 9pt; margin-top: 8mm; }
.grid { display: grid; grid-template-columns: repeat(${CELL_COLUMNS}, ${mm(CELL_WIDTH)}mm); column-gap: ${CELL_GAP_MM}mm; row-gap: ${CELL_GAP_MM}mm; }
.cell { height: ${CELL_MM}mm; overflow: hidden; }
.ct { font-size: 8pt; font-weight: 600; line-height: 1.25; overflow-wrap: anywhere; }
.cs { color: #555; overflow-wrap: anywhere; }
.foot { margin-top: auto; height: ${FOOT_MM}mm; padding-top: 2mm; font-size: 7.5pt; color: #333; border-top: 0.5pt solid #999; display: flex; justify-content: space-between; gap: 6mm; }
.foot .pages { white-space: nowrap; }
</style>`;

/** The whole document: the first page with the charts, further pages only when single assessments do not fit. */
export function statsSheetHtml(sheet: StatsSheet, language = "de"): string {
  const layout = layoutStatsSheet(sheet);
  let first = 0;
  const pages = layout.cells.map((count, i) => {
    const html = page(sheet, layout, i, first);
    first += count;
    return html;
  });
  return `<!doctype html><html lang="${e(language)}"><head><meta charset="utf-8"><title>${e(messages.plugin.statsSheet.heading)}</title>${style()}</head><body>${pages.join("\n")}</body></html>`;
}

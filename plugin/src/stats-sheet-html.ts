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
const CELL_GAP_MM = 4;
const CELL_COLUMNS = 4;
const CELL_WIDTH = (CONTENT_WIDTH_MM - (CELL_COLUMNS - 1) * CELL_GAP_MM) / CELL_COLUMNS;
const CELL_MIN_MM = 34;
const CELL_MAX_MM = 52;
const MIN_CHART_MM = 14;
/** Height of the three charts of the first page: never lower than this, never higher than the cap. */
const TOP_CHART_MIN_MM = 44;
const TOP_CHART_MAX_MM = 70;
/** Share of the room left over that goes to the top charts first; the rest goes to the single assessments. */
const TOP_SHARE = 0.4;
/** The cells of the categories stretch by at most this much each. */
const CATEGORY_STRETCH_MM = 5;
const NAME_WIDTH_MM = 34;
const ROW_PAD_MM = 3;
/** Narrower than this, the point marks are labelled every third. */
const MIN_LABEL_SLOT_MM = 4.6;
const POINT_LABEL_STEP = 3;
const GRAY = { ink: "#111", mid: "#555", light: "#aaa", track: "#ccc", bar: "#555" };

/** Distances that have to stay (agreed with the owner): key figures to chart title, title to chart, chart to "per assessment", and so on. */
export const SPACING = { kpiGapMm: 5, titleGapMm: 5, sectionGapMm: 6, headingGapMm: 3, cellTextGapMm: 2 } as const;

export interface StatsLayout {
  /** Height of the row with the three charts on the first page, heading included. */
  topMm: number;
  /** Height of the charts themselves. */
  chartMm: number;
  /** Rows of the legend of the areas. */
  categoryRowMm: number[];
  /** Height of one single assessment (text and chart), the same on every page. */
  cellMm: number;
  /** Height of the text above the chart of a single assessment, the same for all so the baselines of a row agree. */
  cellTextMm: number;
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

function textMmOf(a: StatsSheet["assessments"][number]): number {
  return (linesOf(a.title, CELL_WIDTH, 8) + linesOf(a.sub, CELL_WIDTH)) * LINE_MM + 0.8;
}

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

/** The room left over goes first to the charts on top, then to the rows of single assessments (only when everything is on one page), then back to the charts. */
export function layoutStatsSheet(sheet: StatsSheet): StatsLayout {
  const baseRows = categoryRows(sheet);
  const empty = sheet.empty;
  const chartMin = empty ? 0 : Math.max(TOP_CHART_MIN_MM, sum(baseRows) + AXIS_MM + 1);
  const topExtra = HEADING_MM + SPACING.titleGapMm;
  const total = empty ? 0 : sheet.assessments.length;
  const cellTextMm = Math.max(0, ...(empty ? [] : sheet.assessments.map(textMmOf)));
  const cellMin = Math.max(CELL_MIN_MM, cellTextMm + SPACING.cellTextGapMm + MIN_CHART_MM);
  const gridHead = HEADING_MM + SPACING.headingGapMm;
  const usable = CONTENT_HEIGHT_MM - SAFETY_MM;
  const rowsFor = (room: number, cell: number) => Math.max(0, Math.floor((room + CELL_GAP_MM) / (cell + CELL_GAP_MM)));
  const firstFixed = HEAD_MM + KPI_MM + FOOT_MM + (empty ? 0 : SPACING.kpiGapMm + topExtra + chartMin);
  const firstRoom = usable - firstFixed - (SPACING.sectionGapMm + gridHead);
  const otherRoom = usable - HEAD_MM - FOOT_MM - gridHead;
  const cells: number[] = [];
  let left = total;
  let room = firstRoom;
  do {
    const take = Math.min(left, rowsFor(room, cellMin) * CELL_COLUMNS);
    cells.push(take);
    left -= take;
    room = otherRoom;
    // A first page without room for a row of cells does not stop the others from starting on the next.
  } while (left > 0);
  const rowsOn = (count: number) => Math.ceil(count / CELL_COLUMNS);
  const gridMm = (count: number, cell: number) => (count === 0 ? 0 : gridHead + rowsOn(count) * cell + (rowsOn(count) - 1) * CELL_GAP_MM);
  // What is left on the first page after the minimum sizes.
  const firstRows = rowsOn(cells[0]!);
  const used0 = firstFixed + (cells[0]! > 0 ? SPACING.sectionGapMm + gridMm(cells[0]!, cellMin) : 0);
  let free = Math.max(0, usable - used0);
  let chartMm = chartMin;
  let cellMm = cellMin;
  if (!empty) {
    const grow = (limit: number) => { const d = Math.min(limit - chartMm, free); chartMm += d; free -= d; };
    grow(Math.min(TOP_CHART_MAX_MM, chartMm + free * (cells[0]! > 0 && cells.length === 1 ? TOP_SHARE : 1)));
    if (cells.length === 1 && firstRows > 0) {
      const d = Math.min(CELL_MAX_MM - cellMm, free / firstRows);
      cellMm += d;
      free -= d * firstRows;
    }
    grow(TOP_CHART_MAX_MM);
  }
  const extraRow = sheet.categories.length === 0 ? 0 : Math.min(CATEGORY_STRETCH_MM, Math.max(0, chartMm - sum(baseRows) - AXIS_MM) / sheet.categories.length);
  const categoryRowMm = baseRows.map((r) => r + extraRow);
  const topMm = empty ? 0 : topExtra + chartMm;
  const pageHeightsMm = cells.map((count, page) => {
    const first = page === 0;
    const own = count === 0 ? 0 : (first ? SPACING.sectionGapMm : 0) + gridMm(count, cellMm);
    return HEAD_MM + (first ? KPI_MM + (empty ? 0 : SPACING.kpiGapMm + topMm) : 0) + own + FOOT_MM;
  });
  return { topMm, chartMm, categoryRowMm, cellMm, cellTextMm, cells, pageHeightsMm };
}

// ── SVG parts ──

const text = (x: number, y: number, value: string, attrs = "") => `<text x="${mm(x)}" y="${mm(y)}" font-size="${CHART_FONT}" ${attrs}>${e(value)}</text>`;

/** Bars with the count above each and the mark below; zero counts have no label. `max` is the count of a full-height bar, shared by the charts of one sheet. */
function bars(sheet: StatsSheet, counts: readonly number[], width: number, height: number, max = Math.max(1, ...counts)): string {
  const top = CHART_FONT + 1.2;
  const bottom = CHART_FONT + 1.2;
  const plot = height - top - bottom;
  const slot = (width - 2) / counts.length;
  const barWidth = slot * 0.62;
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

/** Distance between a point and its label, and the width of a digit in em for the labels. */
const LABEL_GAP_MM = 2;
const LABEL_DIGIT_EM = 0.6;
const LABEL_PAD_MM = 1;
const DOT_R_MM = 0.9;
/** Space left and right of the first and last point so no point sits on the axis numbers. */
const LINE_INSET_MM = 5;

export interface LabelPoint {
  x: number;
  y: number;
  mean: number;
  text: string;
}
export interface LabelPlan {
  index: number;
  side: "above" | "below";
}
interface Box {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

const labelBox = (p: LabelPoint, side: LabelPlan["side"]): Box => {
  const w = ([...p.text].length * CHART_FONT * LABEL_DIGIT_EM) / 2 + LABEL_PAD_MM / 2;
  return side === "above" ? { x0: p.x - w, x1: p.x + w, y0: p.y - LABEL_GAP_MM - CHART_FONT, y1: p.y - LABEL_GAP_MM } : { x0: p.x - w, x1: p.x + w, y0: p.y + LABEL_GAP_MM, y1: p.y + LABEL_GAP_MM + CHART_FONT };
};
const touch = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
/** Whether a piece of the line runs through the box (sampled, a label is wide enough for that to be exact). */
const LINE_SAMPLE_MM = 0.3;
function crossesLine(box: Box, points: LabelPoint[]): boolean {
  for (let j = 0; j + 1 < points.length; j++) {
    const a = points[j]!;
    const b = points[j + 1]!;
    const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / LINE_SAMPLE_MM));
    for (let k = 0; k <= steps; k++) {
      const x = a.x + ((b.x - a.x) * k) / steps;
      const y = a.y + ((b.y - a.y) * k) / steps;
      if (x > box.x0 && x < box.x1 && y > box.y0 && y < box.y1) return true;
    }
  }
  return false;
}
const hitsDot = (box: Box, p: LabelPoint) => p.x + DOT_R_MM > box.x0 && p.x - DOT_R_MM < box.x1 && p.y + DOT_R_MM > box.y0 && p.y - DOT_R_MM < box.y1;

/**
 * Which values of the participation line get a label, and on which side: a low point (worse than both neighbours) is labelled
 * below its point, every other above, so the label stays off the line. First, last, best and worst always get one; further values
 * in the order of how far they are from the average, as long as they touch no label and no point.
 */
export function planParticipationLabels(points: LabelPoint[]): LabelPlan[] {
  const n = points.length;
  const low = (i: number) => n > 1 && (i === 0 || points[i]!.mean >= points[i - 1]!.mean) && (i === n - 1 || points[i]!.mean >= points[i + 1]!.mean);
  const preferred = (i: number): LabelPlan["side"] => (low(i) ? "below" : "above");
  const means = points.map((p) => p.mean);
  const best = means.indexOf(Math.min(...means));
  const worst = means.indexOf(Math.max(...means));
  const mandatory = [...new Set([0, n - 1, best, worst])].filter((i) => i >= 0 && i < n);
  const average = sum(means) / Math.max(1, n);
  const optional = points.map((_, i) => i).filter((i) => !mandatory.includes(i)).sort((a, b) => Math.abs(means[b]! - average) - Math.abs(means[a]! - average) || a - b);
  const placed: { index: number; side: LabelPlan["side"]; box: Box }[] = [];
  const free = (i: number, side: LabelPlan["side"]) => {
    const box = labelBox(points[i]!, side);
    return !placed.some((q) => touch(box, q.box)) && !points.some((q, j) => j !== i && hitsDot(box, q));
  };
  const clear = (i: number, side: LabelPlan["side"]) => free(i, side) && !crossesLine(labelBox(points[i]!, side), points);
  const place = (i: number, force: boolean) => {
    const first = preferred(i);
    const other = first === "above" ? "below" : "above";
    // Clear of the line if possible; the four that must be written take a place on the line rather than none.
    const side = clear(i, first) ? first : clear(i, other) ? other : !force ? null : free(i, first) ? first : free(i, other) ? other : first;
    if (side) placed.push({ index: i, side, box: labelBox(points[i]!, side) });
  };
  for (const i of mandatory) place(i, true);
  for (const i of optional) place(i, false);
  return placed.map(({ index, side }) => ({ index, side })).sort((a, b) => a.index - b.index);
}

/** Mean of each lesson as a line, grade 1 at the top; as many values are written as fit without touching, with a white outline. */
function line(sheet: StatsSheet, width: number, height: number): string {
  const points = sheet.participation;
  if (points.length === 0) return `<p class="none">${e(messages.plugin.empty)}</p>`;
  const left = 12;
  const right = 8;
  const top = CHART_FONT + LABEL_GAP_MM + 1;
  const dateRow = CHART_FONT + 1.4;
  const bottom = top + dateRow;
  const plotW = width - left - right;
  const plotH = height - top - bottom;
  const y = (grade: number) => top + (plotH * (grade - 1)) / 5;
  const x = (i: number) => (points.length === 1 ? left + plotW / 2 : left + LINE_INSET_MM + ((plotW - 2 * LINE_INSET_MM) * i) / (points.length - 1));
  const grid = [1, 2, 3, 4, 5, 6].map((g) => `<line x1="${left}" x2="${mm(width - right)}" y1="${mm(y(g))}" y2="${mm(y(g))}" stroke="${GRAY.track}" stroke-width="0.2"/>${text(left - 1.2, y(g) + CHART_FONT / 3, String(g), `text-anchor="end" fill="${GRAY.mid}"`)}`).join("");
  const path = points.map((p, i) => `${mm(x(i))},${mm(y(p.mean))}`).join(" ");
  const dots = points.map((p, i) => `<circle cx="${mm(x(i))}" cy="${mm(y(p.mean))}" r="${DOT_R_MM}" fill="${GRAY.ink}"/>`).join("");
  const plan = planParticipationLabels(points.map((p, i) => ({ x: x(i), y: y(p.mean), mean: p.mean, text: p.text })));
  const labels = plan.map(({ index, side }) => {
    const p = points[index]!;
    const at = side === "above" ? y(p.mean) - LABEL_GAP_MM : y(p.mean) + LABEL_GAP_MM + CHART_FONT * 0.8;
    return text(x(index), at, p.text, `class="pv" text-anchor="middle" fill="${GRAY.ink}" font-weight="600" stroke="#fff" stroke-width="0.7" stroke-linejoin="round" paint-order="stroke"`);
  }).join("");
  const dateY = height - 1;
  const dates = `${text(x(0), dateY, points[0]!.date, `text-anchor="middle" fill="${GRAY.mid}"`)}${points.length > 1 ? text(x(points.length - 1), dateY, points[points.length - 1]!.date, `text-anchor="middle" fill="${GRAY.mid}"`) : ""}`;
  return `<svg viewBox="0 0 ${mm(width)} ${mm(height)}" width="${mm(width)}mm" height="${mm(height)}mm" role="img">${grid}<polyline points="${path}" fill="none" stroke="${GRAY.ink}" stroke-width="0.4"/>${dots}${labels}${dates}</svg>`;
}

const TRACK_MM = 38;
/** Position on the track of the area bars: best to worst for grades and points, 0 to 100 % for percent. */
function scaleX(sheet: StatsSheet, value: number): number {
  const { origin, end } = sheet.categoryAxis;
  return 1 + ((TRACK_MM - 2) * (value - origin)) / (end - origin);
}

/** One area: its name, the mean on the scale, the value written out. */
function categoryRow(sheet: StatsSheet, c: StatsSheet["categories"][number], heightMm: number): string {
  const { origin, end } = sheet.categoryAxis;
  const track = c.mean === null
    ? ""
    : `<line x1="${mm(scaleX(sheet, origin))}" x2="${mm(scaleX(sheet, c.mean))}" y1="3" y2="3" stroke="${GRAY.bar}" stroke-width="0.6"/><circle cx="${mm(scaleX(sheet, c.mean))}" cy="3" r="1.3" fill="${GRAY.ink}"/>`;
  return `<div class="crow" style="height:${mm(heightMm)}mm"><span class="cname">${e(c.name)}</span><svg viewBox="0 0 ${TRACK_MM} 6" width="${TRACK_MM}mm" height="6mm" role="img"><line x1="${mm(scaleX(sheet, origin))}" x2="${mm(scaleX(sheet, end))}" y1="3" y2="3" stroke="${GRAY.track}" stroke-width="0.6"/>${track}</svg><span class="cval">${e(c.text)}</span></div>`;
}

function axis(sheet: StatsSheet): string {
  if (sheet.categoryAxis.unit === "percent") {
    const labels = sheet.categoryAxis.ticks.map((m) => text(scaleX(sheet, m), 5.4, `${m} %`, `text-anchor="middle" fill="${GRAY.mid}"`)).join("");
    return `<svg class="axis" viewBox="0 0 ${TRACK_MM} ${AXIS_MM}" width="${TRACK_MM}mm" height="${AXIS_MM}mm" overflow="visible" role="img">${labels}</svg>`;
  }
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
  return `<div class="kpis">${item(t.people, String(sheet.people))}${item(t.decimalAverage[sheet.decimalUnit], sheet.decimalAverage)}${item(t.finalAverage, sheet.finalAverage)}</div>`;
}

function topRow(sheet: StatsSheet, layout: StatsLayout): string {
  const p = messages.plugin;
  const chartH = layout.chartMm;
  const panel = (title: string, body: string) => `<section class="panel"><h2>${e(title)}</h2>${body}</section>`;
  const rows = sheet.categories.map((c, i) => categoryRow(sheet, c, layout.categoryRowMm[i]!)).join("");
  return `<div class="top" style="height:${mm(layout.topMm)}mm">${panel(p.finalsTitle, bars(sheet, sheet.finals, PANEL_WIDTH, chartH))}${panel(p.categoriesTitle, `${rows}<div class="crow axisrow"><span class="cname"></span>${axis(sheet)}<span class="cval"></span></div>`)}${panel(p.statsSheet.participationHeading(sheet.unit, sheet.participation.length), line(sheet, PANEL_WIDTH, chartH))}</div>`;
}

/** The text block has the same height in every cell and the bars share one measure, so baselines and bar heights agree on the whole sheet. */
function cell(sheet: StatsSheet, layout: StatsLayout, a: StatsSheet["assessments"][number], max: number): string {
  const chartH = layout.cellMm - layout.cellTextMm - SPACING.cellTextGapMm;
  return `<section class="cell"><div class="ctext" style="height:${mm(layout.cellTextMm)}mm"><div class="ct">${e(a.title)}</div><div class="cs">${e(a.sub)}</div></div>${bars(sheet, a.counts, CELL_WIDTH, chartH, max)}</section>`;
}

function foot(sheet: StatsSheet, number: number, total: number): string {
  const t = messages.plugin.statsSheet;
  const note = [t.scaleNote[sheet.unit], sheet.unit === "points" ? t.participationNote : ""].filter(Boolean).join(" · ");
  return `<footer class="foot"><span>${e(note)}</span>${total > 1 ? `<span class="pages">${e(messages.plugin.gradeOverview.page(number, total))}</span>` : ""}</footer>`;
}

function page(sheet: StatsSheet, layout: StatsLayout, index: number, first: number): string {
  const count = layout.cells[index]!;
  const first1 = index === 0;
  const max = Math.max(1, ...sheet.assessments.flatMap((a) => a.counts));
  const cells = sheet.assessments.slice(first, first + count).map((a) => cell(sheet, layout, a, max)).join("\n");
  const body = first1 ? `${kpis(sheet)}${sheet.empty ? `<p class="none big">${e(messages.plugin.noStats)}</p>` : topRow(sheet, layout)}` : "";
  const grid = count > 0 ? `<h3${first1 ? "" : ' class="cont"'}>${e(messages.plugin.assessmentsTitle)}</h3><div class="grid">${cells}</div>` : "";
  return `<article class="page">${head(sheet)}${body}${grid}${foot(sheet, index + 1, layout.cells.length)}</article>`;
}

const style = (layout: StatsLayout) => `<style>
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
.top { margin-top: ${SPACING.kpiGapMm}mm; display: grid; grid-template-columns: repeat(3, ${mm(PANEL_WIDTH)}mm); column-gap: ${GAP_MM}mm; }
.panel { min-width: 0; }
h2, h3 { font-size: 9pt; font-weight: 600; margin: 0; height: ${HEADING_MM}mm; line-height: ${HEADING_MM}mm; }
.panel h2 { margin-bottom: ${SPACING.titleGapMm}mm; white-space: nowrap; }
h3 { margin-top: ${SPACING.sectionGapMm}mm; margin-bottom: ${SPACING.headingGapMm}mm; border-top: 0.4pt solid #999; padding-top: 0; }
h3.cont { margin-top: 0; border-top: 0; }
svg { display: block; }
.crow { display: flex; align-items: center; gap: 1.5mm; }
.cname { width: ${NAME_WIDTH_MM}mm; font-size: ${TEXT_PT}pt; overflow-wrap: anywhere; }
.cval { font-size: 8pt; font-weight: 700; width: 13mm; text-align: right; white-space: nowrap; }
.axisrow { height: ${AXIS_MM}mm; align-items: flex-start; }
.none { margin: 2mm 0 0; color: #555; }
.none.big { font-size: 9pt; margin-top: 8mm; }
.grid { display: grid; grid-template-columns: repeat(${CELL_COLUMNS}, ${mm(CELL_WIDTH)}mm); column-gap: ${CELL_GAP_MM}mm; row-gap: ${CELL_GAP_MM}mm; }
.cell { height: ${mm(layout.cellMm)}mm; overflow: hidden; }
.cell svg { margin-top: ${SPACING.cellTextGapMm}mm; }
.ctext { overflow: hidden; }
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
  return `<!doctype html><html lang="${e(language)}"><head><meta charset="utf-8"><title>${e(messages.plugin.statsSheet.heading)}</title>${style(layout)}</head><body>${pages.join("\n")}</body></html>`;
}

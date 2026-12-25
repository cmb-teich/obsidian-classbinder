/**
 * Small SVG charts in Obsidian colours (CSS classes only, no chart library).
 * Every chart has a summary as accessible name and, where asked, a table with the same values.
 */
import { GRADE_SCALE, messages, type GradeScale, shownDecimal } from "../../src/core/index.js";
import { marksOf } from "./marks.js";
import { categoryAxis } from "./statistics.js";

const text = messages.plugin;
const SVG = "http://www.w3.org/2000/svg";
/** Points have 16 marks; every third label keeps the axis readable (15, 12, 9, 6, 3, 0). */
const POINT_LABEL_STEP = 3;
const isLabelled = (scale: GradeScale, mark: number) => scale.unit === "grade" || (scale.best - mark) % POINT_LABEL_STEP === 0;

export const decimal = (value: number) => shownDecimal(value.toFixed(2));

/** A percent mean as the table shows it: cut to one decimal, without a trailing ",0". */
export const percentText = (value: number) => `${shownDecimal((Math.trunc(value * 10) / 10).toFixed(1).replace(/\.0$/, ""))} %`;

type Attrs = Record<string, string | number>;

function svgOf(figure: HTMLElement, width: number, height: number, label: string): SVGSVGElement {
  return figure.createSvg("svg", { attr: { viewBox: `0 0 ${width} ${height}`, role: "img", "aria-label": label } });
}

function el(parent: SVGElement, name: string, attrs: Attrs, cls: string, content?: string): SVGElement {
  const node = activeDocument.createElementNS(SVG, name);
  node.setAttribute("class", cls);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  if (content !== undefined) node.textContent = content;
  parent.appendChild(node);
  return node;
}

function tooltip(node: SVGElement, value: string): void {
  el(node, "title", {}, "", value);
}

/** Collapsed table with the values of a chart: the text alternative for screen readers and exact reading. */
function valueTable(figure: HTMLElement, head: readonly string[], rows: readonly (readonly string[])[]): void {
  const details = figure.createEl("details", { cls: "classbinder-chart-table" });
  details.createEl("summary", { text: text.chartAsTable });
  const table = details.createEl("table");
  const tr = table.createEl("thead").createEl("tr");
  for (const h of head) tr.createEl("th", { text: h, attr: { scope: "col" } });
  const body = table.createEl("tbody");
  for (const row of rows) {
    const line = body.createEl("tr");
    row.forEach((cell, i) => line.createEl(i === 0 ? "th" : "td", { text: cell, attr: i === 0 ? { scope: "row" } : {} }));
  }
}

function startFigure(parent: HTMLElement, title: string | undefined): HTMLElement {
  const figure = parent.createEl("figure", { cls: "classbinder-chart" });
  if (title) figure.createEl("figcaption", { cls: "classbinder-chart-title", text: title });
  return figure;
}

// ── Bars: how many students got grade 1 to 6 ────────────────────────────────

export interface DistributionOptions {
  title?: string;
  /** Mean of the grades, shown in the summary. */
  mean?: number;
  compact?: boolean;
  /** Grades 1 to 6 (default) or points 15 to 0. */
  scale?: GradeScale;
}

export function renderDistribution(parent: HTMLElement, counts: readonly number[], options: DistributionOptions = {}): void {
  const scale = options.scale ?? GRADE_SCALE;
  const marks = marksOf(scale);
  const figure = startFigure(parent, options.title);
  const total = counts.reduce((a, b) => a + b, 0);
  const summary = text.distributionSummary(marks, counts, total, options.mean === undefined ? null : decimal(options.mean), scale.unit);
  const width = options.compact ? 220 : 320;
  const height = options.compact ? 100 : 150;
  const pad = { top: 16, bottom: 18, side: 6 };
  const svg = svgOf(figure, width, height, summary);
  svg.addClass(options.compact ? "is-compact" : "is-wide");
  const most = Math.max(1, ...counts);
  const slot = (width - 2 * pad.side) / marks.length;
  const barWidth = Math.min(28, slot - 8);
  const plot = height - pad.top - pad.bottom;
  el(svg, "line", { x1: pad.side, x2: width - pad.side, y1: height - pad.bottom, y2: height - pad.bottom }, "classbinder-chart-axis");
  marks.forEach((grade, i) => {
    const count = counts[i] ?? 0;
    const x = pad.side + slot * i + (slot - barWidth) / 2;
    const h = (plot * count) / most;
    const group = el(svg, "g", {}, "classbinder-chart-bar");
    tooltip(group, text.gradeCount(grade, count, scale.unit));
    if (count > 0) el(group, "rect", { x, y: height - pad.bottom - h, width: barWidth, height: h, rx: 3 }, "classbinder-chart-fill");
    if (count > 0 || scale.unit === "grade") el(group, "text", { x: x + barWidth / 2, y: height - pad.bottom - h - 4, "text-anchor": "middle" }, "classbinder-chart-value", String(count));
    if (isLabelled(scale, grade)) el(group, "text", { x: x + barWidth / 2, y: height - 4, "text-anchor": "middle" }, "classbinder-chart-label", String(grade));
  });
  if (!options.compact) valueTable(figure, [text.gradeColumn[scale.unit], text.countColumn], marks.map((g, i) => [String(g), String(counts[i] ?? 0)]));
}

// ── Dots on the grade scale: course mean per category ───────────────────────

export interface ScaleItem {
  label: string;
  value: number | null;
}

/** Rough width of one character at the chart's 11px font, and the room kept left of a label. */
const LABEL_CHAR_WIDTH = 6.4;
const LABEL_GAP = 14;
const MIN_LABEL_WIDTH = 130;
const MAX_LABEL_WIDTH = 260;

/** Width of the name column: long names (also self-chosen ones) get room instead of running out of the card. */
export function scaleLabelWidth(labels: readonly string[]): number {
  const longest = Math.max(0, ...labels.map((l) => l.length));
  return Math.min(MAX_LABEL_WIDTH, Math.max(MIN_LABEL_WIDTH, Math.ceil(longest * LABEL_CHAR_WIDTH) + LABEL_GAP));
}

/** The label, shortened with an ellipsis when even the widest column cannot hold it. */
export function fitLabel(label: string, labelWidth: number): string {
  const fits = Math.floor((labelWidth - LABEL_GAP) / LABEL_CHAR_WIDTH);
  return label.length <= fits ? label : `${label.slice(0, Math.max(1, fits - 1))}…`;
}

/** `isPercent`: the values are percent, drawn from 0 on the left to 100 on the right (higher is better). */
export function renderScale(parent: HTMLElement, items: readonly ScaleItem[], title?: string, scale: GradeScale = GRADE_SCALE, isPercent = false): void {
  const axis = categoryAxis(scale, isPercent);
  const best = axis.origin;
  const worst = axis.end;
  const shown = (value: number) => (isPercent ? percentText(value) : decimal(value));
  const ticks = isPercent ? axis.ticks : marksOf(scale).filter((m) => isLabelled(scale, m));
  const figure = startFigure(parent, title);
  const summary = items.map((i) => `${i.label}: ${i.value === null ? text.noValue : shown(i.value)}`).join("; ");
  const row = 28;
  const labelWidth = scaleLabelWidth(items.map((i) => i.label));
  const width = labelWidth + 290;
  const right = 44;
  const height = items.length * row + 20;
  const svg = svgOf(figure, width, height, summary);
  const x = (grade: number) => labelWidth + ((width - labelWidth - right) * (grade - best)) / (worst - best);
  for (const grade of ticks) {
    el(svg, "line", { x1: x(grade), x2: x(grade), y1: 4, y2: height - 18 }, "classbinder-chart-grid");
    el(svg, "text", { x: x(grade), y: height - 4, "text-anchor": "middle" }, "classbinder-chart-label", isPercent ? `${grade} %` : String(grade));
  }
  items.forEach((item, i) => {
    const y = i * row + row / 2 + 2;
    el(svg, "text", { x: labelWidth - 10, y: y + 4, "text-anchor": "end" }, "classbinder-chart-name", fitLabel(item.label, labelWidth));
    el(svg, "line", { x1: x(best), x2: x(worst), y1: y, y2: y }, "classbinder-chart-track");
    if (item.value === null) return;
    const group = el(svg, "g", {}, "classbinder-chart-point");
    tooltip(group, `${item.label}: ${shown(item.value)}`);
    el(group, "line", { x1: x(best), x2: x(item.value), y1: y, y2: y }, "classbinder-chart-stem");
    el(group, "circle", { cx: x(item.value), cy: y, r: 5 }, "classbinder-chart-dot is-accent");
    el(group, "text", { x: width - 4, y: y + 4, "text-anchor": "end" }, "classbinder-chart-value", shown(item.value));
  });
  valueTable(figure, [text.categoryColumn, text.meanColumn], items.map((i) => [i.label, i.value === null ? text.noValue : shown(i.value)]));
}

// ── Line over the lessons, grade 1 at the top (lessons are always graded 1 to 6) ──

export interface LinePoint {
  date: string;
  /** Single mark (dot); omit for a line only. */
  dot?: number;
  /** Value of the line at this lesson. */
  line: number;
  /** Text for the tooltip. */
  title: string;
}

export interface LineOptions {
  title?: string;
  summary: string;
  dotLabel?: string;
  lineLabel: string;
  shortDate: (iso: string) => string;
  table?: { head: readonly string[]; rows: readonly (readonly string[])[] };
}

export function renderLine(parent: HTMLElement, points: readonly LinePoint[], options: LineOptions): void {
  const figure = startFigure(parent, options.title);
  const width = 300;
  const height = 120;
  const pad = { left: 22, right: 8, top: 8, bottom: 18 };
  const svg = svgOf(figure, width, height, options.summary);
  const plotWidth = width - pad.left - pad.right;
  const plotHeight = height - pad.top - pad.bottom;
  const x = (i: number) => pad.left + (points.length === 1 ? plotWidth / 2 : (plotWidth * i) / (points.length - 1));
  const { best, worst } = GRADE_SCALE;
  const y = (grade: number) => pad.top + (plotHeight * (grade - best)) / (worst - best);
  for (const grade of marksOf(GRADE_SCALE)) {
    el(svg, "line", { x1: pad.left, x2: width - pad.right, y1: y(grade), y2: y(grade) }, "classbinder-chart-grid");
    el(svg, "text", { x: pad.left - 6, y: y(grade) + 3.5, "text-anchor": "end" }, "classbinder-chart-label", String(grade));
  }
  const path = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.line).toFixed(1)}`).join(" ");
  el(svg, "path", { d: path }, "classbinder-chart-mean");
  points.forEach((p, i) => {
    const group = el(svg, "g", {}, "classbinder-chart-point");
    tooltip(group, p.title);
    const cy = y(p.dot ?? p.line);
    el(group, "circle", { cx: x(i), cy, r: 9 }, "classbinder-chart-hit");
    el(group, "circle", { cx: x(i), cy, r: p.dot === undefined ? 3 : 4 }, p.dot === undefined ? "classbinder-chart-dot is-accent" : "classbinder-chart-dot");
  });
  const ends = points.length === 1 ? [[0, "middle"]] : [[0, "start"], [points.length - 1, "end"]];
  for (const [i, anchor] of ends as [number, string][]) {
    el(svg, "text", { x: x(i), y: height - 4, "text-anchor": anchor }, "classbinder-chart-label", options.shortDate(points[i]!.date));
  }
  const legend = figure.createDiv({ cls: "classbinder-chart-legend" });
  if (options.dotLabel) {
    legend.createSpan({ cls: "classbinder-legend-dot" });
    legend.createSpan({ text: options.dotLabel });
  }
  legend.createSpan({ cls: "classbinder-legend-line" });
  legend.createSpan({ text: options.lineLabel });
  if (options.table) valueTable(figure, options.table.head, options.table.rows);
}

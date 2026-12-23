/**
 * A printable list for noting participation by hand during lessons, to be entered later under "Grade lesson".
 * Neutral HTML for the PDF printer of Obsidian (as sheet-html.ts): class, subject and term at the top,
 * an empty date, the names, and empty fields. Never any grades, averages or student IDs next to a name.
 */
import { messages } from "../../src/core/index.js";
import { escapeHtml } from "./sheet-html.js";

export const MIN_DATES = 1;
export const MAX_DATES = 8;
/** Up to this many names fit on one A4 page with rows that are still easy to write in. */
export const ROWS_PER_PAGE = 32;
/** Room for the rows on one page, in mm: 273 mm of page content minus heading, fields, table head and footer. */
const ROWS_ROOM_MM = 220;
/** Short lists do not get huge rows. */
const MAX_ROW_MM = 11;
const GRADES = [1, 2, 3, 4, 5, 6];
/** Longer names get a smaller font and at most two lines, so every row keeps its height. */
const LONG_NAME = 26;

export interface ListMember {
  label: string;
  sortKey: string;
}

export interface ListMembership {
  studentId: string;
  from: string;
  to?: string;
}

/** Only who belongs to the class on that day, sorted like the grade table. Without a membership list: everyone. */
export function membersOn<T extends ListMember & { studentId: string }>(rows: readonly T[], memberships: readonly ListMembership[] | undefined, day: string): T[] {
  const current = memberships && new Set(memberships.filter((m) => m.from <= day && (m.to === undefined || m.to >= day)).map((m) => m.studentId));
  return rows.filter((r) => !current || current.has(r.studentId)).sort((a, b) => a.sortKey.localeCompare(b.sortKey, "de"));
}

/** How many names go on each page: as few pages as possible, filled evenly. */
export function pageSizes(count: number): number[] {
  if (count === 0) return [0];
  const pages = Math.ceil(count / ROWS_PER_PAGE);
  const base = Math.floor(count / pages);
  return Array.from({ length: pages }, (_, i) => base + (i < count % pages ? 1 : 0));
}

/** Row height in mm for a page with that many names. */
export const rowHeight = (rows: number): number => Math.min(MAX_ROW_MM, Math.floor((ROWS_ROOM_MM / Math.max(rows, 1)) * 10) / 10);

export type ListTemplate = "lesson" | "overview";
export const OVERVIEW_DATES = 5;

export interface ParticipationList {
  className: string;
  subject: string;
  term: string;
  names: readonly string[];
  /** Lesson sheet: one lesson with grades to circle; overview sheet: empty columns for own marks. */
  template: ListTemplate;
  /** Lessons on an overview sheet, 1 to 8; a lesson sheet has one. */
  dates: number;
}

export function clampDates(value: number): number {
  return Math.min(MAX_DATES, Math.max(MIN_DATES, Math.round(Number.isFinite(value) ? value : MIN_DATES)));
}

function page(list: ParticipationList, names: readonly string[], first: number, number: number, total: number): string {
  const t = messages.plugin.participationList;
  const e = escapeHtml;
  const single = list.template === "lesson";
  const height = rowHeight(names.length);
  const field = (label: string, value: string, cls = "") => `<div class="field ${cls}"><div class="label">${e(label)}</div><div class="value">${e(value)}</div></div>`;
  const dateField = single ? `<div class="field date"><div class="label">${e(t.date)}</div><div class="value line"></div></div>` : "";
  const head = single
    ? `<th class="nr">${e(t.number)}</th><th>${e(t.name)}</th><th class="marks">${e(t.grade)}</th><th class="excused">${e(t.excused)}</th><th class="remark">${e(t.remark)}</th>`
    : `<th class="nr">${e(t.number)}</th><th>${e(t.name)}</th>${Array.from({ length: list.dates }, () => `<th class="when"><span class="label">${e(t.date)}</span><span class="line"></span></th>`).join("")}`;
  const cells = single
    ? `<td class="marks">${GRADES.map((g) => `<span>${g}</span>`).join("")}</td><td class="excused"><span class="box"></span></td><td class="remark"></td>`
    : Array.from({ length: list.dates }, () => `<td class="when"></td>`).join("");
  const rows = names.map((name, i) => `<tr style="height:${height}mm"><td class="nr">${first + i + 1}</td><td class="name"><div class="${name.length > LONG_NAME ? "n long" : "n"}">${e(name)}</div></td>${cells}</tr>`).join("");
  const legend = single ? t.legendSingle : t.legendMany;
  const footer = `<footer class="foot"><span>${e(legend)}</span>${total > 1 ? `<span>${e(t.page(number, total))}</span>` : ""}</footer>`;
  return `<article class="page${single ? " single" : " many"}">
<h1>${e(t.heading)}</h1>
<div class="fields">${field(t.className, list.className)}${field(t.subject, list.subject)}${field(t.term, list.term, "term")}${dateField}</div>
<table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table>
${footer}
</article>`;
}

const STYLE = `<style>
@page { size: A4; margin: 12mm 14mm 12mm 16mm; }
@media screen { body { width: 210mm; padding: 12mm 14mm 12mm 16mm; background: #fff; } }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Helvetica Neue", Arial, sans-serif; font-size: 10pt; line-height: 1.2; color: #111; font-variant-numeric: tabular-nums; }
.page { height: 272mm; display: flex; flex-direction: column; break-after: page; overflow: hidden; }
.page:last-child { break-after: auto; }
h1 { font-size: 16pt; font-weight: 600; margin: 0 0 3mm; }
.fields { display: grid; grid-template-columns: 1fr 1fr 1.4fr 1.8fr; gap: 5mm; padding-bottom: 3mm; margin-bottom: 3mm; border-bottom: 0.5pt solid #999; }
.many .fields { grid-template-columns: 1fr 1fr 1.4fr 1.8fr; }
.label { font-size: 7pt; color: #555; text-transform: uppercase; letter-spacing: 0.04em; }
.field .value { font-size: 11pt; font-weight: 500; margin-top: 1mm; overflow-wrap: anywhere; }
.field.term .value { white-space: nowrap; }
.field.date .value.line { height: 5.5mm; border-bottom: 0.75pt solid #111; }
table { width: 100%; border-collapse: collapse; table-layout: fixed; }
th { font-weight: 600; text-align: left; font-size: 8pt; padding: 1mm 1.5mm; border-bottom: 0.75pt solid #111; vertical-align: bottom; }
td { padding: 0 1.5mm; border-bottom: 0.4pt solid #bbb; vertical-align: middle; }
th.nr, td.nr { width: 8mm; text-align: right; color: #666; }
td.name .n { overflow-wrap: anywhere; line-height: 1.1; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
td.name .n.long { font-size: 8pt; }
.single th:nth-child(2) { width: 52mm; }
th.marks, td.marks { width: 46mm; }
td.marks { display: table-cell; }
td.marks span { display: inline-block; width: 7mm; text-align: center; font-size: 9.5pt; color: #444; }
th.excused, td.excused { width: 8mm; text-align: center; }
.box { display: inline-block; width: 3.6mm; height: 3.6mm; border: 0.6pt solid #666; vertical-align: middle; }
td.remark { border-left: 0.4pt solid #bbb; }
.many th:nth-child(2) { width: 52mm; }
th.when { border-left: 0.4pt solid #bbb; }
th.when .label { display: block; font-weight: 400; }
th.when .line { display: block; height: 5mm; border-bottom: 0.6pt solid #666; margin-top: 0.5mm; }
td.when { border-left: 0.4pt solid #bbb; }
tr { break-inside: avoid; }
.foot { margin-top: auto; padding-top: 2mm; display: flex; justify-content: space-between; font-size: 7.5pt; color: #666; }
</style>`;

/** The whole document: one page, or more with the heading repeated when the class has more than 32 names. */
export function participationListHtml(list: ParticipationList, language = "de"): string {
  const sizes = pageSizes(list.names.length);
  let first = 0;
  const pages = sizes.map((size, i) => {
    const html = page(list, list.names.slice(first, first + size), first, i + 1, sizes.length);
    first += size;
    return html;
  });
  return `<!doctype html><html lang="${language}"><head><meta charset="utf-8"><title>${escapeHtml(messages.plugin.participationList.heading)}</title>${STYLE}</head><body>${pages.join("\n")}</body></html>`;
}

const UNSAFE = /[\\/:*?"<>|]/g;

export function participationListFileName(className: string, subject: string, term: string): string {
  return `${messages.plugin.participationList.fileName} ${className} ${subject} ${term.replace("/", "-")}.pdf`.replace(UNSAFE, "-");
}

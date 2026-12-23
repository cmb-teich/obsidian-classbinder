/**
 * A printable list for noting participation by hand during lessons, to be entered later under "Grade lesson".
 * Neutral HTML for the PDF printer of Obsidian (as sheet-html.ts): class, subject and term at the top,
 * an empty date, the names, and empty fields. Never any grades, averages or student IDs next to a name.
 */
import { messages } from "../../src/core/index.js";
import { escapeHtml } from "./sheet-html.js";

export const MIN_DATES = 1;
/** With the date written upright in the head, 16 columns of 7.5 mm fit beside number and name. */
export const MAX_DATES = 16;
/** Up to this many names fit on one A4 page with rows that are still easy to write in. */
export const ROWS_PER_PAGE = 32;
/** Room for the rows on one page, in mm: 273 mm of page content minus heading, fields, table head and footer. */
const ROWS_ROOM_MM = 220;
/** The overview sheet has a taller head for the upright dates. */
const OVERVIEW_ROWS_ROOM_MM = 212;
/** Every fifth date column gets a stronger line, to find a column quickly. */
const GROUP = 5;
/** Short lists do not get huge rows. */
const MAX_ROW_MM = 11;
const GRADES = [1, 2, 3, 4, 5, 6];
/** Longer names get a smaller font and at most two lines, so every row keeps its height. */
const LONG_NAME = 26;
const VERY_LONG_NAME = 52;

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
export const rowHeight = (rows: number, room = ROWS_ROOM_MM): number => Math.min(MAX_ROW_MM, Math.floor((room / Math.max(rows, 1)) * 10) / 10);

/** Row height on an overview sheet. */
export const overviewRowHeight = (rows: number): number => rowHeight(rows, OVERVIEW_ROWS_ROOM_MM);

export type ListTemplate = "lesson" | "overview";
/** What stands in the name column: the names, or only the codes (a covered list). */
export type ListDisplay = "names" | "ids";
export const OVERVIEW_DATES = 12;

export interface ParticipationList {
  className: string;
  subject: string;
  term: string;
  names: readonly string[];
  /** Header of the name column; default names. */
  display?: ListDisplay;
  /** Lesson sheet: one lesson with grades to circle; overview sheet: empty columns for own marks. */
  template: ListTemplate;
  /** Lessons on an overview sheet, 1 to 16; a lesson sheet has one. */
  dates: number;
}

export interface ListPerson extends ListMember {
  studentId: string;
}

/**
 * The people of a list in print order. With codes the order follows the codes, so a covered sheet
 * does not reveal who is who through the alphabet; the code list uses the same order and numbers.
 */
export function listPeople(
  rows: readonly { studentId: string }[],
  memberships: readonly ListMembership[] | undefined,
  day: string,
  names: ReadonlyMap<string, string>,
  sortKeys: ReadonlyMap<string, string>,
  display: ListDisplay,
): (ListPerson & { name: string })[] {
  const people = rows.map((r) => {
    const name = names.get(r.studentId) ?? r.studentId;
    return { studentId: r.studentId, name, label: display === "ids" ? r.studentId : name, sortKey: display === "ids" ? r.studentId : (sortKeys.get(r.studentId) ?? name) };
  });
  return membersOn(people, memberships, day);
}

export function clampDates(value: number): number {
  return Math.min(MAX_DATES, Math.max(MIN_DATES, Math.round(Number.isFinite(value) ? value : MIN_DATES)));
}

function page(list: ParticipationList, names: readonly string[], first: number, number: number, total: number): string {
  const t = messages.plugin.participationList;
  const e = escapeHtml;
  const single = list.template === "lesson";
  const nameHead = list.display === "ids" ? t.code : t.name;
  const height = single ? rowHeight(names.length) : overviewRowHeight(names.length);
  const group = (i: number) => ((i + 1) % GROUP === 0 && i + 1 < list.dates ? " group" : "");
  const field = (label: string, value: string, cls = "") => `<div class="field ${cls}"><div class="label">${e(label)}</div><div class="value">${e(value)}</div></div>`;
  const dateField = single ? `<div class="field date"><div class="label">${e(t.date)}</div><div class="value line"></div></div>` : "";
  const head = single
    ? `<th class="nr">${e(t.number)}</th><th>${e(nameHead)}</th><th class="marks">${e(t.grade)}</th><th class="excused">${e(t.excused)}</th><th class="remark">${e(t.remark)}</th>`
    : `<th class="nr">${e(t.number)}</th><th class="who"><span class="hint">${e(t.dateHint)}</span><span>${e(nameHead)}</span></th>${Array.from({ length: list.dates }, (_, i) => `<th class="when${group(i)}"></th>`).join("")}`;
  const cells = single
    ? `<td class="marks">${GRADES.map((g) => `<span>${g}</span>`).join("")}</td><td class="excused"><span class="box"></span></td><td class="remark"></td>`
    : Array.from({ length: list.dates }, (_, i) => `<td class="when${group(i)}"></td>`).join("");
  const rows = names.map((name, i) => `<tr style="height:${height}mm"><td class="nr">${first + i + 1}</td><td class="name"><div class="${name.length > VERY_LONG_NAME ? "n long very" : name.length > LONG_NAME ? "n long" : "n"}">${e(name)}</div></td>${cells}</tr>`).join("");
  const legend = single ? t.legendSingle : t.legendMany;
  const footer = `<footer class="foot"><span>${e(legend)}</span>${total > 1 ? `<span>${e(t.page(number, total))}</span>` : ""}</footer>`;
  return `<article class="page${single ? " single" : " many"}">
<h1>${e(t.heading)}</h1>
<div class="fields">${field(t.className, list.className)}${field(t.subject, list.subject)}${field(t.term, list.term, "term")}${dateField}</div>
<table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table>
${footer}
</article>`;
}

export interface KeyListEntry {
  studentId: string;
  name: string;
}

export interface KeyList {
  className: string;
  subject: string;
  term: string;
  /** In the order and with the numbers of the covered sheets. */
  entries: readonly KeyListEntry[];
}

function keyPage(list: KeyList, entries: readonly KeyListEntry[], first: number, number: number, total: number): string {
  const t = messages.plugin.participationList;
  const e = escapeHtml;
  const height = rowHeight(entries.length);
  const field = (label: string, value: string, cls = "") => `<div class="field ${cls}"><div class="label">${e(label)}</div><div class="value">${e(value)}</div></div>`;
  const rows = entries.map((p, i) => `<tr style="height:${height}mm"><td class="nr">${first + i + 1}</td><td class="code">${e(p.studentId)}</td><td class="name"><div class="${p.name.length > VERY_LONG_NAME ? "n long very" : p.name.length > LONG_NAME ? "n long" : "n"}">${e(p.name)}</div></td></tr>`).join("");
  return `<article class="page key">
<h1>${e(t.keyHeading)}</h1>
<div class="fields">${field(t.className, list.className)}${field(t.subject, list.subject)}${field(t.term, list.term, "term")}</div>
<table><thead><tr><th class="nr">${e(t.number)}</th><th class="code">${e(t.code)}</th><th>${e(t.name)}</th></tr></thead><tbody>${rows}</tbody></table>
<footer class="foot"><span>${e(t.keyHint)}</span>${total > 1 ? `<span>${e(t.page(number, total))}</span>` : ""}</footer>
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
td.name .n.very { font-size: 6.5pt; -webkit-line-clamp: 3; }
.single th:nth-child(2) { width: 52mm; }
th.marks, td.marks { width: 46mm; }
td.marks { display: table-cell; }
td.marks span { display: inline-block; width: 7mm; text-align: center; font-size: 9.5pt; color: #444; }
th.excused, td.excused { width: 8mm; text-align: center; }
.box { display: inline-block; width: 3.6mm; height: 3.6mm; border: 0.6pt solid #666; vertical-align: middle; }
td.remark { border-left: 0.4pt solid #bbb; }
.many th:nth-child(2) { width: 52mm; }
.key th.code, .key td.code { width: 28mm; font-weight: 500; letter-spacing: 0.03em; }
.many thead th { height: 20mm; vertical-align: bottom; }
th.who { position: relative; }
th.who .hint { position: absolute; top: 0; right: 1.5mm; font-size: 7pt; font-weight: 400; color: #666; }
th.when, td.when { border-left: 0.4pt solid #bbb; }
th.when.group, td.when.group { border-right: 0.9pt solid #555; }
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

/** Code list: the key to covered sheets. Same page logic as the sheets, so up to 32 people fit on one page. */
export function keyListHtml(list: KeyList, language = "de"): string {
  const sizes = pageSizes(list.entries.length);
  let first = 0;
  const pages = sizes.map((size, i) => {
    const html = keyPage(list, list.entries.slice(first, first + size), first, i + 1, sizes.length);
    first += size;
    return html;
  });
  return `<!doctype html><html lang="${language}"><head><meta charset="utf-8"><title>${escapeHtml(messages.plugin.participationList.keyHeading)}</title>${STYLE}</head><body>${pages.join("\n")}</body></html>`;
}

const UNSAFE = /[\\/:*?"<>|]/g;

export function participationListFileName(className: string, subject: string, term: string, kind: "list" | "key" = "list"): string {
  const t = messages.plugin.participationList;
  return `${kind === "key" ? t.keyFileName : t.fileName} ${className} ${subject} ${term.replace("/", "-")}.pdf`.replace(UNSAFE, "-");
}

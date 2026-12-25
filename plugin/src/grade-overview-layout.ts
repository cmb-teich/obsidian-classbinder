/**
 * Where everything goes on the A4 landscape pages of the grade overview, worked out in millimetres before the page is written,
 * so the result does not depend on a script in the print window and can be tested: the font (as large as fits, never below
 * MIN_FONT_PT), which single assessments are shown, the width of every column and how the people are spread over the pages.
 * Widths and heights are estimates with a safety margin; a name is never cut, it wraps.
 */
import type { GradeOverview, OverviewArea } from "./grade-overview.js";
import { messages } from "../../src/core/index.js";

export const MIN_FONT_PT = 7.5;
/** From large to small; down to 8 pt only single assessments are given up, 7.5 pt is the last resort. */
const FONTS_PT = [9, 8.5, 8, MIN_FONT_PT];
const COMFORT_FONTS_PT = FONTS_PT.filter((f) => f >= 8);

const PT_MM = 0.3528;
/** Average width of a character in em, for digits and mixed text in the system font, with some room. */
const CHAR_EM = 0.58;
/** Letters of names and headings are narrower than digits on average. */
const TEXT_EM = 0.53;
const LINE_FACTOR = 1.25;
/** The date in the head of a single assessment is set a little smaller. */
const DATE_SHRINK_PT = 1.5;
const MIN_DATE_PT = 6;

export const PAGE_WIDTH_MM = 297;
export const PAGE_HEIGHT_MM = 210;
export const MARGIN_X_MM = 12;
export const MARGIN_Y_MM = 10;
export const CONTENT_WIDTH_MM = PAGE_WIDTH_MM - 2 * MARGIN_X_MM;
export const CONTENT_HEIGHT_MM = PAGE_HEIGHT_MM - 2 * MARGIN_Y_MM;
/** Title and the line with class, subject, term, teacher and date. */
export const HEAD_MM = 19.8;
/** Legend, averages, distribution; page number. */
export const FOOT_MM = 12.2;
const FOOT_FONT_PT = 7.5;
/** A further line in the foot: the note on the single assessments left out. */
const FOOT_LINE_MM = FOOT_FONT_PT * PT_MM * LINE_FACTOR;
/** Kept free below the estimate. */
const SAFETY_MM = 1.8;
const CELL_PAD_MM = 2.4;
const ITEM_PAD_MM = 1.6;
/** The browser draws a fine line at least one pixel (0.265 mm) thick. */
const LINE_MM = 0.27;
/** Padding above and below the text of a row, and its fine line. */
const ROW_PAD_MM = 1.0 + LINE_MM;
/** Padding of the head cells plus its strong line. */
const HEAD_PAD_MM = 1.2 + LINE_MM;
const NAME_NEED_CAP_MM = 55;
const NAME_GROW_CAP_MM = 75;
/** Columns grow at most this much when there is room left over. */
const MAX_GROWTH = 1.5;
/** Text wraps at word ends; the width counts a little narrower than the cell, and bold is wider than regular. */
const WRAP_ROOM = 0.95;
const BOLD_FACTOR = 1.08;
/** Rounding noise in sums of heights. */
const EPSILON = 1e-6;

export interface OverviewLayout {
  font: number;
  /** Per area: its single assessments are shown. True for an area without any. */
  itemsShown: boolean[];
  itemsOmitted: boolean;
  /** The names of the areas whose single assessments are left out, in the order of the table. */
  omitted: string[];
  /** Height of the foot, a line more where the areas that lack single assessments are named. */
  footMm: number;
  /** Column widths in mm. */
  columns: { nr: number; name: number; areas: { items: number[]; mean: number }[]; previous: number; decimal: number; final: number };
  tableWidthMm: number;
  /** Lines of the name of each person. */
  rowLines: number[];
  rowHeightsMm: number[];
  /** Lines of the area names in the head. */
  groupLines: number;
  lineMm: number;
  /** How many people stand on each page. */
  pages: number[];
  /** What each page takes in all, from the title to the foot. */
  pageHeightsMm: number[];
  usedHeightMm: number;
}

const chars = (value: string) => [...value].length;
const width = (count: number, pt: number, em = CHAR_EM) => count * em * pt * PT_MM;
/** Number of lines when the words are filled into a cell, one after the other. */
function wrapLines(value: string, cellMm: number, pt: number, bold = false): number {
  const room = (cellMm - CELL_PAD_MM) * WRAP_ROOM;
  const unit = width(1, pt, TEXT_EM) * (bold ? BOLD_FACTOR : 1);
  const space = unit;
  let lines = 1;
  let used = 0;
  // The browser also breaks after a hyphen: "Meier-Schulz" may stand on two lines.
  for (const word of value.replace(/-/g, "- ").split(/\s+/).filter(Boolean)) {
    const need = chars(word) * unit;
    if (used > 0 && used + space + need > room + EPSILON) {
      lines += 1;
      used = 0;
    }
    // A word wider than the cell breaks anywhere.
    const extra = Math.max(0, Math.ceil(need / room - EPSILON) - 1);
    lines += extra;
    used = used > 0 ? used + space + need : need - extra * room;
  }
  return lines;
}
const longestWord = (value: string) => Math.max(1, ...value.split(/\s+/).map(chars));
const longest = (values: readonly string[]) => Math.max(0, ...values.map(chars));
const lineHeight = (pt: number) => pt * PT_MM * LINE_FACTOR;
export const dateFont = (pt: number) => Math.max(MIN_DATE_PT, pt - DATE_SHRINK_PT);

interface Measured {
  font: number;
  columns: OverviewLayout["columns"];
  /** The columns before the free room is shared out. */
  need: number;
  groupLines: number;
}

function measure(o: GradeOverview, font: number, shown: readonly boolean[]): Measured {
  const t = messages.plugin.gradeOverview;
  const w = (count: number) => width(count, font);
  const smallDate = dateFont(font);
  const people = o.rows;
  let groupLines = 1;
  const areas = o.areas.map((area, a) => {
    const items = shown[a] ? area.items.map((item, i) => {
      const cells = people.map((r) => r.items[a]?.[i] ?? "");
      return Math.max(w(Math.max(chars(item.label), longest(cells))), width(chars(item.date), smallDate)) + ITEM_PAD_MM;
    }) : [];
    const means = people.map((r) => r.mean[a]!.text + (r.mean[a]!.manual ? "*" : ""));
    let mean = Math.max(w(longest(means)), w(chars(t.mean)), width(chars(area.weight), smallDate)) + CELL_PAD_MM;
    const sum = items.reduce((x, y) => x + y, 0) + mean;
    const group = Math.max(sum, (width(longestWord(area.name), font, TEXT_EM) * BOLD_FACTOR) / WRAP_ROOM + CELL_PAD_MM);
    mean += group - sum;
    groupLines = Math.max(groupLines, wrapLines(area.name, group, font, true));
    return { items, mean };
  });
  const numberDigits = Math.max(3, String(people.length).length);
  const nr = w(numberDigits) + CELL_PAD_MM;
  const nameHead = o.display === "ids" ? t.code : t.name;
  const name = Math.min(NAME_NEED_CAP_MM, width(Math.max(chars(nameHead), longest(people.map((r) => r.name))), font, TEXT_EM) / WRAP_ROOM + CELL_PAD_MM);
  const previous = o.previous ? Math.max(w(chars(messages.plugin.columns.previousTerm)), width(chars(o.previous.weight), smallDate)) + CELL_PAD_MM : 0;
  const decimalHead = messages.plugin.decimalLabel[o.decimalUnit];
  const decimal = Math.max(w(longestWord(decimalHead)), w(longest(people.map((r) => r.decimal)))) + CELL_PAD_MM;
  const final = Math.max(w(chars(messages.plugin.columns.final)), w(longest(people.map((r) => r.final.text + (r.final.manual ? "*" : "")))) * 1.15) + CELL_PAD_MM;
  const columns = { nr, name, areas, previous, decimal, final };
  const need = nr + name + areas.reduce((s, a) => s + a.items.reduce((x, y) => x + y, 0) + a.mean, 0) + previous + decimal + final;
  return { font, columns, need, groupLines };
}

/** Shares the room that is left: the data columns grow first (by at most half), then the name; what is still left stays empty. */
function spread(m: Measured): { columns: OverviewLayout["columns"]; widthMm: number } {
  const c = m.columns;
  const free = CONTENT_WIDTH_MM - m.need;
  if (free <= 0) return { columns: c, widthMm: m.need };
  const data = m.need - c.nr - c.name;
  const factor = Math.min(MAX_GROWTH, 1 + free / data);
  const grow = (x: number) => x * factor;
  const name = Math.min(NAME_GROW_CAP_MM, c.name + free - data * (factor - 1));
  const columns: OverviewLayout["columns"] = {
    nr: c.nr,
    name,
    areas: c.areas.map((a) => ({ items: a.items.map(grow), mean: grow(a.mean) })),
    previous: grow(c.previous),
    decimal: grow(c.decimal),
    final: grow(c.final),
  };
  return { columns, widthMm: c.nr + name + data * factor };
}

function rowLinesOf(o: GradeOverview, font: number, nameWidth: number): number[] {
  return o.rows.map((r) => wrapLines(r.name, nameWidth, font));
}

/** Greedy count of the pages, then spread evenly (never more pages than needed, never a page too full). */
export function paginate(heights: readonly number[], room: number): number[] {
  const greedy = (limit: number) => {
    const pages: number[] = [];
    let count = 0;
    let used = 0;
    for (const h of heights) {
      if (count > 0 && used + h > limit) {
        pages.push(count);
        count = 0;
        used = 0;
      }
      count += 1;
      used += h;
    }
    pages.push(count);
    return pages;
  };
  if (heights.length === 0) return [0];
  const needed = greedy(room).length;
  if (needed === 1) return [heights.length];
  const target = heights.reduce((a, b) => a + b, 0) / needed;
  const pages: number[] = [];
  let i = 0;
  for (let p = 0; p < needed - 1; p++) {
    let count = 0;
    let used = 0;
    while (i < heights.length) {
      const h = heights[i]!;
      if (used + h > room || (count > 0 && used + h / 2 > target + EPSILON)) break;
      used += h;
      count += 1;
      i += 1;
    }
    pages.push(count);
  }
  const rest = heights.slice(i);
  if (rest.reduce((a, b) => a + b, 0) <= room) return [...pages, rest.length];
  return greedy(room);
}

/** The areas with single assessments in the order they are given up: the least weight first, the broader area first among equals. */
export function giveUpOrder(areas: readonly OverviewArea[]): number[] {
  return areas
    .map((_, i) => i)
    .filter((i) => areas[i]!.items.length > 0)
    .sort((a, b) => areas[a]!.weightValue - areas[b]!.weightValue || areas[b]!.items.length - areas[a]!.items.length || a - b);
}

/** The largest font that works; single assessments are given up area by area before the font goes below 8 pt. */
export function layoutOverview(o: GradeOverview): OverviewLayout {
  const order = giveUpOrder(o.areas);
  const shownAfter = (drop: number) => o.areas.map((_, i) => !order.slice(0, drop).includes(i));
  let drop = 0;
  let fits: Measured[] = [];
  for (; drop <= order.length; drop++) {
    const fonts = drop < order.length ? COMFORT_FONTS_PT : FONTS_PT;
    fits = fonts.map((f) => measure(o, f, shownAfter(drop))).filter((m) => m.need <= CONTENT_WIDTH_MM);
    if (fits.length > 0) break;
  }
  if (fits.length === 0) {
    drop = order.length;
    fits = [measure(o, MIN_FONT_PT, shownAfter(drop))];
  } else if (drop < order.length) {
    // The smaller font still fits the width and may bring everyone onto one page.
    const small = FONTS_PT.filter((f) => f < Math.min(...COMFORT_FONTS_PT)).map((f) => measure(o, f, shownAfter(drop))).filter((m) => m.need <= CONTENT_WIDTH_MM);
    fits = [...fits, ...small];
  }
  const shown = shownAfter(drop);
  const attempts = fits.map((m) => place(o, m, shown, drop));
  return attempts.find((l) => l.pages.length === 1) ?? attempts[0]!;
}

/** Lines of the note on the areas without single assessments in the foot: none when nothing is left out. */
function noteLines(omitted: readonly string[]): number {
  if (omitted.length === 0) return 0;
  const note = messages.plugin.gradeOverview.itemsOmitted(omitted.join(", "));
  return Math.ceil(width(chars(note), FOOT_FONT_PT) / (CONTENT_WIDTH_MM * WRAP_ROOM));
}

function place(o: GradeOverview, m: Measured, shown: boolean[], drop: number): OverviewLayout {
  const { columns, widthMm } = spread(m);
  const rowLines = rowLinesOf(o, m.font, columns.name);
  const lineMm = lineHeight(m.font);
  const rowHeightsMm = rowLines.map((n) => n * lineMm + ROW_PAD_MM);
  const headMm = (m.groupLines + 0) * lineMm + HEAD_PAD_MM + (lineMm + lineHeight(dateFont(m.font))) + HEAD_PAD_MM;
  const omitted = o.areas.filter((_, a) => !shown[a] && o.areas[a]!.items.length > 0).map((a) => a.name);
  const footMm = FOOT_MM + noteLines(omitted) * FOOT_LINE_MM;
  const room = CONTENT_HEIGHT_MM - HEAD_MM - footMm - SAFETY_MM - headMm;
  const pages = paginate(rowHeightsMm, room);
  let first = 0;
  const pageHeightsMm = pages.map((count) => {
    const rows = rowHeightsMm.slice(first, first + count).reduce((a, b) => a + b, 0);
    first += count;
    return HEAD_MM + headMm + rows + footMm;
  });
  return {
    font: m.font,
    itemsShown: shown,
    itemsOmitted: drop > 0,
    omitted,
    footMm,
    columns,
    tableWidthMm: widthMm,
    rowLines,
    rowHeightsMm,
    groupLines: m.groupLines,
    lineMm,
    pages,
    pageHeightsMm,
    usedHeightMm: Math.max(...pageHeightsMm),
  };
}

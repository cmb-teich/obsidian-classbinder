import type { GradesView } from "./view.js";
import { setTooltip } from "obsidian";
import { PARTICIPATION } from "./grade-book.js";
import { addMoreButton, detailCell, detailHeader, detailToggle, editCell, includeBetterButton, shownDetails } from "./view-details.js";
import { gradeTone } from "./grade-tone.js";
import { hintIcon, manualMark } from "./view-widgets.js";
import { setPreviousIncluded } from "./previous-term.js";
import { messages, resolveProfile } from "../../src/core/index.js";
import { renderFirstStep } from "./view-start.js";
import { sortRows, type Column, type Row, type Table } from "./table-model.js";
import { text, SET_APART, PANEL_ID } from "./view-shared.js";
import { withTopic } from "./topic.js";

function renderHead(view: GradesView, el: HTMLElement, table: Table): void {
  const head = el.createEl("thead").createEl("tr");
  headerCell(view, head, "name", text.columns.name, null, true);
  for (const c of table.columns) {
    const shown = shownDetails(view, c);
    shown.forEach((d, i) => detailHeader(view, head, c, d, i === 0));
    const sub = [shown.length > 0 ? text.detailAverage : null, c.weight, c.progress].filter((part) => part !== null).join(" · ");
    const th = headerCell(view, head, c.id, c.name, sub, c.counts, c.topic);
    if (c.id === PARTICIPATION) th.addClass(SET_APART);
    if (c.details.length > 0) detailToggle(view, th, c, shown.length > 0);
    if (c.progressNote) {
      const sort = th.querySelector<HTMLElement>(".classbinder-sort");
      if (sort) setTooltip(sort, `${text.sortBy(c.name)}. ${c.progressNote}`);
    }
    if (c.id !== PARTICIPATION && !view.isReadOnly) addMoreButton(view, th, c);
  }
  if (table.previousTerm) {
    const th = headerCell(view, head, null, text.columns.previousTerm, table.previousTerm.weight, true);
    if (!view.isReadOnly) includeBetterButton(view, th, table);
  }
  headerCell(view, head, "decimal", text.columns.decimal[table.basis === "percent" ? "percent" : table.scale.unit], null, true);
  headerCell(view, head, "final", text.columns.final, null, true);
}

/** The cell of one area: the grade, as a button that opens the entry unless the term is closed. */
function areaCell(view: GradesView, tr: HTMLElement, row: Row, c: Column, index: number): void {
  const cell = row.cells.get(c.id)!;
  const td = tr.createEl("td", { cls: "classbinder-number" });
  if (!c.counts) td.addClass("classbinder-muted");
  if (c.id === PARTICIPATION) td.addClass(SET_APART);
  if (view.isReadOnly) {
    td.createSpan({ text: cell.text });
  } else {
    const edit = td.createEl("button", { cls: "classbinder-cell-button", text: cell.text, attr: { type: "button" } });
    setTooltip(edit, text.editCell(c.name, row.label));
    edit.addEventListener("click", (event) => {
      event.stopPropagation();
      view.focusIndex = index;
      editCell(view, row, c);
    });
  }
  if (cell.isManual) manualMark(view, td, text.manualCategoryTitle);
}

function finalCell(view: GradesView, tr: HTMLElement, row: Row, table: Table): void {
  const final = tr.createEl("td", { cls: "classbinder-number classbinder-final" });
  const tone = view.plugin.settings.showNames ? gradeTone(row.final.grade, table.scale.unit, view.plugin.settings.gradeColors) : null;
  // Hidden names mean a projector: no colours then either.
  // A strong dot before the number, like a traffic light; the number stays the information.
  // Dot, number and pencil each keep their own slot, so every row lines up in the column.
  const slots = final.createSpan({ cls: "classbinder-final-slots" });
  if (view.plugin.settings.gradeColors !== "off") slots.createSpan({ cls: `classbinder-tone-dot is-${tone ?? "none"}`, attr: { "aria-hidden": "true" } });
  slots.createEl("strong", { text: row.final.grade === null ? text.empty : String(row.final.grade) });
  const mark = slots.createSpan({ cls: "classbinder-final-mark" });
  if (row.final.isManual) manualMark(view, mark, text.manualTitle(row.final.suggested));
}

function renderRow(view: GradesView, tbody: HTMLElement, table: Table, row: Row, index: number): void {
  const isSelected = row.studentId === view.selectedId;
  const tr = tbody.createEl("tr", { cls: "classbinder-row" });
  if (isSelected) tr.addClass("is-selected");
  const nameCell = tr.createEl("th", { cls: "classbinder-name", attr: { scope: "row" } });
  // A real button per row: keyboard and screen readers reach every student, the whole row stays clickable.
  const open = nameCell.createEl("button", {
    cls: "classbinder-name-button",
    text: row.label,
    attr: { type: "button", "aria-expanded": String(isSelected), "aria-controls": PANEL_ID },
  });
  open.addEventListener("keydown", (event) => onRowKey(view, event, tr, index));
  if (row.hints.length > 0) hintIcon(view, nameCell, row);
  for (const c of table.columns) {
    for (const [i, d] of shownDetails(view, c).entries()) detailCell(view, tr, row, c, d, i === 0, index);
    areaCell(view, tr, row, c, index);
  }
  if (table.previousTerm) previousCell(view, tr, row);
  tr.createEl("td", { cls: "classbinder-number", text: row.decimal });
  finalCell(view, tr, row, table);
  tr.addEventListener("click", () => selectStudent(view, row.studentId, index));
}

export function renderTable(view: GradesView, body: HTMLElement, table: Table): void {
  const wrap = body.createDiv({ cls: "classbinder-table-wrap" });
  const rows = sortRows(table.rows, view.sort).filter((r) => !view.onlyHints || r.hints.length > 0);
  if (table.rows.length === 0) {
    const box = wrap.createDiv({ cls: "classbinder-message" });
    renderFirstStep(view, box, { kind: "add-students", className: view.data!.course.className });
    return;
  }
  // A caption instead of aria-label: Obsidian shows every aria-label as a tooltip.
  const el = wrap.createEl("table", { cls: "classbinder-table" });
  el.createEl("caption", { cls: "classbinder-sr-only", text: text.tableLabel(view.courseName()) });
  renderHead(view, el, table);
  const tbody = el.createEl("tbody");
  if (rows.length === 0) {
    const cell = tbody.createEl("tr").createEl("td", { text: text.noMatches, cls: "classbinder-muted" });
    cell.colSpan = table.columns.reduce((n, c) => n + 1 + shownDetails(view, c).length, 4);
  }
  rows.forEach((row, index) => renderRow(view, tbody, table, row, index));
  if (table.rows.length > 1) renderAverages(view, el, table);
  if (!view.restoreRowFocus) return;
  view.restoreRowFocus = false;
  window.setTimeout(() => {
    const buttons = tbody.querySelectorAll<HTMLElement>(".classbinder-name-button");
    buttons[Math.min(view.focusIndex, buttons.length - 1)]?.focus();
  }, 0);
}

/** Previous term: a checkbox to count it, its grade, and what ticking it would give. */
export function previousCell(view: GradesView, tr: HTMLElement, row: Row): void {
  const td = tr.createEl("td", { cls: "classbinder-number classbinder-previous" });
  const p = row.previousTerm;
  if (!p) return void td.setText(text.empty);
  const box = td.createEl("input", { type: "checkbox", attr: { "aria-label": text.previous.boxLabel(row.label, p.grade, p.withGrade, p.withoutGrade) } });
  box.checked = p.isTicked;
  box.disabled = view.isReadOnly;
  box.addEventListener("click", (event) => event.stopPropagation());
  box.addEventListener("change", () => void setRowPreviousIncluded(view, row, box.checked));
  td.createSpan({ cls: p.counts ? "" : "classbinder-muted", text: String(p.grade) });
  // Unticked and it would improve the suggestion: show the better grade it would give (the label names both).
  if (!p.isTicked && p.isBetter) td.createSpan({ cls: "classbinder-previous-better", text: text.previous.would(p.withGrade!), attr: { "aria-hidden": "true" } });
  setTooltip(td, text.previous.tooltip(p.grade, p.withGrade, p.withoutGrade, p.isTicked));
}

export function renderPreviousChoice(view: GradesView, panel: HTMLElement, row: Row): void {
  const p = row.previousTerm!;
  const label = panel.createEl("label", { cls: "classbinder-previous-choice" });
  const box = label.createEl("input", { type: "checkbox" });
  box.checked = p.isTicked;
  box.disabled = view.isReadOnly;
  box.addEventListener("change", () => void setRowPreviousIncluded(view, row, box.checked));
  const words = label.createDiv();
  words.createDiv({ text: text.previous.panelLabel(p.grade, previousShare(view)) });
  const line = words.createDiv({ cls: "classbinder-muted", text: text.previous.compare(p.withGrade, p.withoutGrade) });
  if (p.isBetter) line.addClass("classbinder-previous-better");
}

export function previousShare(view: GradesView): string {
  return resolveProfile(view.store!.settings, view.data!.course, "", view.store!.gradeKeys).profile.previousTerm.value.toLocaleString(messages.format.locale);
}

export async function setRowPreviousIncluded(view: GradesView, row: Row, included: boolean): Promise<void> {
  const next = setPreviousIncluded(view.store!.settings, view.data!.course.id, row.studentId, included);
  const p = row.previousTerm!;
  const status = included ? text.previous.included(row.label, p.withGrade, p.withoutGrade) : text.previous.excluded(row.label);
  await view.write([{ path: `${view.store!.root}/settings.json`, content: JSON.stringify(next, null, 2) + "\n" }], status);
}

/** Ticks every student whose suggestion the previous term would improve; one undo step. */
export function renderAverages(view: GradesView, table: HTMLTableElement, model: Table): void {
  const foot = table.createEl("tfoot");
  const tr = foot.createEl("tr", { cls: "classbinder-average" });
  const label = tr.createEl("th", { cls: "classbinder-name", text: text.average, attr: { scope: "row" } });
  // The number of students stands here rather than in the toolbar, which has to stay one line.
  label.createSpan({ cls: "classbinder-muted classbinder-student-count", text: ` · ${text.studentCount(model.rows.length)}` });
  for (const c of model.columns) {
    shownDetails(view, c).forEach((_, i) => tr.createEl("td", { cls: i === 0 ? "classbinder-detail is-first" : "classbinder-detail" }));
    const td = tr.createEl("td", { cls: "classbinder-number", text: model.averages.cells.get(c.id) ?? text.empty });
    if (c.id === PARTICIPATION) td.addClass(SET_APART);
  }
  if (model.previousTerm) tr.createEl("td");
  tr.createEl("td", { cls: "classbinder-number", text: model.averages.decimal });
  tr.createEl("td", { cls: "classbinder-number classbinder-final", text: model.averages.final });
}

export function headerCell(view: GradesView, row: HTMLElement, sortColumn: string | null, name: string, weight: string | null, counts: boolean, topic: string | null = null): HTMLElement {
  const th = row.createEl("th", { attr: { scope: "col" } });
  if (!counts) th.addClass("classbinder-muted");
  if (sortColumn !== "name") th.addClass("classbinder-number");
  const holder = th.createDiv({ cls: "classbinder-header" });
  const content = sortColumn === null ? holder.createDiv() : holder.createEl("button", { cls: "classbinder-sort", attr: { type: "button" } });
  // A number stays with its word: "Teilleistung 1" does not break before the 1.
  content.createDiv({ cls: "classbinder-column-name", text: name.replace(/ (\d+)$/, "\u00a0$1") });
  // The addition never widens the column: it is cut with "…" and readable in full in the tooltip.
  if (topic) content.createDiv({ cls: "classbinder-column-topic", text: topic });
  if (weight !== null) content.createDiv({ cls: "classbinder-column-weight", text: weight });
  if (sortColumn === null) return th;
  setTooltip(content, text.sortBy(withTopic(name, topic)));
  const isSorted = view.sort.column === sortColumn;
  th.setAttr("aria-sort", isSorted ? (view.sort.ascending ? "ascending" : "descending") : "none");
  content.addEventListener("click", () => {
    view.sort = { column: sortColumn, ascending: isSorted ? !view.sort.ascending : true };
    view.render();
  });
  return th;
}

export function selectStudent(view: GradesView, studentId: string | null, index: number): void {
  view.selectedId = view.selectedId === studentId ? null : studentId;
  view.focusIndex = index;
  view.restoreRowFocus = true;
  view.render();
}

export function onRowKey(view: GradesView, event: KeyboardEvent, tr: HTMLElement, index: number): void {
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    const next = (event.key === "ArrowDown" ? tr.nextElementSibling : tr.previousElementSibling) as HTMLElement | null;
    next?.querySelector<HTMLElement>(".classbinder-name-button")?.focus();
  } else if (event.key === "Escape" && view.selectedId !== null) {
    event.preventDefault();
    selectStudent(view, null, index);
  }
}

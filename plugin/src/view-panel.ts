import type { GradesView } from "./view.js";
import { areaShown, participationTrend, totalShown, type Row } from "./table-model.js";
import { button, manualMark } from "./view-widgets.js";
import { courseScale, marksOf } from "./marks.js";
import { decimal, renderLine } from "./charts.js";
import { entryShort } from "./data-sheet.js";
import { explainStudent, Fraction, formatFraction, formatPercent, formatNumber, remarksSchema, manualGradesSchema, type Category, type Entry, shownDecimal } from "../../src/core/index.js";
import { exportDataSheets } from "./view-print.js";
import { json, shortDate, showsEntryLine, today } from "./view-helpers.js";
import { renderPreviousChoice, selectStudent } from "./view-table.js";
import { setIcon } from "obsidian";
import { setRemark, setManualGrade } from "./grade-book.js";
import { text, MAX_REASON, PANEL_ID } from "./view-shared.js";
import { withTopic } from "./topic.js";
import { writeStudentNote } from "./view-notes.js";

function renderPanelHead(view: GradesView, panel: HTMLElement, row: Row): void {
  const head = panel.createDiv({ cls: "classbinder-panel-head" });
  const title = head.createEl("h3", { attr: { id: "classbinder-panel-title" } });
  title.createSpan({ text: row.label });
  if (row.label !== row.studentId) title.createSpan({ cls: "classbinder-muted", text: ` · ${row.studentId}` });
  button(view, head, {
    label: text.closePanel,
    icon: "x",
    iconOnly: true,
    onClick: () => selectStudent(view, null, view.focusIndex),
  });
  const panelActions = panel.createDiv({ cls: "classbinder-panel-actions" });
  button(view, panelActions, { label: text.conversation.open, icon: "messages-square", onClick: () => void view.plugin.openConversation(row.studentId) });
  button(view, panelActions, { label: text.printDialog.iconLabel, icon: "printer", square: true, onClick: () => exportDataSheets(view, row.studentId) });
}

function renderPanelHints(panel: HTMLElement, row: Row): void {
  if (row.hints.length === 0) return;
  const hints = panel.createDiv({ cls: "classbinder-panel-hints" });
  for (const hint of row.hints) {
    const line = hints.createDiv({ cls: "classbinder-hint" });
    setIcon(line.createSpan({ cls: "classbinder-hint-icon" }), "alert-triangle");
    line.createSpan({ text: hint.message });
  }
}

/** The line chart of the lesson grades over time; nothing to draw before there are two. */
function renderTrend(view: GradesView, panel: HTMLElement, row: Row, lesson: Category): void {
  panel.createEl("h4", { text: text.trendTitle });
  const trend = participationTrend(view.data!.entries.entries, row.studentId, view.data!.course.id, lesson.id);
  if (trend.length < 2) return void panel.createEl("p", { cls: "classbinder-muted", text: text.trendTooFew });
  const last = trend[trend.length - 1]!;
  renderLine(panel, trend.map((p) => ({ date: p.date, dot: p.grade, line: p.mean, title: text.trendPoint(shortDate(p.date), p.grade, decimal(p.mean)) })), {
    summary: text.trendSummary(trend.length, decimal(last.mean), shortDate(trend[0]!.date), shortDate(last.date)),
    dotLabel: text.trendLessons,
    lineLabel: text.trendMean,
    shortDate,
  });
}

function renderEntryList(view: GradesView, panel: HTMLElement, row: Row): void {
  const entries = view.data!.entries.entries.filter((e) => e.studentId === row.studentId && e.courseId === view.data!.course.id);
  panel.createEl("h4", { text: text.entries(entries.length) });
  if (entries.length === 0) panel.createEl("p", { cls: "classbinder-muted", text: text.noEntries });
  const list = panel.createEl("ul", { cls: "classbinder-entries" });
  const byDate = [...entries].sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
  for (const entry of byDate) list.createEl("li", { text: entryText(view, entry, row) });
}

export function renderPanel(view: GradesView, body: HTMLElement, row: Row): void {
  const panel = body.createEl("aside", { cls: "classbinder-panel", attr: { id: PANEL_ID, "aria-labelledby": "classbinder-panel-title" } });
  renderPanelHead(view, panel, row);
  panel.createEl("p", { cls: "classbinder-final-line", text: text.finalLine(row.final.grade, row.final.isManual, row.final.suggested) });
  if (!view.isReadOnly) renderOwnGrade(view, panel, row);
  if (row.previousTerm) renderPreviousChoice(view, panel, row);

  if (row.hasNoEntries) {
    const line = panel.createDiv({ cls: "classbinder-hint classbinder-panel-hints" });
    setIcon(line.createSpan({ cls: "classbinder-hint-icon" }), "info");
    line.createSpan({ text: text.noEntriesYet });
    renderRemarks(view, panel, row);
    renderNote(view, panel, row);
    return;
  }
  renderPanelHints(panel, row);
  const lesson = view.lessonCategory();
  if (lesson) renderTrend(view, panel, row, lesson);
  renderRemarks(view, panel, row);
  renderNote(view, panel, row);
  renderDerivation(view, panel, row);
  renderEntryList(view, panel, row);
}

/** Compact table per category and three result lines; the full text stays available below. */
export function renderDerivation(view: GradesView, panel: HTMLElement, row: Row): void {
  const student = row.student;
  const unit = courseScale(view.store!, view.data!).unit;
  panel.createEl("h4", { text: text.derivation });
  const table = panel.createEl("table", { cls: "classbinder-derivation" });
  const head = table.createEl("thead").createEl("tr");
  for (const h of [text.categoryColumn, text.meanColumn, text.shareColumn]) head.createEl("th", { text: h, attr: { scope: "col" } });
  const percent = (f: Fraction) => `${shownDecimal(f.toDecimal(1).replace(/\.0$/, ""))} %`;
  for (const category of student.profile.categories) {
    const result = student.categories.find((c) => c.categoryId === category.id);
    const body = table.createEl("tbody");
    const tr = body.createEl("tr");
    tr.createEl("th", { text: withTopic(category.name, view.table()?.columns.find((c) => c.id === category.id)?.topic ?? null), attr: { scope: "row" } });
    const mean = tr.createEl("td", { cls: "classbinder-number", text: areaShown(student.basis, result) });
    if (result?.isManual) manualMark(view, mean, text.manualCategoryTitle);
    const share = result?.effectiveWeight;
    tr.createEl("td", { cls: "classbinder-number", text: share ? percent(share) : text.categoryNotCounted });
    const values = result?.entries.map(({ entry, grade }) => entryShort(entry, grade, unit)) ?? [];
    if (showsEntryLine(values.length)) {
      body.createEl("tr", { cls: "classbinder-derivation-values" }).createEl("td", { text: values.join(" · "), attr: { colspan: "3" } });
    }
  }
  const lines = panel.createEl("dl", { cls: "classbinder-result-lines" });
  const line = (term: string, value: string) => {
    lines.createEl("dt", { text: term });
    lines.createEl("dd", { text: value });
  };
  const isPercent = student.basis === "percent";
  const shownTotal = (f: Fraction) => (isPercent ? formatPercent(f) : formatFraction(f));
  line(isPercent ? text.lineMeanPercent : text.lineMean, student.currentAverage ? shownTotal(student.currentAverage) : text.empty);
  if (student.previousTerm && student.previousTerm.path === "included" && student.total) {
    line(text.linePrevious(student.previousTerm.grade, percent(student.previousTerm.share)), shownTotal(student.total));
  } else if (row.previousTerm) {
    line(text.linePreviousNotIncluded(row.previousTerm.grade), text.empty);
  }
  line(text.lineDecimal[isPercent ? "percent" : unit], student.decimalGrade === null ? text.empty : `${totalShown(student)} → ${student.suggestedGrade ?? text.empty}`);
  line(text.lineFinal, student.finalGrade === null ? text.empty : student.manualGrade !== null ? text.finalSet(student.finalGrade) : String(student.finalGrade));
  const details = panel.createEl("details", { cls: "classbinder-chart-table" });
  details.createEl("summary", { text: text.derivationAsText });
  const steps = details.createEl("ol", { cls: "classbinder-steps" });
  for (const step of explainStudent(student)) steps.createEl("li", { text: step });
}

export function remarksOf(view: GradesView, studentId: string) {
  const { course, remarks } = view.data!;
  return remarks.filter((r) => r.studentId === studentId && r.courseId === course.id).sort((a, b) => b.date.localeCompare(a.date));
}

export function renderNote(view: GradesView, panel: HTMLElement, row: Row): void {
  panel.createEl("h4", { text: text.notes.title });
  button(view, panel, { label: text.notesTab.noteButton, icon: "notebook-pen", tooltip: text.notesTab.noteButtonFor(row.label), onClick: () => writeStudentNote(view, row.studentId) });
}

export function renderRemarks(view: GradesView, panel: HTMLElement, row: Row): void {
  const remarks = remarksOf(view, row.studentId);
  panel.createEl("h4", { text: text.remarks(remarks.length) });
  if (remarks.length === 0) {
    panel.createEl("p", { cls: "classbinder-muted", text: text.noRemarks });
    return;
  }
  const list = panel.createEl("ul", { cls: "classbinder-remarks" });
  for (const remark of remarks) {
    const item = list.createEl("li");
    item.createSpan({ cls: "classbinder-remark-date", text: shortDate(remark.date) });
    const note = item.createSpan({ cls: "classbinder-remark-text", text: remark.note });
    if (view.isReadOnly) continue;
    const edit = button(view, item, { label: text.editRemark, icon: "pencil", iconOnly: true, onClick: () => {} });
    edit.addClass("classbinder-remark-edit");
    edit.onclick = () => {
      edit.addClass("classbinder-hidden");
      remarkInput(view, note, row, remark.date, remark.note, () => edit.removeClass("classbinder-hidden"));
    };
  }
}

/** Replaces the text of a remark with a field: Enter or leaving saves, Esc cancels, empty deletes. */
export function remarkInput(view: GradesView, target: HTMLElement, row: Row, date: string, current: string, onCancel: () => void): void {
  const shown = target.getText();
  target.empty();
  const input = target.createEl("input", {
    type: "text",
    cls: "classbinder-remark-input",
    attr: { maxlength: "500", placeholder: text.remarkPlaceholder, "aria-label": text.remarkButton(row.label) },
  });
  input.value = current;
  let done = false;
  const finish = (save: boolean) => {
    if (done) return;
    done = true;
    if (save && input.value.trim() !== current) {
      void saveRemark(view, row, date, input.value);
      return;
    }
    target.setText(shown);
    onCancel();
    if (view.mode.kind === "lesson") view.render();
  };
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      finish(true);
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      finish(false);
    }
  });
  input.addEventListener("blur", () => finish(true));
  input.focus();
}

export async function saveRemark(view: GradesView, row: Row, date: string, note: string): Promise<void> {
  const { course, paths, remarks } = view.data!;
  const list = setRemark(remarks, { studentId: row.studentId, courseId: course.id, date, note });
  const status = note.trim() === "" ? text.remarkRemoved(row.label) : text.remarkSaved(row.label);
  await view.write([{ path: paths.remarks, content: json(remarksSchema.parse(list)) }], status);
}

export function entryText(view: GradesView, entry: Entry, row: Row): string {
  const category = row.student.profile.categories.find((c) => c.id === entry.categoryId)?.name ?? entry.categoryId;
  const date = entry.date ? shortDate(entry.date) : "";
  const what = entry.kind ? `${category}, ${entry.kind}` : category;
  let value: string;
  if (entry.status && entry.status !== "graded") value = text.status[entry.status];
  else if (entry.scale === "points") value = `${formatNumber(entry.value!)}/${formatNumber(entry.max)} ${text.inputs.points}`;
  else if (entry.scale === "percent") value = `${formatNumber(entry.value!)} %`;
  else if (entry.scale === "mark") value = text.previewMark(formatNumber(entry.value!));
  else value = formatNumber(entry.value!);
  return [date, what, value].filter(Boolean).join(" · ");
}

export function renderOwnGrade(view: GradesView, panel: HTMLElement, row: Row): void {
  const { course } = view.data!;
  const current = view.data!.manualGrades.find(
    (g) => g.studentId === row.studentId && g.courseId === course.id && g.term === course.term && g.level === "overall",
  );
  const form = panel.createDiv({ cls: "classbinder-own-grade" });
  const gradeLabel = form.createEl("label", { cls: "classbinder-field" });
  gradeLabel.createSpan({ cls: "classbinder-field-label", text: text.ownGrade });
  const select = gradeLabel.createEl("select", { cls: "dropdown" });
  select.createEl("option", { value: "", text: text.useSuggestion(row.final.suggested) });
  for (const g of marksOf(courseScale(view.store!, view.data!))) select.createEl("option", { value: String(g), text: String(g) });
  select.value = current ? String(current.grade) : "";
  form.createDiv({ cls: "classbinder-field-description", text: text.ownGradeDescription });

  const reasonLabel = form.createEl("label", { cls: "classbinder-field" });
  reasonLabel.toggleClass("classbinder-hidden", !current);
  reasonLabel.createSpan({ cls: "classbinder-field-label", text: text.reason });
  const reason = reasonLabel.createEl("input", {
    type: "text",
    attr: { maxlength: String(MAX_REASON), placeholder: text.reasonPlaceholder },
  });
  reason.value = current?.reason ?? "";
  const reasonHelp = form.createDiv({ cls: "classbinder-field-description", text: text.reasonDescription });
  reasonHelp.toggleClass("classbinder-hidden", !current);

  const save = () => {
    const grade = select.value === "" ? null : Number(select.value);
    const list = setManualGrade(view.data!.manualGrades, {
      studentId: row.studentId, courseId: course.id, term: course.term, grade, reason: reason.value, setOn: today(),
    });
    const status = grade === null ? text.ownGradeRemoved : text.ownGradeSaved(grade);
    void view.write([{ path: view.data!.paths.manualGrades, content: json(manualGradesSchema.parse(list)) }], status);
  };
  select.addEventListener("change", save);
  reason.addEventListener("change", save);
}

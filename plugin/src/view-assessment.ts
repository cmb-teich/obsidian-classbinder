import type { GradesView } from "./view.js";
import { AssessmentModal, type AssessmentSetup, type Slot } from "./assessment-modal.js";
import { Notice } from "obsidian";
import { addAssessment, setOccasionTopic, occasionTemplate, setOccasionResults, PARTICIPATION, type Mark } from "./grade-book.js";
import { button, renderStatus } from "./view-widgets.js";
import { courseScale, inputScalesOf, previewOf as resultPreview, rangeOf, resultOf } from "./marks.js";
import { detailLabel, sortRows, type Row, type Table } from "./table-model.js";
import { formatNumber, resolveProfile } from "../../src/core/index.js";
import { shownDate, today } from "./view-helpers.js";
import { text } from "./view-shared.js";
import { topicOfEntry } from "./topic.js";

/** `studentId`: the entry list opens at that student (a click on their empty cell). */
export function startAssessment(view: GradesView, preselected?: string, studentId?: string, slotLabel?: string): void {
  if (!view.data || !view.store) return;
  if (view.isReadOnly) return void new Notice(text.termClosedNotice);
  const { profile } = resolveProfile(view.store.settings, view.data.course, "", view.store.gradeKeys);
  const lessonId = view.lessonCategory()?.id;
  const categories = profile.categories.filter((c) => c.isActive && c.id !== lessonId);
  if (categories.length === 0) {
    new Notice(text.noAssessmentCategory);
    return;
  }
  new AssessmentModal(view.app, categories, inputScalesOf(courseScale(view.store, view.data)), today(), (setup) => {
    view.mode = { kind: "assessment", setup };
    view.results = setup.occasion === null ? new Map<string, string>() : setupResults(view, setup);
    view.status = null;
    view.render();
    const own = studentId === undefined ? null : view.contentEl.querySelector<HTMLInputElement>(`input[data-student="${studentId}"]`);
    if (own) own.focus();
    else focusFirstInput(view);
  }, preselected, slots(view), slotLabel).open();
}

/** Per category the single assessments as the table shows them, and one further beyond the plan. */
export function slots(view: GradesView): Map<string, Slot[]> {
  const course = view.data!.course.id;
  const slots = new Map<string, Slot[]>();
  for (const column of view.table()?.columns ?? []) {
    if (column.id === PARTICIPATION) continue;
    const list = column.details.map((d): Slot => {
      if (d.date === null) return { label: d.label, occasion: null };
      const template = occasionTemplate(view.data!.entries, { courseId: course, categoryId: column.id, occasion: d.date });
      return { label: d.label, occasion: template ? d.date : null, date: template?.date, scale: template?.scale, max: template?.max, kind: template?.kind ?? "", topic: topicOfEntry(template) ?? "" };
    });
    list.push({ label: detailLabel(column.name, column.details.length + 1), occasion: null, isExtra: true });
    slots.set(column.id, list);
  }
  return slots;
}

/** Results already entered for an assessment, shown in the list to complete or change them. */
export function setupResults(view: GradesView, setup: AssessmentSetup): Map<string, string> {
  const results = new Map<string, string>();
  for (const e of view.data!.entries.entries) {
    if (e.courseId !== view.data!.course.id || e.categoryId !== setup.categoryId || (e.date ?? e.id) !== setup.occasion) continue;
    if (e.status === "excused") results.set(e.studentId, "excused");
    else if (e.value !== undefined) results.set(e.studentId, formatNumber(e.value));
  }
  return results;
}

function renderAssessmentBar(view: GradesView, root: HTMLElement, table: Table, setup: AssessmentSetup): void {
  const category = table.columns.find((c) => c.id === setup.categoryId)?.name ?? setup.categoryId;
  const unit = setup.scale === "points" ? `${text.inputs.points} (${text.maxPoints} ${formatNumber(setup.max!)})` : text.inputs[setup.scale];
  const bar = root.createDiv({ cls: "classbinder-toolbar" });
  bar.createEl("h3", { cls: "classbinder-mode-title", text: `${view.courseName()} · ${text.assessmentHeader(setup.label, category, setup.kind, shownDate(setup.date))}` });
  bar.createDiv({ cls: "classbinder-meta", text: unit });
  const actions = bar.createDiv({ cls: "classbinder-actions" });
  button(view, actions, { label: text.cancel, onClick: () => view.leaveMode() });
  button(view, actions, { label: text.save, icon: "check", cta: true, onClick: () => void saveAssessment(view, table, setup) });
}

/** The switch "excused" of one student; while it is on, the input is off. */
function excusedSwitch(view: GradesView, item: HTMLElement, input: HTMLInputElement, row: Row): void {
  const value = view.results.get(row.studentId);
  const excused = button(view, item, {
    label: text.excused,
    pressed: value === "excused",
    onClick: () => {
      const isExcused = view.results.get(row.studentId) === "excused";
      if (isExcused) view.results.delete(row.studentId);
      else view.results.set(row.studentId, "excused");
      view.render();
    },
  });
  excused.addClass("classbinder-mark-wide");
  if (value === "excused") {
    excused.addClass("is-active");
    input.disabled = true;
  }
}

/** Typing keeps the result of the student and shows at once what it gives; Enter goes on, E excuses. */
function bindResultInput(view: GradesView, list: HTMLElement, input: HTMLInputElement, preview: HTMLElement, row: Row, setup: AssessmentSetup): void {
  const update = () => {
    if (input.disabled) return;
    const raw = input.value.trim();
    if (raw === "") view.results.delete(row.studentId);
    else view.results.set(row.studentId, raw);
    const shown = previewOf(view, row, setup, raw);
    preview.setText(shown.text);
    preview.toggleClass("classbinder-error-text", shown.isInvalid);
    if (shown.isInvalid) input.setAttr("aria-invalid", "true");
    else input.removeAttribute("aria-invalid");
  };
  update();
  input.addEventListener("input", update);
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      const inputs = [...list.querySelectorAll<HTMLInputElement>("input.classbinder-result:not([disabled])")];
      inputs[inputs.indexOf(input) + 1]?.focus();
    } else if (event.key.toLowerCase() === "e" && !event.metaKey && !event.ctrlKey) {
      event.preventDefault();
      view.results.set(row.studentId, "excused");
      view.render();
    }
  });
}

function resultRow(view: GradesView, list: HTMLElement, row: Row, setup: AssessmentSetup): void {
  const item = list.createDiv({ cls: "classbinder-entry-row", attr: { role: "listitem" } });
  item.createDiv({ cls: "classbinder-name", text: row.label });
  const value = view.results.get(row.studentId);
  const input = item.createEl("input", {
    type: "text",
    cls: "classbinder-result",
    attr: { inputmode: "decimal", "aria-label": text.resultLabel(row.label, text.inputs[setup.scale]), "data-student": row.studentId },
  });
  input.value = typeof value === "string" && value !== "excused" ? value : "";
  excusedSwitch(view, item, input, row);
  const previewId = `classbinder-preview-${row.studentId}`;
  const preview = item.createDiv({ cls: "classbinder-muted classbinder-previously", attr: { id: previewId } });
  input.setAttr("aria-describedby", previewId);
  bindResultInput(view, list, input, preview, row, setup);
}

export function renderAssessment(view: GradesView, root: HTMLElement, table: Table, setup: AssessmentSetup): void {
  renderAssessmentBar(view, root, table, setup);
  const list = root.createDiv({ cls: "classbinder-entry-list is-result", attr: { role: "list" } });
  for (const row of sortRows(table.rows, { column: "name", ascending: true })) resultRow(view, list, row, setup);
  root.createDiv({ cls: "classbinder-help classbinder-muted", text: text.assessmentHelp });
  renderStatus(view, root);
}

export function focusFirstInput(view: GradesView): void {
  window.setTimeout(() => view.contentEl.querySelector<HTMLInputElement>("input.classbinder-result")?.focus(), 0);
}

export function parseResult(view: GradesView, raw: string, setup: AssessmentSetup, row: Row): number | null {
  return resultOf(raw, setup.scale, setup.max, row.student.profile.allowsDecimalGrades);
}

export function previewOf(view: GradesView, row: Row, setup: AssessmentSetup, raw: string): { text: string; isInvalid: boolean } {
  if (raw === "") return { text: "", isInvalid: false };
  const value = parseResult(view, raw, setup, row);
  if (value === null) return { text: rangeOf(setup.scale, setup.max, row.student.profile.allowsDecimalGrades), isInvalid: true };
  const key = view.store!.gradeKeys.find((k) => k.id === row.student.profile.gradeKeyId);
  return { text: resultPreview(value, setup.scale, setup.max, key), isInvalid: false };
}

export async function saveAssessment(view: GradesView, table: Table, setup: AssessmentSetup): Promise<void> {
  const results = new Map<string, Mark | number>();
  for (const row of sortRows(table.rows, { column: "name", ascending: true })) {
    const raw = view.results.get(row.studentId);
    if (raw === undefined) continue;
    if (raw === "excused") {
      results.set(row.studentId, "excused");
      continue;
    }
    const value = parseResult(view, String(raw), setup, row);
    if (value === null) {
      new Notice(text.invalidResult(row.label));
      const input = view.contentEl.querySelector<HTMLInputElement>(`input[data-student="${row.studentId}"]`);
      input?.setAttr("aria-invalid", "true");
      input?.focus();
      return;
    }
    results.set(row.studentId, value);
  }
  if (results.size === 0) {
    new Notice(text.nothingEntered);
    return;
  }
  if (setup.occasion !== null) {
    const at = { courseId: view.data!.course.id, categoryId: setup.categoryId, occasion: setup.occasion };
    view.mode = { kind: "table" };
    await view.saveEntries(setOccasionTopic(setOccasionResults(view.data!.entries, at, results), at, { ...(setup.kind ? { kind: setup.kind } : {}), ...(setup.addition ? { addition: setup.addition } : {}) }), `${setup.label}: ${text.saved(results.size)}`);
    return;
  }
  const entries = addAssessment(view.data!.entries, {
    courseId: view.data!.course.id,
    categoryId: setup.categoryId,
    kind: setup.kind || undefined,
    addition: setup.addition || undefined,
    date: setup.date,
    scale: setup.scale,
    max: setup.max,
    results,
  });
  view.mode = { kind: "table" };
  await view.saveEntries(entries, text.saved(results.size));
}

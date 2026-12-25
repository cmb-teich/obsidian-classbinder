import type { Category } from "../../src/core/index.js";
import type { GradesView } from "./view.js";
import { Platform, setIcon, setTooltip } from "obsidian";
import { button, renderStatus } from "./view-widgets.js";
import { isTyping, markText, shownDate } from "./view-helpers.js";
import { lessonMarks, setLessonMark, type Mark } from "./grade-book.js";
import { openPrint } from "./view-print.js";
import { remarkInput } from "./view-panel.js";
import { sortRows, type Row, type Table } from "./table-model.js";
import { text, GRADES } from "./view-shared.js";
import { writeStudentNote } from "./view-notes.js";

type Lesson = { courseId: string; categoryId: string; date: string };

function renderLessonBar(view: GradesView, root: HTMLElement, date: string, category: Category): void {
  const bar = root.createDiv({ cls: "classbinder-toolbar" });
  bar.createEl("h3", { cls: "classbinder-mode-title", text: `${view.courseName()} · ${text.lessonTitle(category.name)}` });
  const dateLabel = bar.createEl("label", { cls: "classbinder-select" });
  dateLabel.createSpan({ cls: "classbinder-select-label", text: text.date });
  const dateInput = dateLabel.createEl("input", { type: "date", value: date });
  dateInput.addEventListener("change", () => {
    if (!dateInput.value) return;
    view.mode = { kind: "lesson", date: dateInput.value, category };
    view.status = { message: text.otherLessonLoaded(shownDate(dateInput.value)), canUndo: false };
    view.render();
  });
  const actions = bar.createDiv({ cls: "classbinder-actions" });
  if (Platform.isDesktopApp) button(view, actions, { label: text.printDialog.iconLabel, icon: "printer", square: true, onClick: () => openPrint(view, "list-lesson") });
  button(view, actions, { label: text.done, icon: "check", cta: true, onClick: () => view.leaveMode() });
}

/** The six grades as radio buttons; arrow keys move between them, and none is the default for "not graded". */
function gradeButtons(view: GradesView, radios: HTMLElement, row: Row, lesson: Lesson, current: Mark | undefined, index: number): void {
  const hasGrade = typeof current === "number";
  for (const mark of GRADES) {
    const isChosen = current === mark;
    const button = radios.createEl("button", {
      cls: "classbinder-mark",
      text: String(mark),
      attr: { type: "button", role: "radio", "aria-checked": String(isChosen), tabindex: index === view.focusIndex && (isChosen || (!hasGrade && mark === 1)) ? "0" : "-1" },
    });
    if (isChosen) button.addClass("is-active");
    button.addEventListener("click", () => {
      view.focusIndex = index;
      void setMark(view, row, lesson, isChosen ? null : mark, false);
    });
    button.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      const sibling = event.key === "ArrowRight" ? button.nextElementSibling : button.previousElementSibling;
      if (sibling === null || !sibling.instanceOf(HTMLElement)) return;
      button.setAttr("tabindex", "-1");
      sibling.setAttr("tabindex", "0");
      sibling.focus();
    });
  }
}

/** Excused is a switch of its own, not a seventh grade: outlined, a little apart, filled like a chosen grade when on. */
function excusedButton(view: GradesView, group: HTMLElement, row: Row, lesson: Lesson, current: Mark | undefined, index: number): void {
  const isExcused = current === "excused";
  const excused = group.createEl("button", {
    cls: "classbinder-mark classbinder-mark-excused",
    text: text.participationList.excused,
    attr: { type: "button", "aria-pressed": String(isExcused), "aria-label": text.excusedToggle(isExcused), tabindex: "-1" },
  });
  setTooltip(excused, text.excusedToggle(isExcused));
  if (isExcused) excused.addClass("is-active");
  excused.addEventListener("click", () => {
    view.focusIndex = index;
    void setMark(view, row, lesson, current === "excused" ? null : "excused", false);
  });
}

function lessonRow(view: GradesView, list: HTMLElement, row: Row, lesson: Lesson, marks: Map<string, Mark>, category: Category, remark: string, index: number): void {
  const item = list.createDiv({ cls: "classbinder-entry-row", attr: { role: "listitem", tabindex: "-1" } });
  if (index === view.focusIndex) item.addClass("is-focused");
  // Excused: the grade buttons are struck through (CSS) but stay clickable; a click sets the grade and ends the excuse.
  item.toggleClass("is-excused", marks.get(row.studentId) === "excused");
  const nameId = `classbinder-lesson-${row.studentId}`;
  item.createDiv({ cls: "classbinder-name", text: row.label, attr: { id: nameId } });
  // aria-labelledby, not aria-label: Obsidian would show an aria-label as a tooltip over the whole group.
  const group = item.createDiv({ cls: "classbinder-mark-group", attr: { role: "group", "aria-labelledby": nameId } });
  const radios = group.createDiv({ cls: "classbinder-mark-radios", attr: { role: "radiogroup", "aria-labelledby": nameId } });
  // No entry means "not graded": the default for everyone, no button needed.
  const current = marks.get(row.studentId);
  gradeButtons(view, radios, row, lesson, current, index);
  excusedButton(view, group, row, lesson, current, index);
  const cell = row.cells.get(category.id);
  item.createDiv({ cls: "classbinder-muted classbinder-previously", text: text.previously(cell?.text ?? text.empty) });
  lessonRemark(view, item, row, lesson.date, remark, index);
  item.addEventListener("focusin", () => {
    if (view.focusIndex === index) return;
    list.querySelector(".is-focused")?.removeClass("is-focused");
    item.addClass("is-focused");
    view.focusIndex = index;
  });
}

export function renderLesson(view: GradesView, root: HTMLElement, table: Table, date: string, category: Category): void {
  renderLessonBar(view, root, date, category);
  const lesson = { courseId: view.data!.course.id, categoryId: category.id, date };
  const marks = lessonMarks(view.data!.entries, lesson);
  const rows = sortRows(table.rows, { column: "name", ascending: true });
  const body = root.createDiv({ cls: "classbinder-body is-lesson" });
  const list = body.createDiv({ cls: "classbinder-entry-list", attr: { role: "list" } });
  const remarks = new Map(view.data!.remarks.filter((r) => r.courseId === lesson.courseId && r.date === date).map((r) => [r.studentId, r.note]));
  rows.forEach((row, index) => lessonRow(view, list, row, lesson, marks, category, remarks.get(row.studentId) ?? "", index));
  if (!Platform.isMobile) root.createDiv({ cls: "classbinder-help classbinder-muted", text: text.lessonHelp(Platform.isMacOS) });
  renderStatus(view, root);
  window.setTimeout(() => focusLessonRow(view, list), 0);
}

export function lessonRemark(view: GradesView, item: HTMLElement, row: Row, date: string, current: string, index: number): void {
  const cell = item.createDiv({ cls: "classbinder-remark-cell" });
  // The note of the person stands left of the remark on this lesson; both are icons of the same size.
  const writeNote = cell.createEl("button", {
    cls: "clickable-icon classbinder-remark-button",
    attr: { type: "button", "aria-label": text.notesTab.noteButtonFor(row.label), tabindex: "-1" },
  });
  setIcon(writeNote, "notebook-pen");
  writeNote.addEventListener("click", () => writeStudentNote(view, row.studentId));
  const open = cell.createEl("button", {
    cls: "clickable-icon classbinder-remark-button",
    attr: { type: "button", "aria-label": text.remarkButton(row.label), tabindex: "-1" },
  });
  setIcon(open, current ? "message-square-text" : "message-square-plus");
  const note = cell.createSpan({ cls: "classbinder-remark-text", text: current });
  const start = () => {
    view.focusIndex = index;
    open.addClass("classbinder-hidden");
    remarkInput(view, note, row, date, current, () => open.removeClass("classbinder-hidden"));
  };
  open.addEventListener("click", start);
  note.addEventListener("click", () => !note.querySelector("input") && start());
}

export function focusLessonRow(view: GradesView, list: HTMLElement): void {
  const items = list.querySelectorAll<HTMLElement>(".classbinder-entry-row");
  const item = items[Math.min(view.focusIndex, items.length - 1)];
  if (!item) return;
  const target = item.querySelector<HTMLElement>('[tabindex="0"]') ?? item;
  target.focus();
  item.scrollIntoView({ block: "nearest" });
}

export async function setMark(view: GradesView, row: Row, lesson: { courseId: string; categoryId: string; date: string }, mark: Mark | null, advance: boolean): Promise<void> {
  const entries = setLessonMark(view.data!.entries, { ...lesson, studentId: row.studentId, mark });
  if (advance) view.focusIndex = Math.min(view.focusIndex + 1, view.data!.result.students.length - 1);
  const status = mark === null ? text.lessonRemoved(row.label) : text.lessonSaved(markText(mark), row.label);
  await view.saveEntries(entries, status);
}

export function onLessonKey(view: GradesView, event: KeyboardEvent): void {
  if (view.mode.kind !== "lesson" || isTyping(event.target) || event.metaKey || event.ctrlKey || event.altKey) return;
  const table = view.table();
  if (!table) return;
  const rows = sortRows(table.rows, { column: "name", ascending: true });
  const row = rows[view.focusIndex];
  const lesson = { courseId: view.data!.course.id, categoryId: view.mode.category.id, date: view.mode.date };
  const key = event.key.toLowerCase();
  let mark: Mark | null | undefined;
  if (/^[1-6]$/.test(key)) mark = Number(key);
  else if (key === "e") mark = "excused";
  else if (key === "b" && row) {
    event.preventDefault();
    const items = view.contentEl.querySelectorAll<HTMLElement>(".classbinder-entry-row");
    items[view.focusIndex]?.querySelector<HTMLElement>(".classbinder-remark-button")?.click();
    return;
  }
  else if (key === "delete" || key === "backspace") mark = null;
  if (mark !== undefined && row) {
    event.preventDefault();
    void setMark(view, row, lesson, mark, mark !== null);
    return;
  }
  if (key === "arrowdown" || key === "arrowup") {
    event.preventDefault();
    view.focusIndex = Math.max(0, Math.min(rows.length - 1, view.focusIndex + (key === "arrowdown" ? 1 : -1)));
    const list = view.contentEl.querySelector<HTMLElement>(".classbinder-entry-list");
    list?.querySelector(".is-focused")?.removeClass("is-focused");
    list?.querySelectorAll<HTMLElement>(".classbinder-entry-row")[view.focusIndex]?.addClass("is-focused");
    if (list) focusLessonRow(view, list);
  } else if (key === "escape") {
    view.leaveMode();
  }
}

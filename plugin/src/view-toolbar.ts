import type { GradesView } from "./view.js";
import type { Table } from "./table-model.js";
import { ConfirmModal } from "./form-modal.js";
import { button, printButton, select, viewSwitch } from "./view-widgets.js";
import { classesOf, firstClassOf, subjectsOf, termsOf } from "./grade-book.js";
import { gradesIcon, text } from "./view-shared.js";
import { renderTabs } from "./tabs.js";
import { setIcon } from "obsidian";
import { startAdmin } from "./view-start.js";
import { startAssessment } from "./view-assessment.js";
import { startNotes } from "./view-notes.js";

/** One bar for the whole plugin: the grades, and the administration at the end. */
export function renderTabBar(view: GradesView, root: HTMLElement): HTMLElement {
  const isAdmin = view.mode.kind === "admin";
  const isNotes = view.mode.kind === "notes";
  return renderTabs(root, {
    label: text.tabs.label,
    idPrefix: "classbinder-main",
    cls: "classbinder-tabs",
    tabs: [
      { id: "grades", label: text.tabs.grades, icon: gradesIcon() },
      { id: "notes", label: text.tabs.notes, icon: "notebook-pen" },
      { id: "admin", label: text.tabs.admin, icon: "settings", atEnd: true },
    ],
    active: isAdmin ? "admin" : isNotes ? "notes" : "grades",
    onSelect: (id) => {
      if (id === "admin" && !isAdmin) void startAdmin(view);
      else if (id === "notes" && !isNotes) void startNotes(view);
      else if (id === "grades" && (isAdmin || isNotes)) view.leaveMode();
    },
  });
}

export function renderToolbar(view: GradesView, root: HTMLElement, table: Table): void {
  const bar = root.createDiv({ cls: "classbinder-toolbar" });
  renderChoice(view, bar);
  renderMeta(view, bar, table);
  const actions = bar.createDiv({ cls: "classbinder-actions" });
  if (!view.isReadOnly) {
    // The most frequent task keeps its label at every width.
    button(view, actions, { label: text.gradeLesson, icon: "pencil", cta: true, onClick: () => view.startLesson() });
    button(view, actions, { label: text.addAssessment, icon: "plus", collapse: "late", onClick: () => startAssessment(view) });
  }
  viewSwitch(view, actions, "table");
  // Order at the right: printer, eye, archive; all grey icon buttons that stay visible at every width.
  printButton(view, actions, "overview");
  namesButton(view, actions);
  closeTermButton(view, actions);
}

/** Term, class and subject: changing one stays in the others where the new choice has them. */
function renderChoice(view: GradesView, bar: HTMLElement): void {
  const { course } = view.data!;
  const choice = bar.createDiv({ cls: "classbinder-choice" });
  const courses = view.store!.courses;
  const closed = view.plugin.settings.closedTerms;
  const termName = (term: string) => (closed.includes(term) ? text.closedTerm(text.term(term)) : text.term(term));
  const termShort = (term: string) => (closed.includes(term) ? text.closedTerm(text.termShort(term)) : text.termShort(term));
  select(view, choice, text.termLabel, termsOf(courses).map((t) => [t, termShort(t)]), course.term, (term) => {
    // Stay in the same class and subject when the new term has them.
    const subjects = subjectsOf(courses, course.className, term);
    const fallback = subjectsOf(courses, firstClassOf(courses, term, view.archivedClasses), term);
    void view.selectCourse(subjects.find((c) => c.subject === course.subject) ?? subjects[0] ?? fallback[0]);
  }, termName);
  select(view, choice, text.classLabel, classesOf(courses, course.term, view.archivedClasses).map((c) => [c, view.archivedClasses.has(c) ? text.archivedClass(c) : c]), course.className, (className) => {
    void view.selectCourse(subjectsOf(courses, className, course.term)[0]);
  });
  const subjects = subjectsOf(courses, course.className, course.term);
  select(view, choice, text.subjectLabel, subjects.map((c) => [c.id, c.subject]), course.id, (id) => {
    void view.selectCourse(subjects.find((c) => c.id === id));
  });
}

/** The lock of a closed term and the hints button; hints belong to the course, so they stand next to the choice. */
function renderMeta(view: GradesView, bar: HTMLElement, table: Table): void {
  const meta = bar.createDiv({ cls: "classbinder-meta" });
  if (view.isReadOnly) {
    setIcon(meta.createSpan({ cls: "classbinder-button-icon" }), "lock");
    meta.createSpan({ text: ` ${text.readOnly} · ` });
  }
  const hintCount = table.rows.filter((r) => r.hints.length > 0).length;
  if (hintCount === 0) return;
  const hints = button(view, meta, {
    label: text.hintsButton(hintCount),
    icon: "alert-triangle",
    pressed: view.onlyHints,
    collapse: "early",
    tooltip: `${text.hintsButton(hintCount)}: ${view.onlyHints ? text.hintsFilterOn : text.hintsFilterOff}`,
    onClick: () => {
      view.onlyHints = !view.onlyHints;
      view.status = view.onlyHints ? { message: text.hintsExplained, canUndo: false } : null;
      view.render();
    },
  });
  hints.addClass("classbinder-hints-button");
  // Narrow: the word goes, the number stays next to the icon ("⚠ 2").
  const word = hints.querySelector(".classbinder-button-label");
  word?.setText(text.hintsWord(hintCount));
  word?.before(createSpan({ text: String(hintCount) }));
}

function namesButton(view: GradesView, actions: HTMLElement): void {
  const showNames = view.plugin.settings.showNames;
  const hasNames = view.names.size > 0;
  const names = button(view, actions, {
    label: showNames ? text.hideNames : text.showNames,
    icon: showNames ? "eye-off" : "eye",
    square: true,
    tooltip: hasNames ? undefined : text.noKeyFile,
    onClick: () => view.toggleNames(),
  });
  names.setAttr("aria-label", showNames ? text.hideNames : text.showNames);
  if (!hasNames) names.disabled = true;
}

function closeTermButton(view: GradesView, actions: HTMLElement): void {
  const thisTerm = view.data!.course.term;
  const isClosed = view.isReadOnly;
  const termTitle = text.term(thisTerm);
  button(view, actions, {
    label: isClosed ? text.openTerm(termTitle) : text.closeTerm(termTitle),
    icon: isClosed ? "archive-restore" : "archive",
    square: true,
    onClick: () => {
      if (isClosed) return void view.setTermClosed(thisTerm, false);
      // Closing changes how the whole term behaves, so it is asked first (and reopened with the same button).
      new ConfirmModal(view.app, text.closeTermTitle(termTitle), text.closeTermLines(termTitle), text.closeTermConfirm, () => view.setTermClosed(thisTerm, true)).open();
    },
  });
}

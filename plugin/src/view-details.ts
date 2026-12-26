import { calculatedShown, occasionKey, type Column, type Detail, type Row, type Table } from "./table-model.js";
import type { FileChange } from "./changes.js";
import type { GradesView } from "./view.js";
import { CellModal, type CellChanges } from "./cell-modal.js";
import { ConfirmModal, FormModal, type FormField } from "./form-modal.js";
import { ISO_DATE, json, isPhoneWidth, shortDate, today } from "./view-helpers.js";
import { addLateResult, changeOccasion, setOccasionTopic, occasionTemplate, OccasionError, removeOccasion, resultsAt, changeEntry, setManualGrade } from "./grade-book.js";
import { cleanTopic, fieldsOfTopic, isAutoKind, TOPIC_MAX, topicOfEntry, withTopic } from "./topic.js";
import { courseScale, inputScalesOf, previewOf as resultPreview, rangeOf, resultOf } from "./marks.js";
import { formatNumber, manualGradesSchema, entriesSchema, messages } from "../../src/core/index.js";
import { improvingStudents, setPreviousIncluded } from "./previous-term.js";
import { Notice, setIcon, setTooltip } from "obsidian";
import { startAssessment } from "./view-assessment.js";
import { text } from "./view-shared.js";

export function editCell(view: GradesView, row: Row, column: Column): void {
  const { course } = view.data!;
  const category = row.student.profile.categories.find((c) => c.id === column.id);
  if (!category) return;
  const manual = view.data!.manualGrades.find(
    (g) => g.studentId === row.studentId && g.courseId === course.id && g.term === course.term && g.level === column.id,
  );
  const calculatedText = calculatedShown(row.student.basis, row.student.categories.find((c) => c.categoryId === column.id));
  const entries = view.data!.entries.entries
    .filter((e) => e.studentId === row.studentId && e.courseId === course.id && e.categoryId === column.id)
    .sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""));
  new CellModal(
    view.app,
    {
      scale: courseScale(view.store!, view.data!),
      studentLabel: row.label,
      category,
      entries,
      calculated: calculatedText.text,
      calculatedGrade: calculatedText.grade,
      manualGrade: manual?.grade ?? null,
      isLessonCategory: column.id === view.lessonCategory()?.id,
      shortDate,
      titleOf: (entry) => {
        const detail = column.details.find((d) => d.date === occasionKey(entry));
        return detail ? [detail.label, detail.topic].filter(Boolean).join(" · ") : "";
      },
      allowsDecimals: row.student.profile.allowsDecimalGrades,
      inputs: inputScalesOf(courseScale(view.store!, view.data!)),
      addAssessment: view.isReadOnly ? undefined : () => startAssessment(view, column.id),
      preview: (entry, change) => {
        const key = view.store!.gradeKeys.find((k) => k.id === (entry.gradeKeyId ?? row.student.profile.gradeKeyId));
        return change.value === undefined ? "" : resultPreview(change.value, change.scale, change.max, key);
      },
    },
    (changes) => void saveCell(view, row, column, changes),
  ).open();
}

export async function saveCell(view: GradesView, row: Row, column: Column, changes: CellChanges): Promise<void> {
  const { course, paths } = view.data!;
  const files: FileChange[] = [];
  if (changes.entries.size > 0) {
    let entries = view.data!.entries;
    for (const [id, change] of changes.entries) if (change !== "invalid") entries = changeEntry(entries, id, change);
    files.push({ path: paths.entries, content: json(entriesSchema.parse(entries)) });
  }
  if (changes.manualGrade !== undefined) {
    const list = setManualGrade(view.data!.manualGrades, {
      level: column.id, studentId: row.studentId, courseId: course.id, term: course.term, grade: changes.manualGrade, setOn: today(),
    });
    files.push({ path: paths.manualGrades, content: json(manualGradesSchema.parse(list)) });
  }
  if (files.length > 0) await view.write(files, text.cellSaved(column.name, row.label));
}

export function detailKey(view: GradesView, column: Column): string {
  return `${view.data?.course.id ?? ""}#${column.id}`;
}

export function shownDetails(view: GradesView, column: Column): Detail[] {
  // Open by default, so every single assessment has a header to edit its date or remove it; closed on a phone, where the final grade must fit beside the name.
  const isOpen = view.expanded.get(detailKey(view, column)) ?? (column.details.length > 0 && !isPhoneWidth(view.contentEl.clientWidth));
  return isOpen ? column.details : [];
}

/** "1" over "16.11.", or "2" over "offen" for an assessment still planned. */
export function detailHeader(view: GradesView, row: HTMLElement, column: Column, detail: Detail, isFirst: boolean): void {
  const th = row.createEl("th", { cls: "classbinder-number classbinder-detail", attr: { scope: "col" } });
  if (isFirst) th.addClass("is-first");
  const when = detail.date === null ? text.detailOpen : ISO_DATE.test(detail.date) ? shortDate(detail.date) : "";
  // A button in the header: an open column is laid out, a held one edited or removed.
  const target = view.isReadOnly ? th : th.createEl("button", { cls: "classbinder-detail-head", attr: { type: "button" } });
  target.createDiv({ cls: "classbinder-column-name", text: detail.label });
  // With one assessment the addition stands at the area already; with several each column shows its own.
  if (detail.topic && !column.topic) target.createDiv({ cls: "classbinder-column-topic", text: detail.topic });
  target.createDiv({ cls: "classbinder-column-weight", text: when });
  const named = withTopic(column.name, detail.topic);
  if (view.isReadOnly) return void setTooltip(th, text.detailTitle(named, detail.label, when));
  if (detail.date === null) {
    target.addClass("is-open");
    setTooltip(target, text.detailOpenHeader(detail.label, column.name));
    target.addEventListener("click", () => startAssessment(view, column.id, undefined, detail.label));
    return;
  }
  setTooltip(target, `${text.detailTitle(named, detail.label, when)} · ${text.occasionEdit(detail.label)}`);
  target.addEventListener("click", () => occasionForm(view, column, detail));
}

/** Date and maximum of an assessment held, for all its results at once; removing it is undoable. */
export function occasionForm(view: GradesView, column: Column, detail: Detail): void {
  const at = { courseId: view.data!.course.id, categoryId: column.id, occasion: detail.date! };
  const template = occasionTemplate(view.data!.entries, at);
  if (!template) return;
  const isPoints = template.scale === "points";
  const fields: FormField[] = [
    { key: "date", label: text.occasionDate, kind: "date", value: template.date },
    // Not for participation: lessons are no assessments with an addition.
    { key: "topic", label: text.topic, description: text.topicDescription, kind: "text", value: topicOfEntry(template) ?? "", placeholder: text.topicPlaceholder },
    ...(isPoints
      ? [{ key: "max", label: text.maxPoints, description: text.occasionMaxDescription, kind: "text" as const, value: formatNumber(template.max ?? 0), inputMode: "decimal" as const }]
      : []),
  ];
  const remove = {
    label: text.occasionRemove,
    onClick: () => {
      const count = resultsAt(view.data!.entries, at);
      new ConfirmModal(view.app, text.occasionRemoveTitle(detail.label), text.occasionRemoveLines(count, detail.label, shortDate(template.date)), text.occasionRemove, async () => {
        await view.saveEntries(removeOccasion(view.data!.entries, at), text.occasionRemoved(detail.label, count));
      }).open();
    },
  };
  new FormModal(view.app, text.occasionEditTitle(detail.label, column.name), fields, text.saveChanges, async (v) => {
    if (!ISO_DATE.test(v.date ?? "")) return messages.plugin.admin.dateMissing;
    const max = isPoints ? Number((v.max ?? "").trim().replace(",", ".")) : undefined;
    if (max !== undefined && !(Number.isFinite(max) && max > 0)) return text.maxPointsInvalid;
    const topic = cleanTopic(v.topic ?? "");
    if (topic.length > TOPIC_MAX) return text.topicTooLong(TOPIC_MAX);
    try {
      // Empty keeps a class test or exam the plugin wrote itself.
      const kept = template.kind && isAutoKind(template.kind) ? template.kind : "";
      const named = setOccasionTopic(view.data!.entries, at, fieldsOfTopic(topic, kept));
      await view.saveEntries(changeOccasion(named, at, { date: v.date!, ...(max === undefined ? {} : { max }) }), text.occasionSaved(detail.label));
      return null;
    } catch (error) {
      if (error instanceof OccasionError) return error.message;
      throw error;
    }
  }, remove).open();
}

/** Every value of a single assessment can be entered here: a result, a later one, or a new assessment for an open column. */
export function detailCell(view: GradesView, tr: HTMLElement, row: Row, column: Column, detail: Detail, isFirst: boolean, index: number): void {
  const value = row.details.get(detail.key) ?? "";
  const td = tr.createEl("td", { cls: "classbinder-number classbinder-detail" });
  if (isFirst) td.addClass("is-first");
  if (view.isReadOnly) {
    td.setText(value);
    return;
  }
  const edit = td.createEl("button", { cls: "classbinder-cell-button", text: value, attr: { type: "button" } });
  // Open columns stay quiet; the plus shows on hover and focus.
  if (value === "") edit.addClass("is-open");
  const when = detail.date !== null && ISO_DATE.test(detail.date) ? shortDate(detail.date) : "";
  setTooltip(edit, detail.date === null ? text.detailOpenAction(column.name) : value === text.detailExcused ? text.detailExcusedTitle : text.detailEdit(detail.label, when, row.label));
  edit.addEventListener("click", (event) => {
    event.stopPropagation();
    view.focusIndex = index;
    if (detail.date === null) return startAssessment(view, column.id, row.studentId, detail.label);
    const hasEntry = view.data!.entries.entries.some(
      (e) => e.studentId === row.studentId && e.courseId === view.data!.course.id && e.categoryId === column.id && (e.date ?? e.id) === detail.date,
    );
    if (hasEntry) editCell(view, row, column);
    else lateResultForm(view, row, column, detail);
  });
}

/** A student who missed the assessment or joined later: one result for the assessment of that date. */
export function lateResultForm(view: GradesView, row: Row, column: Column, detail: Detail): void {
  const at = { courseId: view.data!.course.id, categoryId: column.id, occasion: detail.date! };
  const template = occasionTemplate(view.data!.entries, at);
  if (!template) return;
  const allowsDecimals = row.student.profile.allowsDecimalGrades;
  const unit = template.scale === "points" ? text.ofPointsUnit(formatNumber(template.max ?? 0)) : text.inputs[template.scale];
  const when = shortDate(template.date);
  const fields: FormField[] = [
    { key: "value", label: unit, description: `${rangeOf(template.scale, template.max, allowsDecimals)} ${text.lateResultHint}`, kind: "text", value: "" },
  ];
  new FormModal(view.app, text.lateResultTitle(detail.label, when, row.label), fields, text.saveChanges, async (v) => {
    const raw = (v.value ?? "").trim();
    const isExcused = raw.toLowerCase() === "e";
    const result = isExcused ? "excused" : resultOf(raw, template.scale, template.max, allowsDecimals);
    if (result === null) return rangeOf(template.scale, template.max, allowsDecimals);
    await view.saveEntries(addLateResult(view.data!.entries, at, row.studentId, result), text.lateResultSaved(detail.label, row.label));
    return null;
  }).open();
}

export function addMoreButton(view: GradesView, th: HTMLElement, column: Column): void {
  const add = createEl("button", { cls: "clickable-icon classbinder-detail-toggle classbinder-detail-add", attr: { type: "button" } });
  setIcon(add, "plus");
  setTooltip(add, text.addMore(column.name));
  add.addEventListener("click", (event) => {
    event.stopPropagation();
    startAssessment(view, column.id);
  });
  th.querySelector(".classbinder-header")?.prepend(add);
}

/** Was in the ··· menu: ticks the previous term for everybody it improves; disabled (and saying so) when nobody. */
export function includeBetterButton(view: GradesView, th: HTMLElement, table: Table): void {
  const better = improvingStudents(table.rows).length;
  const label = text.previous.includeBetter(better);
  const button = createEl("button", { cls: "clickable-icon classbinder-detail-toggle", attr: { type: "button", "aria-label": label } });
  setIcon(button, "trending-up");
  setTooltip(button, label);
  button.disabled = better === 0;
  button.addEventListener("click", (event) => {
    event.stopPropagation();
    void includeWhereBetter(view, table);
  });
  th.querySelector(".classbinder-header")?.prepend(button);
}

export function detailToggle(view: GradesView, th: HTMLElement, column: Column, isOpen: boolean): void {
  const toggle = createEl("button", {
    cls: "clickable-icon classbinder-detail-toggle",
    attr: { type: "button", "aria-expanded": String(isOpen) },
  });
  th.querySelector(".classbinder-header")?.prepend(toggle);
  setIcon(toggle, isOpen ? "chevron-right" : "chevron-left");
  setTooltip(toggle, isOpen ? text.detailsHide(column.name) : text.detailsShow(column.name));
  toggle.addEventListener("click", (event) => {
    event.stopPropagation();
    view.expanded.set(detailKey(view, column), !isOpen);
    view.render();
  });
}

export async function includeWhereBetter(view: GradesView, table: Table): Promise<void> {
  const ids = improvingStudents(table.rows);
  if (ids.length === 0) return void new Notice(text.previous.noneBetter);
  const next = ids.reduce((settings, id) => setPreviousIncluded(settings, view.data!.course.id, id, true), view.store!.settings);
  await view.write([{ path: `${view.store!.root}/settings.json`, content: JSON.stringify(next, null, 2) + "\n" }], text.previous.includedMany(ids.length));
}

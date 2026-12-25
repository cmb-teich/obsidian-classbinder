import type { AdminPage } from "./admin-areas.js";
import type { FileChange } from "./changes.js";
import type { AdminContext } from "./admin-view.js";
import { AdminError, newCourse, removeCourse } from "./admin.js";
import { BACKUP_FOLDER, REMOVED_FOLDER } from "./backup.js";
import { ConfirmModal, FormModal, type FormField } from "./form-modal.js";
import { NotesService } from "./notes-service.js";
import { Notice, Setting } from "obsidian";
import { addCatalogSubject, changeCatalogSubject, removeCatalogSubject } from "./catalog.js";
import { carriesPreviousGrades, nextTermChoices, nextTermCourses, previousGradesOf } from "./next-term.js";
import { coursePaths, SUBJECTS_PATH, type AdminClass } from "./store.js";
import { editClass } from "./admin-class-forms.js";
import { group, groupNote } from "./admin-rows.js";
import { json } from "./view-helpers.js";
import { keyName } from "./admin-keys.js";
import { messages, type Course, type SubjectCatalog, translations } from "../../src/core/index.js";
import { nextTerm, termsOf } from "./grade-book.js";
import { schoolYearOf } from "./notes.js";
import { text, admin } from "./admin-shared.js";
import { weightsAreCustom, weightsForm } from "./admin-weights.js";

export function renderSubjects(main: HTMLElement, ctx: AdminContext, c: AdminClass, courses: Course[]): void {
  if (!c.info) {
    const hint = main.createDiv({ cls: "classbinder-admin-hint" });
    hint.createEl("p", { text: admin.noTrackHint });
    ctx.button(hint, { label: admin.setTrack, icon: "pencil", onClick: () => editClass(ctx, c) });
    return;
  }
  if (ctx.store.subjects.subjects.length === 0) {
    const hint = main.createDiv({ cls: "classbinder-admin-hint" });
    hint.createEl("p", { text: admin.catalogEmpty });
    ctx.button(hint, { label: admin.toCatalog, icon: "book-open", onClick: () => showPage(ctx, "grades") });
    return;
  }
  if (courses.length === 0) {
    main.createEl("p", { cls: "classbinder-muted", text: admin.noSubjectsYet });
    return;
  }
  // On a phone each subject is a card (see styles.css), so the table needs no side scrolling.
  const table = main.createEl("table", { cls: "classbinder-admin-table classbinder-subjects-table" });
  table.createEl("caption", { cls: "classbinder-sr-only", text: admin.subjectsCaption(c.name) });
  const head = table.createEl("thead").createEl("tr");
  for (const h of [admin.columns.subject, admin.columns.term, admin.columns.key, admin.columns.weights, ""]) head.createEl("th", { text: h, attr: { scope: "col" } });
  const body = table.createEl("tbody");
  const sorted = [...courses].sort((a, b) => b.term.localeCompare(a.term) || a.subject.localeCompare(b.subject, "de"));
  for (const course of sorted) {
    const tr = body.createEl("tr");
    tr.createEl("th", { text: course.subject, attr: { scope: "row" } });
    tr.createEl("td", { cls: "classbinder-term-cell", text: text.term(course.term) });
    tr.createEl("td", { cls: "classbinder-key-cell", text: course.gradeKeyId === c.info.gradeKeyId ? admin.sameAsClass : keyName(ctx, course.gradeKeyId) });
    // One click to the weights of this course; the label says whether it has its own.
    const label = weightsAreCustom(ctx, course.id) ? admin.weightsCustom : admin.weightsStandard;
    const full = admin.adjustWeightsOf(course.subject, text.term(course.term));
    const b = ctx.button(tr.createEl("td", { cls: "classbinder-weights-cell" }), { label, icon: "scale", tooltip: full, onClick: () => weightsForm(ctx, course) });
    // The visible text alone ("Grundeinstellung") lacks the subject for a screen reader.
    b.setAttr("aria-label", `${label}: ${full}`);
    const cell = tr.createEl("td", { cls: "classbinder-admin-menu" });
    ctx.button(cell, { label: admin.removeCourse(course.subject, text.term(course.term)), icon: "trash-2", iconOnly: true, onClick: () => void removeCourseForm(ctx, c, course) });
  }
}

/** Removing a subject from a class: after a question, as the data go with it; the files are copied into the backup first. */
async function removeCourseForm(ctx: AdminContext, c: AdminClass, course: Course): Promise<void> {
  const folder = `${ctx.store.root}/courses/${course.id}`;
  const files = await ctx.files.list(folder);
  const entries = await ctx.files.read(coursePaths(ctx.store.root, course.id).entries);
  const count = entries === null ? 0 : ((JSON.parse(entries) as { entries?: unknown[] }).entries?.length ?? 0);
  const backup = `${ctx.store.root}/${BACKUP_FOLDER}/${REMOVED_FOLDER}/${ctx.today}-${course.id}`;
  new ConfirmModal(ctx.app, admin.removeCourseTitle(course.subject, c.name), admin.removeCourseLines(text.term(course.term), count, backup), admin.removeCourseConfirm, async () => {
    const result = removeCourse(ctx.store.courses, ctx.store.settings, course.id);
    const changes: FileChange[] = [{ path: `${ctx.store.root}/courses.json`, content: json(result.courses) }];
    if (JSON.stringify(result.settings) !== JSON.stringify(ctx.store.settings)) changes.push({ path: `${ctx.store.root}/settings.json`, content: json(result.settings) });
    for (const path of files) {
      changes.push({ path: `${backup}/${path.slice(folder.length + 1)}`, content: await ctx.files.read(path) });
      changes.push({ path, content: null });
    }
    await ctx.write(changes, admin.courseRemoved(course.subject, c.name));
  }).open();
}

export function assignSubjectForm(ctx: AdminContext, c: AdminClass): void {
  const info = c.info!;
  const terms = [...new Set([nextTerm(ctx.term), ctx.term, ...termsOf(ctx.store.courses)].filter((t): t is string => t !== null && t !== ""))].sort().reverse();
  const subjects = ctx.store.subjects.subjects;
  const fields: FormField[] = [
    { key: "subject", label: admin.columns.subject, description: admin.assignSubjectDescription, kind: "select", value: subjects[0]!.code, options: subjects.map((x) => [x.code, x.name ? `${x.code} · ${x.name}` : x.code] as const) },
    { key: "term", label: text.termLabel, kind: "select", value: ctx.term, options: terms.map((t) => [t, text.term(t)] as const) },
  ];
  new FormModal(ctx.app, admin.assignSubjectTitle(c.name), fields, admin.assignSubject, async (v) => {
    try {
      const { courses, course } = newCourse(ctx.store.courses, { className: c.name, subject: v.subject ?? "", gradeKeyId: info.gradeKeyId, term: v.term! });
      const paths = coursePaths(ctx.store.root, course.id);
      await ctx.write(
        [
          { path: `${ctx.store.root}/courses.json`, content: json(courses) },
          { path: paths.entries, content: json({ schema: 3, term: course.term, entries: [] }) },
        ],
        admin.subjectAssigned(course.subject, text.term(course.term)),
      );
      return null;
    } catch (error) {
      if (error instanceof AdminError) return error.message;
      throw error;
    }
  }).open();
}

/** Takes the subjects of one term into the next; from the first half the final grades become the previous term. */
export function nextTermForm(ctx: AdminContext, c: AdminClass, courses: Course[]): void {
  const terms = [...new Set(courses.map((x) => x.term))].sort().reverse();
  const start = terms.includes(ctx.term) ? ctx.term : terms[0]!;
  // With subjects in several terms, first ask from which one; the subjects to check depend on it.
  if (terms.length === 1) return subjectsForNextTerm(ctx, c, start);
  const fields: FormField[] = [
    { key: "term", label: admin.nextTermFrom, description: admin.nextTermFromDescription, kind: "select", value: start, options: terms.map((t) => [t, `${text.term(t)} → ${nextTerm(t) ? text.term(nextTerm(t)!) : "–"}`] as const) },
  ];
  new FormModal(ctx.app, admin.nextTermTitle(c.name), fields, admin.next, async (v) => {
    window.setTimeout(() => subjectsForNextTerm(ctx, c, v.term ?? start), 0);
    return null;
  }).open();
}

function subjectsForNextTerm(ctx: AdminContext, c: AdminClass, term: string): void {
  const target = nextTerm(term);
  const choices = nextTermChoices(ctx.store.courses, c.name, term, ctx.store.subjects.subjects);
  const name = (code: string) => ctx.store.subjects.subjects.find((s) => s.code === code)?.name;
  const fields: FormField[] = [
    {
      key: "subjects",
      label: admin.nextTermSubjects,
      description: admin.nextTermSubjectsDescription(text.term(term), choices.existing.join(", ")),
      kind: "checklist",
      value: choices.checked.join("\n"),
      options: choices.options.map((code) => [code, name(code) ? `${code} · ${name(code)}` : code] as const),
    },
  ];
  if (carriesPreviousGrades(term)) {
    fields.push({ key: "previous", label: admin.nextTermPrevious, description: admin.nextTermPreviousDescription, kind: "select", value: "yes", options: [["yes", admin.yes], ["no", admin.no]] });
  }
  // Across school years the notes may come along; by default they stay with the old year.
  const newYear = target !== null && schoolYearOf(target) !== schoolYearOf(term);
  if (newYear) fields.push({ key: "notes", label: admin.nextTermNotes, description: admin.nextTermNotesDescription, kind: "select", value: "no", options: [["no", admin.no], ["yes", admin.yes]] });
  const title = `${admin.nextTermTitle(c.name)} · ${target ? text.term(target) : "–"}`;
  new FormModal(ctx.app, title, fields, admin.nextTermCreate, async (v) => {
    try {
      const subjects = (v.subjects ?? "").split("\n").filter(Boolean);
      const transfer = nextTermCourses(ctx.store.courses, ctx.store.settings, c.name, term, subjects, c.info ?? undefined);
      const withGrades = v.previous === "yes";
      const changes: FileChange[] = [{ path: `${ctx.store.root}/courses.json`, content: json(transfer.courses) }];
      if (JSON.stringify(transfer.settings) !== JSON.stringify(ctx.store.settings)) {
        changes.push({ path: `${ctx.store.root}/settings.json`, content: json(transfer.settings) });
      }
      for (const { from, to } of transfer.created) {
        const paths = coursePaths(ctx.store.root, to.id);
        changes.push({ path: paths.entries, content: json({ schema: 3, term: to.term, entries: [] }) });
        if (withGrades && from) changes.push({ path: paths.previousGrades, content: json(previousGradesOf(await ctx.courseResult(from.id))) });
      }
      const created = transfer.created.map((x) => x.to.subject).join(", ");
      const shown = text.term(transfer.created[0]!.to.term);
      const copyNotes = newYear && v.notes === "yes";
      await ctx.write(changes, withGrades ? admin.nextTermCreatedWithGrades(created, shown) : admin.nextTermCreated(created, shown));
      if (copyNotes) {
        const [from, to] = [schoolYearOf(term), schoolYearOf(target)];
        const copied = await new NotesService(ctx.app).copyYear(ctx.notesFolder, c.name, from, to, messages.plugin.noteFiles.carriedFrom(from));
        new Notice(admin.nextTermNotesCopied(copied));
      }
      return null;
    } catch (error) {
      if (error instanceof AdminError) return error.message;
      throw error;
    }
  }).open();
}

// ── Subject list (for all classes) ─────────────────────────────────────────

export function showPage(ctx: AdminContext, page: AdminPage): void {
  ctx.state.page = page;
  ctx.rerender();
}

/** The subject list, directly on the page "Subjects and grades". */
export function renderSubjectGroup(main: HTMLElement, ctx: AdminContext): void {
  const box = group(main, admin.subjectsGroup, { label: admin.addCatalogSubject, icon: "plus", isPrimary: true, onClick: () => catalogForm(ctx, null) });
  const subjects = ctx.store.subjects.subjects;
  if (subjects.length === 0) {
    groupNote(box, admin.noCatalogSubjects);
    return;
  }
  for (const subject of subjects) {
    const classes = [...new Set(ctx.store.courses.courses.filter((x) => x.subject === subject.code).map((x) => x.className))].sort();
    new Setting(box)
      .setName(subject.name ?? subject.code)
      .setDesc(`${subject.code} · ${classes.length === 0 ? admin.notUsed : classes.join(", ")}`)
      .addExtraButton((button) => button.setIcon("pencil").setTooltip(admin.editSubject(subject.code)).onClick(() => catalogForm(ctx, subject)))
      .addExtraButton((button) => button.setIcon("trash-2").setTooltip(admin.removeCatalogSubject(subject.code)).onClick(() => void removeFromCatalog(ctx, subject.code)));
  }
}

async function removeFromCatalog(ctx: AdminContext, code: string): Promise<void> {
  try {
    const catalog = removeCatalogSubject(ctx.store.subjects, ctx.store.courses, code);
    await ctx.write([{ path: SUBJECTS_PATH(ctx.store.root), content: json(catalog) }], admin.catalogSubjectRemoved(code));
  } catch (error) {
    if (!(error instanceof AdminError)) throw error;
    new Notice(error.message);
  }
}

// ── Backups ────────────────────────────────────────────────────────────────

export function catalogForm(ctx: AdminContext, subject: SubjectCatalog["subjects"][number] | null): void {
  const fields: FormField[] = [
    { key: "code", label: admin.columns.code, description: admin.codeDescription, kind: "text", value: subject?.code ?? "", placeholder: "IF" },
    { key: "name", label: admin.subjectNameLabel, description: admin.subjectNameDescription, kind: "text", value: subject?.name ?? "" },
  ];
  const title = subject ? admin.editSubject(subject.code) : admin.addCatalogSubject;
  new FormModal(ctx.app, title, fields, subject ? text.saveChanges : admin.create, async (v) => {
    try {
      const catalogPath = SUBJECTS_PATH(ctx.store.root);
      if (!subject) {
        const catalog = addCatalogSubject(ctx.store.subjects, v.code ?? "", v.name ?? "");
        await ctx.write([{ path: catalogPath, content: json(catalog) }], admin.catalogSubjectAdded((v.code ?? "").trim()));
        return null;
      }
      const result = changeCatalogSubject(ctx.store.subjects, ctx.store.courses, subject.code, v.code ?? "", v.name ?? "");
      const changes = [{ path: catalogPath, content: json(result.catalog) }];
      if (result.courses.courses.some((c, i) => c.subject !== ctx.store.courses.courses[i]!.subject)) {
        changes.push({ path: `${ctx.store.root}/courses.json`, content: json(result.courses) });
      }
      await ctx.write(changes, admin.catalogSubjectChanged((v.code ?? "").trim()));
      const newCode = (v.code ?? "").trim();
      if (newCode !== subject.code) {
        const folders = Object.values(translations).flatMap((t) => (t ? [t.plugin.noteFiles.subjects] : []));
        const kept = await new NotesService(ctx.app).renameSubjectCode(ctx.notesFolder, subject.code, newCode, folders);
        if (kept.skipped.length > 0) new Notice(admin.notesKeptName(kept.skipped.length));
      }
      return null;
    } catch (error) {
      if (error instanceof AdminError) return error.message;
      throw error;
    }
  }).open();
}

// ── Weights ────────────────────────────────────────────────────────────────

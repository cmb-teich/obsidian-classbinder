import type { AdminContext, AdminShell } from "./admin-view.js";
import type { FileChange } from "./changes.js";
import { AdminError } from "./admin.js";
import { FormModal, type FormField } from "./form-modal.js";
import { NotesService } from "./notes-service.js";
import { Notice, Setting } from "obsidian";
import { actionButton, group, groupNote, pageHead } from "./admin-rows.js";
import { carriesPreviousGrades, newestTermWithSubjects, nextTermAll, nextTermPicks, previousGradesOf } from "./next-term.js";
import { coursePaths } from "./store.js";
import { json } from "./view-helpers.js";
import { messages } from "../../src/core/index.js";
import { nextTerm, termsOf } from "./grade-book.js";
import { schoolYearOf } from "./notes.js";
import { text, admin } from "./admin-shared.js";

export interface YearGroup {
  /** "2026/27", or the name itself for a term that follows no school year. */
  year: string;
  /** Second half first. */
  terms: string[];
}

const isYear = (name: string) => /^\d{4}\/\d{2}$/.test(name);

/** The terms by school year, the newest year first and in each the second half before the first. */
export function yearsOf(terms: readonly string[]): YearGroup[] {
  const years = new Map<string, string[]>();
  for (const term of new Set(terms)) {
    const year = /^(\d{4}\/\d{2})-[12]$/.exec(term)?.[1] ?? term;
    years.set(year, [...(years.get(year) ?? []), term]);
  }
  return [...years]
    .map(([year, list]) => ({ year, terms: list.sort().reverse() }))
    // Names that follow no school year stand last.
    .sort((a, b) => Number(isYear(b.year)) - Number(isYear(a.year)) || b.year.localeCompare(a.year));
}

/** The area "School years": every year with its halves and their switch "Abgeschlossen", and one button for the next half for all classes. */
export function renderYears(main: HTMLElement, shell: AdminShell, ctx: AdminContext): void {
  const head = pageHead(main, admin.areas.years, admin.yearsDescription);
  const source = newestTermWithSubjects(ctx.store.courses);
  if (source !== null && nextTerm(source) !== null) {
    actionButton(head.createDiv({ cls: "classbinder-group-actions" }), { label: admin.nextTerm, icon: "calendar-plus", isPrimary: true, onClick: () => nextTermForm(ctx, source) });
  }
  const terms = [ctx.term, ...termsOf(ctx.store.courses)].filter((t) => t !== "");
  const years = yearsOf(terms);
  if (years.length === 0) groupNote(group(main, admin.areas.years), admin.noYears);
  for (const { year, terms: list } of years) {
    const box = group(main, admin.yearGroup(year));
    for (const term of list) {
      const setting = new Setting(box).setName(text.term(term));
      // The word stands at the switch itself; the explanation of "closed" stands once at the top of the page.
      setting.controlEl.createSpan({ cls: "classbinder-toggle-label", text: admin.termClosedLabel });
      setting.addToggle((toggle) => toggle.setValue(shell.closedTerms.includes(term)).setTooltip(admin.termClosedToggle(text.term(term))).onChange((value) => shell.setTermClosed(term, value)));
    }
  }
}

/** One dialog for the next term of all active classes: their subjects are ticked, nothing is overwritten and no grades are copied except as the previous term where chosen. */
function nextTermForm(ctx: AdminContext, term: string): void {
  const target = nextTerm(term)!;
  const picks = nextTermPicks(ctx.store.courses, ctx.classes, term);
  const title = `${admin.nextTerm} · ${text.term(target)}`;
  if (picks.length === 0) {
    new FormModal(ctx.app, title, [{ key: "none", label: "", kind: "note", value: "", description: admin.nextTermNothing }], text.cancel, async () => null).open();
    return;
  }
  const fields: FormField[] = [
    { key: "subjects", label: admin.nextTermClasses, description: admin.nextTermClassesDescription(text.term(term)), kind: "checklist", value: picks.map((p) => p.value).join("\n"), options: picks.map((p) => [p.value, p.label] as const) },
  ];
  if (carriesPreviousGrades(term)) {
    fields.push({ key: "previous", label: admin.nextTermPrevious, description: admin.nextTermPreviousDescription, kind: "select", value: "yes", options: [["yes", admin.yes], ["no", admin.no]] });
  }
  // Across school years the notes may come along; by default they stay with the old year.
  const newYear = schoolYearOf(target) !== schoolYearOf(term);
  if (newYear) fields.push({ key: "notes", label: admin.nextTermNotes, description: admin.nextTermNotesDescription, kind: "select", value: "no", options: [["no", admin.no], ["yes", admin.yes]] });
  fields.push({ key: "hint", label: "", kind: "note", value: "", description: admin.nextTermMissingHint });
  new FormModal(ctx.app, title, fields, admin.nextTermCreate, async (v) => {
    try {
      const chosen = (v.subjects ?? "").split("\n").filter(Boolean);
      const transfer = nextTermAll(ctx.store.courses, ctx.store.settings, ctx.classes, term, chosen);
      const withGrades = v.previous === "yes";
      const changes: FileChange[] = [{ path: `${ctx.store.root}/courses.json`, content: json(transfer.courses) }];
      if (JSON.stringify(transfer.settings) !== JSON.stringify(ctx.store.settings)) changes.push({ path: `${ctx.store.root}/settings.json`, content: json(transfer.settings) });
      for (const { from, to } of transfer.created) {
        const paths = coursePaths(ctx.store.root, to.id);
        changes.push({ path: paths.entries, content: json({ schema: 3, term: to.term, entries: [] }) });
        if (withGrades && from) changes.push({ path: paths.previousGrades, content: json(previousGradesOf(await ctx.courseResult(from.id))) });
      }
      const created = transfer.created.map((x) => `${x.to.className} ${x.to.subject}`).join(", ");
      await ctx.write(changes, withGrades ? admin.nextTermCreatedWithGrades(created, text.term(target)) : admin.nextTermCreated(created, text.term(target)));
      if (newYear && v.notes === "yes") {
        const [from, to] = [schoolYearOf(term), schoolYearOf(target)];
        let copied = 0;
        for (const className of new Set(transfer.created.map((x) => x.to.className))) {
          copied += await new NotesService(ctx.app).copyYear(ctx.notesFolder, className, from, to, messages.plugin.noteFiles.carriedFrom(from));
        }
        new Notice(admin.nextTermNotesCopied(copied));
      }
      return null;
    } catch (error) {
      if (error instanceof AdminError) return error.message;
      throw error;
    }
  }).open();
}

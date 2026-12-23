/** The tab "Notizen": per class the notes of the class, its subjects and its students, each a row with "+" for an entry of today. */
import { Setting, type App } from "obsidian";
import { messages } from "../../src/core/index.js";
import { group } from "./admin-rows.js";
import { FormModal } from "./form-modal.js";
import { ownListing, type NoteListing, type NoteSections } from "./notes-targets.js";
import type { NotesService } from "./notes-service.js";
import { selectField } from "./select-field.js";

const text = messages.plugin;
const notes = messages.plugin.notesTab;

export interface NotesPageContext {
  app: App;
  service: NotesService;
  /** [value, label] of the terms and of the classes of the chosen term. */
  terms: [string, string][];
  classes: [string, string][];
  term: string;
  className: string;
  /** Everything the sections need for the class. */
  sections: () => NoteSections;
  shownDate: (iso: string) => string;
  chooseTerm: (term: string) => void;
  chooseClass: (className: string) => void;
  /** After "+": the status line of the view. */
  written: (title: string) => void;
  rerender: () => void;
}

/** Draws the page; the dates of the last entries are filled in as soon as the files are read. */
export function renderNotesPage(root: HTMLElement, ctx: NotesPageContext): void {
  const bar = root.createDiv({ cls: "classbinder-toolbar" });
  const choice = bar.createDiv({ cls: "classbinder-choice" });
  selectField(choice, text.termLabel, ctx.terms, ctx.term, ctx.chooseTerm);
  selectField(choice, text.classLabel, ctx.classes, ctx.className, ctx.chooseClass);
  const main = root.createDiv({ cls: "classbinder-admin-main classbinder-notes-main" });
  if (ctx.classes.length === 0) {
    main.createEl("p", { cls: "classbinder-muted", text: notes.noClasses });
    return;
  }
  const sections = ctx.sections();
  const classBox = group(main, notes.classGroup, { label: notes.addOwn, icon: "plus", isPrimary: false, onClick: () => askOwnTitle(ctx, sections) });
  const rows: Row[] = [];
  for (const listing of [sections.general, ...sections.own]) rows.push(row(classBox, listing, ctx, true));
  const subjects = sections.subjects;
  if (subjects.length > 0) {
    const box = group(main, notes.subjectsGroup);
    for (const listing of subjects) rows.push(row(box, listing, ctx, false));
  }
  const students = sections.students;
  if (students.length > 0) {
    const box = group(main, notes.studentsGroup);
    for (const listing of students) rows.push(row(box, listing, ctx, false));
  }
  main.createEl("p", { cls: "classbinder-muted classbinder-notes-footer", text: notes.footer });
  void fill(rows, ctx);
}

interface Row {
  listing: NoteListing;
  setting: Setting;
  alwaysShown: boolean;
}

/** One row: the title opens the note, "+" starts today's entry. Without a file the row only offers "+". */
function row(box: HTMLElement, listing: NoteListing, ctx: NotesPageContext, alwaysShown: boolean): Row {
  const setting = new Setting(box).setName(listing.title);
  setting.addExtraButton((button) =>
    button.setIcon("plus").setTooltip(notes.newEntryFor(listing.title)).onClick(() => {
      void ctx.service.write(listing).then(() => {
        ctx.written(listing.title);
        void refreshRow({ listing, setting, alwaysShown }, ctx);
      });
    }),
  );
  setting.settingEl.addClass("classbinder-note-row");
  return { listing, setting, alwaysShown };
}

async function fill(rows: Row[], ctx: NotesPageContext): Promise<void> {
  await Promise.all(rows.map((r) => refreshRow(r, ctx)));
}

/** Date of the last entry and the link to the file, once the file exists. */
async function refreshRow(r: Row, ctx: NotesPageContext): Promise<void> {
  const state = await ctx.service.state(r.listing.path);
  const el = r.setting.settingEl;
  if (!state.exists) {
    el.removeClass("classbinder-row-link");
    el.removeAttribute("role");
    el.removeAttribute("tabindex");
    r.setting.setDesc(r.alwaysShown ? notes.noEntryYet : "");
    return;
  }
  r.setting.setDesc(state.last === null ? notes.noEntryYet : notes.lastEntry(ctx.shownDate(state.last)));
  if (el.hasClass("classbinder-row-link")) return;
  el.addClass("classbinder-row-link");
  el.setAttr("role", "button");
  el.setAttr("tabindex", "0");
  el.setAttr("aria-label", r.listing.title);
  const open = () => void ctx.service.show(r.listing.path);
  el.addEventListener("click", (event) => {
    if ((event.target as HTMLElement).closest(".clickable-icon")) return;
    open();
  });
  el.addEventListener("keydown", (event) => {
    if (event.target !== el || (event.key !== "Enter" && event.key !== " ")) return;
    event.preventDefault();
    open();
  });
}

function askOwnTitle(ctx: NotesPageContext, sections: NoteSections): void {
  const fields = [{ key: "title", label: notes.ownTitle, kind: "text" as const, value: "", placeholder: notes.ownTitlePlaceholder }];
  new FormModal(ctx.app, notes.addOwn, fields, notes.create, async (v) => {
    const title = (v.title ?? "").trim();
    if (title === "") return notes.ownTitleEmpty;
    const taken = [sections.general, ...sections.own].some((l) => l.title.toLowerCase() === title.toLowerCase());
    if (taken) return notes.ownTitleTaken(title);
    const listing = ownListing(sections.general, title);
    await ctx.service.write(listing);
    ctx.written(title);
    ctx.rerender();
    return null;
  }, undefined, "plus").open();
}

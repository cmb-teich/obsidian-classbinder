/** The tab "Notizen": per class the notes of the class, its subjects and its students, each a row with "+" for an entry of today. */
import { Setting, type App } from "obsidian";
import { messages } from "../../src/core/index.js";
import { group } from "./admin-rows.js";
import { ConfirmModal, FormModal } from "./form-modal.js";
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
  /** Fills a box with the next step of the start (class, subject, students); the sentence is shown when no step is missing. */
  emptyStart: (box: HTMLElement, fallback: string) => void;
  chooseTerm: (term: string) => void;
  chooseClass: (className: string) => void;
  /** A message for the status line of the view. */
  say: (message: string) => void;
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
    ctx.emptyStart(main.createDiv({ cls: "classbinder-message" }), notes.noClasses);
    return;
  }
  const sections = ctx.sections();
  const classBox = group(main, notes.classGroup, { label: notes.addOwn, icon: "plus", isPrimary: true, onClick: () => askOwnTitle(ctx, sections) });
  const rows: Row[] = [];
  for (const listing of [sections.general, ...sections.own]) rows.push(row(classBox, listing, ctx));
  const subjects = sections.subjects;
  if (subjects.length > 0) {
    const box = group(main, notes.subjectsGroup);
    for (const listing of subjects) rows.push(row(box, listing, ctx));
  }
  const students = sections.students;
  if (students.length > 0) {
    const box = group(main, notes.studentsGroup);
    for (const listing of students) rows.push(row(box, listing, ctx));
  }
  main.createEl("p", { cls: "classbinder-muted classbinder-notes-footer", text: notes.footer });
  void fill(rows, ctx);
}

interface Row {
  listing: NoteListing;
  setting: Setting;
  /** The trash symbol keeps its place in every row; it is only invisible while there is no note. */
  trash: HTMLElement;
}

/** One row: a click opens the note, or starts today's entry when there is no note yet; "+" always starts today's entry. */
function row(box: HTMLElement, listing: NoteListing, ctx: NotesPageContext): Row {
  const setting = new Setting(box).setName(listing.title);
  let trash!: HTMLElement;
  const result = { listing, setting } as Row;
  const write = async () => {
    await ctx.service.write(listing);
    ctx.say(notes.noteWritten(listing.title));
    await refreshRow(result, ctx);
  };
  const confirmDelete = () =>
    new ConfirmModal(ctx.app, notes.deleteTitle(listing.title), [notes.deleteBody[ctx.service.trashKind()]], notes.deleteConfirm, async () => {
      ctx.say(notes.deleted(listing.title));
      await ctx.service.remove(listing);
    }).open();
  setting.addExtraButton((button) => {
    button.setIcon("trash-2").setTooltip(notes.delete).onClick(confirmDelete);
    trash = button.extraSettingsEl;
    trash.addClass("classbinder-note-delete", "is-absent");
    trash.setAttr("aria-label", `${notes.delete}: ${listing.title}`);
  });
  result.trash = trash;
  setting.addExtraButton((button) => {
    button.setIcon("plus").setTooltip(notes.newEntryFor(listing.title)).onClick(() => void write());
    button.extraSettingsEl.setAttr("aria-label", notes.newEntryFor(listing.title));
  });
  const el = setting.settingEl;
  el.addClass("classbinder-note-row", "classbinder-row-link");
  el.setAttr("role", "button");
  el.setAttr("tabindex", "0");
  // The state is read when clicked: the file may be gone since the list was drawn.
  const open = async () => {
    const state = await ctx.service.state(listing);
    if (state.exists && (await ctx.service.show(listing))) return;
    await write();
  };
  el.addEventListener("click", (event) => {
    if ((event.target as HTMLElement).closest(".clickable-icon")) return;
    void open();
  });
  el.addEventListener("keydown", (event) => {
    if (event.target !== el || (event.key !== "Enter" && event.key !== " ")) return;
    event.preventDefault();
    void open();
  });
  return result;
}

async function fill(rows: Row[], ctx: NotesPageContext): Promise<void> {
  await Promise.all(rows.map((r) => refreshRow(r, ctx)));
}

/** The date of the last entry, once the file is read. */
async function refreshRow(r: Row, ctx: NotesPageContext): Promise<void> {
  const state = await ctx.service.state(r.listing);
  const desc = !state.exists ? "" : state.last === null ? notes.noEntryYet : notes.lastEntry(ctx.shownDate(state.last));
  r.setting.setDesc(desc);
  r.trash.toggleClass("is-absent", !state.exists);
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
    ctx.say(notes.noteWritten(title));
    ctx.rerender();
    return null;
  }, undefined, "plus").open();
}

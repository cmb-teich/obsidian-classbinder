import type { GradesView } from "./view.js";
import { NoteSearchModal } from "./notes-search.js";
import { Notice } from "obsidian";
import { activeClassesOf, classesOf, firstClassOf, subjectsOf, termsOf } from "./grade-book.js";
import { legacyImports } from "./notes-legacy.js";
import { loadClasses, loadCourse } from "./store.js";
import { loadNotes } from "./conversation-notes.js";
import { messages, translations } from "../../src/core/index.js";
import { noteSections, type NoteListing, type NoteSections } from "./notes-targets.js";
import { renderEmptyStart } from "./view-start.js";
import { renderNotesPage } from "./notes-view.js";
import { renderStatus } from "./view-widgets.js";
import { shownDate, today } from "./view-helpers.js";
import { text } from "./view-shared.js";

/** Opens the tab "Notizen". */
export async function startNotes(view: GradesView): Promise<void> {
  if (view.store) view.notesClasses = await loadClasses(view.plugin.files, view.store.root, view.store.courses);
  view.mode = { kind: "notes" };
  view.status = null;
  view.render();
}

/** The conversation notes of earlier versions go into the person notes once; the old files stay as they are. */
export async function takeOverOldNotes(view: GradesView): Promise<void> {
  const store = view.store;
  if (!store || view.takingOver) return;
  view.takingOver = true;
  try {
    const files = view.plugin.files;
    const names = (await files.list(`${store.root}/notes`)).filter((f) => f.endsWith(".json")).map((f) => f.slice(f.lastIndexOf("/") + 1, -".json".length));
    const people = await Promise.all(names.map(async (studentId) => ({ studentId, notes: await loadNotes(files, store.root, studentId) })));
    // The classes with their people are what tells which person note an old note belongs to; they must be loaded before the plan is made.
    view.notesClasses = await loadClasses(files, store.root, store.courses);
    const settings = view.plugin.settings;
    const plan = legacyImports(people, store.courses.courses, settings.importedNotes, (c) => `${c.subject} · ${text.term(c.term)}`);
    for (const item of plan) {
      const base = sectionsOf(view, item.className, item.term, [item.studentId]);
      const listing = base.students.find((l) => l.target.key === item.studentId);
      if (!listing) continue;
      await view.plugin.notes.takeOver(listing, { date: item.date, intro: messages.plugin.noteFiles.importedFrom(item.origin), note: item.text });
      settings.importedNotes = [...settings.importedNotes, item.key];
      await view.plugin.saveData(settings);
    }
    if (plan.length > 0) new Notice(messages.plugin.notesTab.takenOver(plan.length));
  } catch (error) {
    console.error("Classbinder: taking over old notes failed", error);
  } finally {
    view.takingOver = false;
  }
}

/** Every note target of the classes in the open term, for the quick search; null without data. */
export async function noteTargets(view: GradesView): Promise<NoteListing[] | null> {
  if (!view.store || !view.data) return null;
  view.notesClasses = await loadClasses(view.plugin.files, view.store.root, view.store.courses);
  const term = view.data.course.term;
  return activeClassesOf(view.store.courses, term, view.archivedClasses).flatMap((className) => {
    const sections = sectionsOf(view, className, term);
    return [sections.general, ...sections.own, ...sections.subjects, ...sections.students];
  });
}

/** Opens the search for a note to write; a name is shown only while names are shown. */
export async function writeNote(view: GradesView): Promise<void> {
  const targets = await noteTargets(view);
  if (!targets) return void new Notice(text.noCourses);
  new NoteSearchModal(view.app, targets, (listing) => void writeTo(view, listing)).open();
}

/** Today's entry in a note; the view tells where it went. */
export async function writeTo(view: GradesView, listing: NoteListing): Promise<void> {
  await view.plugin.notes.write(listing);
  view.status = { message: messages.plugin.notesTab.noteWritten(listing.title), canUndo: false };
}

export function renderNotesSection(view: GradesView, root: HTMLElement): void {
  const { course } = view.data!;
  const courses = view.store!.courses;
  const settings = view.plugin.settings;
  const closed = settings.closedTerms;
  const termName = (term: string) => (closed.includes(term) ? text.closedTerm(text.termShort(term)) : text.termShort(term));
  renderNotesPage(root, {
    app: view.app,
    service: view.plugin.notes,
    terms: termsOf(courses).map((t) => [t, termName(t)]),
    classes: classesOf(courses, course.term, view.archivedClasses).map((c) => [c, view.archivedClasses.has(c) ? text.archivedClass(c) : c]),
    term: course.term,
    className: course.className,
    sections: () => sectionsOf(view, course.className, course.term),
    shownDate,
    emptyStart: (box, fallback) => renderEmptyStart(view, box, async () => view.notesClasses, fallback),
    chooseTerm: (term) => void chooseNotesClass(view, term, course.className),
    chooseClass: (className) => void chooseNotesClass(view, course.term, className),
    say: (message) => {
      view.status = { message, canUndo: false };
      renderStatus(view, root);
    },
    rerender: () => view.render(),
  });
  renderStatus(view, root);
}

/** What can have a note in a class and term: the class, its own notes, subjects and students (those still in the class). */
export function sectionsOf(view: GradesView, className: string, term: string, onlyStudents?: string[]): NoteSections {
  const courses = view.store!.courses;
  const settings = view.plugin.settings;
  const names = messages.plugin.noteFiles;
  const otherNames = Object.values(translations).flatMap((t) => (t ? [{ general: t.plugin.noteFiles.general, subjects: t.plugin.noteFiles.subjects, students: t.plugin.noteFiles.students }] : []));
  const members = view.notesClasses.find((c) => c.name === className)?.members ?? [];
  const now = today();
  const base = {
    root: settings.notesFolder,
    term,
    className,
    subjects: subjectsOf(courses, className, term).map((c) => c.subject),
    subjectNames: new Map(view.store!.subjects.subjects.flatMap((s) => (s.name ? [[s.code, s.name] as const] : []))),
    studentIds: onlyStudents ?? members.filter((m) => m.to === undefined || m.to >= now).map((m) => m.studentId),
    displayNames: view.names,
    sortKeys: view.sortKeys,
    showNames: settings.showNames,
    names,
    otherNames,
  };
  const folder = noteSections({ ...base, subjects: [], studentIds: [], ownTitles: [] }).general.path.replace(/\/[^/]+$/, "");
  // The general note of every language is not an own note: "AX23 (Allgemein)", "AX23 (General)".
  const general = [names, ...otherNames].map((n) => `${className} (${n.general})`);
  return noteSections({ ...base, ownTitles: view.plugin.notes.ownTitles(folder, general) });
}

/** The class of the notes is the class of the grades: the choice carries over to the tab "Noten". */
export async function chooseNotesClass(view: GradesView, term: string, className: string): Promise<void> {
  const courses = view.store!.courses;
  const inTerm = classesOf(courses, term);
  const course = subjectsOf(courses, inTerm.includes(className) ? className : firstClassOf(courses, term, view.archivedClasses), term)[0];
  if (!course) return;
  await view.remember(course);
  view.data = await loadCourse(view.plugin.files, view.store!, course.id);
  view.render();
}

/** Today's entry in the note of one student of the open class (the note opens beside this view). */
export function writeStudentNote(view: GradesView, studentId: string): void {
  if (!view.store || !view.data) return;
  const { className, term } = view.data.course;
  const listing = sectionsOf(view, className, term, [studentId]).students[0];
  if (listing) void writeTo(view, listing);
}

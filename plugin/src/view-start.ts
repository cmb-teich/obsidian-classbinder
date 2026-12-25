import { openingPage, type AdminPage } from "./admin-areas.js";
import type { GradesView } from "./view.js";
import { SettingsPanels } from "./settings-panels.js";
import { adminTarget, nextStep, type NextStep, type StartState } from "./next-step.js";
import { asDate, today } from "./view-helpers.js";
import { button, renderStatus } from "./view-widgets.js";
import { loadClasses, loadCourse, type AdminClass } from "./store.js";
import { messages } from "../../src/core/index.js";
import { newStoreFiles, storeState } from "./store-setup.js";
import { renderAdmin } from "./admin-view.js";
import { termsOf, currentTerm, termOfDate } from "./grade-book.js";
import { text } from "./view-shared.js";

/** Opens the administration, on a page if given; without a data store only its settings pages work. */
export async function startAdmin(view: GradesView, page?: AdminPage): Promise<void> {
  if (page) view.adminState.page = page;
  if (view.store) {
    view.adminClasses = await loadClasses(view.plugin.files, view.store.root, view.store.courses);
    view.adminState.className ??= view.data?.course.className ?? null;
    if (!page) view.adminState.page = openingPage(view.adminState.page, { classes: view.adminClasses.length, subjects: view.store.subjects.subjects.length });
  }
  view.mode = { kind: "admin" };
  view.status = null;
  view.render();
}

/** Carries out a step of the empty start: the store is made here, everything else opens its page and dialog. */
export async function openStep(view: GradesView, step: NextStep): Promise<void> {
  if (step.kind === "create-store") {
    if (view.setupState === "none") return createStore(view);
    return startAdmin(view, "data");
  }
  const target = adminTarget(step);
  view.adminState.then = target.then;
  if (target.className) view.adminState.className = target.className;
  await startAdmin(view, target.page);
}

/** What is there so far, for the choice of the next step. */
export function startState(view: GradesView, classes: AdminClass[]): StartState {
  const store = view.store;
  return {
    hasStore: store !== null,
    classes: classes.map((c) => ({ name: c.name, activeMembers: c.members.filter((m) => m.to === undefined).length, isArchived: c.info?.isArchived ?? false })),
    courses: store?.courses.courses.map((c) => ({ className: c.className, term: c.term })) ?? [],
    catalogSize: store?.subjects.subjects.length ?? 0,
    term: currentTermName(view),
  };
}

export function currentTermName(view: GradesView): string {
  const courses = view.store ? termsOf(view.store.courses) : [];
  return view.data?.course.term ?? (currentTerm(courses, today()) || termOfDate(today()));
}

/** The one sentence and the one button of the next missing step; draws nothing when nothing is missing. */
export function renderFirstStep(view: GradesView, box: HTMLElement, step: NextStep): void {
  const first = text.firstSteps;
  const [sentence, label] =
    step.kind === "create-store"
      ? [first.createStore.sentence, first.createStore.button]
      : step.kind === "add-class"
        ? [first.addClass.sentence, first.addClass.button]
        : step.kind === "add-catalog-subject"
          ? [first.addCatalogSubject.sentence, first.addCatalogSubject.button]
          : step.kind === "assign-subject"
            ? [first.assignSubject.sentence(step.className), first.assignSubject.button]
            : [first.addStudents.sentence(step.className), first.addStudents.button];
  box.createEl("p", { text: sentence });
  if (!view.isReadOnly) button(view, box, { label, icon: "plus", cta: true, onClick: () => void openStep(view, step) });
}

/** An empty page: the next step of the start, found once the classes are read. */
export function renderEmptyStart(view: GradesView, box: HTMLElement, classes: () => Promise<AdminClass[]>, fallback: string): void {
  void classes().then((list) => {
    const step = nextStep(startState(view, list));
    if (step) renderFirstStep(view, box, step);
    else box.createEl("p", { text: fallback });
  });
}

export function renderAdminSection(view: GradesView, root: HTMLElement): void {
  const shell = {
    state: view.adminState,
    panels: new SettingsPanels(view.app, view.plugin, () => view.render()),
    version: view.plugin.manifest.version,
    reload: () => void view.reload(true),
    rerender: () => view.render(),
    createStore: view.setupState === "none" ? () => void createStore(view) : undefined,
    closedTerms: view.plugin.settings.closedTerms,
    setTermClosed: (term: string, isClosed: boolean) => void view.setTermClosed(term, isClosed),
  };
  const store = view.store;
  if (!store) {
    renderAdmin(root, shell, null);
    return renderStatus(view, root);
  }
  renderAdmin(root, shell, {
    app: view.app,
    store,
    classes: view.adminClasses,
    names: view.names,
    people: view.people,
    showNames: view.plugin.settings.showNames,
    keyFile: view.plugin.settings.keyFile,
    notesFolder: view.plugin.settings.notesFolder,
    // Without any course yet the admin offers the term of today (first start).
    term: currentTermName(view),
    closedTerms: view.plugin.settings.closedTerms,
    today: today(),
    state: view.adminState,
    shownDate: (iso) => asDate(iso).toLocaleDateString(messages.format.locale, { day: "2-digit", month: "2-digit", year: "numeric" }),
    write: (changes, status) => view.write(changes, status),
    courseResult: async (courseId) => (await loadCourse(view.plugin.files, store, courseId)).result,
    files: view.plugin.files,
    rerender: () => view.render(),
    button: (parent, options) => button(view, parent, options),
  });
  renderStatus(view, root);
}

/** First start in a vault: offer to create the store, never over files that are there. */
export function renderSetup(view: GradesView, root: HTMLElement, state: "none" | "partial"): void {
  const folder = view.plugin.settings.storeFolder;
  const box = root.createDiv({ cls: "classbinder-message classbinder-setup" });
  box.createEl("h3", { text: text.setup.title });
  if (state === "partial") {
    box.createEl("p", { text: text.setup.partial(folder) });
  } else {
    for (const line of text.setup.lines(folder)) box.createEl("p", { text: line });
  }
  const buttons = box.createDiv({ cls: "classbinder-buttons" });
  if (state === "none") button(view, buttons, { label: text.setup.create, icon: "folder-plus", cta: true, onClick: () => void createStore(view) });
  button(view, buttons, { label: text.setup.otherFolder, icon: "settings", onClick: () => void startAdmin(view, "data") });
  box.createEl("p", { cls: "classbinder-muted", text: text.disclaimer });
}

export async function createStore(view: GradesView): Promise<void> {
  const folder = view.plugin.settings.storeFolder;
  if ((await storeState(view.plugin.files, folder)) !== "none") return view.reload(false);
  for (const file of newStoreFiles(folder)) await view.plugin.files.write(file.path, file.content);
  await view.reload(false);
  await startAdmin(view);
  view.status = { message: text.setup.created(folder), canUndo: false };
  view.render();
}

export function renderNoCourses(view: GradesView, root: HTMLElement): void {
  const box = root.createDiv({ cls: "classbinder-message" });
  const store = view.store!;
  renderEmptyStart(view, box, () => loadClasses(view.plugin.files, store.root, store.courses), text.noCourses);
  renderStatus(view, root);
}

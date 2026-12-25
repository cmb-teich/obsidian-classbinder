import { getIconIds, ItemView, Notice, Platform, setIcon, setTooltip, type WorkspaceLeaf } from "obsidian";
import {
  explainStudent,
  Fraction,
  formatFraction,
  formatPercent,
  formatNumber,
  remarksSchema,
  manualGradesSchema,
  entriesSchema,
  messages,
  resolveProfile,
  translations,
  type Category,
  type Course,
  type Entries,
  type Entry,
  shownDecimal,
} from "../../src/core/index.js";
import { asDate, ISO_DATE, isTyping, json, isPhoneWidth, markText, shortDate, shownDate, today } from "./view-helpers.js";
import { openPrintDialog, previewSheet, type ExportHost, type PrintWhat } from "./view-export.js";
import { parentPage } from "./admin-areas.js";
import { adminTarget, nextStep, type NextStep, type StartState } from "./next-step.js";
import { renderAdmin, type AdminState } from "./admin-view.js";
import { applyChanges, type FileChange } from "./changes.js";
import type { AdminPage } from "./admin-areas.js";
import { SettingsPanels } from "./settings-panels.js";
import { noteSections, type NoteListing, type NoteSections } from "./notes-targets.js";
import { NoteSearchModal } from "./notes-search.js";
import { renderNotesPage } from "./notes-view.js";
import { selectField } from "./select-field.js";
import { renderTabs } from "./tabs.js";
import { dailySnapshot } from "./backup.js";
import { migrateStoreIfNeeded } from "./migrate-store.js";
import { entryShort, type DataSheet } from "./data-sheet.js";
import { conversationData, type ConversationData } from "./conversation.js";
import { CONVERSATION_VIEW } from "./conversation-view.js";
import { loadNotes } from "./conversation-notes.js";
import { legacyImports } from "./notes-legacy.js";
import { ConfirmModal, FormModal, type FormField } from "./form-modal.js";
import { improvingStudents, setPreviousIncluded } from "./previous-term.js";
import { environment } from "./pdf-export.js";
import { AssessmentModal, type AssessmentSetup, type Slot } from "./assessment-modal.js";
import { cleanTopic, fieldsOfTopic, isAutoKind, TOPIC_MAX, topicOfEntry, withTopic } from "./topic.js";
import { CellModal, type CellChanges } from "./cell-modal.js";
import {
  addAssessment,
  addLateResult,
  changeOccasion,
  setOccasionTopic,
  occasionTemplate,
  OccasionError,
  removeOccasion,
  resultsAt,
  setOccasionResults,
  changeEntry,
  classesOf,
  lessonMarks,
  PARTICIPATION,
  setLessonMark,
  setRemark,
  setManualGrade,
  subjectsOf,
  termsOf,
  currentTerm,
  termOfDate,
  type Mark,
} from "./grade-book.js";
import { displayName, parseKeyFilePeople, shownName, sortName, type Person } from "./key-file.js";
import type ClassbinderPlugin from "./main.js";
import { gradeTone } from "./grade-tone.js";
import { newStoreFiles, storeState, type StoreState } from "./store-setup.js";
import { loadClasses, loadCourse, loadStore, StoreError, type AdminClass, type CourseData, type StoreData } from "./store.js";
import { decimal, renderDistribution, renderLine, renderScale } from "./charts.js";
import { courseScale, inputScalesOf, marksOf, previewOf as resultPreview, rangeOf, resultOf } from "./marks.js";
import { buildStatistics } from "./statistics.js";
import { areaShown, buildTable, detailLabel, participationTrend, sortRows, totalShown, type Column, type Detail, type Row, type Sort, type Table } from "./table-model.js";

export const VIEW_TYPE = "classbinder-grades";
const PANEL_ID = "classbinder-panel";
/** Lines left and right of the participation column. */
const SET_APART = "is-set-apart";

const text = messages.plugin;

/** The grades tab icon: Lucide's file-badge where Obsidian has it, else the plugin's own graduation cap. */
const gradesIcon = () => (getIconIds().includes("lucide-file-badge") ? "file-badge" : "graduation-cap");
const GRADES = [1, 2, 3, 4, 5, 6] as const;
const MAX_REASON = 200;

type Mode =
  | { kind: "table" }
  | { kind: "lesson"; date: string; category: Category }
  | { kind: "assessment"; setup: AssessmentSetup }
  | { kind: "stats" }
  | { kind: "notes" }
  | { kind: "admin" };

/** One user action can change several files (entries and manual grades); undo restores all of them. Content null removes a file. */
type UndoStep = FileChange[];


/** The view "Noten": one course as a table, a side panel per student, and the two entry modes. */
export class GradesView extends ItemView {
  ready: Promise<void>;
  private markReady!: () => void;
  private store: StoreData | null = null;
  /** Whether the store folder holds a store; anything else shows the first-start page. */
  private setupState: StoreState | null = null;
  private data: CourseData | null = null;
  private error: string | null = null;
  /** What the screen shows: the name, with the nickname in brackets where there is one. Shown only while names are. */
  private names = new Map<string, string>();
  /** The official names only, for the grade sheets and as the base of printed lists. */
  private officialNames = new Map<string, string>();
  private people = new Map<string, Person>();
  private sortKeys = new Map<string, string>();
  private mode: Mode = { kind: "table" };
  private readonly adminState: AdminState = { page: "class", className: null, tab: "students" };
  private adminClasses: AdminClass[] = [];
  /** The classes with their students, for the tab "Notizen". */
  private notesClasses: AdminClass[] = [];
  private selectedId: string | null = null;
  private sort: Sort = { column: "name", ascending: true };
  /** Detail columns per category, by course and category; unset: open when there is more than one assessment. */
  private readonly expanded = new Map<string, boolean>();
  private onlyHints = false;
  private focusIndex = 0;
  private restoreRowFocus = false;
  private undoSteps: UndoStep[] = [];
  /** reveal: a file the status can show in Finder or Explorer (an exported PDF). */
  private status: { message: string; canUndo: boolean; reveal?: string } | null = null;
  private results = new Map<string, string>();

  constructor(leaf: WorkspaceLeaf, private readonly plugin: ClassbinderPlugin) {
    super(leaf);
    this.ready = new Promise((resolve) => (this.markReady = resolve));
  }

  getViewType(): string {
    return VIEW_TYPE;
  }

  getDisplayText(): string {
    return text.viewTitle;
  }

  getIcon(): string {
    return "graduation-cap";
  }

  async onOpen(): Promise<void> {
    this.contentEl.addClass("classbinder-view");
    this.contentEl.setAttr("lang", "de");
    this.registerDomEvent(this.contentEl, "keydown", (event) => this.onKeyDown(event));
    // A note that was removed because its entry stayed empty must not stay in the list.
    this.plugin.notes.onCleared = () => {
      if (this.mode.kind === "notes") this.render();
    };
    await this.reload(false);
    this.markReady();
  }

  // ── Loading ────────────────────────────────────────────────────────────────

  async reload(notify: boolean): Promise<void> {
    const { storeFolder, keyFile } = this.plugin.settings;
    try {
      this.setupState = await storeState(this.plugin.files, storeFolder);
      if (this.setupState !== "store") {
        this.store = null;
        this.data = null;
        this.error = null;
        return this.render();
      }
      // Data of version 1.4 is converted first (with a complete backup); the notice appears once.
      const migration = await migrateStoreIfNeeded(this.plugin.files, storeFolder);
      if (migration.migrated) new Notice(text.migration.done(migration.backup!), 0);
      this.store = await loadStore(this.plugin.files, storeFolder);
      await this.backUpOncePerDay();
      const keyContent = keyFile === "" ? null : await this.plugin.files.read(keyFile);
      this.people = keyContent === null ? new Map<string, Person>() : parseKeyFilePeople(keyContent);
      this.names = new Map([...this.people].map(([id, p]) => [id, shownName(p)]));
      this.officialNames = new Map([...this.people].map(([id, p]) => [id, displayName(p)]));
      this.sortKeys = new Map([...this.people].map(([id, p]) => [id, sortName(p)]));
      await this.loadSelectedCourse();
      if (this.mode.kind === "admin") this.adminClasses = await loadClasses(this.plugin.files, storeFolder, this.store.courses);
      this.error = null;
      void this.takeOverOldNotes();
      const problems = this.store.idProblems;
      if (problems.length > 0) {
        this.status = { message: text.idProblems(problems.map((p) => text.idProblem[p.kind](p.studentId, p.where))), canUndo: false };
      }
      if (notify) new Notice(text.reloaded);
    } catch (error) {
      if (!(error instanceof StoreError)) throw error;
      this.error = error.message;
    }
    // A field of the settings keeps its focus while its value is saved and loaded; the page is drawn again when the field is left.
    if (!this.isEditingSettings()) this.render();
  }

  private isEditingSettings(): boolean {
    const active = activeDocument.activeElement;
    return this.mode.kind === "admin" && active !== null && active.instanceOf(HTMLElement) && this.contentEl.contains(active) && ["INPUT", "TEXTAREA"].includes(active.tagName) && active.closest(".classbinder-settings-panel") !== null;
  }

  /** The daily snapshot of the store; a failure is reported but does not stop the view. */
  private async backUpOncePerDay(): Promise<void> {
    try {
      await dailySnapshot(this.plugin.files, this.store!.root, today());
    } catch (error) {
      new Notice(text.backup.failed(error instanceof Error ? error.message : String(error)));
    }
  }

  private async loadSelectedCourse(): Promise<void> {
    const courses = this.store!.courses;
    const { lastClass, lastCourse, lastTerm } = this.plugin.settings;
    const terms = termsOf(courses);
    const term = terms.includes(lastTerm) ? lastTerm : currentTerm(terms, today());
    const classes = classesOf(courses, term);
    const className = classes.includes(lastClass) ? lastClass : (classes[0] ?? "");
    const subjects = subjectsOf(courses, className, term);
    const course = subjects.find((c) => c.id === lastCourse) ?? subjects[0];
    this.data = course ? await loadCourse(this.plugin.files, this.store!, course.id) : null;
    if (course) await this.remember(course);
  }

  private async remember(course: Course): Promise<void> {
    const settings = this.plugin.settings;
    if (settings.lastClass === course.className && settings.lastCourse === course.id && settings.lastTerm === course.term) return;
    settings.lastTerm = course.term;
    settings.lastClass = course.className;
    settings.lastCourse = course.id;
    await this.plugin.saveData(settings);
  }

  private async selectCourse(course: Course | undefined): Promise<void> {
    if (!course || !this.store) return;
    this.selectedId = null;
    this.onlyHints = false;
    this.mode = { kind: "table" };
    this.undoSteps = [];
    this.status = null;
    await this.remember(course);
    await this.reloadCourse();
  }

  private async reloadCourse(): Promise<void> {
    try {
      this.data = await loadCourse(this.plugin.files, this.store!, this.plugin.settings.lastCourse);
      this.error = null;
    } catch (error) {
      if (!(error instanceof StoreError)) throw error;
      this.error = error.message;
    }
    this.render();
  }

  // ── Writing with undo ──────────────────────────────────────────────────────

  /** A closed term can be read but not changed (unlock via the menu ⋯). */
  private get isReadOnly(): boolean {
    return this.data !== null && this.plugin.settings.closedTerms.includes(this.data.course.term);
  }

  private async write(changes: FileChange[], status: string): Promise<void> {
    if (this.isReadOnly && this.mode.kind !== "admin") {
      new Notice(text.termClosedNotice);
      return;
    }
    // Another device may have written these files since they were read; saving this view's state would overwrite that.
    const changed = await this.plugin.files.changedOutside(changes.map((c) => c.path));
    if (changed.length > 0) {
      new Notice(text.changedElsewhere(changed.map((p) => p.slice(p.lastIndexOf("/") + 1)).join(", ")), 0);
      await this.reload(false);
      return;
    }
    this.undoSteps.push(await applyChanges(this.plugin.files, changes));
    this.status = { message: status, canUndo: true };
    await this.reloadAfter(changes.map((c) => c.path));
  }

  /** Settings and the administration affect the whole store; course files only the open course. */
  private async reloadAfter(paths: string[]): Promise<void> {
    const touchesStore = this.mode.kind === "admin" || paths.some((p) => p === `${this.store?.root}/settings.json`);
    if (touchesStore) await this.reloadKeepingStatus();
    else await this.reloadCourse();
  }

  /** Classes, names and register change in the administration, so everything is read again. */
  private async reloadKeepingStatus(): Promise<void> {
    const status = this.status;
    await this.reload(false);
    this.status = status;
    this.render();
  }

  private async undo(): Promise<void> {
    const step = this.undoSteps.pop();
    if (!step) {
      this.status = { message: text.nothingToUndo, canUndo: false };
      this.render();
      return;
    }
    const changed = await this.plugin.files.changedOutside(step.map((c) => c.path));
    if (changed.length > 0) {
      new Notice(text.changedElsewhere(changed.map((p) => p.slice(p.lastIndexOf("/") + 1)).join(", ")), 0);
      this.undoSteps = [];
      await this.reload(false);
      return;
    }
    for (const { path, content } of step) {
      if (content === null) await this.plugin.files.remove(path);
      else await this.plugin.files.write(path, content);
    }
    this.status = { message: text.undone, canUndo: this.undoSteps.length > 0 };
    await this.reloadAfter(step.map((c) => c.path));
  }

  private async setTermClosed(term: string, isClosed: boolean): Promise<void> {
    const settings = this.plugin.settings;
    settings.closedTerms = isClosed ? [...new Set([...settings.closedTerms, term])] : settings.closedTerms.filter((t) => t !== term);
    await this.plugin.saveData(settings);
    this.status = { message: isClosed ? text.termClosed(text.term(term)) : text.termOpened(text.term(term)), canUndo: false };
    this.render();
  }

  private async saveEntries(entries: Entries, status: string): Promise<void> {
    const checked = entriesSchema.parse(entries);
    await this.write([{ path: this.data!.paths.entries, content: json(checked) }], status);
  }

  // ── Public actions (commands) ──────────────────────────────────────────────

  startLesson(): void {
    if (this.isReadOnly) return void new Notice(text.termClosedNotice);
    const category = this.lessonCategory();
    if (!category) {
      new Notice(text.noGradeCategory);
      return;
    }
    this.mode = { kind: "lesson", date: today(), category };
    this.focusIndex = 0;
    this.status = null;
    this.render();
  }

  /** Opens the administration, on a page if given; without a data store only its settings pages work. */
  async startAdmin(page?: AdminPage): Promise<void> {
    if (page) this.adminState.page = page;
    if (this.store) {
      this.adminClasses = await loadClasses(this.plugin.files, this.store.root, this.store.courses);
      this.adminState.className ??= this.data?.course.className ?? null;
    }
    this.mode = { kind: "admin" };
    this.status = null;
    this.render();
  }

  /** Carries out a step of the empty start: the store is made here, everything else opens its page and dialog. */
  async openStep(step: NextStep): Promise<void> {
    if (step.kind === "create-store") {
      if (this.setupState === "none") return this.createStore();
      return this.startAdmin("data");
    }
    const target = adminTarget(step);
    this.adminState.then = target.then;
    if (target.className) this.adminState.className = target.className;
    await this.startAdmin(target.page);
  }

  /** What is there so far, for the choice of the next step. */
  private startState(classes: AdminClass[]): StartState {
    const store = this.store;
    return {
      hasStore: store !== null,
      classes: classes.map((c) => ({ name: c.name, activeMembers: c.members.filter((m) => m.to === undefined).length, isArchived: c.info?.isArchived ?? false })),
      courses: store?.courses.courses.map((c) => ({ className: c.className, term: c.term })) ?? [],
      catalogSize: store?.subjects.subjects.length ?? 0,
      term: this.currentTermName(),
    };
  }

  private currentTermName(): string {
    const courses = this.store ? termsOf(this.store.courses) : [];
    return this.data?.course.term ?? (currentTerm(courses, today()) || termOfDate(today()));
  }

  /** The one sentence and the one button of the next missing step; draws nothing when nothing is missing. */
  private renderFirstStep(box: HTMLElement, step: NextStep): void {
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
    if (!this.isReadOnly) this.button(box, { label, icon: "plus", cta: true, onClick: () => void this.openStep(step) });
  }

  /** An empty page: the next step of the start, found once the classes are read. */
  private renderEmptyStart(box: HTMLElement, classes: () => Promise<AdminClass[]>, fallback: string): void {
    void classes().then((list) => {
      const step = nextStep(this.startState(list));
      if (step) this.renderFirstStep(box, step);
      else box.createEl("p", { text: fallback });
    });
  }

  /** Opens the tab "Notizen". */
  async startNotes(): Promise<void> {
    if (this.store) this.notesClasses = await loadClasses(this.plugin.files, this.store.root, this.store.courses);
    this.mode = { kind: "notes" };
    this.status = null;
    this.render();
  }

  private takingOver = false;

  /** The conversation notes of earlier versions go into the person notes once; the old files stay as they are. */
  private async takeOverOldNotes(): Promise<void> {
    const store = this.store;
    if (!store || this.takingOver) return;
    this.takingOver = true;
    try {
      const files = this.plugin.files;
      const names = (await files.list(`${store.root}/notes`)).filter((f) => f.endsWith(".json")).map((f) => f.slice(f.lastIndexOf("/") + 1, -".json".length));
      const people = await Promise.all(names.map(async (studentId) => ({ studentId, notes: await loadNotes(files, store.root, studentId) })));
      // The classes with their people are what tells which person note an old note belongs to; they must be loaded before the plan is made.
      this.notesClasses = await loadClasses(files, store.root, store.courses);
      const settings = this.plugin.settings;
      const plan = legacyImports(people, store.courses.courses, settings.importedNotes, (c) => `${c.subject} · ${text.term(c.term)}`);
      for (const item of plan) {
        const base = this.sectionsOf(item.className, item.term, [item.studentId]);
        const listing = base.students.find((l) => l.target.key === item.studentId);
        if (!listing) continue;
        await this.plugin.notes.takeOver(listing, { date: item.date, intro: messages.plugin.noteFiles.importedFrom(item.origin), note: item.text });
        settings.importedNotes = [...settings.importedNotes, item.key];
        await this.plugin.saveData(settings);
      }
      if (plan.length > 0) new Notice(messages.plugin.notesTab.takenOver(plan.length));
    } catch (error) {
      console.error("Classbinder: taking over old notes failed", error);
    } finally {
      this.takingOver = false;
    }
  }

  /** Every note target of the classes in the open term, for the quick search; null without data. */
  async noteTargets(): Promise<NoteListing[] | null> {
    if (!this.store || !this.data) return null;
    this.notesClasses = await loadClasses(this.plugin.files, this.store.root, this.store.courses);
    const term = this.data.course.term;
    return classesOf(this.store.courses, term).flatMap((className) => {
      const sections = this.sectionsOf(className, term);
      return [sections.general, ...sections.own, ...sections.subjects, ...sections.students];
    });
  }

  /** Opens the search for a note to write; a name is shown only while names are shown. */
  async writeNote(): Promise<void> {
    const targets = await this.noteTargets();
    if (!targets) return void new Notice(text.noCourses);
    new NoteSearchModal(this.app, targets, (listing) => void this.writeTo(listing)).open();
  }

  /** Today's entry in a note; the view tells where it went. */
  private async writeTo(listing: NoteListing): Promise<void> {
    await this.plugin.notes.write(listing);
    this.status = { message: messages.plugin.notesTab.noteWritten(listing.title), canUndo: false };
  }

  startStats(): void {
    this.mode = { kind: "stats" };
    this.status = null;
    this.render();
  }

  /** `studentId`: the entry list opens at that student (a click on their empty cell). */
  startAssessment(preselected?: string, studentId?: string, slotLabel?: string): void {
    if (!this.data || !this.store) return;
    if (this.isReadOnly) return void new Notice(text.termClosedNotice);
    const { profile } = resolveProfile(this.store.settings, this.data.course, "", this.store.gradeKeys);
    const lessonId = this.lessonCategory()?.id;
    const categories = profile.categories.filter((c) => c.isActive && c.id !== lessonId);
    if (categories.length === 0) {
      new Notice(text.noAssessmentCategory);
      return;
    }
    new AssessmentModal(this.app, categories, inputScalesOf(courseScale(this.store, this.data)), today(), (setup) => {
      this.mode = { kind: "assessment", setup };
      this.results = setup.occasion === null ? new Map<string, string>() : this.resultsAt(setup);
      this.status = null;
      this.render();
      const own = studentId === undefined ? null : this.contentEl.querySelector<HTMLInputElement>(`input[data-student="${studentId}"]`);
      if (own) own.focus();
      else this.focusFirstInput();
    }, preselected, this.slots(), slotLabel).open();
  }

  /** Per category the single assessments as the table shows them, and one further beyond the plan. */
  private slots(): Map<string, Slot[]> {
    const course = this.data!.course.id;
    const slots = new Map<string, Slot[]>();
    for (const column of this.table()?.columns ?? []) {
      if (column.id === PARTICIPATION) continue;
      const list = column.details.map((d): Slot => {
        if (d.date === null) return { label: d.label, occasion: null };
        const template = occasionTemplate(this.data!.entries, { courseId: course, categoryId: column.id, occasion: d.date });
        return { label: d.label, occasion: template ? d.date : null, date: template?.date, scale: template?.scale, max: template?.max, kind: template?.kind ?? "", topic: topicOfEntry(template) ?? "" };
      });
      list.push({ label: detailLabel(column.name, column.details.length + 1), occasion: null, isExtra: true });
      slots.set(column.id, list);
    }
    return slots;
  }

  /** Results already entered for an assessment, shown in the list to complete or change them. */
  private resultsAt(setup: AssessmentSetup): Map<string, string> {
    const results = new Map<string, string>();
    for (const e of this.data!.entries.entries) {
      if (e.courseId !== this.data!.course.id || e.categoryId !== setup.categoryId || (e.date ?? e.id) !== setup.occasion) continue;
      if (e.status === "excused") results.set(e.studentId, "excused");
      else if (e.value !== undefined) results.set(e.studentId, formatNumber(e.value));
    }
    return results;
  }

  toggleNames(): void {
    this.plugin.settings.showNames = !this.plugin.settings.showNames;
    void this.plugin.saveData(this.plugin.settings);
    this.render();
  }

  private lessonCategory(): Category | undefined {
    if (!this.data || !this.store) return undefined;
    const { categories } = resolveProfile(this.store.settings, this.data.course, "", this.store.gradeKeys).profile;
    const gradeCategories = categories.filter((c) => c.scale === "grade" && c.isActive);
    return gradeCategories.find((c) => c.id === PARTICIPATION) ?? gradeCategories[0];
  }

  // ── Rendering ──────────────────────────────────────────────────────────────

  private table(): Table | null {
    if (!this.store || !this.data) return null;
    return buildTable(this.store, this.data, this.names, this.plugin.settings.showNames, this.sortKeys);
  }

  private render(): void {
    this.renderPage();
    // An open conversation page follows every change here: grades, course, names shown or hidden.
    for (const leaf of this.app.workspace.getLeavesOfType(CONVERSATION_VIEW)) (leaf.view as { render?: () => void }).render?.();
  }

  private renderPage(): void {
    const root = this.contentEl;
    root.empty();
    // Grading a lesson and entering an assessment are focused tasks of their own; they bring their own bar.
    const isTask = this.mode.kind === "lesson" || this.mode.kind === "assessment";
    const page = isTask ? root : this.renderTabBar(root);
    if (this.mode.kind === "admin") return this.renderAdminSection(page);
    if (this.error !== null) return this.renderError(page, this.error);
    if (this.setupState !== null && this.setupState !== "store") return this.renderSetup(page, this.setupState);
    const table = this.table();
    if (this.store && !this.data) return this.renderNoCourses(page);
    if (!this.store) return this.renderFirstStep(page.createDiv({ cls: "classbinder-message" }), { kind: "create-store" });
    if (!this.data || !table) return this.renderMessage(page, text.noCourses);
    if (this.mode.kind === "notes") return this.renderNotesSection(page);
    if (this.mode.kind === "lesson") return this.renderLesson(page, table, this.mode.date, this.mode.category);
    if (this.mode.kind === "assessment") return this.renderAssessment(page, table, this.mode.setup);
    if (this.mode.kind === "stats") return this.renderStats(page, table);
    this.renderToolbar(page, table);
    const body = page.createDiv({ cls: "classbinder-body" });
    this.renderTable(body, table);
    const selected = table.rows.find((r) => r.studentId === this.selectedId);
    if (selected) {
      body.addClass("has-panel");
      this.renderPanel(body, selected);
    }
    this.renderStatus(page);
  }

  /** One bar for the whole plugin: the grades, and the administration at the end. */
  private renderTabBar(root: HTMLElement): HTMLElement {
    const isAdmin = this.mode.kind === "admin";
    const isNotes = this.mode.kind === "notes";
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
        if (id === "admin" && !isAdmin) void this.startAdmin();
        else if (id === "notes" && !isNotes) void this.startNotes();
        else if (id === "grades" && (isAdmin || isNotes)) this.leaveMode();
      },
    });
  }

  // ── Notes ──────────────────────────────────────────────────────────────────

  private renderNotesSection(root: HTMLElement): void {
    const { course } = this.data!;
    const courses = this.store!.courses;
    const settings = this.plugin.settings;
    const closed = settings.closedTerms;
    const termName = (term: string) => (closed.includes(term) ? text.closedTerm(text.termShort(term)) : text.termShort(term));
    renderNotesPage(root, {
      app: this.app,
      service: this.plugin.notes,
      terms: termsOf(courses).map((t) => [t, termName(t)]),
      classes: classesOf(courses, course.term).map((c) => [c, c]),
      term: course.term,
      className: course.className,
      sections: () => this.sectionsOf(course.className, course.term),
      shownDate,
      emptyStart: (box, fallback) => this.renderEmptyStart(box, async () => this.notesClasses, fallback),
      chooseTerm: (term) => void this.chooseNotesClass(term, course.className),
      chooseClass: (className) => void this.chooseNotesClass(course.term, className),
      say: (message) => {
        this.status = { message, canUndo: false };
        this.renderStatus(root);
      },
      rerender: () => this.render(),
    });
    this.renderStatus(root);
  }

  /** What can have a note in a class and term: the class, its own notes, subjects and students (those still in the class). */
  private sectionsOf(className: string, term: string, onlyStudents?: string[]): NoteSections {
    const courses = this.store!.courses;
    const settings = this.plugin.settings;
    const names = messages.plugin.noteFiles;
    const otherNames = Object.values(translations).flatMap((t) => (t ? [{ general: t.plugin.noteFiles.general, subjects: t.plugin.noteFiles.subjects, students: t.plugin.noteFiles.students }] : []));
    const members = this.notesClasses.find((c) => c.name === className)?.members ?? [];
    const now = today();
    const base = {
      root: settings.notesFolder,
      term,
      className,
      subjects: subjectsOf(courses, className, term).map((c) => c.subject),
      subjectNames: new Map(this.store!.subjects.subjects.flatMap((s) => (s.name ? [[s.code, s.name] as const] : []))),
      studentIds: onlyStudents ?? members.filter((m) => m.to === undefined || m.to >= now).map((m) => m.studentId),
      displayNames: this.names,
      sortKeys: this.sortKeys,
      showNames: settings.showNames,
      names,
      otherNames,
    };
    const folder = noteSections({ ...base, subjects: [], studentIds: [], ownTitles: [] }).general.path.replace(/\/[^/]+$/, "");
    // The general note of every language is not an own note: "AX23 (Allgemein)", "AX23 (General)".
    const general = [names, ...otherNames].map((n) => `${className} (${n.general})`);
    return noteSections({ ...base, ownTitles: this.plugin.notes.ownTitles(folder, general) });
  }

  /** The class of the notes is the class of the grades: the choice carries over to the tab "Noten". */
  private async chooseNotesClass(term: string, className: string): Promise<void> {
    const courses = this.store!.courses;
    const inTerm = classesOf(courses, term);
    const course = subjectsOf(courses, inTerm.includes(className) ? className : (inTerm[0] ?? ""), term)[0];
    if (!course) return;
    await this.remember(course);
    this.data = await loadCourse(this.plugin.files, this.store!, course.id);
    this.render();
  }

  // ── Evaluation ─────────────────────────────────────────────────────────────

  private renderAdminSection(root: HTMLElement): void {
    const shell = {
      state: this.adminState,
      panels: new SettingsPanels(this.app, this.plugin, () => this.render()),
      version: this.plugin.manifest.version,
      reload: () => void this.reload(true),
      rerender: () => this.render(),
      createStore: this.setupState === "none" ? () => void this.createStore() : undefined,
      closedTerms: this.plugin.settings.closedTerms,
      setTermClosed: (term: string, isClosed: boolean) => void this.setTermClosed(term, isClosed),
    };
    const store = this.store;
    if (!store) {
      renderAdmin(root, shell, null);
      return this.renderStatus(root);
    }
    renderAdmin(root, shell, {
      app: this.app,
      store,
      classes: this.adminClasses,
      names: this.names,
      people: this.people,
      showNames: this.plugin.settings.showNames,
      keyFile: this.plugin.settings.keyFile,
      notesFolder: this.plugin.settings.notesFolder,
      // Without any course yet the admin offers the term of today (first start).
      term: this.currentTermName(),
      closedTerms: this.plugin.settings.closedTerms,
      today: today(),
      state: this.adminState,
      shownDate: (iso) => asDate(iso).toLocaleDateString(messages.format.locale, { day: "2-digit", month: "2-digit", year: "numeric" }),
      write: (changes, status) => this.write(changes, status),
      courseResult: async (courseId) => (await loadCourse(this.plugin.files, store, courseId)).result,
      files: this.plugin.files,
      rerender: () => this.render(),
      button: (parent, options) => this.button(parent, options),
    });
    this.renderStatus(root);
  }

  private renderStats(root: HTMLElement, table: Table): void {
    const bar = root.createDiv({ cls: "classbinder-toolbar" });
    bar.createEl("h3", { cls: "classbinder-mode-title", text: `${this.courseName()} · ${text.statsTitle}` });
    const actions = bar.createDiv({ cls: "classbinder-actions" });
    this.viewSwitch(actions, "stats");
    this.printButton(actions, "stats");

    const stats = buildStatistics(table, this.lessonCategory()?.id);
    const page = root.createDiv({ cls: "classbinder-stats" });
    if (stats.finals.every((n) => n === 0) && stats.assessments.length === 0 && stats.participation.length === 0) {
      page.createEl("p", { cls: "classbinder-muted", text: text.noStats });
      return;
    }
    const grid = page.createDiv({ cls: "classbinder-stats-grid" });
    const finalGrades = table.rows.map((r) => r.final.grade).filter((g): g is number => g !== null);
    const meanOf = (values: number[]) => (values.length === 0 ? undefined : values.reduce((a, b) => a + b, 0) / values.length);
    const card = (title: string) => {
      const section = grid.createEl("section", { cls: "classbinder-stats-card" });
      section.createEl("h4", { text: title });
      return section;
    };
    renderDistribution(card(text.finalsTitle), stats.finals, { mean: meanOf(finalGrades), scale: table.scale });
    renderScale(card(text.categoriesTitle), stats.categories.map((c) => ({ label: c.name, value: c.mean })), undefined, table.scale, table.basis === "percent");
    if (stats.participation.length > 0) {
      const first = stats.participation[0]!;
      const last = stats.participation[stats.participation.length - 1]!;
      renderLine(card(text.participationTitle), stats.participation.map((p) => ({
        date: p.date, line: p.mean, title: text.participationPoint(shortDate(p.date), decimal(p.mean), p.count),
      })), {
        summary: text.participationSummary(stats.participation.length, decimal(first.mean), decimal(last.mean), shortDate(first.date), shortDate(last.date)),
        lineLabel: text.participationLine,
        shortDate,
        table: {
          head: [text.dateColumn, text.meanColumn, text.countColumn],
          rows: stats.participation.map((p) => [shortDate(p.date), decimal(p.mean), String(p.count)]),
        },
      });
    }
    if (stats.assessments.length > 0) {
      page.createEl("h4", { cls: "classbinder-stats-heading", text: text.assessmentsTitle });
      const small = page.createDiv({ cls: "classbinder-stats-grid is-small" });
      for (const a of stats.assessments) {
        const section = small.createEl("section", { cls: "classbinder-stats-card" });
        const total = a.counts.reduce((x, y) => x + y, 0);
        // An addition names the category: "Teilleistung 1 (Präsentation)"; a class test or exam stands for itself.
        const topic = topicOfEntry(a);
        const title = topic ? withTopic(a.categoryName, topic) : a.categoryName;
        section.createEl("h5", { text: text.assessmentLabel(title, a.date ? shortDate(a.date) : "", topic ? undefined : a.kind) });
        section.createDiv({ cls: "classbinder-muted classbinder-stats-sub", text: [a.kind && !topic ? a.categoryName : "", text.assessmentMean(decimal(a.mean), total)].filter(Boolean).join(" · ") });
        renderDistribution(section, a.counts, { mean: a.mean, compact: true, scale: table.scale });
      }
    }
  }

  private renderError(root: HTMLElement, message: string): void {
    const box = root.createDiv({ cls: "classbinder-message", attr: { role: "alert" } });
    box.createEl("h3", { text: text.loadError });
    box.createEl("p", { text: message });
    box.createEl("p", { cls: "classbinder-muted", text: text.loadErrorHelp });
    this.button(box, { label: text.reload, icon: "refresh-cw", onClick: () => void this.reload(true) });
  }

  /** First start in a vault: offer to create the store, never over files that are there. */
  private renderSetup(root: HTMLElement, state: "none" | "partial"): void {
    const folder = this.plugin.settings.storeFolder;
    const box = root.createDiv({ cls: "classbinder-message classbinder-setup" });
    box.createEl("h3", { text: text.setup.title });
    if (state === "partial") {
      box.createEl("p", { text: text.setup.partial(folder) });
    } else {
      for (const line of text.setup.lines(folder)) box.createEl("p", { text: line });
    }
    const buttons = box.createDiv({ cls: "classbinder-buttons" });
    if (state === "none") this.button(buttons, { label: text.setup.create, icon: "folder-plus", cta: true, onClick: () => void this.createStore() });
    this.button(buttons, { label: text.setup.otherFolder, icon: "settings", onClick: () => void this.startAdmin("data") });
    box.createEl("p", { cls: "classbinder-muted", text: text.disclaimer });
  }

  private async createStore(): Promise<void> {
    const folder = this.plugin.settings.storeFolder;
    if ((await storeState(this.plugin.files, folder)) !== "none") return this.reload(false);
    for (const file of newStoreFiles(folder)) await this.plugin.files.write(file.path, file.content);
    await this.reload(false);
    await this.startAdmin();
    this.status = { message: text.setup.created(folder), canUndo: false };
    this.render();
  }

  private renderNoCourses(root: HTMLElement): void {
    const box = root.createDiv({ cls: "classbinder-message" });
    const store = this.store!;
    this.renderEmptyStart(box, () => loadClasses(this.plugin.files, store.root, store.courses), text.noCourses);
    this.renderStatus(root);
  }

  private renderMessage(root: HTMLElement, message: string): void {
    root.createDiv({ cls: "classbinder-message", text: message });
  }

  private button(
    parent: HTMLElement,
    options: {
      label: string;
      icon?: string;
      cta?: boolean;
      iconOnly?: boolean;
      /** A normal grey button with only an icon (square), unlike the flat icon of iconOnly. */
      square?: boolean;
      pressed?: boolean;
      tooltip?: string;
      /** In a narrow view only the icon stays (container query); the label then is the tooltip. */
      collapse?: "early" | "late";
      onClick: (event: MouseEvent) => void;
    },
  ): HTMLButtonElement {
    const el = parent.createEl("button", { cls: "classbinder-button", attr: { type: "button" } });
    // The tooltip (Obsidian sets it as aria-label) keeps the name when the label is hidden.
    if (options.collapse) el.addClass(`classbinder-collapse-${options.collapse}`);
    if (options.cta) el.addClass("mod-cta");
    if (options.icon) setIcon(el.createSpan({ cls: "classbinder-button-icon" }), options.icon);
    if (options.iconOnly || options.square) {
      if (options.square) el.addClass("classbinder-button-square");
      else el.addClass("clickable-icon");
      el.setAttr("aria-label", options.label);
    } else {
      el.createSpan({ cls: options.collapse ? "classbinder-button-label" : "", text: options.label });
    }
    if (options.pressed !== undefined) el.setAttr("aria-pressed", String(options.pressed));
    if (options.tooltip || options.iconOnly || options.square || options.collapse) setTooltip(el, options.tooltip ?? options.label);
    el.addEventListener("click", options.onClick);
    return el;
  }

  /** A choice whose label is read out but not shown: the value says what it is ("1. Hj. 26/27 · CZ24 · IF"). */
  private select(parent: HTMLElement, label: string, options: [string, string][], value: string, onChange: (value: string) => void, long?: (key: string) => string): void {
    selectField(parent, label, options, value, onChange, long);
  }

  /** Table and evaluation as two views of the same course. */
  private viewSwitch(parent: HTMLElement, current: "table" | "stats"): HTMLElement {
    const group = parent.createDiv({ cls: "classbinder-segmented", attr: { role: "group", "aria-label": text.viewSwitch } });
    this.button(group, { label: text.tableView, icon: "table", pressed: current === "table", collapse: "early", onClick: () => current === "stats" && this.leaveMode() });
    this.button(group, { label: text.statsButton, icon: "bar-chart-3", pressed: current === "stats", collapse: "early", onClick: () => current === "table" && this.startStats() });
    return group;
  }

  /**
   * One printer icon for paper and PDF, never with text, in the head bars of the table (left of the eye, which is left of the
   * ··· menu) and the evaluation (last, where there is no eye). The PDF needs the printer and files of the computer, so a phone or tablet has none.
   */
  private printButton(parent: HTMLElement, what: PrintWhat): void {
    if (!Platform.isDesktopApp) return;
    this.button(parent, { label: text.printDialog.iconLabel, icon: "printer", square: true, onClick: () => this.openPrint(what) });
  }

  private renderToolbar(root: HTMLElement, table: Table): void {
    const { course } = this.data!;
    const bar = root.createDiv({ cls: "classbinder-toolbar" });
    const choice = bar.createDiv({ cls: "classbinder-choice" });
    const courses = this.store!.courses;
    const closed = this.plugin.settings.closedTerms;
    const termName = (term: string) => (closed.includes(term) ? text.closedTerm(text.term(term)) : text.term(term));
    const termShort = (term: string) => (closed.includes(term) ? text.closedTerm(text.termShort(term)) : text.termShort(term));
    this.select(choice, text.termLabel, termsOf(courses).map((t) => [t, termShort(t)]), course.term, (term) => {
      // Stay in the same class and subject when the new term has them.
      const subjects = subjectsOf(courses, course.className, term);
      const fallback = subjectsOf(courses, classesOf(courses, term)[0] ?? "", term);
      void this.selectCourse(subjects.find((c) => c.subject === course.subject) ?? subjects[0] ?? fallback[0]);
    }, termName);
    this.select(choice, text.classLabel, classesOf(courses, course.term).map((c) => [c, c]), course.className, (className) => {
      void this.selectCourse(subjectsOf(courses, className, course.term)[0]);
    });
    const subjects = subjectsOf(courses, course.className, course.term);
    this.select(choice, text.subjectLabel, subjects.map((c) => [c.id, c.subject]), course.id, (id) => {
      void this.selectCourse(subjects.find((c) => c.id === id));
    });
    const meta = bar.createDiv({ cls: "classbinder-meta" });
    if (this.isReadOnly) {
      setIcon(meta.createSpan({ cls: "classbinder-button-icon" }), "lock");
      meta.createSpan({ text: ` ${text.readOnly} · ` });
    }
    // Hints belong to the course, so they stand next to the choice, not among the actions.
    const hintCount = table.rows.filter((r) => r.hints.length > 0).length;
    if (hintCount > 0) {
      const hints = this.button(meta, {
        label: text.hintsButton(hintCount),
        icon: "alert-triangle",
        pressed: this.onlyHints,
        collapse: "early",
        tooltip: `${text.hintsButton(hintCount)}: ${this.onlyHints ? text.hintsFilterOn : text.hintsFilterOff}`,
        onClick: () => {
          this.onlyHints = !this.onlyHints;
          this.status = this.onlyHints ? { message: text.hintsExplained, canUndo: false } : null;
          this.render();
        },
      });
      hints.addClass("classbinder-hints-button");
      // Narrow: the word goes, the number stays next to the icon ("⚠ 2").
      const word = hints.querySelector(".classbinder-button-label");
      word?.setText(text.hintsWord(hintCount));
      word?.before(createSpan({ text: String(hintCount) }));
    }

    const actions = bar.createDiv({ cls: "classbinder-actions" });
    if (!this.isReadOnly) {
      // The most frequent task keeps its label at every width.
      this.button(actions, { label: text.gradeLesson, icon: "pencil", cta: true, onClick: () => this.startLesson() });
      this.button(actions, { label: text.addAssessment, icon: "plus", collapse: "late", onClick: () => this.startAssessment() });
    }
    this.viewSwitch(actions, "table");
    // Order at the right: printer, eye, archive; all grey icon buttons that stay visible at every width.
    this.printButton(actions, "overview");
    const showNames = this.plugin.settings.showNames;
    const hasNames = this.names.size > 0;
    const names = this.button(actions, {
      label: showNames ? text.hideNames : text.showNames,
      icon: showNames ? "eye-off" : "eye",
      square: true,
      tooltip: hasNames ? undefined : text.noKeyFile,
      onClick: () => this.toggleNames(),
    });
    names.setAttr("aria-label", showNames ? text.hideNames : text.showNames);
    if (!hasNames) names.disabled = true;
    const thisTerm = this.data!.course.term;
    const isClosed = this.isReadOnly;
    const termTitle = text.term(thisTerm);
    this.button(actions, {
      label: isClosed ? text.openTerm(termTitle) : text.closeTerm(termTitle),
      icon: isClosed ? "archive-restore" : "archive",
      square: true,
      onClick: () => {
        if (isClosed) return void this.setTermClosed(thisTerm, false);
        // Closing changes how the whole term behaves, so it is asked first (and reopened with the same button).
        new ConfirmModal(this.app, text.closeTermTitle(termTitle), text.closeTermLines(termTitle), text.closeTermConfirm, () => this.setTermClosed(thisTerm, true)).open();
      },
    });
  }

  private renderTable(body: HTMLElement, table: Table): void {
    const wrap = body.createDiv({ cls: "classbinder-table-wrap" });
    const rows = sortRows(table.rows, this.sort)
      .filter((r) => !this.onlyHints || r.hints.length > 0);
    if (table.rows.length === 0) {
      const box = wrap.createDiv({ cls: "classbinder-message" });
      this.renderFirstStep(box, { kind: "add-students", className: this.data!.course.className });
      return;
    }
    // A caption instead of aria-label: Obsidian shows every aria-label as a tooltip.
    const el = wrap.createEl("table", { cls: "classbinder-table" });
    el.createEl("caption", { cls: "classbinder-sr-only", text: text.tableLabel(this.courseName()) });
    const head = el.createEl("thead").createEl("tr");
    this.headerCell(head, "name", text.columns.name, null, true);
    for (const c of table.columns) {
      const shown = this.shownDetails(c);
      shown.forEach((d, i) => this.detailHeader(head, c, d, i === 0));
      const sub = [shown.length > 0 ? text.detailAverage : null, c.weight, c.progress].filter((part) => part !== null).join(" · ");
      const th = this.headerCell(head, c.id, c.name, sub, c.counts, c.topic);
      if (c.id === PARTICIPATION) th.addClass(SET_APART);
      if (c.details.length > 0) this.detailToggle(th, c, shown.length > 0);
      if (c.progressNote) {
        const sort = th.querySelector<HTMLElement>(".classbinder-sort");
        if (sort) setTooltip(sort, `${text.sortBy(c.name)}. ${c.progressNote}`);
      }
      if (c.id !== PARTICIPATION && !this.isReadOnly) this.addMoreButton(th, c);
    }
    if (table.previousTerm) {
      const th = this.headerCell(head, null, text.columns.previousTerm, table.previousTerm.weight, true);
      if (!this.isReadOnly) this.includeBetterButton(th, table);
    }
    this.headerCell(head, "decimal", text.columns.decimal[table.basis === "percent" ? "percent" : table.scale.unit], null, true);
    this.headerCell(head, "final", text.columns.final, null, true);

    const tbody = el.createEl("tbody");
    if (rows.length === 0) {
      const cell = tbody.createEl("tr").createEl("td", { text: text.noMatches, cls: "classbinder-muted" });
      cell.colSpan = table.columns.reduce((n, c) => n + 1 + this.shownDetails(c).length, 4);
    }
    rows.forEach((row, index) => {
      const isSelected = row.studentId === this.selectedId;
      const tr = tbody.createEl("tr", { cls: "classbinder-row" });
      if (isSelected) tr.addClass("is-selected");
      const nameCell = tr.createEl("th", { cls: "classbinder-name", attr: { scope: "row" } });
      // A real button per row: keyboard and screen readers reach every student, the whole row stays clickable.
      const open = nameCell.createEl("button", {
        cls: "classbinder-name-button",
        text: row.label,
        attr: { type: "button", "aria-expanded": String(isSelected), "aria-controls": PANEL_ID },
      });
      open.addEventListener("keydown", (event) => this.onRowKey(event, tr, index));
      if (row.hints.length > 0) this.hintIcon(nameCell, row);
      for (const c of table.columns) {
        for (const [i, d] of this.shownDetails(c).entries()) this.detailCell(tr, row, c, d, i === 0, index);
        const cell = row.cells.get(c.id)!;
        const td = tr.createEl("td", { cls: "classbinder-number" });
        if (!c.counts) td.addClass("classbinder-muted");
        if (c.id === PARTICIPATION) td.addClass(SET_APART);
        if (this.isReadOnly) {
          td.createSpan({ text: cell.text });
        } else {
          const edit = td.createEl("button", { cls: "classbinder-cell-button", text: cell.text, attr: { type: "button" } });
          setTooltip(edit, text.editCell(c.name, row.label));
          edit.addEventListener("click", (event) => {
            event.stopPropagation();
            this.focusIndex = index;
            this.editCell(row, c);
          });
        }
        if (cell.isManual) this.manualMark(td, text.manualCategoryTitle);
      }
      if (table.previousTerm) this.previousCell(tr, row);
      tr.createEl("td", { cls: "classbinder-number", text: row.decimal });
      const final = tr.createEl("td", { cls: "classbinder-number classbinder-final" });
      const tone = this.plugin.settings.showNames ? gradeTone(row.final.grade, table.scale.unit, this.plugin.settings.gradeColors) : null;
      // Hidden names mean a projector: no colours then either.
      // A strong dot before the number, like a traffic light; the number stays the information.
      // Dot, number and pencil each keep their own slot, so every row lines up in the column.
      const slots = final.createSpan({ cls: "classbinder-final-slots" });
      if (this.plugin.settings.gradeColors !== "off") slots.createSpan({ cls: `classbinder-tone-dot is-${tone ?? "none"}`, attr: { "aria-hidden": "true" } });
      slots.createEl("strong", { text: row.final.grade === null ? text.empty : String(row.final.grade) });
      const mark = slots.createSpan({ cls: "classbinder-final-mark" });
      if (row.final.isManual) this.manualMark(mark, text.manualTitle(row.final.suggested));
      tr.addEventListener("click", () => this.selectStudent(row.studentId, index));
    });
    if (table.rows.length > 1) this.renderAverages(el, table);
    if (!this.restoreRowFocus) return;
    this.restoreRowFocus = false;
    window.setTimeout(() => {
      const buttons = tbody.querySelectorAll<HTMLElement>(".classbinder-name-button");
      buttons[Math.min(this.focusIndex, buttons.length - 1)]?.focus();
    }, 0);
  }

  /** Previous term: a checkbox to count it, its grade, and what ticking it would give. */
  private previousCell(tr: HTMLElement, row: Row): void {
    const td = tr.createEl("td", { cls: "classbinder-number classbinder-previous" });
    const p = row.previousTerm;
    if (!p) return void td.setText(text.empty);
    const box = td.createEl("input", { type: "checkbox", attr: { "aria-label": text.previous.boxLabel(row.label, p.grade, p.withGrade, p.withoutGrade) } });
    box.checked = p.isTicked;
    box.disabled = this.isReadOnly;
    box.addEventListener("click", (event) => event.stopPropagation());
    box.addEventListener("change", () => void this.setPreviousIncluded(row, box.checked));
    td.createSpan({ cls: p.counts ? "" : "classbinder-muted", text: String(p.grade) });
    // Unticked and it would improve the suggestion: show the better grade it would give (the label names both).
    if (!p.isTicked && p.isBetter) td.createSpan({ cls: "classbinder-previous-better", text: text.previous.would(p.withGrade!), attr: { "aria-hidden": "true" } });
    setTooltip(td, text.previous.tooltip(p.grade, p.withGrade, p.withoutGrade, p.isTicked));
  }

  private renderPreviousChoice(panel: HTMLElement, row: Row): void {
    const p = row.previousTerm!;
    const label = panel.createEl("label", { cls: "classbinder-previous-choice" });
    const box = label.createEl("input", { type: "checkbox" });
    box.checked = p.isTicked;
    box.disabled = this.isReadOnly;
    box.addEventListener("change", () => void this.setPreviousIncluded(row, box.checked));
    const words = label.createDiv();
    words.createDiv({ text: text.previous.panelLabel(p.grade, this.previousShare()) });
    const line = words.createDiv({ cls: "classbinder-muted", text: text.previous.compare(p.withGrade, p.withoutGrade) });
    if (p.isBetter) line.addClass("classbinder-previous-better");
  }

  private previousShare(): string {
    return resolveProfile(this.store!.settings, this.data!.course, "", this.store!.gradeKeys).profile.previousTerm.value.toLocaleString(messages.format.locale);
  }

  private async setPreviousIncluded(row: Row, included: boolean): Promise<void> {
    const next = setPreviousIncluded(this.store!.settings, this.data!.course.id, row.studentId, included);
    const p = row.previousTerm!;
    const status = included ? text.previous.included(row.label, p.withGrade, p.withoutGrade) : text.previous.excluded(row.label);
    await this.write([{ path: `${this.store!.root}/settings.json`, content: JSON.stringify(next, null, 2) + "\n" }], status);
  }

  /** Ticks every student whose suggestion the previous term would improve; one undo step. */
  private async includeWhereBetter(table: Table): Promise<void> {
    const ids = improvingStudents(table.rows);
    if (ids.length === 0) return void new Notice(text.previous.noneBetter);
    const next = ids.reduce((settings, id) => setPreviousIncluded(settings, this.data!.course.id, id, true), this.store!.settings);
    await this.write([{ path: `${this.store!.root}/settings.json`, content: JSON.stringify(next, null, 2) + "\n" }], text.previous.includedMany(ids.length));
  }

  private renderAverages(table: HTMLTableElement, model: Table): void {
    const foot = table.createEl("tfoot");
    const tr = foot.createEl("tr", { cls: "classbinder-average" });
    const label = tr.createEl("th", { cls: "classbinder-name", text: text.average, attr: { scope: "row" } });
    // The number of students stands here rather than in the toolbar, which has to stay one line.
    label.createSpan({ cls: "classbinder-muted classbinder-student-count", text: ` · ${text.studentCount(model.rows.length)}` });
    for (const c of model.columns) {
      this.shownDetails(c).forEach((_, i) => tr.createEl("td", { cls: i === 0 ? "classbinder-detail is-first" : "classbinder-detail" }));
      const td = tr.createEl("td", { cls: "classbinder-number", text: model.averages.cells.get(c.id) ?? text.empty });
      if (c.id === PARTICIPATION) td.addClass(SET_APART);
    }
    if (model.previousTerm) tr.createEl("td");
    tr.createEl("td", { cls: "classbinder-number", text: model.averages.decimal });
    tr.createEl("td", { cls: "classbinder-number classbinder-final", text: model.averages.final });
  }

  private editCell(row: Row, column: Column): void {
    const { course } = this.data!;
    const category = row.student.profile.categories.find((c) => c.id === column.id);
    if (!category) return;
    const manual = this.data!.manualGrades.find(
      (g) => g.studentId === row.studentId && g.courseId === course.id && g.term === course.term && g.level === column.id,
    );
    const calculated = row.student.categories.find((c) => c.categoryId === column.id)?.calculatedValue;
    const entries = this.data!.entries.entries
      .filter((e) => e.studentId === row.studentId && e.courseId === course.id && e.categoryId === column.id)
      .sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""));
    new CellModal(
      this.app,
      {
        scale: courseScale(this.store!, this.data!),
        studentLabel: row.label,
        category,
        entries,
        calculated: calculated ? formatFraction(calculated) : text.empty,
        manualGrade: manual?.grade ?? null,
        isLessonCategory: column.id === this.lessonCategory()?.id,
        shortDate,
        allowsDecimals: row.student.profile.allowsDecimalGrades,
        inputs: inputScalesOf(courseScale(this.store!, this.data!)),
        addAssessment: this.isReadOnly ? undefined : () => this.startAssessment(column.id),
        preview: (entry, change) => {
          const key = this.store!.gradeKeys.find((k) => k.id === (entry.gradeKeyId ?? row.student.profile.gradeKeyId));
          return change.value === undefined ? "" : resultPreview(change.value, change.scale, change.max, key);
        },
      },
      (changes) => void this.saveCell(row, column, changes),
    ).open();
  }

  private async saveCell(row: Row, column: Column, changes: CellChanges): Promise<void> {
    const { course, paths } = this.data!;
    const files: FileChange[] = [];
    if (changes.entries.size > 0) {
      let entries = this.data!.entries;
      for (const [id, change] of changes.entries) if (change !== "invalid") entries = changeEntry(entries, id, change);
      files.push({ path: paths.entries, content: json(entriesSchema.parse(entries)) });
    }
    if (changes.manualGrade !== undefined) {
      const list = setManualGrade(this.data!.manualGrades, {
        level: column.id, studentId: row.studentId, courseId: course.id, term: course.term, grade: changes.manualGrade, setOn: today(),
      });
      files.push({ path: paths.manualGrades, content: json(manualGradesSchema.parse(list)) });
    }
    if (files.length > 0) await this.write(files, text.cellSaved(column.name, row.label));
  }

  private courseName(): string {
    const { course } = this.data!;
    return `${course.className} ${course.subject}`;
  }

  private detailKey(column: Column): string {
    return `${this.data?.course.id ?? ""}#${column.id}`;
  }

  private shownDetails(column: Column): Detail[] {
    // Open by default, so every single assessment has a header to edit its date or remove it; closed on a phone, where the final grade must fit beside the name.
    const isOpen = this.expanded.get(this.detailKey(column)) ?? (column.details.length > 0 && !isPhoneWidth(this.contentEl.clientWidth));
    return isOpen ? column.details : [];
  }

  /** "1" over "16.11.", or "2" over "offen" for an assessment still planned. */
  private detailHeader(row: HTMLElement, column: Column, detail: Detail, isFirst: boolean): void {
    const th = row.createEl("th", { cls: "classbinder-number classbinder-detail", attr: { scope: "col" } });
    if (isFirst) th.addClass("is-first");
    const when = detail.date === null ? text.detailOpen : ISO_DATE.test(detail.date) ? shortDate(detail.date) : "";
    // A button in the header: an open column is laid out, a held one edited or removed.
    const target = this.isReadOnly ? th : th.createEl("button", { cls: "classbinder-detail-head", attr: { type: "button" } });
    target.createDiv({ cls: "classbinder-column-name", text: detail.label });
    // With one assessment the addition stands at the area already; with several each column shows its own.
    if (detail.topic && !column.topic) target.createDiv({ cls: "classbinder-column-topic", text: detail.topic });
    target.createDiv({ cls: "classbinder-column-weight", text: when });
    const named = withTopic(column.name, detail.topic);
    if (this.isReadOnly) return void setTooltip(th, text.detailTitle(named, detail.label, when));
    if (detail.date === null) {
      target.addClass("is-open");
      setTooltip(target, text.detailOpenHeader(detail.label, column.name));
      target.addEventListener("click", () => this.startAssessment(column.id, undefined, detail.label));
      return;
    }
    setTooltip(target, `${text.detailTitle(named, detail.label, when)} · ${text.occasionEdit(detail.label)}`);
    target.addEventListener("click", () => this.occasionForm(column, detail));
  }

  /** Date and maximum of an assessment held, for all its results at once; removing it is undoable. */
  private occasionForm(column: Column, detail: Detail): void {
    const at = { courseId: this.data!.course.id, categoryId: column.id, occasion: detail.date! };
    const template = occasionTemplate(this.data!.entries, at);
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
        const count = resultsAt(this.data!.entries, at);
        new ConfirmModal(this.app, text.occasionRemoveTitle(detail.label), text.occasionRemoveLines(count, detail.label, shortDate(template.date)), text.occasionRemove, async () => {
          await this.saveEntries(removeOccasion(this.data!.entries, at), text.occasionRemoved(detail.label, count));
        }).open();
      },
    };
    new FormModal(this.app, text.occasionEditTitle(detail.label, column.name), fields, text.saveChanges, async (v) => {
      if (!ISO_DATE.test(v.date ?? "")) return messages.plugin.admin.dateMissing;
      const max = isPoints ? Number((v.max ?? "").trim().replace(",", ".")) : undefined;
      if (max !== undefined && !(Number.isFinite(max) && max > 0)) return text.maxPointsInvalid;
      const topic = cleanTopic(v.topic ?? "");
      if (topic.length > TOPIC_MAX) return text.topicTooLong(TOPIC_MAX);
      try {
        // Empty keeps a class test or exam the plugin wrote itself.
        const kept = template.kind && isAutoKind(template.kind) ? template.kind : "";
        const named = setOccasionTopic(this.data!.entries, at, fieldsOfTopic(topic, kept));
        await this.saveEntries(changeOccasion(named, at, { date: v.date!, ...(max === undefined ? {} : { max }) }), text.occasionSaved(detail.label));
        return null;
      } catch (error) {
        if (error instanceof OccasionError) return error.message;
        throw error;
      }
    }, remove).open();
  }

  /** Every value of a single assessment can be entered here: a result, a later one, or a new assessment for an open column. */
  private detailCell(tr: HTMLElement, row: Row, column: Column, detail: Detail, isFirst: boolean, index: number): void {
    const value = row.details.get(detail.key) ?? "";
    const td = tr.createEl("td", { cls: "classbinder-number classbinder-detail" });
    if (isFirst) td.addClass("is-first");
    if (this.isReadOnly) {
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
      this.focusIndex = index;
      if (detail.date === null) return this.startAssessment(column.id, row.studentId, detail.label);
      const hasEntry = this.data!.entries.entries.some(
        (e) => e.studentId === row.studentId && e.courseId === this.data!.course.id && e.categoryId === column.id && (e.date ?? e.id) === detail.date,
      );
      if (hasEntry) this.editCell(row, column);
      else this.lateResultForm(row, column, detail);
    });
  }

  /** A student who missed the assessment or joined later: one result for the assessment of that date. */
  private lateResultForm(row: Row, column: Column, detail: Detail): void {
    const at = { courseId: this.data!.course.id, categoryId: column.id, occasion: detail.date! };
    const template = occasionTemplate(this.data!.entries, at);
    if (!template) return;
    const allowsDecimals = row.student.profile.allowsDecimalGrades;
    const unit = template.scale === "points" ? text.ofPointsUnit(formatNumber(template.max ?? 0)) : text.inputs[template.scale];
    const when = shortDate(template.date);
    const fields: FormField[] = [
      { key: "value", label: unit, description: `${rangeOf(template.scale, template.max, allowsDecimals)} ${text.lateResultHint}`, kind: "text", value: "" },
    ];
    new FormModal(this.app, text.lateResultTitle(detail.label, when, row.label), fields, text.saveChanges, async (v) => {
      const raw = (v.value ?? "").trim();
      const isExcused = raw.toLowerCase() === "e";
      const result = isExcused ? "excused" : resultOf(raw, template.scale, template.max, allowsDecimals);
      if (result === null) return rangeOf(template.scale, template.max, allowsDecimals);
      await this.saveEntries(addLateResult(this.data!.entries, at, row.studentId, result), text.lateResultSaved(detail.label, row.label));
      return null;
    }).open();
  }

  private addMoreButton(th: HTMLElement, column: Column): void {
    const add = createEl("button", { cls: "clickable-icon classbinder-detail-toggle classbinder-detail-add", attr: { type: "button" } });
    setIcon(add, "plus");
    setTooltip(add, text.addMore(column.name));
    add.addEventListener("click", (event) => {
      event.stopPropagation();
      this.startAssessment(column.id);
    });
    th.querySelector(".classbinder-header")?.prepend(add);
  }

  /** Was in the ··· menu: ticks the previous term for everybody it improves; disabled (and saying so) when nobody. */
  private includeBetterButton(th: HTMLElement, table: Table): void {
    const better = improvingStudents(table.rows).length;
    const label = text.previous.includeBetter(better);
    const button = createEl("button", { cls: "clickable-icon classbinder-detail-toggle", attr: { type: "button", "aria-label": label } });
    setIcon(button, "trending-up");
    setTooltip(button, label);
    button.disabled = better === 0;
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      void this.includeWhereBetter(table);
    });
    th.querySelector(".classbinder-header")?.prepend(button);
  }

  private detailToggle(th: HTMLElement, column: Column, isOpen: boolean): void {
    const toggle = createEl("button", {
      cls: "clickable-icon classbinder-detail-toggle",
      attr: { type: "button", "aria-expanded": String(isOpen) },
    });
    th.querySelector(".classbinder-header")?.prepend(toggle);
    setIcon(toggle, isOpen ? "chevron-right" : "chevron-left");
    setTooltip(toggle, isOpen ? text.detailsHide(column.name) : text.detailsShow(column.name));
    toggle.addEventListener("click", (event) => {
      event.stopPropagation();
      this.expanded.set(this.detailKey(column), !isOpen);
      this.render();
    });
  }

  private headerCell(row: HTMLElement, sortColumn: string | null, name: string, weight: string | null, counts: boolean, topic: string | null = null): HTMLElement {
    const th = row.createEl("th", { attr: { scope: "col" } });
    if (!counts) th.addClass("classbinder-muted");
    if (sortColumn !== "name") th.addClass("classbinder-number");
    const holder = th.createDiv({ cls: "classbinder-header" });
    const content = sortColumn === null ? holder.createDiv() : holder.createEl("button", { cls: "classbinder-sort", attr: { type: "button" } });
    // A number stays with its word: "Teilleistung 1" does not break before the 1.
    content.createDiv({ cls: "classbinder-column-name", text: name.replace(/ (\d+)$/, "\u00a0$1") });
    // The addition never widens the column: it is cut with "…" and readable in full in the tooltip.
    if (topic) content.createDiv({ cls: "classbinder-column-topic", text: topic });
    if (weight !== null) content.createDiv({ cls: "classbinder-column-weight", text: weight });
    if (sortColumn === null) return th;
    setTooltip(content, text.sortBy(withTopic(name, topic)));
    const isSorted = this.sort.column === sortColumn;
    th.setAttr("aria-sort", isSorted ? (this.sort.ascending ? "ascending" : "descending") : "none");
    content.addEventListener("click", () => {
      this.sort = { column: sortColumn, ascending: isSorted ? !this.sort.ascending : true };
      this.render();
    });
    return th;
  }

  private hintIcon(parent: HTMLElement, row: Row): void {
    const icon = parent.createSpan({ cls: "classbinder-hint-icon", attr: { role: "img" } });
    setIcon(icon, "alert-triangle");
    const description = row.hasNoEntries ? text.noEntriesYet : row.hints.map((h) => h.message).join(" ");
    icon.setAttr("aria-label", `${text.hintTitle}: ${description}`);
    setTooltip(icon, description);
  }

  private manualMark(parent: HTMLElement, label: string): void {
    const icon = parent.createSpan({ cls: "classbinder-manual-icon", attr: { role: "img", "aria-label": label } });
    setIcon(icon, "pencil");
    setTooltip(icon, label);
  }

  private selectStudent(studentId: string | null, index: number): void {
    this.selectedId = this.selectedId === studentId ? null : studentId;
    this.focusIndex = index;
    this.restoreRowFocus = true;
    this.render();
  }

  private onRowKey(event: KeyboardEvent, tr: HTMLElement, index: number): void {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = (event.key === "ArrowDown" ? tr.nextElementSibling : tr.previousElementSibling) as HTMLElement | null;
      next?.querySelector<HTMLElement>(".classbinder-name-button")?.focus();
    } else if (event.key === "Escape" && this.selectedId !== null) {
      event.preventDefault();
      this.selectStudent(null, index);
    }
  }

  // ── Side panel ─────────────────────────────────────────────────────────────

  private renderPanel(body: HTMLElement, row: Row): void {
    const panel = body.createEl("aside", { cls: "classbinder-panel", attr: { id: PANEL_ID, "aria-labelledby": "classbinder-panel-title" } });
    const head = panel.createDiv({ cls: "classbinder-panel-head" });
    const title = head.createEl("h3", { attr: { id: "classbinder-panel-title" } });
    title.createSpan({ text: row.label });
    if (row.label !== row.studentId) title.createSpan({ cls: "classbinder-muted", text: ` · ${row.studentId}` });
    this.button(head, {
      label: text.closePanel,
      icon: "x",
      iconOnly: true,
      onClick: () => this.selectStudent(null, this.focusIndex),
    });

    const panelActions = panel.createDiv({ cls: "classbinder-panel-actions" });
    this.button(panelActions, { label: text.conversation.open, icon: "messages-square", onClick: () => void this.plugin.openConversation(row.studentId) });
    this.button(panelActions, { label: text.printDialog.iconLabel, icon: "printer", square: true, onClick: () => this.exportDataSheets(row.studentId) });
    panel.createEl("p", { cls: "classbinder-final-line", text: text.finalLine(row.final.grade, row.final.isManual, row.final.suggested) });
    if (!this.isReadOnly) this.renderOwnGrade(panel, row);
    if (row.previousTerm) this.renderPreviousChoice(panel, row);

    if (row.hasNoEntries) {
      const line = panel.createDiv({ cls: "classbinder-hint classbinder-panel-hints" });
      setIcon(line.createSpan({ cls: "classbinder-hint-icon" }), "info");
      line.createSpan({ text: text.noEntriesYet });
      this.renderRemarks(panel, row);
      this.renderNote(panel, row);
      return;
    }

    if (row.hints.length > 0) {
      const hints = panel.createDiv({ cls: "classbinder-panel-hints" });
      for (const hint of row.hints) {
        const line = hints.createDiv({ cls: "classbinder-hint" });
        setIcon(line.createSpan({ cls: "classbinder-hint-icon" }), "alert-triangle");
        line.createSpan({ text: hint.message });
      }
    }

    const lesson = this.lessonCategory();
    if (lesson) {
      panel.createEl("h4", { text: text.trendTitle });
      const trend = participationTrend(this.data!.entries.entries, row.studentId, this.data!.course.id, lesson.id);
      if (trend.length < 2) panel.createEl("p", { cls: "classbinder-muted", text: text.trendTooFew });
      else {
        const last = trend[trend.length - 1]!;
        renderLine(panel, trend.map((p) => ({ date: p.date, dot: p.grade, line: p.mean, title: text.trendPoint(shortDate(p.date), p.grade, decimal(p.mean)) })), {
          summary: text.trendSummary(trend.length, decimal(last.mean), shortDate(trend[0]!.date), shortDate(last.date)),
          dotLabel: text.trendLessons,
          lineLabel: text.trendMean,
          shortDate,
        });
      }
    }
    this.renderRemarks(panel, row);
    this.renderNote(panel, row);

    this.renderDerivation(panel, row);

    const entries = this.data!.entries.entries.filter((e) => e.studentId === row.studentId && e.courseId === this.data!.course.id);
    panel.createEl("h4", { text: text.entries(entries.length) });
    if (entries.length === 0) panel.createEl("p", { cls: "classbinder-muted", text: text.noEntries });
    const list = panel.createEl("ul", { cls: "classbinder-entries" });
    const byDate = [...entries].sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
    for (const entry of byDate) list.createEl("li", { text: this.entryText(entry, row) });
  }

  /** Compact table per category and three result lines; the full text stays available below. */
  private renderDerivation(panel: HTMLElement, row: Row): void {
    const student = row.student;
    const unit = courseScale(this.store!, this.data!).unit;
    panel.createEl("h4", { text: text.derivation });
    const table = panel.createEl("table", { cls: "classbinder-derivation" });
    const head = table.createEl("thead").createEl("tr");
    for (const h of [text.categoryColumn, text.meanColumn, text.shareColumn]) head.createEl("th", { text: h, attr: { scope: "col" } });
    const percent = (f: Fraction) => `${shownDecimal(f.toDecimal(1).replace(/\.0$/, ""))} %`;
    for (const category of student.profile.categories) {
      const result = student.categories.find((c) => c.categoryId === category.id);
      const body = table.createEl("tbody");
      const tr = body.createEl("tr");
      tr.createEl("th", { text: withTopic(category.name, this.table()?.columns.find((c) => c.id === category.id)?.topic ?? null), attr: { scope: "row" } });
      const mean = tr.createEl("td", { cls: "classbinder-number", text: areaShown(student.basis, result) });
      if (result?.isManual) this.manualMark(mean, text.manualCategoryTitle);
      const share = result?.effectiveWeight;
      tr.createEl("td", { cls: "classbinder-number", text: share ? percent(share) : text.categoryNotCounted });
      const values = result?.entries.map(({ entry, grade }) => entryShort(entry, grade, unit)) ?? [];
      if (values.length > 0) {
        body.createEl("tr", { cls: "classbinder-derivation-values" }).createEl("td", { text: values.join(" · "), attr: { colspan: "3" } });
      }
    }
    const lines = panel.createEl("dl", { cls: "classbinder-result-lines" });
    const line = (term: string, value: string) => {
      lines.createEl("dt", { text: term });
      lines.createEl("dd", { text: value });
    };
    const isPercent = student.basis === "percent";
    const shownTotal = (f: Fraction) => (isPercent ? formatPercent(f) : formatFraction(f));
    line(isPercent ? text.lineMeanPercent : text.lineMean, student.currentAverage ? shownTotal(student.currentAverage) : text.empty);
    if (student.previousTerm && student.previousTerm.path === "included" && student.total) {
      line(text.linePrevious(student.previousTerm.grade, percent(student.previousTerm.share)), shownTotal(student.total));
    } else if (row.previousTerm) {
      line(text.linePreviousNotIncluded(row.previousTerm.grade), text.empty);
    }
    line(text.lineDecimal[isPercent ? "percent" : unit], student.decimalGrade === null ? text.empty : `${totalShown(student)} → ${student.suggestedGrade ?? text.empty}`);
    line(text.lineFinal, student.finalGrade === null ? text.empty : student.manualGrade !== null ? text.finalSet(student.finalGrade) : String(student.finalGrade));
    const details = panel.createEl("details", { cls: "classbinder-chart-table" });
    details.createEl("summary", { text: text.derivationAsText });
    const steps = details.createEl("ol", { cls: "classbinder-steps" });
    for (const step of explainStudent(student)) steps.createEl("li", { text: step });
  }

  private remarksOf(studentId: string) {
    const { course, remarks } = this.data!;
    return remarks.filter((r) => r.studentId === studentId && r.courseId === course.id).sort((a, b) => b.date.localeCompare(a.date));
  }

  /** Today's entry in the note of one student of the open class (the note opens beside this view). */
  writeStudentNote(studentId: string): void {
    if (!this.store || !this.data) return;
    const { className, term } = this.data.course;
    const listing = this.sectionsOf(className, term, [studentId]).students[0];
    if (listing) void this.writeTo(listing);
  }

  private renderNote(panel: HTMLElement, row: Row): void {
    panel.createEl("h4", { text: text.notes.title });
    this.button(panel, { label: text.notesTab.noteButton, icon: "notebook-pen", tooltip: text.notesTab.noteButtonFor(row.label), onClick: () => this.writeStudentNote(row.studentId) });
  }

  private renderRemarks(panel: HTMLElement, row: Row): void {
    const remarks = this.remarksOf(row.studentId);
    panel.createEl("h4", { text: text.remarks(remarks.length) });
    if (remarks.length === 0) {
      panel.createEl("p", { cls: "classbinder-muted", text: text.noRemarks });
      return;
    }
    const list = panel.createEl("ul", { cls: "classbinder-remarks" });
    for (const remark of remarks) {
      const item = list.createEl("li");
      item.createSpan({ cls: "classbinder-remark-date", text: shortDate(remark.date) });
      const note = item.createSpan({ cls: "classbinder-remark-text", text: remark.note });
      if (this.isReadOnly) continue;
      const edit = this.button(item, { label: text.editRemark, icon: "pencil", iconOnly: true, onClick: () => {} });
      edit.addClass("classbinder-remark-edit");
      edit.onclick = () => {
        edit.addClass("classbinder-hidden");
        this.remarkInput(note, row, remark.date, remark.note, () => edit.removeClass("classbinder-hidden"));
      };
    }
  }

  /** Replaces the text of a remark with a field: Enter or leaving saves, Esc cancels, empty deletes. */
  private remarkInput(target: HTMLElement, row: Row, date: string, current: string, onCancel: () => void): void {
    const shown = target.getText();
    target.empty();
    const input = target.createEl("input", {
      type: "text",
      cls: "classbinder-remark-input",
      attr: { maxlength: "500", placeholder: text.remarkPlaceholder, "aria-label": text.remarkButton(row.label) },
    });
    input.value = current;
    let done = false;
    const finish = (save: boolean) => {
      if (done) return;
      done = true;
      if (save && input.value.trim() !== current) {
        void this.saveRemark(row, date, input.value);
        return;
      }
      target.setText(shown);
      onCancel();
      if (this.mode.kind === "lesson") this.render();
    };
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        finish(true);
      } else if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        finish(false);
      }
    });
    input.addEventListener("blur", () => finish(true));
    input.focus();
  }

  private async saveRemark(row: Row, date: string, note: string): Promise<void> {
    const { course, paths, remarks } = this.data!;
    const list = setRemark(remarks, { studentId: row.studentId, courseId: course.id, date, note });
    const status = note.trim() === "" ? text.remarkRemoved(row.label) : text.remarkSaved(row.label);
    await this.write([{ path: paths.remarks, content: json(remarksSchema.parse(list)) }], status);
  }

  private entryText(entry: Entry, row: Row): string {
    const category = row.student.profile.categories.find((c) => c.id === entry.categoryId)?.name ?? entry.categoryId;
    const date = entry.date ? shortDate(entry.date) : "";
    const what = entry.kind ? `${category}, ${entry.kind}` : category;
    let value: string;
    if (entry.status && entry.status !== "graded") value = text.status[entry.status];
    else if (entry.scale === "points") value = `${formatNumber(entry.value!)}/${formatNumber(entry.max)} ${text.inputs.points}`;
    else if (entry.scale === "percent") value = `${formatNumber(entry.value!)} %`;
    else if (entry.scale === "mark") value = text.previewMark(formatNumber(entry.value!));
    else value = formatNumber(entry.value!);
    return [date, what, value].filter(Boolean).join(" · ");
  }

  private renderOwnGrade(panel: HTMLElement, row: Row): void {
    const { course } = this.data!;
    const current = this.data!.manualGrades.find(
      (g) => g.studentId === row.studentId && g.courseId === course.id && g.term === course.term && g.level === "overall",
    );
    const form = panel.createDiv({ cls: "classbinder-own-grade" });
    const gradeLabel = form.createEl("label", { cls: "classbinder-field" });
    gradeLabel.createSpan({ cls: "classbinder-field-label", text: text.ownGrade });
    const select = gradeLabel.createEl("select", { cls: "dropdown" });
    select.createEl("option", { value: "", text: text.useSuggestion(row.final.suggested) });
    for (const g of marksOf(courseScale(this.store!, this.data!))) select.createEl("option", { value: String(g), text: String(g) });
    select.value = current ? String(current.grade) : "";
    form.createDiv({ cls: "classbinder-field-description", text: text.ownGradeDescription });

    const reasonLabel = form.createEl("label", { cls: "classbinder-field" });
    reasonLabel.toggleClass("classbinder-hidden", !current);
    reasonLabel.createSpan({ cls: "classbinder-field-label", text: text.reason });
    const reason = reasonLabel.createEl("input", {
      type: "text",
      attr: { maxlength: String(MAX_REASON), placeholder: text.reasonPlaceholder },
    });
    reason.value = current?.reason ?? "";
    const reasonHelp = form.createDiv({ cls: "classbinder-field-description", text: text.reasonDescription });
    reasonHelp.toggleClass("classbinder-hidden", !current);

    const save = () => {
      const grade = select.value === "" ? null : Number(select.value);
      const list = setManualGrade(this.data!.manualGrades, {
        studentId: row.studentId, courseId: course.id, term: course.term, grade, reason: reason.value, setOn: today(),
      });
      const status = grade === null ? text.ownGradeRemoved : text.ownGradeSaved(grade);
      void this.write([{ path: this.data!.paths.manualGrades, content: json(manualGradesSchema.parse(list)) }], status);
    };
    select.addEventListener("change", save);
    reason.addEventListener("change", save);
  }

  private renderStatus(root: HTMLElement): void {
    const bar = root.createDiv({ cls: "classbinder-status" });
    const live = bar.createSpan({ attr: { role: "status", "aria-live": "polite" } });
    if (!this.status) return;
    // Text set after insertion, so screen readers announce it although the view was drawn anew.
    const message = this.status.message;
    window.setTimeout(() => live.setText(message), 50);
    if (this.status.canUndo) this.button(bar, { label: text.undo, icon: "undo-2", onClick: () => void this.undo() });
    const reveal = this.status.reveal;
    if (reveal) this.button(bar, { label: text.pdf.reveal, icon: "folder-open", onClick: () => environment()?.showInFolder(reveal) });
  }

  // ── Data sheets (PDF) ──────────────────────────────────────────────────────

  /** One student, or every student of the course when studentId is null; one A4 page each. */
  /** The open course for the conversation view; names only while they are shown here. */
  private exportHost(): ExportHost {
    const host: ExportHost = {
      app: this.app,
      settings: this.plugin.settings,
      // Replaced by getters below: the host always sees the store and course that are open now.
      store: this.store,
      data: this.data,
      names: this.officialNames,
      nicknamedNames: this.names,
      sortKeys: this.sortKeys,
      table: () => this.table(),
      isClosed: () => this.isReadOnly,
      courseName: () => this.courseName(),
      lessonCategoryId: () => this.lessonCategory()?.id,
      saveSettings: () => this.plugin.saveData(this.plugin.settings),
      report: (status) => {
        this.status = status;
        this.render();
      },
    };
    Object.defineProperties(host, { store: { get: () => this.store, enumerable: true }, data: { get: () => this.data, enumerable: true } });
    return host;
  }

  /** The one dialog for paper and PDF, with the choice the entry point stands for. */
  openPrint(what: PrintWhat, studentId: string | null = null): void {
    openPrintDialog(this.exportHost(), what, studentId);
  }

  exportDataSheets(studentId: string | null): void {
    this.openPrint("sheets", studentId);
  }

  previewSheet(): DataSheet | null {
    return previewSheet(this.exportHost());
  }

  conversation(): ConversationData | null {
    if (!this.store || !this.data) return null;
    return conversationData(this.store, this.data, this.names, this.plugin.settings.showNames);
  }

  exportSheet(studentId: string): void {
    this.exportDataSheets(studentId);
  }


  // ── Grading a lesson ───────────────────────────────────────────────────────

  private renderLesson(root: HTMLElement, table: Table, date: string, category: Category): void {
    const bar = root.createDiv({ cls: "classbinder-toolbar" });
    bar.createEl("h3", { cls: "classbinder-mode-title", text: `${this.courseName()} · ${text.lessonTitle(category.name)}` });
    const dateLabel = bar.createEl("label", { cls: "classbinder-select" });
    dateLabel.createSpan({ cls: "classbinder-select-label", text: text.date });
    const dateInput = dateLabel.createEl("input", { type: "date", value: date });
    dateInput.addEventListener("change", () => {
      if (!dateInput.value) return;
      this.mode = { kind: "lesson", date: dateInput.value, category };
      this.status = { message: text.otherLessonLoaded(shownDate(dateInput.value)), canUndo: false };
      this.render();
    });
    const actions = bar.createDiv({ cls: "classbinder-actions" });
    if (Platform.isDesktopApp) this.button(actions, { label: text.printDialog.iconLabel, icon: "printer", square: true, onClick: () => this.openPrint("list-lesson") });
    this.button(actions, { label: text.done, icon: "check", cta: true, onClick: () => this.leaveMode() });

    const lesson = { courseId: this.data!.course.id, categoryId: category.id, date };
    const marks = lessonMarks(this.data!.entries, lesson);
    const rows = sortRows(table.rows, { column: "name", ascending: true });
    const body = root.createDiv({ cls: "classbinder-body is-lesson" });
    const list = body.createDiv({ cls: "classbinder-entry-list", attr: { role: "list" } });
    const remarks = new Map(this.data!.remarks.filter((r) => r.courseId === lesson.courseId && r.date === date).map((r) => [r.studentId, r.note]));
    rows.forEach((row, index) => {
      const item = list.createDiv({ cls: "classbinder-entry-row", attr: { role: "listitem", tabindex: "-1" } });
      if (index === this.focusIndex) item.addClass("is-focused");
      const nameId = `classbinder-lesson-${row.studentId}`;
      item.createDiv({ cls: "classbinder-name", text: row.label, attr: { id: nameId } });
      // aria-labelledby, not aria-label: Obsidian would show an aria-label as a tooltip over the whole group.
      const group = item.createDiv({ cls: "classbinder-mark-group", attr: { role: "group", "aria-labelledby": nameId } });
      const radios = group.createDiv({ cls: "classbinder-mark-radios", attr: { role: "radiogroup", "aria-labelledby": nameId } });
      const current = marks.get(row.studentId);
      // No entry means "not graded": the default for everyone, no button needed.
      const hasGrade = typeof current === "number";
      for (const mark of GRADES) {
        const isChosen = current === mark;
        const button = radios.createEl("button", {
          cls: "classbinder-mark",
          text: String(mark),
          attr: { type: "button", role: "radio", "aria-checked": String(isChosen), tabindex: index === this.focusIndex && (isChosen || (!hasGrade && mark === 1)) ? "0" : "-1" },
        });
        if (isChosen) button.addClass("is-active");
        button.addEventListener("click", () => {
          this.focusIndex = index;
          void this.setMark(row, lesson, isChosen ? null : mark, false);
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
      // Excused is a switch of its own, not a seventh grade: outlined, a little apart, filled like a chosen grade when on.
      const isExcused = current === "excused";
      const excused = group.createEl("button", {
        cls: "classbinder-mark classbinder-mark-excused",
        text: text.participationList.excused,
        attr: { type: "button", "aria-pressed": String(isExcused), "aria-label": text.excusedToggle(isExcused), tabindex: "-1" },
      });
      setTooltip(excused, text.excusedToggle(isExcused));
      if (isExcused) excused.addClass("is-active");
      excused.addEventListener("click", () => {
        this.focusIndex = index;
        void this.setMark(row, lesson, current === "excused" ? null : "excused", false);
      });
      const cell = row.cells.get(category.id);
      item.createDiv({ cls: "classbinder-muted classbinder-previously", text: text.previously(cell?.text ?? text.empty) });
      this.lessonRemark(item, row, date, remarks.get(row.studentId) ?? "", index);
      item.addEventListener("focusin", () => {
        if (this.focusIndex === index) return;
        list.querySelector(".is-focused")?.removeClass("is-focused");
        item.addClass("is-focused");
        this.focusIndex = index;
      });
    });
    if (!Platform.isMobile) root.createDiv({ cls: "classbinder-help classbinder-muted", text: text.lessonHelp(Platform.isMacOS) });
    this.renderStatus(root);
    window.setTimeout(() => this.focusLessonRow(list), 0);
  }

  private lessonRemark(item: HTMLElement, row: Row, date: string, current: string, index: number): void {
    const cell = item.createDiv({ cls: "classbinder-remark-cell" });
    // The note of the person stands left of the remark on this lesson; both are icons of the same size.
    const writeNote = cell.createEl("button", {
      cls: "clickable-icon classbinder-remark-button",
      attr: { type: "button", "aria-label": text.notesTab.noteButtonFor(row.label), tabindex: "-1" },
    });
    setIcon(writeNote, "notebook-pen");
    writeNote.addEventListener("click", () => this.writeStudentNote(row.studentId));
    const open = cell.createEl("button", {
      cls: "clickable-icon classbinder-remark-button",
      attr: { type: "button", "aria-label": text.remarkButton(row.label), tabindex: "-1" },
    });
    setIcon(open, current ? "message-square-text" : "message-square-plus");
    const note = cell.createSpan({ cls: "classbinder-remark-text", text: current });
    const start = () => {
      this.focusIndex = index;
      open.addClass("classbinder-hidden");
      this.remarkInput(note, row, date, current, () => open.removeClass("classbinder-hidden"));
    };
    open.addEventListener("click", start);
    note.addEventListener("click", () => !note.querySelector("input") && start());
  }

  private focusLessonRow(list: HTMLElement): void {
    const items = list.querySelectorAll<HTMLElement>(".classbinder-entry-row");
    const item = items[Math.min(this.focusIndex, items.length - 1)];
    if (!item) return;
    const target = item.querySelector<HTMLElement>('[tabindex="0"]') ?? item;
    target.focus();
    item.scrollIntoView({ block: "nearest" });
  }

  private async setMark(row: Row, lesson: { courseId: string; categoryId: string; date: string }, mark: Mark | null, advance: boolean): Promise<void> {
    const entries = setLessonMark(this.data!.entries, { ...lesson, studentId: row.studentId, mark });
    if (advance) this.focusIndex = Math.min(this.focusIndex + 1, this.data!.result.students.length - 1);
    const status = mark === null ? text.lessonRemoved(row.label) : text.lessonSaved(markText(mark), row.label);
    await this.saveEntries(entries, status);
  }

  /** Esc: from an administration sub page back to its area, otherwise out of the mode. */
  private escape(): void {
    const parent = this.mode.kind === "admin" ? parentPage(this.adminState.page) : null;
    if (!parent) return this.leaveMode();
    this.adminState.page = parent;
    this.render();
  }

  private leaveMode(): void {
    this.mode = { kind: "table" };
    this.status = null;
    this.render();
  }

  // ── Adding an assessment ───────────────────────────────────────────────────

  private renderAssessment(root: HTMLElement, table: Table, setup: AssessmentSetup): void {
    const category = table.columns.find((c) => c.id === setup.categoryId)?.name ?? setup.categoryId;
    const unit = setup.scale === "points" ? `${text.inputs.points} (${text.maxPoints} ${formatNumber(setup.max!)})` : text.inputs[setup.scale];
    const bar = root.createDiv({ cls: "classbinder-toolbar" });
    bar.createEl("h3", { cls: "classbinder-mode-title", text: `${this.courseName()} · ${text.assessmentHeader(setup.label, category, setup.kind, shownDate(setup.date))}` });
    bar.createDiv({ cls: "classbinder-meta", text: unit });
    const actions = bar.createDiv({ cls: "classbinder-actions" });
    this.button(actions, { label: text.cancel, onClick: () => this.leaveMode() });
    this.button(actions, { label: text.save, icon: "check", cta: true, onClick: () => void this.saveAssessment(table, setup) });

    const rows = sortRows(table.rows, { column: "name", ascending: true });
    const list = root.createDiv({ cls: "classbinder-entry-list is-result", attr: { role: "list" } });
    rows.forEach((row) => {
      const item = list.createDiv({ cls: "classbinder-entry-row", attr: { role: "listitem" } });
      item.createDiv({ cls: "classbinder-name", text: row.label });
      const value = this.results.get(row.studentId);
      const input = item.createEl("input", {
        type: "text",
        cls: "classbinder-result",
        attr: { inputmode: "decimal", "aria-label": text.resultLabel(row.label, text.inputs[setup.scale]), "data-student": row.studentId },
      });
      input.value = typeof value === "string" && value !== "excused" ? value : "";
      const excused = this.button(item, {
        label: text.excused,
        pressed: value === "excused",
        onClick: () => {
          const isExcused = this.results.get(row.studentId) === "excused";
          if (isExcused) this.results.delete(row.studentId);
          else this.results.set(row.studentId, "excused");
          this.render();
        },
      });
      excused.addClass("classbinder-mark-wide");
      if (value === "excused") {
        excused.addClass("is-active");
        input.disabled = true;
      }
      const previewId = `classbinder-preview-${row.studentId}`;
      const preview = item.createDiv({ cls: "classbinder-muted classbinder-previously", attr: { id: previewId } });
      input.setAttr("aria-describedby", previewId);
      const update = () => {
        if (input.disabled) return;
        const raw = input.value.trim();
        if (raw === "") this.results.delete(row.studentId);
        else this.results.set(row.studentId, raw);
        const shown = this.previewOf(row, setup, raw);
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
          this.results.set(row.studentId, "excused");
          this.render();
        }
      });
    });
    root.createDiv({ cls: "classbinder-help classbinder-muted", text: text.assessmentHelp });
    this.renderStatus(root);
  }

  private focusFirstInput(): void {
    window.setTimeout(() => this.contentEl.querySelector<HTMLInputElement>("input.classbinder-result")?.focus(), 0);
  }

  private parseResult(raw: string, setup: AssessmentSetup, row: Row): number | null {
    return resultOf(raw, setup.scale, setup.max, row.student.profile.allowsDecimalGrades);
  }

  private previewOf(row: Row, setup: AssessmentSetup, raw: string): { text: string; isInvalid: boolean } {
    if (raw === "") return { text: "", isInvalid: false };
    const value = this.parseResult(raw, setup, row);
    if (value === null) return { text: rangeOf(setup.scale, setup.max, row.student.profile.allowsDecimalGrades), isInvalid: true };
    const key = this.store!.gradeKeys.find((k) => k.id === row.student.profile.gradeKeyId);
    return { text: resultPreview(value, setup.scale, setup.max, key), isInvalid: false };
  }

  private async saveAssessment(table: Table, setup: AssessmentSetup): Promise<void> {
    const results = new Map<string, Mark | number>();
    for (const row of sortRows(table.rows, { column: "name", ascending: true })) {
      const raw = this.results.get(row.studentId);
      if (raw === undefined) continue;
      if (raw === "excused") {
        results.set(row.studentId, "excused");
        continue;
      }
      const value = this.parseResult(String(raw), setup, row);
      if (value === null) {
        new Notice(text.invalidResult(row.label));
        const input = this.contentEl.querySelector<HTMLInputElement>(`input[data-student="${row.studentId}"]`);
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
      const at = { courseId: this.data!.course.id, categoryId: setup.categoryId, occasion: setup.occasion };
      this.mode = { kind: "table" };
      await this.saveEntries(setOccasionTopic(setOccasionResults(this.data!.entries, at, results), at, { ...(setup.kind ? { kind: setup.kind } : {}), ...(setup.addition ? { addition: setup.addition } : {}) }), `${setup.label}: ${text.saved(results.size)}`);
      return;
    }
    const entries = addAssessment(this.data!.entries, {
      courseId: this.data!.course.id,
      categoryId: setup.categoryId,
      kind: setup.kind || undefined,
      addition: setup.addition || undefined,
      date: setup.date,
      scale: setup.scale,
      max: setup.max,
      results,
    });
    this.mode = { kind: "table" };
    await this.saveEntries(entries, text.saved(results.size));
  }

  // ── Keyboard ───────────────────────────────────────────────────────────────

  private onKeyDown(event: KeyboardEvent): void {
    const isUndo = (event.metaKey || event.ctrlKey) && !event.shiftKey && event.key.toLowerCase() === "z";
    if (isUndo && !isTyping(event.target) && this.undoSteps.length > 0) {
      event.preventDefault();
      void this.undo();
      return;
    }
    if (this.mode.kind === "lesson") this.onLessonKey(event);
    else if (event.key === "Escape" && (this.mode.kind === "assessment" || this.mode.kind === "stats" || this.mode.kind === "admin") && !isTyping(event.target)) this.escape();
  }

  private onLessonKey(event: KeyboardEvent): void {
    if (this.mode.kind !== "lesson" || isTyping(event.target) || event.metaKey || event.ctrlKey || event.altKey) return;
    const table = this.table();
    if (!table) return;
    const rows = sortRows(table.rows, { column: "name", ascending: true });
    const row = rows[this.focusIndex];
    const lesson = { courseId: this.data!.course.id, categoryId: this.mode.category.id, date: this.mode.date };
    const key = event.key.toLowerCase();
    let mark: Mark | null | undefined;
    if (/^[1-6]$/.test(key)) mark = Number(key);
    else if (key === "e") mark = "excused";
    else if (key === "b" && row) {
      event.preventDefault();
      const items = this.contentEl.querySelectorAll<HTMLElement>(".classbinder-entry-row");
      items[this.focusIndex]?.querySelector<HTMLElement>(".classbinder-remark-button")?.click();
      return;
    }
    else if (key === "delete" || key === "backspace") mark = null;
    if (mark !== undefined && row) {
      event.preventDefault();
      void this.setMark(row, lesson, mark, mark !== null);
      return;
    }
    if (key === "arrowdown" || key === "arrowup") {
      event.preventDefault();
      this.focusIndex = Math.max(0, Math.min(rows.length - 1, this.focusIndex + (key === "arrowdown" ? 1 : -1)));
      const list = this.contentEl.querySelector<HTMLElement>(".classbinder-entry-list");
      list?.querySelector(".is-focused")?.removeClass("is-focused");
      list?.querySelectorAll<HTMLElement>(".classbinder-entry-row")[this.focusIndex]?.addClass("is-focused");
      if (list) this.focusLessonRow(list);
    } else if (key === "escape") {
      this.leaveMode();
    }
  }
}

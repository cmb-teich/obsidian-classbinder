import type ClassbinderPlugin from "./main.js";
import type { AdminState } from "./admin-view.js";
import type { ConversationData } from "./conversation.js";
import type { DataSheet } from "./data-sheet.js";
import { CONVERSATION_VIEW } from "./conversation-view.js";
import { ItemView, Notice, type WorkspaceLeaf } from "obsidian";
import { applyChanges, type FileChange } from "./changes.js";
import { buildTable, type Sort, type Table } from "./table-model.js";
import { classesOf, firstClassOf, PARTICIPATION, subjectsOf, termsOf, currentTerm } from "./grade-book.js";
import { conversation, exportDataSheets, openPrint, previewDataSheet } from "./view-print.js";
import { dailySnapshot } from "./backup.js";
import { displayName, parseKeyFilePeople, shownName, sortName, type Person } from "./key-file.js";
import { entriesSchema, resolveProfile, type Category, type Course, type Entries } from "../../src/core/index.js";
import { isTyping, json, today } from "./view-helpers.js";
import { loadClasses, loadCourse, loadStore, StoreError, type AdminClass, type CourseData, type StoreData } from "./store.js";
import { MIGRATION_NOTICE_MS, migrateStoreIfNeeded } from "./migrate-store.js";
import { onLessonKey, renderLesson } from "./view-lesson.js";
import { parentPage, type AdminPage } from "./admin-areas.js";
import { type PrintWhat } from "./view-export.js";
import { renderAdminSection, renderFirstStep, renderNoCourses, renderSetup, startAdmin } from "./view-start.js";
import { renderAssessment, startAssessment } from "./view-assessment.js";
import { renderError, renderMessage, renderStatus } from "./view-widgets.js";
import { renderNotesSection, takeOverOldNotes, writeNote, writeStudentNote } from "./view-notes.js";
import { renderPanel } from "./view-panel.js";
import { renderStats } from "./view-stats.js";
import { renderTabBar, renderToolbar } from "./view-toolbar.js";
import { renderTable } from "./view-table.js";
import { storeState, type StoreState } from "./store-setup.js";
import { text, Mode, UndoStep } from "./view-shared.js";

export const VIEW_TYPE = "classbinder-grades";

export class GradesView extends ItemView {
  ready: Promise<void>;
  markReady!: () => void;
  store: StoreData | null = null;
  /** Whether the store folder holds a store; anything else shows the first-start page. */
  setupState: StoreState | null = null;
  data: CourseData | null = null;
  error: string | null = null;
  /** What the screen shows: the name, with the nickname in brackets where there is one. Shown only while names are. */
  names = new Map<string, string>();
  /** The official names only, for the grade sheets and as the base of printed lists. */
  officialNames = new Map<string, string>();
  people = new Map<string, Person>();
  sortKeys = new Map<string, string>();
  mode: Mode = { kind: "table" };
  readonly adminState: AdminState = { page: "class", className: null, tab: "students" };
  adminClasses: AdminClass[] = [];
  /** Classes put into the archive: still there to look at, never the one a choice falls back to. */
  archivedClasses: ReadonlySet<string> = new Set();
  /** The classes with their students, for the tab "Notizen". */
  notesClasses: AdminClass[] = [];
  selectedId: string | null = null;
  sort: Sort = { column: "name", ascending: true };
  /** Detail columns per category, by course and category; unset: open when there is more than one assessment. */
  readonly expanded = new Map<string, boolean>();
  onlyHints = false;
  focusIndex = 0;
  restoreRowFocus = false;
  undoSteps: UndoStep[] = [];
  /** reveal: a file the status can show in Finder or Explorer (an exported PDF). */
  status: { message: string; canUndo: boolean; reveal?: string } | null = null;
  results = new Map<string, string>();

  constructor(leaf: WorkspaceLeaf, readonly plugin: ClassbinderPlugin) {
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
      if (migration.migrated) new Notice(text.migration.done(migration.backup!), MIGRATION_NOTICE_MS);
      this.store = await loadStore(this.plugin.files, storeFolder);
      await this.backUpOncePerDay();
      const keyContent = keyFile === "" ? null : await this.plugin.files.read(keyFile);
      this.people = keyContent === null ? new Map<string, Person>() : parseKeyFilePeople(keyContent);
      this.names = new Map([...this.people].map(([id, p]) => [id, shownName(p)]));
      this.officialNames = new Map([...this.people].map(([id, p]) => [id, displayName(p)]));
      this.sortKeys = new Map([...this.people].map(([id, p]) => [id, sortName(p)]));
      const classes = await loadClasses(this.plugin.files, storeFolder, this.store.courses);
      this.archivedClasses = new Set(classes.filter((c) => c.info?.isArchived).map((c) => c.name));
      await this.loadSelectedCourse();
      if (this.mode.kind === "admin") this.adminClasses = classes;
      this.error = null;
      void takeOverOldNotes(this);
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

  isEditingSettings(): boolean {
    const active = activeDocument.activeElement;
    return this.mode.kind === "admin" && active !== null && active.instanceOf(HTMLElement) && this.contentEl.contains(active) && ["INPUT", "TEXTAREA"].includes(active.tagName) && active.closest(".classbinder-settings-panel") !== null;
  }

  /** The daily snapshot of the store; a failure is reported but does not stop the view. */
  async backUpOncePerDay(): Promise<void> {
    try {
      await dailySnapshot(this.plugin.files, this.store!.root, today());
    } catch (error) {
      new Notice(text.backup.failed(error instanceof Error ? error.message : String(error)));
    }
  }

  async loadSelectedCourse(): Promise<void> {
    const courses = this.store!.courses;
    const { lastClass, lastCourse, lastTerm } = this.plugin.settings;
    const terms = termsOf(courses);
    const term = terms.includes(lastTerm) ? lastTerm : currentTerm(terms, today());
    const className = classesOf(courses, term).includes(lastClass) ? lastClass : firstClassOf(courses, term, this.archivedClasses);
    const subjects = subjectsOf(courses, className, term);
    const course = subjects.find((c) => c.id === lastCourse) ?? subjects[0];
    this.data = course ? await loadCourse(this.plugin.files, this.store!, course.id) : null;
    if (course) await this.remember(course);
  }

  async remember(course: Course): Promise<void> {
    const settings = this.plugin.settings;
    if (settings.lastClass === course.className && settings.lastCourse === course.id && settings.lastTerm === course.term) return;
    settings.lastTerm = course.term;
    settings.lastClass = course.className;
    settings.lastCourse = course.id;
    await this.plugin.saveData(settings);
  }

  async selectCourse(course: Course | undefined): Promise<void> {
    if (!course || !this.store) return;
    this.selectedId = null;
    this.onlyHints = false;
    this.mode = { kind: "table" };
    this.undoSteps = [];
    this.status = null;
    await this.remember(course);
    await this.reloadCourse();
  }

  async reloadCourse(): Promise<void> {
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
  get isReadOnly(): boolean {
    return this.data !== null && this.plugin.settings.closedTerms.includes(this.data.course.term);
  }

  async write(changes: FileChange[], status: string): Promise<void> {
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
  async reloadAfter(paths: string[]): Promise<void> {
    const touchesStore = this.mode.kind === "admin" || paths.some((p) => p === `${this.store?.root}/settings.json`);
    if (touchesStore) await this.reloadKeepingStatus();
    else await this.reloadCourse();
  }

  /** Classes, names and register change in the administration, so everything is read again. */
  async reloadKeepingStatus(): Promise<void> {
    const status = this.status;
    await this.reload(false);
    this.status = status;
    this.render();
  }

  async undo(): Promise<void> {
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

  async setTermClosed(term: string, isClosed: boolean): Promise<void> {
    const settings = this.plugin.settings;
    settings.closedTerms = isClosed ? [...new Set([...settings.closedTerms, term])] : settings.closedTerms.filter((t) => t !== term);
    await this.plugin.saveData(settings);
    this.status = { message: isClosed ? text.termClosed(text.term(term)) : text.termOpened(text.term(term)), canUndo: false };
    this.render();
  }

  async saveEntries(entries: Entries, status: string): Promise<void> {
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

  takingOver = false;

  startStats(): void {
    this.mode = { kind: "stats" };
    this.status = null;
    this.render();
  }

  toggleNames(): void {
    this.plugin.settings.showNames = !this.plugin.settings.showNames;
    void this.plugin.saveData(this.plugin.settings);
    this.render();
  }

  lessonCategory(): Category | undefined {
    if (!this.data || !this.store) return undefined;
    const { categories } = resolveProfile(this.store.settings, this.data.course, "", this.store.gradeKeys).profile;
    const gradeCategories = categories.filter((c) => c.scale === "grade" && c.isActive);
    return gradeCategories.find((c) => c.id === PARTICIPATION) ?? gradeCategories[0];
  }

  // ── Rendering ──────────────────────────────────────────────────────────────

  table(): Table | null {
    if (!this.store || !this.data) return null;
    return buildTable(this.store, this.data, this.names, this.plugin.settings.showNames, this.sortKeys);
  }

  render(): void {
    this.renderPage();
    // An open conversation page follows every change here: grades, course, names shown or hidden.
    for (const leaf of this.app.workspace.getLeavesOfType(CONVERSATION_VIEW)) (leaf.view as { render?: () => void }).render?.();
  }

  renderPage(): void {
    const root = this.contentEl;
    root.empty();
    // Grading a lesson and entering an assessment are focused tasks of their own; they bring their own bar.
    const isTask = this.mode.kind === "lesson" || this.mode.kind === "assessment";
    const page = isTask ? root : renderTabBar(this, root);
    if (this.mode.kind === "admin") return renderAdminSection(this, page);
    if (this.error !== null) return renderError(this, page, this.error);
    if (this.setupState !== null && this.setupState !== "store") return renderSetup(this, page, this.setupState);
    const table = this.table();
    if (this.store && !this.data) return renderNoCourses(this, page);
    if (!this.store) return renderFirstStep(this, page.createDiv({ cls: "classbinder-message" }), { kind: "create-store" });
    if (!this.data || !table) return renderMessage(this, page, text.noCourses);
    if (this.mode.kind === "notes") return renderNotesSection(this, page);
    if (this.mode.kind === "lesson") return renderLesson(this, page, table, this.mode.date, this.mode.category);
    if (this.mode.kind === "assessment") return renderAssessment(this, page, table, this.mode.setup);
    if (this.mode.kind === "stats") return renderStats(this, page, table);
    renderToolbar(this, page, table);
    const body = page.createDiv({ cls: "classbinder-body" });
    renderTable(this, body, table);
    const selected = table.rows.find((r) => r.studentId === this.selectedId);
    if (selected) {
      body.addClass("has-panel");
      renderPanel(this, body, selected);
    }
    renderStatus(this, page);
  }

  // ── Notes ──────────────────────────────────────────────────────────────────

  // ── Evaluation ─────────────────────────────────────────────────────────────

  courseName(): string {
    const { course } = this.data!;
    return `${course.className} ${course.subject}`;
  }

  // ── Side panel ─────────────────────────────────────────────────────────────

  // ── Data sheets (PDF) ──────────────────────────────────────────────────────


  // ── Grading a lesson ───────────────────────────────────────────────────────

  /** Esc: from an administration sub page back to its area, otherwise out of the mode. */
  escape(): void {
    const parent = this.mode.kind === "admin" ? parentPage(this.adminState.page) : null;
    if (!parent) return this.leaveMode();
    this.adminState.page = parent;
    this.render();
  }

  leaveMode(): void {
    this.mode = { kind: "table" };
    this.status = null;
    this.render();
  }

  // ── Adding an assessment ───────────────────────────────────────────────────

  // ── Keyboard ───────────────────────────────────────────────────────────────

  onKeyDown(event: KeyboardEvent): void {
    const isUndo = (event.metaKey || event.ctrlKey) && !event.shiftKey && event.key.toLowerCase() === "z";
    if (isUndo && !isTyping(event.target) && this.undoSteps.length > 0) {
      event.preventDefault();
      void this.undo();
      return;
    }
    if (this.mode.kind === "lesson") onLessonKey(this, event);
    else if (event.key === "Escape" && (this.mode.kind === "assessment" || this.mode.kind === "stats" || this.mode.kind === "admin") && !isTyping(event.target)) this.escape();
  }

  // The entry points of the commands and of the other views; the work lives in the view-*.ts modules.
  startAdmin(page?: AdminPage): Promise<void> {
    return startAdmin(this, page);
  }

  startAssessment(preselected?: string, studentId?: string, slotLabel?: string): void {
    startAssessment(this, preselected, studentId, slotLabel);
  }

  writeNote(): Promise<void> {
    return writeNote(this);
  }

  writeStudentNote(studentId: string): void {
    writeStudentNote(this, studentId);
  }

  openPrint(what: PrintWhat, studentId: string | null = null): void {
    openPrint(this, what, studentId);
  }

  exportDataSheets(studentId: string | null): void {
    exportDataSheets(this, studentId);
  }

  exportSheet(studentId: string): void {
    exportDataSheets(this, studentId);
  }

  previewSheet(): DataSheet | null {
    return previewDataSheet(this);
  }

  conversation(): ConversationData | null {
    return conversation(this);
  }
}


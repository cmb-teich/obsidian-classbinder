import { ItemView, Menu, Notice, Platform, setIcon, setTooltip, type WorkspaceLeaf } from "obsidian";
import {
  languageInUse,
  explainStudent,
  Fraction,
  formatDecimalString,
  formatFraction,
  formatSetGrade,
  formatNumber,
  gradeForPercent,
  remarksSchema,
  manualGradesSchema,
  entriesSchema,
  messages,
  resolveProfile,
  type Category,
  type Course,
  type Entries,
  type Entry,
  shownDecimal,
  inLanguage,
} from "../../src/core/index.js";
import { renderAdmin, type AdminState, type FileChange } from "./admin-view.js";
import { dailySnapshot } from "./backup.js";
import { buildDataSheet, dataSheetFileName, entryShort, type DataSheet } from "./data-sheet.js";
import { contentsField, parseContents } from "./sheet-contents.js";
import { conversationData, type ConversationData } from "./conversation.js";
import { CONVERSATION_VIEW } from "./conversation-view.js";
import { NoteEditor, type NoteContext } from "./conversation-notes.js";
import { ConfirmModal, FormModal, type FormField } from "./form-modal.js";
import { improvingStudents, setPreviousIncluded } from "./previous-term.js";
import { absoluteFolder, exportFolderFor, folderProblem } from "./export-folder.js";
import { defaultFolders } from "./settings-data.js";
import { FolderSuggest } from "./folder-suggest.js";
import { environment, findTypst, hasTemplate, printPdf, writeDataSheets } from "./pdf-export.js";
import { lookOf } from "./settings-data.js";
import { sheetsHtml } from "./sheet-html.js";
import { clampDates, keyListHtml, listPeople, MAX_DATES, MIN_DATES, OVERVIEW_DATES, participationListFileName, participationListHtml, type ListDisplay } from "./participation-list.js";
import { AssessmentModal, type AssessmentSetup, type Slot } from "./assessment-modal.js";
import { cleanTopic, isAutoKind, TOPIC_MAX, topicOfKind, withTopic } from "./topic.js";
import { CellModal, type CellChanges } from "./cell-modal.js";
import {
  addAssessment,
  addLateResult,
  changeOccasion,
  setOccasionKind,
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
import { displayName, parseKeyFilePeople, sortName, type Person } from "./key-file.js";
import type ClassbinderPlugin from "./main.js";
import { gradeTone, type GradeColors } from "./grade-tone.js";
import { newStoreFiles, storeState, type StoreState } from "./store-setup.js";
import { loadClasses, loadCourse, loadStore, StoreError, type AdminClass, type CourseData, type StoreData } from "./store.js";
import { decimal, renderDistribution, renderLine, renderScale } from "./charts.js";
import { courseScale, inputScalesOf, marksOf, previewOf as resultPreview, rangeOf, resultOf } from "./marks.js";
import { buildStatistics } from "./statistics.js";
import { buildTable, detailLabel, participationTrend, sortRows, type Column, type Detail, type Row, type Sort, type Table } from "./table-model.js";

export const VIEW_TYPE = "classbinder-grades";
const PANEL_ID = "classbinder-panel";
/** Lines left and right of the participation column. */
const SET_APART = "is-set-apart";

const text = messages.plugin;
const GRADES = [1, 2, 3, 4, 5, 6] as const;
const HUNDRED = Fraction.of(100);
const MAX_REASON = 200;

type Mode =
  | { kind: "table" }
  | { kind: "lesson"; date: string; category: Category }
  | { kind: "assessment"; setup: AssessmentSetup }
  | { kind: "stats" }
  | { kind: "admin" };

/** One user action can change several files (entries and manual grades); undo restores all of them. Content null removes a file. */
type UndoStep = { path: string; content: string | null }[];

const pad = (n: number) => String(n).padStart(2, "0");
/** Local calendar day as ISO date; the clock is only read here, never in the core. */
const today = () => {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};
const asDate = (iso: string) => new Date(`${iso}T12:00:00`);
const shownDate = (iso: string) =>
  asDate(iso).toLocaleDateString(messages.format.locale, { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" });
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const shortDate = (iso: string) => asDate(iso).toLocaleDateString(messages.format.locale, { day: "2-digit", month: "2-digit" });
const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
const markText = (mark: Mark) => (typeof mark === "number" ? text.gradeButton(mark) : mark === "excused" ? text.excused : text.notGraded);
const json = (value: unknown) => JSON.stringify(value, null, 2) + "\n";

/** The view "Noten": one course as a table, a side panel per student, and the two entry modes. */
export class GradesView extends ItemView {
  ready: Promise<void>;
  private markReady!: () => void;
  private store: StoreData | null = null;
  /** Whether the store folder holds a store; anything else shows the first-start page. */
  private setupState: StoreState | null = null;
  private data: CourseData | null = null;
  private error: string | null = null;
  private names = new Map<string, string>();
  private people = new Map<string, Person>();
  private sortKeys = new Map<string, string>();
  private mode: Mode = { kind: "table" };
  private readonly adminState: AdminState = { page: "class", className: null, tab: "students" };
  private adminClasses: AdminClass[] = [];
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
  private results = new Map<string, Mark | string>();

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
      this.store = await loadStore(this.plugin.files, storeFolder);
      await this.backUpOncePerDay();
      const keyContent = keyFile === "" ? null : await this.plugin.files.read(keyFile);
      this.people = keyContent === null ? new Map() : parseKeyFilePeople(keyContent);
      this.names = new Map([...this.people].map(([id, p]) => [id, displayName(p)]));
      this.sortKeys = new Map([...this.people].map(([id, p]) => [id, sortName(p)]));
      await this.loadSelectedCourse();
      if (this.mode.kind === "admin") this.adminClasses = await loadClasses(this.plugin.files, storeFolder, this.store.courses);
      this.error = null;
      const problems = this.store.idProblems;
      if (problems.length > 0) {
        this.status = { message: text.idProblems(problems.map((p) => text.idProblem[p.kind](p.studentId, p.where))), canUndo: false };
      }
      if (notify) new Notice(text.reloaded);
    } catch (error) {
      if (!(error instanceof StoreError)) throw error;
      this.error = error.message;
    }
    this.render();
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
    const before = await Promise.all(changes.map(async ({ path }) => ({ path, content: await this.plugin.files.read(path) })));
    this.undoSteps.push(before);
    for (const { path, content } of changes) {
      if (content === null) await this.plugin.files.remove(path);
      else await this.plugin.files.write(path, content);
    }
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

  async startAdmin(): Promise<void> {
    if (!this.store) return void new Notice(text.noCourses);
    this.adminClasses = await loadClasses(this.plugin.files, this.store.root, this.store.courses);
    this.adminState.className ??= this.data?.course.className ?? null;
    this.mode = { kind: "admin" };
    this.status = null;
    this.render();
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
    const { profile } = resolveProfile(this.store.settings, this.data.course, "");
    const lessonId = this.lessonCategory()?.id;
    const categories = profile.categories.filter((c) => c.isActive && c.id !== lessonId);
    if (categories.length === 0) {
      new Notice(text.noAssessmentCategory);
      return;
    }
    new AssessmentModal(this.app, categories, inputScalesOf(courseScale(this.store!, this.data!)), today(), (setup) => {
      this.mode = { kind: "assessment", setup };
      this.results = setup.occasion === null ? new Map() : this.resultsAt(setup);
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
        return { label: d.label, occasion: template ? d.date : null, date: template?.date, scale: template?.scale, max: template?.max, kind: template?.kind ?? "" };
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
    const { categories } = resolveProfile(this.store.settings, this.data.course, "").profile;
    const gradeCategories = categories.filter((c) => c.scale === "grade" && c.isActive);
    return gradeCategories.find((c) => c.id === PARTICIPATION) ?? gradeCategories[0];
  }

  // ── Rendering ──────────────────────────────────────────────────────────────

  private table(): Table | null {
    if (!this.store || !this.data) return null;
    return buildTable(this.store, this.data, this.names, this.plugin.settings.showNames, this.sortKeys);
  }

  async onClose(): Promise<void> {
    await NoteEditor.flushAll();
  }

  private render(): void {
    void NoteEditor.flushAll();
    this.renderPage();
    // An open conversation page follows every change here: grades, course, names shown or hidden.
    for (const leaf of this.app.workspace.getLeavesOfType(CONVERSATION_VIEW)) (leaf.view as { render?: () => void }).render?.();
  }

  private renderPage(): void {
    const root = this.contentEl;
    root.empty();
    if (this.error !== null) return this.renderError(root, this.error);
    if (this.setupState !== null && this.setupState !== "store") return this.renderSetup(root, this.setupState);
    if (this.mode.kind === "admin" && this.store) {
      this.renderAdminSection(root);
      return;
    }
    const table = this.table();
    if (this.store && !this.data) return this.renderNoCourses(root);
    if (!this.store || !this.data || !table) return this.renderMessage(root, text.noCourses);
    if (this.mode.kind === "lesson") return this.renderLesson(root, table, this.mode.date, this.mode.category);
    if (this.mode.kind === "assessment") return this.renderAssessment(root, table, this.mode.setup);
    if (this.mode.kind === "stats") return this.renderStats(root, table);
    this.renderToolbar(root, table);
    const body = root.createDiv({ cls: "classbinder-body" });
    this.renderTable(body, table);
    const selected = table.rows.find((r) => r.studentId === this.selectedId);
    if (selected) this.renderPanel(body, selected);
    this.renderStatus(root);
  }

  // ── Evaluation ─────────────────────────────────────────────────────────────

  private renderAdminSection(root: HTMLElement): void {
    renderAdmin(root, {
      app: this.app,
      store: this.store!,
      classes: this.adminClasses,
      names: this.names,
      people: this.people,
      showNames: this.plugin.settings.showNames,
      keyFile: this.plugin.settings.keyFile,
      // Without any course yet the admin offers the term of today (first start).
      term: this.data?.course.term ?? (currentTerm(termsOf(this.store!.courses), today()) || termOfDate(today())),
      today: today(),
      state: this.adminState,
      shownDate: (iso) => asDate(iso).toLocaleDateString(messages.format.locale, { day: "2-digit", month: "2-digit", year: "numeric" }),
      write: (changes, status) => this.write(changes, status),
      courseResult: async (courseId) => (await loadCourse(this.plugin.files, this.store!, courseId)).result,
      files: this.plugin.files,
      rerender: () => this.render(),
      leave: () => this.leaveMode(),
      button: (parent, options) => this.button(parent, options),
    });
    this.renderStatus(root);
  }

  private renderStats(root: HTMLElement, table: Table): void {
    const bar = root.createDiv({ cls: "classbinder-toolbar" });
    bar.createEl("h3", { cls: "classbinder-mode-title", text: `${this.courseName()} · ${text.statsTitle}` });
    const actions = bar.createDiv({ cls: "classbinder-actions" });
    this.viewSwitch(actions, "stats");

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
    renderScale(card(text.categoriesTitle), stats.categories.map((c) => ({ label: c.name, value: c.mean })), undefined, table.scale);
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
        const topic = topicOfKind(a.kind);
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
    this.button(buttons, { label: text.setup.otherFolder, icon: "settings", onClick: () => this.openSettings() });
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
    box.createEl("p", { text: text.noCourses });
    this.button(box, { label: text.admin.open, icon: "users", cta: true, onClick: () => void this.startAdmin() });
    this.renderStatus(root);
  }

  private openSettings(): void {
    const setting = (this.app as unknown as { setting?: { open(): void; openTabById(id: string): void } }).setting;
    setting?.open();
    setting?.openTabById(this.plugin.manifest.id);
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
    if (options.iconOnly) {
      el.addClass("clickable-icon");
      el.setAttr("aria-label", options.label);
    } else {
      el.createSpan({ cls: options.collapse ? "classbinder-button-label" : "", text: options.label });
    }
    if (options.pressed !== undefined) el.setAttr("aria-pressed", String(options.pressed));
    if (options.tooltip || options.iconOnly || options.collapse) setTooltip(el, options.tooltip ?? options.label);
    el.addEventListener("click", options.onClick);
    return el;
  }

  /** A choice whose label is read out but not shown: the value says what it is ("1. Hj. 26/27 · CZ24 · IF"). */
  private select(parent: HTMLElement, label: string, options: [string, string][], value: string, onChange: (value: string) => void, long?: (key: string) => string): void {
    const wrap = parent.createEl("label", { cls: "classbinder-select" });
    wrap.createSpan({ cls: "classbinder-sr-only", text: label });
    const el = wrap.createEl("select", { cls: "dropdown" });
    for (const [key, name] of options) el.createEl("option", { value: key, text: name, attr: long ? { title: long(key) } : {} });
    el.value = value;
    if (long) setTooltip(el, `${label}: ${long(value)}`);
    el.addEventListener("change", () => onChange(el.value));
  }

  /** Table and evaluation as two views of the same course. */
  private viewSwitch(parent: HTMLElement, current: "table" | "stats"): HTMLElement {
    const group = parent.createDiv({ cls: "classbinder-segmented", attr: { role: "group", "aria-label": text.viewSwitch } });
    this.button(group, { label: text.tableView, icon: "table", pressed: current === "table", collapse: "early", onClick: () => current === "stats" && this.leaveMode() });
    this.button(group, { label: text.statsButton, icon: "bar-chart-3", pressed: current === "stats", collapse: "early", onClick: () => current === "table" && this.startStats() });
    return group;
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
      this.button(actions, { label: text.addAssessment, icon: "plus", collapse: "late", onClick: () => this.startAssessment() }).addClass("classbinder-overflow");
    }
    this.viewSwitch(actions, "table").addClass("classbinder-overflow");
    const showNames = this.plugin.settings.showNames;
    const hasNames = this.names.size > 0;
    const names = this.button(actions, {
      label: showNames ? text.hideNames : text.showNames,
      icon: showNames ? "eye-off" : "eye",
      iconOnly: true,
      tooltip: hasNames ? undefined : text.noKeyFile,
      onClick: () => this.toggleNames(),
    });
    names.setAttr("aria-label", showNames ? text.hideNames : text.showNames);
    names.addClass("classbinder-overflow");
    if (!hasNames) names.disabled = true;
    // In a very narrow view these three move into the ··· menu.
    const hidden = (el: HTMLElement | null) => el !== null && getComputedStyle(el).display === "none";
    this.button(actions, {
      label: text.more,
      icon: "more-horizontal",
      iconOnly: true,
      onClick: (event) => {
        const menu = new Menu();
        if (hidden(actions.querySelector(".classbinder-overflow"))) {
          if (!this.isReadOnly) menu.addItem((i) => i.setTitle(text.addAssessment).setIcon("plus").onClick(() => this.startAssessment()));
          menu.addItem((i) => i.setTitle(text.statsButton).setIcon("bar-chart-3").onClick(() => this.startStats()));
          menu.addItem((i) => i.setTitle(showNames ? text.hideNames : text.showNames).setIcon(showNames ? "eye-off" : "eye").setDisabled(!hasNames).onClick(() => this.toggleNames()));
          menu.addSeparator();
        }
        menu.addItem((i) => i.setTitle(text.admin.open).setIcon("users").onClick(() => void this.startAdmin()));
        menu.addItem((i) => i.setTitle(text.pdf.menuCourse).setIcon("file-down").onClick(() => this.exportDataSheets(null)));
        menu.addItem((i) => i.setTitle(text.participationList.menu).setIcon("printer").onClick(() => this.printParticipationList()));
        if (table.previousTerm && !this.isReadOnly) {
          const better = improvingStudents(table.rows).length;
          menu.addItem((i) => i.setTitle(text.previous.includeBetter(better)).setIcon("trending-up").setDisabled(better === 0).onClick(() => void this.includeWhereBetter(table)));
        }
        menu.addSeparator();
        for (const [mode, label] of Object.entries(text.settings.gradeColorModes) as [GradeColors, string][]) {
          menu.addItem((i) =>
            i.setTitle(text.gradeColorsMenu(label)).setChecked(this.plugin.settings.gradeColors === mode).onClick(async () => {
              this.plugin.settings.gradeColors = mode;
              await this.plugin.saveData(this.plugin.settings);
              this.render();
            }),
          );
        }
        menu.addSeparator();
        menu.addItem((i) => i.setTitle(text.reload).setIcon("refresh-cw").onClick(() => void this.reload(true)));
        const term = this.data!.course.term;
        menu.addItem((i) =>
          this.isReadOnly
            ? i.setTitle(text.openTerm(text.term(term))).setIcon("unlock").onClick(() => void this.setTermClosed(term, false))
            : i.setTitle(text.closeTerm(text.term(term))).setIcon("lock").onClick(() => void this.setTermClosed(term, true)),
        );
        menu.addItem((i) =>
          i.setTitle(text.openSettings).setIcon("settings").onClick(() => this.openSettings()),
        );
        menu.showAtMouseEvent(event);
      },
    });
  }

  private renderTable(body: HTMLElement, table: Table): void {
    const wrap = body.createDiv({ cls: "classbinder-table-wrap" });
    const rows = sortRows(table.rows, this.sort)
      .filter((r) => !this.onlyHints || r.hints.length > 0);
    if (table.rows.length === 0) {
      const box = wrap.createDiv({ cls: "classbinder-message" });
      box.createEl("p", { text: text.noStudents });
      if (!this.isReadOnly) this.button(box, { label: text.admin.open, icon: "users", cta: true, onClick: () => void this.startAdmin() });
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
    if (table.previousTerm) this.headerCell(head, null, text.columns.previousTerm, table.previousTerm.weight, true);
    this.headerCell(head, "decimal", text.columns.decimal[table.scale.unit], null, true);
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
    return resolveProfile(this.store!.settings, this.data!.course, "").profile.previousTerm.value.toLocaleString(messages.format.locale);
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
    // Open by default, so every single assessment has a header to edit its date or remove it.
    const isOpen = this.expanded.get(this.detailKey(column)) ?? column.details.length > 0;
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
      { key: "topic", label: text.topic, description: text.topicDescription, kind: "text", value: topicOfKind(template.kind) ?? "", placeholder: text.topicPlaceholder },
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
        const named = setOccasionKind(this.data!.entries, at, topic || kept);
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
    const add = createEl("button", { cls: "clickable-icon classbinder-detail-toggle", attr: { type: "button" } });
    setIcon(add, "plus");
    setTooltip(add, text.addMore(column.name));
    add.addEventListener("click", (event) => {
      event.stopPropagation();
      this.startAssessment(column.id);
    });
    th.querySelector(".classbinder-header")?.prepend(add);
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
    this.button(panelActions, { label: text.pdf.panelButton, icon: "file-down", onClick: () => this.exportDataSheets(row.studentId) });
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
      const mean = tr.createEl("td", { cls: "classbinder-number", text: !result?.value ? text.empty : result.isManual ? formatSetGrade(result.value) : formatFraction(result.value) });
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
    line(text.lineMean, student.currentAverage ? formatFraction(student.currentAverage) : text.empty);
    if (student.previousTerm && student.previousTerm.path === "included" && student.total) {
      line(text.linePrevious(student.previousTerm.grade, percent(student.previousTerm.share)), formatFraction(student.total));
    } else if (row.previousTerm) {
      line(text.linePreviousNotIncluded(row.previousTerm.grade), text.empty);
    }
    line(text.lineDecimal[unit], student.decimalGrade === null ? text.empty : `${formatDecimalString(student.decimalGrade)} → ${student.suggestedGrade ?? text.empty}`);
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

  /** Context for the conversation note of one student in the open course; null while names are hidden. */
  noteContext(studentId: string): NoteContext | null {
    if (!this.store || !this.data || !this.plugin.settings.showNames) return null;
    return { files: this.plugin.files, root: this.store.root, studentId, courseId: this.data.course.id, courses: this.store.courses.courses, today, shownDate };
  }

  private renderNote(panel: HTMLElement, row: Row): void {
    panel.createEl("h4", { text: text.notes.title });
    const context = this.noteContext(row.studentId);
    if (context) new NoteEditor(panel.createDiv({ cls: "classbinder-note-box" }), context);
    else panel.createEl("p", { cls: "classbinder-muted", text: text.notes.hidden });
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
  conversation(): ConversationData | null {
    if (!this.store || !this.data) return null;
    return conversationData(this.store, this.data, this.names, this.plugin.settings.showNames);
  }

  exportSheet(studentId: string): void {
    this.exportDataSheets(studentId);
  }

  /** A sheet to note participation by hand; nothing but class, subject, term and the names of today's members. */
  printParticipationList(): void {
    if (!this.store || !this.data) return void new Notice(text.noCourses);
    const env = environment();
    if (!env) return void new Notice(text.pdf.desktopOnly);
    const table = this.table();
    if (!table) return;
    const t = text.participationList;
    const data = this.data;
    const settings = this.plugin.settings;
    const hasNames = this.names.size > 0;
    const peopleFor = (display: ListDisplay) => listPeople(table.rows, data.run.memberships, today(), this.names, this.sortKeys, display);
    if (peopleFor("ids").length === 0) return void new Notice(t.empty);
    const counts = Array.from({ length: MAX_DATES - MIN_DATES + 1 }, (_, i) => MIN_DATES + i);
    const fields: FormField[] = [
      {
        key: "template",
        label: t.template,
        description: [t.templateDescription, t.privacy, ...(hasNames ? [] : [t.idsOnly])].join(" "),
        kind: "select",
        value: "lesson",
        options: [["lesson", t.templates.lesson], ["overview", t.templates.overview], ["key", t.templates.key]],
      },
      {
        key: "display",
        label: t.display,
        description: t.displayDescription,
        kind: "select",
        // As the view is set: hidden names mean codes on the sheet.
        value: settings.showNames && hasNames ? "names" : "ids",
        options: [["names", t.displays.names], ["ids", t.displays.ids]],
        showWhen: { key: "template", value: ["lesson", "overview"] },
      },
      {
        key: "dates",
        label: t.dates,
        description: t.datesDescription,
        kind: "select",
        value: String(OVERVIEW_DATES),
        options: counts.map((n) => [String(n), t.datesOption(n)] as const),
        showWhen: { key: "template", value: "overview" },
      },
      {
        key: "folder",
        label: text.pdf.folder,
        description: text.pdf.folderDescription,
        kind: "text",
        value: settings.exportFolder || defaultFolders(languageInUse()).export,
        placeholder: defaultFolders(languageInUse()).export,
        attach: (input) => new FolderSuggest(this.app, input),
      },
    ];
    new FormModal(this.app, t.title(this.courseName()), fields, t.create, async (v) => {
      const base = (v.folder ?? "").trim().replace(/\/+$/, "") || defaultFolders(languageInUse()).export;
      const problem = folderProblem(base);
      if (problem) return problem;
      const vaultPath = (this.app.vault.adapter as { getBasePath?: () => string }).getBasePath?.() ?? "";
      const folder = absoluteFolder(exportFolderFor(base, data.course.term, data.course.className), vaultPath, env.home);
      const isKey = v.template === "key";
      if (isKey && !hasNames) return t.noNamesForKey;
      const target = env.join(folder, participationListFileName(data.course.className, data.course.subject, data.course.term, isKey ? "key" : "list"));
      const header = { className: data.course.className, subject: data.course.subject, term: text.term(data.course.term) };
      const display: ListDisplay = isKey || v.display === "ids" || !hasNames ? "ids" : "names";
      const people = peopleFor(isKey ? "ids" : display);
      const html = isKey
        ? keyListHtml({ ...header, entries: people.map((p) => ({ studentId: p.studentId, name: p.name })) }, languageInUse())
        : participationListHtml(
            { ...header, names: people.map((p) => p.label), display, ...(v.template === "overview" ? { template: "overview" as const, dates: clampDates(Number(v.dates ?? OVERVIEW_DATES)) } : { template: "lesson" as const, dates: 1 }) },
            languageInUse(),
          );
      try {
        await printPdf(env, html, target);
      } catch (error) {
        return text.pdf.failed(error instanceof Error ? error.message.split("\n")[0]! : String(error));
      }
      const inVault = vaultPath !== "" && target.startsWith(`${vaultPath}/`);
      this.status = { message: t.written(inVault ? target.slice(vaultPath.length + 1) : target), canUndo: false, reveal: target };
      this.render();
      return null;
    }).open();
  }

  exportDataSheets(studentId: string | null): void {
    if (!this.store || !this.data) return void new Notice(text.noCourses);
    const env = environment();
    if (!env) return void new Notice(text.pdf.desktopOnly);
    const settings = this.plugin.settings;
    const fields: FormField[] = [
      // Set once in the plugin settings; asked here only while it is still empty.
      ...(settings.teacherName === "" ? [{ key: "teacher", label: text.pdf.teacher, description: text.pdf.teacherDescription, kind: "text" as const, value: "" }] : []),
      {
        key: "folder",
        label: text.pdf.folder,
        description: text.pdf.folderDescription,
        kind: "text",
        value: settings.exportFolder || defaultFolders(languageInUse()).export,
        placeholder: defaultFolders(languageInUse()).export,
        attach: (input) => new FolderSuggest(this.app, input),
      },
      contentsField(settings.sheetContents),
    ];
    const store = this.store;
    const data = this.data;
    // The grade sheet has its own language (settings, PDF report); grade words stay German.
    const sheetLanguage = this.plugin.settings.sheetLanguage;
    const table = inLanguage(sheetLanguage, () => buildTable(store, data, this.names, true, this.sortKeys));
    const rows = studentId === null ? sortRows(table.rows, { column: "name", ascending: true }) : table.rows.filter((r) => r.studentId === studentId);
    const title = studentId === null ? text.pdf.titleCourse(this.courseName(), rows.length) : text.pdf.titleStudent(rows[0]?.label ?? studentId);
    new FormModal(this.app, title, fields, text.pdf.create, async (v) => {
      const teacher = settings.teacherName || (v.teacher ?? "").trim();
      if (teacher === "") return text.pdf.teacherMissing;
      const base = (v.folder ?? "").trim().replace(/\/+$/, "") || defaultFolders(languageInUse()).export;
      const problem = folderProblem(base);
      if (problem) return problem;
      const vaultPath = (this.app.vault.adapter as { getBasePath?: () => string }).getBasePath?.() ?? "";
      const folder = absoluteFolder(exportFolderFor(base, data.course.term, data.course.className), vaultPath, env.home);
      settings.teacherName = teacher;
      settings.exportFolder = base;
      await this.plugin.saveData(settings);
      const options = { teacher, exportDate: today(), contents: parseContents(v.contents ?? ""), courseAverage: table.averages.decimal };
      const sheets = inLanguage(sheetLanguage, () => rows.map((row) => buildDataSheet(store, data, row, options)));
      const name = studentId === null ? null : (rows[0]?.label ?? studentId);
      const target = env.join(folder, dataSheetFileName(data.course.className, data.course.subject, data.course.term, name));
      // Inside the vault the short vault path is enough; outside it the full path.
      const done = () => {
        const inVault = vaultPath !== "" && target.startsWith(`${vaultPath}/`);
        this.status = { message: text.pdf.written(sheets.length, inVault ? target.slice(vaultPath.length + 1) : target), canUndo: false, reveal: target };
        this.render();
      };
      const standard = async () => {
        await printPdf(env, inLanguage(sheetLanguage, () => sheetsHtml(sheets, lookOf(settings), sheetLanguage)), target);
        done();
      };
      const reason = (error: unknown) => (error instanceof Error ? error.message.split("\n")[0]! : String(error));
      if (settings.templateFolder === "") {
        try {
          await standard();
        } catch (error) {
          return text.pdf.failed(reason(error));
        }
        return null;
      }
      // An own template that does not work is named, and the standard PDF offered, never taken silently.
      let typstProblem: string | null = !findTypst(env, settings.typstPath) ? text.pdf.typstMissing : !hasTemplate(env, settings.templateFolder) ? text.pdf.templateMissing : null;
      if (!typstProblem) {
        try {
          await writeDataSheets(env, { typstPath: settings.typstPath, templateFolder: settings.templateFolder, school: settings.schoolName, language: sheetLanguage }, sheets, target);
          done();
          return null;
        } catch (error) {
          typstProblem = text.pdf.templateProblem(reason(error));
        }
      }
      new ConfirmModal(this.app, text.pdf.templateTitle, [typstProblem, text.pdf.templateOffer], text.pdf.useStandard, async () => {
        try {
          await standard();
        } catch (error) {
          new Notice(text.pdf.failed(reason(error)), 10000);
        }
      }).open();
      return null;
    }).open();
  }

  /** The standard sheet of the first row, for the preview in the settings; the name is replaced. */
  previewSheet(): DataSheet | null {
    if (!this.store || !this.data) return null;
    const store = this.store;
    const data = this.data;
    const settings = this.plugin.settings;
    return inLanguage(settings.sheetLanguage, () => {
      const table = buildTable(store, data, new Map(), true, this.sortKeys);
      const row = table.rows[0];
      if (!row) return null;
      const sheet = buildDataSheet(store, data, row, { teacher: settings.teacherName || text.pdf.teacher, exportDate: today(), contents: settings.sheetContents, courseAverage: table.averages.decimal });
      return { ...sheet, name: messages.plugin.settings.previewName };
    });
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
    if (Platform.isDesktopApp) this.button(actions, { label: text.participationList.lessonButton, icon: "printer", onClick: () => this.printParticipationList() });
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
      const group = item.createDiv({ cls: "classbinder-mark-group", attr: { role: "radiogroup", "aria-labelledby": nameId } });
      const current = marks.get(row.studentId);
      // No entry means "not graded": the default for everyone, no button needed.
      const hasGrade = typeof current === "number";
      for (const mark of GRADES) {
        const isChosen = current === mark;
        const button = group.createEl("button", {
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
          if (!(sibling instanceof HTMLElement)) return;
          button.setAttr("tabindex", "-1");
          sibling.setAttr("tabindex", "0");
          sibling.focus();
        });
      }
      const state = item.createDiv({ cls: "classbinder-mark-state" });
      if (current === "excused") state.createSpan({ cls: "classbinder-badge", text: text.excusedMark });
      const more = state.createEl("button", { cls: "clickable-icon classbinder-row-menu", attr: { type: "button", "aria-label": text.rowMenu(row.label), tabindex: "-1" } });
      setIcon(more, "more-horizontal");
      more.addEventListener("click", (event) => {
        this.focusIndex = index;
        const menu = new Menu();
        menu.addItem((i) =>
          i.setTitle(current === "excused" ? text.unmarkExcused : text.markExcused).setIcon("calendar-x")
            .onClick(() => void this.setMark(row, lesson, current === "excused" ? null : "excused", false)),
        );
        if (current !== undefined) menu.addItem((i) => i.setTitle(text.removeMark).setIcon("eraser").onClick(() => void this.setMark(row, lesson, null, false)));
        menu.showAtMouseEvent(event);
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
    root.createDiv({ cls: "classbinder-help classbinder-muted", text: text.lessonHelp(Platform.isMacOS) });
    this.renderStatus(root);
    window.setTimeout(() => this.focusLessonRow(list), 0);
  }

  private lessonRemark(item: HTMLElement, row: Row, date: string, current: string, index: number): void {
    const cell = item.createDiv({ cls: "classbinder-remark-cell" });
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
      await this.saveEntries(setOccasionKind(setOccasionResults(this.data!.entries, at, results), at, setup.kind), `${setup.label}: ${text.saved(results.size)}`);
      return;
    }
    const entries = addAssessment(this.data!.entries, {
      courseId: this.data!.course.id,
      categoryId: setup.categoryId,
      kind: setup.kind || undefined,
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
    else if (event.key === "Escape" && (this.mode.kind === "assessment" || this.mode.kind === "stats" || this.mode.kind === "admin") && !isTyping(event.target)) this.leaveMode();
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

import type { AdminClass, StoreData } from "./store.js";
import type { CourseResult } from "../../src/core/index.js";
import type { FileAccess } from "./file-access.js";
import type { FileChange } from "./changes.js";
import type { PendingDialog } from "./next-step.js";
import type { Person } from "./key-file.js";
import type { SettingsPanels } from "./settings-panels.js";
import { Setting, setIcon, type App } from "obsidian";
import { actionButton, backBar, group, groupNote, navRow, pageHead, styleButton } from "./admin-rows.js";
import { addClass } from "./admin-class-forms.js";
import { addStudentsForm, renderClass } from "./admin-classes.js";
import { areaOfPage, areasFor, firstPageOf, pageWhenAvailable, parentPage, type AdminArea, type AdminPage } from "./admin-areas.js";
import { assignSubjectForm, catalogForm, renderSubjectGroup, showPage } from "./admin-subjects.js";
import { renderBackups } from "./admin-backups.js";
import { renderLabelGroup } from "./admin-labels.js";
import { renderKeyGroups } from "./admin-keys.js";
import { renderWeightGroups } from "./admin-weights.js";
import { termsOf } from "./grade-book.js";
import { text, admin } from "./admin-shared.js";

const MANUAL_URL = "https://github.com/niklasteich/obsidian-classbinder/blob/main/docs/handbuch/README.md";

const PRIVACY_URL = "https://github.com/niklasteich/obsidian-classbinder/blob/main/docs/datenschutz.md";

const ISSUES_URL = "https://github.com/niklasteich/obsidian-classbinder/issues/new/choose";

export interface AdminState {
  /** A class, or one of the pages of the other areas. */
  page: AdminPage;
  className: string | null;
  tab: "students" | "subjects";
  /** A dialog to open once the page is drawn (set by the first steps of an empty start), then cleared. */
  then?: PendingDialog;
}

export interface AdminContext {
  app: App;
  store: StoreData;
  classes: AdminClass[];
  names: ReadonlyMap<string, string>;
  /** Last and first name and e-mail from the key file (personal data, never in the store). */
  people: ReadonlyMap<string, Person>;
  showNames: boolean;
  keyFile: string;
  /** The folder of the notes (a setting of the plugin). */
  notesFolder: string;
  term: string;
  /** Terms that are closed: their subjects keep the version of a grading key their grades were given with. */
  closedTerms: readonly string[];
  today: string;
  state: AdminState;
  shownDate: (iso: string) => string;
  write: (changes: FileChange[], status: string) => Promise<void>;
  /** Calculated result of a course, for taking its final grades into the next term. */
  courseResult: (courseId: string) => Promise<CourseResult>;
  /** For moving the files of a removed subject and for the backups. */
  files: FileAccess;
  rerender: () => void;
  button: (
    parent: HTMLElement,
    options: { label: string; icon?: string; cta?: boolean; iconOnly?: boolean; pressed?: boolean; tooltip?: string; onClick: (event: MouseEvent) => void },
  ) => HTMLButtonElement;
}

/** What every page of the administration needs, also without a data store. */
export interface AdminShell {
  state: AdminState;
  panels: SettingsPanels;
  version: string;
  reload: () => void;
  rerender: () => void;
  /** Offered next to the hint while the folder holds no data store yet. */
  createStore?: () => void;
  closedTerms: readonly string[];
  setTermClosed: (term: string, isClosed: boolean) => void;
}

const AREA_ICONS: Record<AdminArea, string> = { grades: "sliders-horizontal", subjects: "book-open", classes: "users", print: "printer", data: "database", backup: "archive-restore", about: "info" };

/** The administration: the areas in a list on the left; each area is a page of groups, and a row can open a sub page. ctx is null without a data store. */
export function renderAdmin(root: HTMLElement, shell: AdminShell, ctx: AdminContext | null): void {
  const { state } = shell;
  state.page = pageWhenAvailable(state.page, ctx !== null);
  const area = areaOfPage(state.page);
  const layout = root.createDiv({ cls: "classbinder-admin" });
  renderAreaList(layout, shell, area, ctx !== null);
  const content = layout.createDiv({ cls: "classbinder-admin-content" });
  if (!ctx) {
    const hint = content.createDiv({ cls: "classbinder-admin-hint-line" });
    hint.createSpan({ cls: "classbinder-muted", text: admin.setupHint });
    if (shell.createStore) {
      const create = shell.createStore;
      actionButton(hint, { label: text.setup.create, icon: "plus", isPrimary: true, onClick: () => create() });
    }
  }
  const main = content.createDiv({ cls: "classbinder-admin-main" });
  const parent = parentPage(state.page);
  if (parent) {
    backBar(main, admin.areas[area], () => {
      state.page = parent;
      shell.rerender();
    });
  }
  const draw = (): void => {
    switch (state.page) {
      case "classes":
        return renderClasses(main, shell, ctx!);
      case "grades":
        return renderGrades(main, shell, ctx!);
      case "subjects":
        return renderSubjectsPage(main, ctx!);
      case "backup":
        return void renderBackups(main, ctx!);
      case "print":
        return renderPrint(main, shell);
      case "data":
        return renderData(main, shell, ctx);
      case "about":
        return renderAbout(main, shell);
      default: {
        const selected = ctx!.classes.find((c) => c.name === state.className);
        if (!selected) return renderClasses(main, shell, ctx!);
        renderClass(main, ctx!, selected);
      }
    }
  };
  draw();
  if (ctx) openPendingDialog(ctx);
}

/** The first steps of an empty start lead here with a dialog to open: it opens once, after the page is drawn. */
function openPendingDialog(ctx: AdminContext): void {
  const pending = ctx.state.then;
  if (!pending) return;
  delete ctx.state.then;
  const c = ctx.classes.find((x) => x.name === ctx.state.className);
  switch (pending) {
    case "add-class":
      return addClass(ctx);
    case "add-catalog-subject":
      return catalogForm(ctx, null);
    case "assign-subject":
      if (c?.info && ctx.store.subjects.subjects.length > 0) assignSubjectForm(ctx, c);
      return;
    case "add-students":
      if (c) addStudentsForm(ctx, c);
  }
}

/** The areas, like the pages of Obsidian's own settings: a list on the left (a select in a narrow view), apart from the tab bar. */
function renderAreaList(parent: HTMLElement, shell: AdminShell, current: AdminArea, hasStore: boolean): void {
  const areas = areasFor(hasStore);
  const open = (area: AdminArea) => {
    // The current area again leads back to its top page.
    if (area === current && shell.state.page === firstPageOf(area)) return;
    shell.state.page = firstPageOf(area);
    shell.rerender();
  };
  const nav = parent.createEl("nav", { cls: "classbinder-admin-nav", attr: { "aria-label": admin.areasLabel } });
  const select = nav.createEl("select", { cls: "dropdown classbinder-admin-select", attr: { "aria-label": admin.areasLabel } });
  for (const area of areas) select.createEl("option", { value: area, text: admin.areas[area] }).selected = area === current;
  select.addEventListener("change", () => open(select.value as AdminArea));
  const list = nav.createEl("ul");
  for (const area of areas) {
    const b = list.createEl("li").createEl("button", { cls: "classbinder-admin-class classbinder-admin-page", attr: { type: "button", "aria-current": String(area === current) } });
    setIcon(b.createSpan({ cls: "classbinder-admin-page-icon" }), AREA_ICONS[area]);
    b.createSpan({ text: admin.areas[area] });
    b.addEventListener("click", () => open(area));
  }
}

// ── Classes (top page) ─────────────────────────────────────────────────────

export function renderClasses(main: HTMLElement, shell: AdminShell, ctx: AdminContext): void {
  pageHead(main, admin.areas.classes, admin.classesDescription);
  const open = (name: string) => {
    ctx.state.className = name;
    showPage(ctx, "class");
  };
  const box = group(main, admin.classesHeading, { label: admin.addClass, icon: "plus", isPrimary: true, onClick: () => addClass(ctx) });
  const rows = (box: HTMLElement, classes: AdminClass[]) => {
    for (const c of classes) {
      const active = c.members.filter((m) => m.to === undefined).length;
      const subjects = [...new Set(ctx.store.courses.courses.filter((x) => x.className === c.name && x.term === ctx.term).map((x) => x.subject))].sort((a, b) => a.localeCompare(b, "de"));
      navRow(box, {
        name: c.name,
        desc: [text.studentCount(active), ...(subjects.length > 0 ? [subjects.join(", ")] : [])].join(" · "),
        onOpen: () => open(c.name),
      });
    }
  };
  rows(box, ctx.classes.filter((c) => !c.info?.isArchived));
  if (ctx.classes.length === 0) groupNote(box, admin.noClasses);
  // Archived classes wait in a closed section, so the list of the classes in use stays short.
  const archived = ctx.classes.filter((c) => c.info?.isArchived);
  if (archived.length > 0) {
    const section = main.createEl("details", { cls: "classbinder-archive" });
    section.createEl("summary", { text: admin.archivedGroup(archived.length) });
    rows(section.createDiv({ cls: "classbinder-group-box" }), archived);
  }

  const terms = [...new Set([ctx.term, ...termsOf(ctx.store.courses)].filter((t) => t !== ""))].sort().reverse();
  if (terms.length === 0) return;
  const termBox = group(main, admin.termGroup);
  for (const term of terms) {
    const isClosed = shell.closedTerms.includes(term);
    new Setting(termBox)
      .setName(text.term(term))
      .setDesc(admin.termRowDescription)
      .addToggle((toggle) => toggle.setValue(isClosed).setTooltip(admin.termClosedToggle(text.term(term))).onChange((value) => shell.setTermClosed(term, value)));
  }
}

// ── Grades: keys, weights, look (top page) ─────────────────────────────────

function renderGrades(main: HTMLElement, shell: AdminShell, ctx: AdminContext): void {
  pageHead(main, admin.areas.grades, admin.gradesDescription);
  renderKeyGroups(main, ctx);
  renderLabelGroup(main, ctx);
  renderWeightGroups(main, ctx);
  shell.panels.display(group(main, admin.lookGroup));
}

// ── Subjects (top page) ─────────────────────────────────────────────────────

function renderSubjectsPage(main: HTMLElement, ctx: AdminContext): void {
  pageHead(main, admin.areas.subjects, admin.subjectsDescription);
  renderSubjectGroup(main, ctx);
}

// ── Printing, data, about ──────────────────────────────────────────────────

function renderPrint(main: HTMLElement, shell: AdminShell): void {
  pageHead(main, admin.areas.print, admin.printDescription);
  shell.panels.printLocation(group(main, admin.locationGroup));
  shell.panels.printSheet(group(main, admin.sheetGroup));
  shell.panels.printTemplate(group(main, admin.templateGroup));
}

function renderData(main: HTMLElement, shell: AdminShell, ctx: AdminContext | null): void {
  pageHead(main, admin.areas.data, admin.dataDescription);
  shell.panels.storage(group(main, admin.storageGroup));
  shell.panels.notesLocation(group(main, admin.notesGroup));
  const reload = group(main, admin.reloadGroup);
  new Setting(reload).setName(admin.reloadRow).setDesc(admin.reloadDescription).addButton((b) => {
    styleButton(b.buttonEl, admin.reloadButton, "refresh-cw");
    b.onClick(() => shell.reload());
  });
}

function renderAbout(main: HTMLElement, shell: AdminShell): void {
  pageHead(main, admin.aboutPage, admin.aboutDescription);
  const info = group(main, admin.aboutGroup);
  new Setting(info).setName(admin.aboutVersionLabel).controlEl.createSpan({ text: shell.version });
  new Setting(info).setName(admin.aboutLicenseLabel).setDesc(admin.aboutLicense);
  const help = group(main, admin.helpGroup);
  for (const [label, href] of [
    [admin.aboutManual, MANUAL_URL],
    [admin.aboutPrivacy, PRIVACY_URL],
    [admin.aboutIssues, ISSUES_URL],
  ] as const) navRow(help, { name: label, icon: "external-link", onOpen: () => void window.open(href) });
  shell.panels.about(group(main, admin.responsibilityGroup));
}

// ── Classes ────────────────────────────────────────────────────────────────

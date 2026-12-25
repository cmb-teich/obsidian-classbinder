/** The section "Verwaltung": classes, their students and subjects. Changes go through the view's write (undo). */
import { Menu, Notice, Setting, setIcon, type App } from "obsidian";
import { categoryLabel, createStudentIds, halfToBetterOf, keyLabel, messages, usesPercent, type GradeKey, takenStudentIds, type ClassInfo, type ClassMember, type Course, type CourseResult, type ProfilePatch, type SubjectCatalog, shownDecimal, translations } from "../../src/core/index.js";
import { PARTICIPATION } from "./grade-book.js";
import { carriesPreviousGrades, nextTermChoices, nextTermCourses, previousGradesOf } from "./next-term.js";
import { setCourseKey, setupClass } from "./class-setup.js";
import { addStudents, AdminError, leaveClass, moveStudent, nameProblem, newCourse, normalizeClassName, removeCourse } from "./admin.js";
import { BACKUP_FOLDER, REMOVED_FOLDER, restoreChanges, snapshotsOf, takeSnapshot } from "./backup.js";
import { formatRange, parseRange, type Range } from "./assessment-plan.js";
import { copyKey, coursesUsing, deleteProblem, exportKey, importKey, keyFromForm, keyUsage, newKey, keyPath, saveKey, setClassKey, type ChangeScope } from "./grade-keys.js";
import { addCatalogSubject, changeCatalogSubject, holdClosedTerms, removeCatalogSubject, setWeights } from "./catalog.js";
import type { FileAccess } from "./file-access.js";
import { ConfirmModal, FormModal, type FormField } from "./form-modal.js";
import { ImportModal } from "./import-modal.js";
import { cleanNickname, formatKeyFile, sortName, type Person } from "./key-file.js";
import { applyImport, isEmail } from "./untis-import.js";
import { nextTerm, termsOf } from "./grade-book.js";
import type { PendingDialog } from "./next-step.js";
import { areaOfPage, areasFor, firstPageOf, pageWhenAvailable, parentPage, type AdminArea, type AdminPage } from "./admin-areas.js";
import { actionButton, backBar, group, groupNote, navRow, pageHead, styleButton } from "./admin-rows.js";
import type { SettingsPanels } from "./settings-panels.js";
import { schoolYearOf } from "./notes.js";
import { NotesService } from "./notes-service.js";
import { classPaths, coursePaths, REGISTER_PATH, SHIPPED_GRADE_KEYS, SUBJECTS_PATH, type AdminClass, type StoreData } from "./store.js";

const text = messages.plugin;
const admin = messages.plugin.admin;
const MANUAL_URL = "https://github.com/niklasteich/obsidian-classbinder/blob/main/docs/handbuch/README.md";
const PRIVACY_URL = "https://github.com/niklasteich/obsidian-classbinder/blob/main/docs/datenschutz.md";
const ISSUES_URL = "https://github.com/niklasteich/obsidian-classbinder/issues/new/choose";
const json = (value: unknown) => JSON.stringify(value, null, 2) + "\n";

/** content null removes the file (undo writes it back). */
export interface FileChange {
  path: string;
  content: string | null;
}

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

const AREA_ICONS: Record<AdminArea, string> = { classes: "users", grades: "book-open", print: "printer", data: "database", backup: "archive-restore", about: "info" };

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

function renderClasses(main: HTMLElement, shell: AdminShell, ctx: AdminContext): void {
  pageHead(main, admin.areas.classes, admin.classesDescription);
  const open = (name: string) => {
    ctx.state.className = name;
    showPage(ctx, "class");
  };
  const box = group(main, admin.classesHeading, { label: admin.addClass, icon: "plus", isPrimary: true, onClick: () => addClass(ctx) });
  const rows = (classes: AdminClass[]) => {
    for (const c of classes) {
      const active = c.members.filter((m) => m.to === undefined).length;
      const subjects = [...new Set(ctx.store.courses.courses.filter((x) => x.className === c.name && x.term === ctx.term).map((x) => x.subject))].sort((a, b) => a.localeCompare(b, "de"));
      navRow(box, {
        name: c.info?.isArchived ? `${c.name} · ${admin.archivedHeading.toLowerCase()}` : c.name,
        desc: [text.studentCount(active), ...(subjects.length > 0 ? [subjects.join(", ")] : [])].join(" · "),
        onOpen: () => open(c.name),
      });
    }
  };
  rows(ctx.classes.filter((c) => !c.info?.isArchived));
  rows(ctx.classes.filter((c) => c.info?.isArchived));
  if (ctx.classes.length === 0) groupNote(box, admin.noClasses);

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

// ── Subjects and grades (top page) ─────────────────────────────────────────

function renderGrades(main: HTMLElement, shell: AdminShell, ctx: AdminContext): void {
  pageHead(main, admin.areas.grades, admin.gradesDescription);
  renderSubjectGroup(main, ctx);
  renderWeightGroups(main, ctx);
  renderKeyGroups(main, ctx);
  shell.panels.display(group(main, admin.lookGroup));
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

/** The key of the class is the default of its subjects. */
function classFields(ctx: AdminContext, info: ClassInfo | null): FormField[] {
  return [
    { key: "gradeKeyId", label: admin.classKey, description: admin.classKeyDescription, kind: "select", value: info?.gradeKeyId ?? DEFAULT_CLASS_KEY, options: ctx.store.gradeKeys.map((k) => [k.id, keyLabel(k.name)] as const) },
  ];
}

const DEFAULT_CLASS_KEY = "anlage-a";

const withKey = (info: ClassInfo | null, v: Record<string, string>): ClassInfo => ({ ...(info ?? {}), gradeKeyId: v.gradeKeyId! });

function addClass(ctx: AdminContext): void {
  const fields: FormField[] = [
    { key: "name", label: admin.className, description: admin.classNameDescription, kind: "text", value: "", placeholder: "AX24" },
    ...classFields(ctx, null),
    {
      key: "subjects",
      label: admin.classSubjects,
      description: admin.classSubjectsDescription,
      kind: "checklist",
      value: "",
      options: ctx.store.subjects.subjects.map((s) => [s.code, s.name ? `${s.code} · ${s.name}` : s.code] as const),
    },
    { key: "newSubjects", label: admin.classNewSubjects, description: admin.classNewSubjectsDescription, kind: "text", value: "" },
  ];
  new FormModal(ctx.app, admin.addClass, fields, admin.create, async (v) => {
    const name = normalizeClassName(v.name ?? "");
    if (!name) return admin.classNameInvalid;
    if (ctx.classes.some((c) => c.name === name)) return admin.classExists(name);
    const paths = classPaths(ctx.store.root, name);
    const info = withKey(null, v);
    try {
      const setup = setupClass(ctx.store.courses, ctx.store.subjects, {
        className: name, gradeKeyId: info.gradeKeyId, term: ctx.term,
        subjects: (v.subjects ?? "").split("\n").filter(Boolean), newSubjects: v.newSubjects ?? "",
      });
      const changes: FileChange[] = [{ path: paths.info, content: json(info) }, { path: paths.members, content: json([]) }];
      if (setup.created.length > 0) changes.push({ path: `${ctx.store.root}/courses.json`, content: json(setup.courses) });
      if (JSON.stringify(setup.catalog) !== JSON.stringify(ctx.store.subjects)) changes.push({ path: SUBJECTS_PATH(ctx.store.root), content: json(setup.catalog) });
      for (const course of setup.created) changes.push({ path: coursePaths(ctx.store.root, course.id).entries, content: json({ schema: 3, term: course.term, entries: [] }) });
      ctx.state.className = name;
      ctx.state.page = "class";
      ctx.state.tab = "students";
      await ctx.write(changes, admin.classCreated(name));
      return null;
    } catch (error) {
      if (error instanceof AdminError) return error.message;
      throw error;
    }
  }).open();
}

function editClass(ctx: AdminContext, c: AdminClass): void {
  const fields = classFields(ctx, c.info);
  const open = c.info !== null && ctx.store.courses.courses.some((x) => x.className === c.name && x.term === ctx.term);
  // Another key for the class: new subjects take it; the subjects of the open term only if asked.
  if (open) fields.push({ ...scopeField(admin.classKeyScopeDescription), description: admin.classKeyScopeDescription });
  new FormModal(ctx.app, admin.editClass(c.name), fields, text.saveChanges, async (v) => {
    const info = withKey(c.info, v);
    const changed = c.info !== null && c.info.gradeKeyId !== info.gradeKeyId;
    const result = changed ? setClassKey(info, ctx.store.courses, c.name, ctx.term, info.gradeKeyId, (v.scope ?? "newOnly") as ChangeScope) : { info, courses: ctx.store.courses };
    const changes: FileChange[] = [{ path: classPaths(ctx.store.root, c.name).info, content: json(result.info) }];
    if (result.courses !== ctx.store.courses) changes.push({ path: `${ctx.store.root}/courses.json`, content: json(result.courses) });
    await ctx.write(changes, admin.classSaved(c.name));
    return null;
  }).open();
}

async function setArchived(ctx: AdminContext, c: AdminClass, isArchived: boolean): Promise<void> {
  if (!c.info) return void new Notice(admin.needsClassInfo);
  const { isArchived: _old, ...rest } = c.info;
  const info: ClassInfo = isArchived ? { ...rest, isArchived: true } : rest;
  await ctx.write([{ path: classPaths(ctx.store.root, c.name).info, content: json(info) }], isArchived ? admin.classArchived(c.name) : admin.classUnarchived(c.name));
}

function renderClass(main: HTMLElement, ctx: AdminContext, c: AdminClass): void {
  const head = main.createDiv({ cls: "classbinder-admin-head" });
  const title = head.createDiv();
  title.createEl("h3", { text: c.name });
  title.createDiv({ cls: "classbinder-muted", text: c.info ? [keyName(ctx, c.info.gradeKeyId), c.info.isArchived ? admin.archivedMark : null].filter(Boolean).join(" · ") : admin.needsClassInfo });
  ctx.button(head, {
    label: admin.classMenu(c.name),
    icon: "more-horizontal",
    iconOnly: true,
    onClick: (event) => {
      const menu = new Menu();
      menu.addItem((i) => i.setTitle(admin.editClassShort).setIcon("pencil").onClick(() => editClass(ctx, c)));
      menu.addItem((i) =>
        c.info?.isArchived
          ? i.setTitle(admin.unarchiveClass).setIcon("archive-restore").onClick(() => void setArchived(ctx, c, false))
          : i.setTitle(admin.archiveClass).setIcon("archive").onClick(() => void setArchived(ctx, c, true)),
      );
      menu.showAtMouseEvent(event);
    },
  });

  const courses = ctx.store.courses.courses.filter((x) => x.className === c.name);
  const canAssign = c.info !== null && ctx.store.subjects.subjects.length > 0;
  const subjects = group(
    main,
    admin.subjectsTab(courses.length),
    canAssign
      ? [
          { label: admin.assignSubject, icon: "plus", isPrimary: true, onClick: () => assignSubjectForm(ctx, c) },
          ...(courses.length > 0 ? [{ label: admin.nextTerm, icon: "calendar-plus", onClick: () => nextTermForm(ctx, c, courses) }] : []),
        ]
      : [],
  );
  subjects.addClass("is-table");
  renderSubjects(subjects, ctx, c, courses);
  const students = group(main, admin.studentsTab(c.members.filter((m) => m.to === undefined).length), [
    { label: admin.addStudents, icon: "plus", isPrimary: true, onClick: () => addStudentsForm(ctx, c) },
    { label: admin.importStudents, icon: "file-input", onClick: () => importForm(ctx, c) },
  ]);
  students.addClass("is-table");
  renderStudents(students, ctx, c);
}

// ── Students ───────────────────────────────────────────────────────────────

const labelOf = (ctx: AdminContext, id: string) => (ctx.showNames ? (ctx.names.get(id) ?? id) : id);
/** Like the class book: by last name. */
const sortOf = (ctx: AdminContext, id: string) => {
  const person = ctx.people.get(id);
  return ctx.showNames && person ? sortName(person) : id;
};

function renderStudents(main: HTMLElement, ctx: AdminContext, c: AdminClass): void {
  if (c.members.length === 0) {
    main.createEl("p", { cls: "classbinder-muted", text: admin.noStudentsYet });
    return;
  }
  const table = main.createEl("table", { cls: "classbinder-admin-table" });
  table.createEl("caption", { cls: "classbinder-sr-only", text: admin.studentsCaption(c.name) });
  const head = table.createEl("thead").createEl("tr");
  // E-mail addresses are personal data like names: shown only when names are.
  const emailOf = (id: string) => ctx.people.get(id)?.email;
  const withEmail = ctx.showNames && c.members.some((m) => emailOf(m.studentId) !== undefined);
  const headers = [admin.columns.name, ...(withEmail ? [admin.emailLabel] : []), admin.columns.id, admin.columns.from, admin.columns.to, ""];
  for (const h of headers) head.createEl("th", { text: h, attr: { scope: "col" } });
  const body = table.createEl("tbody");
  const sorted = [...c.members].sort((a, b) => Number(a.to !== undefined) - Number(b.to !== undefined) || sortOf(ctx, a.studentId).localeCompare(sortOf(ctx, b.studentId), "de", { numeric: true }));
  for (const m of sorted) {
    const tr = body.createEl("tr", { cls: "classbinder-row-link", attr: { tabindex: "0", "aria-label": admin.editPersonOf(labelOf(ctx, m.studentId)) } });
    if (m.to !== undefined) tr.addClass("classbinder-muted");
    // The row opens "edit"; the other actions are in the menu at its end.
    const edit = () => renameForm(ctx, m.studentId);
    tr.addEventListener("click", (event) => {
      if (!(event.target as HTMLElement).closest(".classbinder-admin-menu")) edit();
    });
    tr.addEventListener("keydown", (event) => {
      if (event.target === tr && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        edit();
      }
    });
    tr.createEl("th", { text: labelOf(ctx, m.studentId), attr: { scope: "row" } });
    if (withEmail) tr.createEl("td", { cls: "classbinder-muted", text: emailOf(m.studentId) ?? text.empty });
    tr.createEl("td", { cls: "classbinder-mono", text: m.studentId });
    tr.createEl("td", { text: ctx.shownDate(m.from) });
    tr.createEl("td", { text: m.to ? ctx.shownDate(m.to) : text.empty });
    const cell = tr.createEl("td", { cls: "classbinder-admin-menu" });
    ctx.button(cell, {
      label: admin.studentMenu(labelOf(ctx, m.studentId)),
      icon: "more-horizontal",
      iconOnly: true,
      onClick: (event) => studentMenu(ctx, c, m, event),
    });
  }
}

function needsKeyFile(ctx: AdminContext): boolean {
  if (ctx.keyFile !== "") return false;
  new Notice(admin.noKeyFile);
  return true;
}

/** All IDs in use in any class list; with the register and the key file, a new ID must avoid them. */
const takenIds = (ctx: AdminContext) =>
  takenStudentIds(ctx.store.register, ctx.classes.flatMap((x) => x.members.map((m) => m.studentId)), [...ctx.names.keys()]);

const createIds = (ctx: AdminContext, count: number) => createStudentIds(count, takenIds(ctx), Math.random);

function addStudentsForm(ctx: AdminContext, c: AdminClass): void {
  if (needsKeyFile(ctx)) return;
  const fields: FormField[] = [
    { key: "names", label: admin.namesLabel, description: admin.namesDescription, kind: "textarea", value: "", placeholder: admin.namesPlaceholder },
    { key: "from", label: admin.fromLabel, kind: "date", value: ctx.today },
  ];
  new FormModal(ctx.app, admin.addStudentsTitle(c.name), fields, admin.addStudents, async (v) => {
    const people = (v.names ?? "").split(/\r?\n/).map((n) => n.trim()).filter((n) => n !== "");
    if (people.length === 0) return admin.nameEmpty;
    const bad = people.map(nameProblem).find((p) => p !== null);
    if (bad) return bad;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v.from ?? "")) return admin.dateMissing;
    const result = addStudents({ members: c.members, register: ctx.store.register, people: ctx.people }, people, v.from!, takenIds(ctx), Math.random);
    await ctx.write(
      [
        { path: classPaths(ctx.store.root, c.name).members, content: json(result.members) },
        { path: REGISTER_PATH(ctx.store.root), content: json(result.register) },
        { path: ctx.keyFile, content: formatKeyFile(result.people) },
      ],
      admin.studentsAdded(result.ids.length, c.name),
    );
    return null;
  }).open();
}

function studentMenu(ctx: AdminContext, c: AdminClass, m: ClassMember, event: MouseEvent): void {
  const menu = new Menu();
  menu.addItem((i) => i.setTitle(admin.editPerson).setIcon("pencil").onClick(() => renameForm(ctx, m.studentId)));
  if (m.to === undefined) {
    menu.addItem((i) => i.setTitle(admin.leave).setIcon("log-out").onClick(() => leaveForm(ctx, c, m)));
    menu.addItem((i) => i.setTitle(admin.move).setIcon("arrow-right-left").onClick(() => moveForm(ctx, c, m)));
  }
  menu.showAtMouseEvent(event);
}

function importForm(ctx: AdminContext, c: AdminClass): void {
  if (needsKeyFile(ctx)) return;
  new ImportModal(ctx.app, c.name, { members: c.members, people: ctx.people }, ctx.shownDate, async (plan) => {
    const ids = createIds(ctx, plan.added.length);
    const result = applyImport(plan, { members: c.members, people: ctx.people }, { members: c.members, register: ctx.store.register }, ids, ctx.today);
    const emails = plan.known.filter((k) => k.isEmailChange).length + plan.added.filter((a) => a.email).length;
    await ctx.write(
      [
        { path: classPaths(ctx.store.root, c.name).members, content: json(result.members) },
        { path: REGISTER_PATH(ctx.store.root), content: json(result.register) },
        { path: ctx.keyFile, content: formatKeyFile(result.people) },
      ],
      admin.importDone(plan.added.length, emails, plan.leaving.length, c.name),
    );
  }).open();
}

function renameForm(ctx: AdminContext, id: string): void {
  if (needsKeyFile(ctx)) return;
  const fields: FormField[] = [
    { key: "firstName", label: admin.firstNameLabel, kind: "text", value: ctx.people.get(id)?.firstName ?? "" },
    { key: "lastName", label: admin.lastNameLabel, kind: "text", value: ctx.people.get(id)?.lastName ?? "" },
    { key: "email", label: admin.emailLabel, description: admin.emailDescription, kind: "text", value: ctx.people.get(id)?.email ?? "" },
    { key: "nickname", label: admin.nicknameLabel, description: admin.nicknameDescription, kind: "text", value: ctx.people.get(id)?.nickname ?? "" },
  ];
  new FormModal(ctx.app, admin.renameTitle(id), fields, text.saveChanges, async (v) => {
    const firstName = (v.firstName ?? "").trim();
    const lastName = (v.lastName ?? "").trim();
    if (lastName === "") return admin.lastNameMissing;
    const problem = nameProblem(`${firstName} ${lastName}`);
    if (problem) return problem;
    const email = (v.email ?? "").trim();
    if (email !== "" && !isEmail(email)) return admin.emailInvalid;
    const people = new Map(ctx.people);
    const nickname = cleanNickname(v.nickname ?? "");
    people.set(id, { lastName, firstName, ...(email === "" ? {} : { email }), ...(nickname === "" ? {} : { nickname }) });
    await ctx.write([{ path: ctx.keyFile, content: formatKeyFile(people) }], admin.renamed(id));
    return null;
  }).open();
}

function leaveForm(ctx: AdminContext, c: AdminClass, m: ClassMember): void {
  const fields: FormField[] = [{ key: "date", label: admin.leaveDate, description: admin.leaveDescription, kind: "date", value: ctx.today }];
  new FormModal(ctx.app, admin.leaveTitle(labelOf(ctx, m.studentId)), fields, admin.leave, async (v) => {
    try {
      const members = leaveClass(c.members, m.studentId, v.date ?? "");
      await ctx.write([{ path: classPaths(ctx.store.root, c.name).members, content: json(members) }], admin.left(labelOf(ctx, m.studentId), ctx.shownDate(v.date!)));
      return null;
    } catch (error) {
      if (error instanceof AdminError) return error.message;
      throw error;
    }
  }).open();
}

function moveForm(ctx: AdminContext, c: AdminClass, m: ClassMember): void {
  const targets = ctx.classes.filter((x) => x.name !== c.name && !x.info?.isArchived);
  if (targets.length === 0) return void new Notice(admin.noOtherClass);
  const fields: FormField[] = [
    { key: "target", label: admin.moveTarget, kind: "select", value: targets[0]!.name, options: targets.map((x) => [x.name, x.name] as const) },
    { key: "date", label: admin.moveDate, description: admin.moveDescription, kind: "date", value: ctx.today },
  ];
  new FormModal(ctx.app, admin.moveTitle(labelOf(ctx, m.studentId)), fields, admin.move, async (v) => {
    const target = targets.find((x) => x.name === v.target)!;
    try {
      const moved = moveStudent(c.members, target.members, m.studentId, v.date ?? "");
      await ctx.write(
        [
          { path: classPaths(ctx.store.root, c.name).members, content: json(moved.from) },
          { path: classPaths(ctx.store.root, target.name).members, content: json(moved.to) },
        ],
        admin.moved(labelOf(ctx, m.studentId), target.name),
      );
      const folders = Object.values(translations).flatMap((t) => (t ? [t.plugin.noteFiles.students] : []));
      const kept = await new NotesService(ctx.app).moveStudentNotes(ctx.notesFolder, schoolYearOf(ctx.term), m.studentId, c.name, target.name, folders);
      if (kept.skipped.length > 0) new Notice(admin.notesKeptName(kept.skipped.length));
      return null;
    } catch (error) {
      if (error instanceof AdminError) return error.message;
      throw error;
    }
  }).open();
}

// ── Subjects of a class ────────────────────────────────────────────────────

const weightsAreCustom = (ctx: AdminContext, courseId: string) => ctx.store.settings.courses[courseId] !== undefined && hasWeightPatch(ctx.store.settings.courses[courseId]);

function hasWeightPatch(patch: ProfilePatch): boolean {
  const categories = patch.categories === undefined ? [] : Array.isArray(patch.categories) ? patch.categories : Object.values(patch.categories);
  return categories.some((c) => c.weight !== undefined) || patch.previousTerm?.value !== undefined;
}

function renderSubjects(main: HTMLElement, ctx: AdminContext, c: AdminClass, courses: Course[]): void {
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

function assignSubjectForm(ctx: AdminContext, c: AdminClass): void {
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
function nextTermForm(ctx: AdminContext, c: AdminClass, courses: Course[]): void {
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

function showPage(ctx: AdminContext, page: AdminPage): void {
  ctx.state.page = page;
  ctx.rerender();
}

/** The subject list, directly on the page "Subjects and grades". */
function renderSubjectGroup(main: HTMLElement, ctx: AdminContext): void {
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

async function backupNow(ctx: AdminContext): Promise<void> {
  const name = await freeSnapshotName(ctx);
  await takeSnapshot(ctx.files, ctx.store.root, name);
  new Notice(admin.backupTaken(shownSnapshot(ctx, name)));
  ctx.rerender();
}


/** One backup as a row with its restore button. */
function backupRow(box: HTMLElement, ctx: AdminContext, snapshot: { name: string; fileCount: number }): void {
  const shown = shownSnapshot(ctx, snapshot.name);
  new Setting(box)
    .setName(shown)
    .setDesc(admin.backupFiles(snapshot.fileCount))
    .addButton((button) => (styleButton(button.buttonEl, admin.restore, "history"), button).setTooltip(admin.restoreOf(shown)).onClick(() => void restoreForm(ctx, snapshot.name)));
}

const sortedSnapshots = async (ctx: AdminContext) =>
  (await snapshotsOf(ctx.files, ctx.store.root)).filter((s) => s.name !== REMOVED_FOLDER).sort((a, b) => b.name.localeCompare(a.name));

/** The page "Sicherung": every backup with its restore button; "Back up now" is the main action. */
async function renderBackups(main: HTMLElement, ctx: AdminContext): Promise<void> {
  pageHead(main, admin.areas.backup, admin.backupsDescription);
  const box = group(main, admin.backupsGroup, { label: admin.backupNow, icon: "save", onClick: () => void backupNow(ctx) });
  const snapshots = await sortedSnapshots(ctx);
  if (snapshots.length === 0) new Setting(box).setName(admin.lastBackup).setDesc(admin.noBackups);
  for (const snapshot of snapshots) backupRow(box, ctx, snapshot);
}

/** "2026-12-20" → "20.12.2026"; a suffix (before a restore) stays. */
const shownSnapshot = (ctx: AdminContext, name: string) => {
  const date = name.slice(0, ISO_DATE_LENGTH);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return name;
  const rest = name.slice(ISO_DATE_LENGTH);
  const number = /-(\d+)$/.exec(rest)?.[1];
  const before = rest.startsWith(BEFORE_RESTORE) ? admin.beforeRestore : "";
  return [ctx.shownDate(date), before, number ? `(${number})` : ""].filter(Boolean).join(" ");
};
const ISO_DATE_LENGTH = 10;

/** The date, or the date with a number when there is a snapshot of the day already. */
async function freeSnapshotName(ctx: AdminContext, suffix = ""): Promise<string> {
  const taken = new Set((await snapshotsOf(ctx.files, ctx.store.root)).map((s) => s.name));
  const base = `${ctx.today}${suffix}`;
  let name = base;
  for (let i = 2; taken.has(name); i++) name = `${base}-${i}`;
  return name;
}

async function restoreForm(ctx: AdminContext, name: string): Promise<void> {
  const changes = await restoreChanges(ctx.files, ctx.store.root, name);
  const shown = shownSnapshot(ctx, name);
  if (changes.length === 0) return void new Notice(admin.restoreNothing(shown));
  new ConfirmModal(ctx.app, admin.restoreTitle(shown), admin.restoreLines(changes.length), admin.restore, async () => {
    await takeSnapshot(ctx.files, ctx.store.root, await freeSnapshotName(ctx, BEFORE_RESTORE));
    await ctx.write(changes, admin.restored(shown));
  }).open();
}
const BEFORE_RESTORE = "-vor-wiederherstellen";

function catalogForm(ctx: AdminContext, subject: SubjectCatalog["subjects"][number] | null): void {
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

const shownNumber = (value: number) => value.toLocaleString(messages.format.locale);
/** Weights need not add up to 100; the core scales them (hint W01). */
const FULL_WEIGHT = 100;

/** "" → null (as the defaults); otherwise a number ≥ 0, with a comma or a point. */
function parsedWeight(value: string): number | null | "invalid" {
  const trimmed = value.trim().replace(",", ".");
  if (trimmed === "") return null;
  return /^\d+(\.\d+)?$/.test(trimmed) ? Number(trimmed) : "invalid";
}

/** The default weights as rows, the sum with its check, and the subjects that have their own weights. */
function renderWeightGroups(main: HTMLElement, ctx: AdminContext): void {
  const defaults = ctx.store.settings.defaults;
  const box = group(main, admin.weightsPage, { label: admin.editWeights, icon: "pencil", onClick: () => weightsForm(ctx, null) });
  for (const category of defaults.categories) {
    const setting = new Setting(box).setName(categoryLabel(category.name));
    if (!category.isActive) setting.setDesc(admin.areaInactive);
    setting.controlEl.createSpan({ cls: "classbinder-number", text: `${shownNumber(category.weight)} %` });
  }
  const sum = defaults.categories.filter((c) => c.isActive).reduce((total, c) => total + c.weight, 0);
  const sumRow = new Setting(box).setName(admin.weightSum);
  if (sum !== FULL_WEIGHT) sumRow.setDesc(admin.weightSumNote(shownNumber(sum))).descEl.addClass("mod-warning");
  sumRow.controlEl.createSpan({ cls: "classbinder-number", text: `${shownNumber(sum)} %` });
  const previous = defaults.previousTerm;
  const share = shownNumber(previous.value);
  const rest = shownNumber(FULL_WEIGHT - previous.value);
  const previousRow = new Setting(box).setName(admin.previousRow).setDesc(previous.isActive ? admin.previousShareLine(share, rest) : admin.previousShareTicked(share, rest));
  previousRow.controlEl.createSpan({ cls: "classbinder-number", text: `${share} %` });

  const custom = ctx.store.courses.courses.filter((c) => weightsAreCustom(ctx, c.id));
  if (custom.length === 0) return;
  const own = group(main, admin.overridesHeading);
  for (const course of custom) {
    navRow(own, { name: `${course.subject} ${course.className}`, desc: text.term(course.term), onOpen: () => weightsForm(ctx, course) });
  }
}

const writtenIsActive = (patch: ProfilePatch) => {
  const categories = patch.categories;
  const own = Array.isArray(categories) ? categories?.find((c) => c.id === "written") : categories?.written;
  return own?.isActive !== false;
};

/** Defaults (course null) or one course; a course field left empty follows the defaults. */
function weightsForm(ctx: AdminContext, course: Course | null): void {
  const settings = ctx.store.settings;
  const defaults = settings.defaults;
  const patch = course ? settings.courses[course.id] : undefined;
  const patched = (id: string) => {
    const categories = patch?.categories;
    if (categories === undefined) return undefined;
    return Array.isArray(categories) ? categories.find((c) => c.id === id)?.weight : categories[id]?.weight;
  };
  const fieldFor = (key: string, label: string, standard: number, own: number | undefined): FormField => ({
    key,
    label,
    kind: "text",
    value: course ? (own === undefined ? "" : shownDecimal(String(own))) : shownDecimal(String(standard)),
    ...(course ? { description: admin.asDefault(shownNumber(standard)), placeholder: shownNumber(standard) } : {}),
  });
  const ownPlanned = (id: string) => {
    const categories = patch?.categories;
    if (categories === undefined) return "";
    const own = Array.isArray(categories) ? categories.find((c) => c.id === id) : categories[id];
    return own?.plannedCount === undefined ? "" : formatRange({ min: own.plannedCount, max: Math.max(own.plannedCount, own.plannedMax ?? own.plannedCount) });
  };
  // Planned numbers only per course; not for lesson grades, which are many.
  const countable = course ? defaults.categories.filter((c) => c.id !== PARTICIPATION) : [];
  const writtenDefault = defaults.categories.find((c) => c.id === "written")?.isRequired ?? false;
  const ownRequired = (() => {
    const categories = patch?.categories;
    return (Array.isArray(categories) ? categories.find((c) => c.id === "written") : categories?.written)?.isRequired;
  })();
  const courseFields: FormField[] = course
    ? [
        { key: "gradeKeyId", label: admin.subjectKey, description: admin.subjectKeyDescription, kind: "select", value: course.gradeKeyId, options: ctx.store.gradeKeys.map((k) => [k.id, keyLabel(k.name)] as const) },
        {
          key: "writtenRequired",
          label: admin.writtenRequired,
          description: admin.writtenRequiredDescription,
          kind: "select",
          value: (ownRequired ?? writtenDefault) ? "on" : "off",
          options: [["on", admin.writtenRequiredOptions.on], ["off", admin.writtenRequiredOptions.off]],
        },
        {
          key: "written",
          label: admin.writtenSubject,
          description: admin.writtenSubjectDescription,
          kind: "select",
          value: patch === undefined || writtenIsActive(patch) ? "yes" : "no",
          options: [["yes", admin.writtenSubjectYes], ["no", admin.writtenSubjectNo]],
        },
      ]
    : [];
  const ownName = (id: string) => {
    const categories = patch?.categories;
    if (categories === undefined) return undefined;
    return Array.isArray(categories) ? categories.find((c) => c.id === id)?.name : categories[id]?.name;
  };
  // Areas are renamed here, next to their weights: "Teilleistung 1" may become "Projektarbeit".
  // The note once, above the first name: four equal paragraphs would only be noise.
  const nameFields = defaults.categories.map((c, i): FormField => ({
    key: `name:${c.id}`,
    label: admin.areaName(categoryLabel(c.name)),
    ...(i === 0 ? { description: course ? admin.areaNameCourse : admin.areaNameDefault } : {}),
    kind: "text",
    value: course ? (ownName(c.id) ?? "") : categoryLabel(c.name),
    ...(course ? { placeholder: categoryLabel(c.name) } : {}),
  }));
  const fields: FormField[] = [
    ...nameFields,
    ...defaults.categories.map((c) => fieldFor(`category:${c.id}`, categoryLabel(c.name), c.weight, patched(c.id))),
    fieldFor("previousShare", admin.previousShare, defaults.previousTerm.value, patch?.previousTerm?.value),
    ...(course
      ? []
      : [{ key: "previousIncluded", label: admin.previousIncluded, description: admin.previousIncludedDescription, kind: "select" as const, value: defaults.previousTerm.isActive ? "yes" : "no", options: [["no", admin.previousIncludedNo], ["yes", admin.previousIncludedYes]] as const }]),
    ...courseFields,
    ...countable.map((c): FormField => {
      return {
        key: `planned:${c.id}`,
        label: admin.plannedLabel(categoryLabel(c.name)),
        description: admin.plannedDescription,
        kind: "text",
        check: (value) => (parseRange(value) === "invalid" ? admin.plannedCheck : null),
        value: ownPlanned(c.id),
      };
    }),
  ];
  const title = course ? admin.courseWeightsTitle(course.subject, course.className) : admin.editWeights;
  new FormModal(ctx.app, title, fields, text.saveChanges, async (v) => {
    const categories: Record<string, number | null> = {};
    for (const c of defaults.categories) {
      const parsed = parsedWeight(v[`category:${c.id}`] ?? "");
      if (parsed === "invalid" || (parsed === null && !course)) return admin.weightInvalid(categoryLabel(c.name));
      categories[c.id] = parsed;
    }
    const share = parsedWeight(v.previousShare ?? "");
    if (share === "invalid" || (share === null && !course)) return admin.weightInvalid(admin.previousShare);
    const planned: Record<string, Range | null> = {};
    for (const c of countable) {
      const parsed = parseRange(v[`planned:${c.id}`] ?? "");
      if (parsed === "invalid") return admin.plannedInvalid(categoryLabel(c.name));
      planned[c.id] = parsed;
    }
    const names: Record<string, string | null> = {};
    for (const c of defaults.categories) {
      const typed = (v[`name:${c.id}`] ?? "").trim();
      // Unchanged defaults keep their stored name, so a shipped name still follows the language.
      if (!course && (typed === "" || typed === categoryLabel(c.name))) continue;
      names[c.id] = typed === "" ? null : typed;
    }
    try {
      const previousIncluded = course ? undefined : v.previousIncluded === "yes";
      const required = v.writtenRequired === "on";
      const courseOnly = course ? { isWritten: v.written === "no" ? false : null, writtenRequired: required === writtenDefault ? null : required } : {};
      const next = setWeights(settings, course?.id ?? null, {
        categories,
        previousShare: share,
        planned,
        names,
        ...courseOnly,
        ...(previousIncluded === undefined ? {} : { previousIncluded }),
      });
      // New defaults leave the grades of closed terms as they were.
      const held = course ? next : holdClosedTerms(settings, next, ctx.store.courses.courses, ctx.closedTerms, ctx.store.gradeKeys);
      const status = course ? admin.courseWeightsSaved(course.subject, course.className) : admin.weightsSaved;
      const changes: FileChange[] = [{ path: `${ctx.store.root}/settings.json`, content: json(held) }];
      if (course && v.gradeKeyId !== undefined && v.gradeKeyId !== course.gradeKeyId) {
        changes.push({ path: `${ctx.store.root}/courses.json`, content: json(setCourseKey(ctx.store.courses, course.id, v.gradeKeyId)) });
      }
      await ctx.write(changes, status);
      return null;
    } catch (error) {
      if (error instanceof AdminError) return error.message;
      throw error;
    }
  }).open();
}

/** The grading keys as rows with their actions and who uses them. */
function renderKeyGroups(main: HTMLElement, ctx: AdminContext): void {
  const { settings, gradeKeys } = ctx.store;
  const box = group(main, admin.keysPage, [
    { label: admin.addKey, icon: "plus", isPrimary: true, onClick: () => newKeyForm(ctx) },
    { label: admin.importKeys, icon: "file-input", onClick: () => void importGradeKey(ctx) },
  ]);
  for (const key of gradeKeys) {
    const usage = keyUsage(settings, ctx.store.courses.courses, ctx.classes, key.id);
    const users = [...usage.classes, ...usage.subjects];
    const label = keyLabel(key.name);
    new Setting(box)
      .setName(label)
      .setDesc(`${admin.keyKinds[key.type]} · ${admin.keyCalcShort[key.type === "pointSteps" ? "points" : usesPercent(key) ? "percent" : "marks"]} · ${users.length === 0 ? admin.keyUnused : admin.keyUsedBy(users.join(", "))}`)
      .addExtraButton((b) => b.setIcon("pencil").setTooltip(admin.editKey(label)).onClick(() => keyForm(ctx, key)))
      .addExtraButton((b) => b.setIcon("copy").setTooltip(admin.copyKey(label)).onClick(() => void copyGradeKey(ctx, key)))
      .addExtraButton((b) => b.setIcon("download").setTooltip(admin.exportKey(label)).onClick(() => void exportGradeKey(ctx, key)))
      .addExtraButton((b) => b.setIcon("trash-2").setTooltip(admin.deleteKey(label)).onClick(() => void deleteGradeKey(ctx, key)));
  }
}

const keyName = (ctx: AdminContext, id: string) => keyLabel(ctx.store.gradeKeys.find((k) => k.id === id)?.name ?? id);
const keyJson = (key: GradeKey) => JSON.stringify(key, null, 2) + "\n";

const scopeField = (description: string): FormField => ({
  key: "scope",
  label: admin.keyScope,
  description,
  kind: "select",
  value: "newOnly",
  options: [["newOnly", admin.keyScopes.newOnly], ["all", admin.keyScopes.all]],
});

async function copyGradeKey(ctx: AdminContext, key: GradeKey): Promise<void> {
  const copy = copyKey(key, ctx.store.gradeKeys, admin.copyName(keyLabel(key.name)));
  await ctx.write([{ path: keyPath(ctx.store.root, copy.id), content: keyJson(copy) }], admin.keyCopied(copy.name));
}

/** The switch "exactly x,5 counts to the better grade": each way of calculating has its own field with its own default. */
const halfField = (field: string, description: string, on: boolean, when?: string, whenValue?: string): FormField => ({
  key: field,
  label: admin.keyHalf,
  description,
  kind: "select",
  value: on ? "on" : "off",
  options: [["on", admin.keyHalfOptions.on], ["off", admin.keyHalfOptions.off]],
  ...(when === undefined ? {} : { showWhen: { key: when, value: whenValue! } }),
});

function keyForm(ctx: AdminContext, key: GradeKey): void {
  const { settings, gradeKeys } = ctx.store;
  const courses = ctx.store.courses.courses;
  const using = coursesUsing(settings, courses, key.id).length;
  const fields: FormField[] = [
    { key: "name", label: admin.keyName, kind: "text", value: key.name },
    ...key.steps.map((step): FormField => ({ key: `step:${step.grade}`, label: admin.keyStep(String(step.grade)), kind: "text", inputMode: "decimal", value: shownNumber(step.minPercent) })),
    ...Object.entries(key.labels).map(([grade, label]): FormField => ({ key: `label:${grade}`, label: admin.keyLabel(grade), kind: "text", value: label })),
    ...(key.type === "percentSteps"
      ? [
          { key: "calc", label: admin.keyCalc, description: admin.keyCalcDescription, kind: "select" as const, value: usesPercent(key) ? "percent" : "marks", options: [["marks", admin.keyCalcs.marks], ["percent", admin.keyCalcs.percent]] as const },
          halfField("halfMarks", admin.keyHalfMarks, usesPercent(key) || halfToBetterOf(key), "calc", "marks"),
          halfField("halfPercent", admin.keyHalfPercent, usesPercent(key) && halfToBetterOf(key), "calc", "percent"),
        ]
      : [halfField("halfPoints", admin.keyHalfPoints, halfToBetterOf(key))]),
    ...(using > 0 ? [scopeField(admin.keyScopeDescription(using))] : []),
  ];
  new FormModal(ctx.app, admin.editKeyTitle(keyLabel(key.name)), fields, text.saveChanges, async (v) => {
    const edited = keyFromForm(key, v);
    if (typeof edited === "string") return edited;
    const result = saveKey(settings, courses, ctx.classes, gradeKeys, edited, (v.scope ?? "all") as ChangeScope, ctx.closedTerms);
    const changes: FileChange[] = [{ path: keyPath(ctx.store.root, result.key.id), content: keyJson(result.key) }];
    if (result.previous) changes.push({ path: keyPath(ctx.store.root, result.previous.id), content: keyJson(result.previous) });
    for (const [name, info] of Object.entries(result.classInfos)) changes.push({ path: classPaths(ctx.store.root, name).info, content: json(info) });
    if (result.courses.length > 0) changes.push({ path: `${ctx.store.root}/courses.json`, content: json({ ...ctx.store.courses, courses: ctx.store.courses.courses.map((c) => result.courses.find((p) => p.id === c.id) ?? c) }) });
    await ctx.write(changes, admin.keySaved(result.key.name));
    return null;
  }).open();
}

async function deleteGradeKey(ctx: AdminContext, key: GradeKey): Promise<void> {
  const problem = deleteProblem(ctx.store.settings, ctx.store.courses.courses, ctx.classes, key, SHIPPED_GRADE_KEYS.map((k) => k.id));
  if (problem) return void new Notice(problem);
  await ctx.write([{ path: keyPath(ctx.store.root, key.id), content: null }], admin.keyDeleted(keyLabel(key.name)));
}

function newKeyForm(ctx: AdminContext): void {
  const fields: FormField[] = [
    { key: "name", label: admin.keyName, kind: "text", value: "" },
    { key: "type", label: admin.keyKind, description: admin.keyKindDescription, kind: "select", value: "percentSteps", options: [["percentSteps", admin.keyKinds.percentSteps], ["pointSteps", admin.keyKinds.pointSteps]] },
  ];
  new FormModal(ctx.app, admin.addKey, fields, admin.next, async (v) => {
    const name = (v.name ?? "").trim();
    if (name === "") return admin.keyNameMissing;
    // The next form saves the key; closing it without saving creates nothing.
    window.setTimeout(() => keyForm(ctx, newKey(ctx.store.gradeKeys, name, v.type === "pointSteps" ? "pointSteps" : "percentSteps")));
    return null;
  }).open();
}

interface SystemDialog {
  showOpenDialogSync(options: object): string[] | undefined;
  showSaveDialogSync(options: object): string | undefined;
}

/** The system's file dialogs; undefined on phones and tablets. */
function systemDialog(): SystemDialog | undefined {
  const req = (window as unknown as { require?: (id: string) => unknown }).require;
  try {
    return (req?.("@electron/remote") as { dialog: SystemDialog } | undefined)?.dialog;
  } catch {
    return undefined;
  }
}

const JSON_FILTER = [{ name: "JSON", extensions: ["json"] }];

async function exportGradeKey(ctx: AdminContext, key: GradeKey): Promise<void> {
  const dialog = systemDialog();
  if (!dialog) return void new Notice(admin.desktopOnlyFiles);
  const path = dialog.showSaveDialogSync({ title: admin.exportKey(key.name), defaultPath: `${key.name.replace(/[\\/:*?"<>|]/g, "-")}.json`, filters: JSON_FILTER });
  if (!path) return;
  await ctx.files.write(path, exportKey(key));
  new Notice(admin.exported(key.name, path));
}

async function importGradeKey(ctx: AdminContext): Promise<void> {
  const dialog = systemDialog();
  if (!dialog) return void new Notice(admin.desktopOnlyFiles);
  const path = dialog.showOpenDialogSync({ title: admin.importKeyTitle, properties: ["openFile"], filters: JSON_FILTER })?.[0];
  if (!path) return;
  const key = importKey((await ctx.files.read(path)) ?? "", ctx.store.gradeKeys);
  if (typeof key === "string") return void new Notice(key);
  const steps = key.steps.map((s) => `${s.grade} ab ${shownNumber(s.minPercent)} %`).join(", ");
  new ConfirmModal(ctx.app, admin.importKeyTitle, admin.importKeyPreview(key.name, admin.keyKinds[key.type], steps), admin.importKeyConfirm, async () => {
    await ctx.write([{ path: keyPath(ctx.store.root, key.id), content: keyJson(key) }], admin.keyImported(key.name));
  }).open();
}

import type { AdminContext } from "./admin-view.js";
import { FormModal, type FormField } from "./form-modal.js";
import { ImportModal } from "./import-modal.js";
import { Menu, Notice } from "obsidian";
import { NotesService } from "./notes-service.js";
import { addStudents, AdminError, leaveClass, moveStudent, nameProblem } from "./admin.js";
import { applyImport, isEmail } from "./untis-import.js";
import { assignSubjectForm, nextTermForm, renderSubjects } from "./admin-subjects.js";
import { classPaths, REGISTER_PATH, type AdminClass } from "./store.js";
import { cleanNickname, formatKeyFile, sortName } from "./key-file.js";
import { createStudentIds, takenStudentIds, type ClassInfo, type ClassMember, translations } from "../../src/core/index.js";
import { editClass } from "./admin-class-forms.js";
import { group } from "./admin-rows.js";
import { json } from "./view-helpers.js";
import { keyName } from "./admin-keys.js";
import { schoolYearOf } from "./notes.js";
import { text, admin } from "./admin-shared.js";

async function setArchived(ctx: AdminContext, c: AdminClass, isArchived: boolean): Promise<void> {
  if (!c.info) return void new Notice(admin.needsClassInfo);
  const { isArchived: _old, ...rest } = c.info;
  const info: ClassInfo = isArchived ? { ...rest, isArchived: true } : rest;
  await ctx.write([{ path: classPaths(ctx.store.root, c.name).info, content: json(info) }], isArchived ? admin.classArchived(c.name) : admin.classUnarchived(c.name));
}

export function renderClass(main: HTMLElement, ctx: AdminContext, c: AdminClass): void {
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

export function addStudentsForm(ctx: AdminContext, c: AdminClass): void {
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

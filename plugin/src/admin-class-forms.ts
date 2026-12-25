import type { FileChange } from "./changes.js";
import type { AdminContext } from "./admin-view.js";
import { AdminError, normalizeClassName } from "./admin.js";
import { FormModal, type FormField } from "./form-modal.js";
import { classPaths, coursePaths, SUBJECTS_PATH, type AdminClass } from "./store.js";
import { json } from "./view-helpers.js";
import { keyLabel, type ClassInfo } from "../../src/core/index.js";
import { scopeField } from "./admin-keys.js";
import { setClassKey, type ChangeScope } from "./grade-keys.js";
import { setupClass } from "./class-setup.js";
import { text, admin } from "./admin-shared.js";

/** The key of the class is the default of its subjects. */
function classFields(ctx: AdminContext, info: ClassInfo | null): FormField[] {
  return [
    { key: "gradeKeyId", label: admin.classKey, description: admin.classKeyDescription, kind: "select", value: info?.gradeKeyId ?? DEFAULT_CLASS_KEY, options: ctx.store.gradeKeys.map((k) => [k.id, keyLabel(k.name)] as const) },
  ];
}

const DEFAULT_CLASS_KEY = "anlage-a";

const withKey = (info: ClassInfo | null, v: Record<string, string>): ClassInfo => ({ ...(info ?? {}), gradeKeyId: v.gradeKeyId! });

export function addClass(ctx: AdminContext): void {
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
    { key: "newSubjectName", label: admin.classNewSubjectName, description: admin.classNewSubjectNameDescription, kind: "text", value: "" },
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
        subjects: (v.subjects ?? "").split("\n").filter(Boolean), newSubjects: v.newSubjects ?? "", newSubjectName: v.newSubjectName ?? "",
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

export function editClass(ctx: AdminContext, c: AdminClass): void {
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

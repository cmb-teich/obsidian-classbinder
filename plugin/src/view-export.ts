import { Notice, type App } from "obsidian";
import { inLanguage, languageInUse, messages } from "../../src/core/index.js";
import { buildDataSheet, dataSheetFileName, type DataSheet } from "./data-sheet.js";
import { contentsField, parseContents } from "./sheet-contents.js";
import { ConfirmModal, FormModal, type FormField } from "./form-modal.js";
import { absoluteFolder, exportFolderFor, folderProblem } from "./export-folder.js";
import { defaultFolders, lookOf, type PluginSettings } from "./settings-data.js";
import { environment, findTypst, hasTemplate, printPdf, writeDataSheets } from "./pdf-export.js";
import { sheetsHtml } from "./sheet-html.js";
import { buildGradeOverview, gradeOverviewFileName } from "./grade-overview.js";
import { gradeOverviewHtml } from "./grade-overview-html.js";
import { clampDates, keyListHtml, listPeople, MAX_DATES, MIN_DATES, OVERVIEW_DATES, participationListFileName, participationListHtml, type ListDisplay } from "./participation-list.js";
import { buildTable, sortRows, type Table } from "./table-model.js";
import type { CourseData, StoreData } from "./store.js";
import { today } from "./view-helpers.js";

const text = messages.plugin;

/** What the PDF export needs from the grades view; the view stays the owner of the state. */
export interface ExportHost {
  readonly app: App;
  readonly settings: PluginSettings;
  readonly store: StoreData | null;
  readonly data: CourseData | null;
  readonly names: ReadonlyMap<string, string>;
  readonly sortKeys: ReadonlyMap<string, string>;
  table(): Table | null;
  /** The term is closed (read only). */
  isClosed(): boolean;
  courseName(): string;
  saveSettings(): Promise<void>;
  /** Shows a status line under the table, optionally with a file to reveal, and redraws. */
  report(status: { message: string; canUndo: boolean; reveal?: string }): void;
}

/** A sheet to note participation by hand; nothing but class, subject, term and the names of today's members. */
export function printParticipationList(host: ExportHost): void {
  if (!host.store || !host.data) return void new Notice(text.noCourses);
  const env = environment();
  if (!env) return void new Notice(text.pdf.desktopOnly);
  const table = host.table();
  if (!table) return;
  const t = text.participationList;
  const data = host.data;
  const settings = host.settings;
  const hasNames = host.names.size > 0;
  const peopleFor = (display: ListDisplay) => listPeople(table.rows, data.run.memberships, today(), host.names, host.sortKeys, display);
  if (peopleFor("ids").length === 0) return void new Notice(t.empty);
  const counts = Array.from({ length: MAX_DATES - MIN_DATES + 1 }, (_, i) => MIN_DATES + i);
  const fields: FormField[] = [
    {
      key: "template",
      label: t.template,
      description: (value) => {
        const template = value("template") as keyof typeof t.templateDescriptions;
        const display = value("display");
        // Names only where they are on the sheet: always on the code list, on the others when chosen.
        const withNames = template === "key" || (display === "names" && hasNames);
        return [t.templateDescriptions[template], ...(withNames ? [t.privacy] : []), ...(hasNames ? [] : [t.idsOnly])].join(" ");
      },
      kind: "select",
      value: "lesson",
      options: [["lesson", t.templates.lesson], ["overview", t.templates.overview], ["key", t.templates.key]],
    },
    {
      key: "display",
      label: t.display,
      description: (value) => (value("display") === "ids" ? t.displayDescription : ""),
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
      description: (value) => {
        const withNames = value("template") === "key" || (value("display") === "names" && hasNames);
        return withNames ? `${text.pdf.folderDescription} ${t.folderNames}` : text.pdf.folderDescription;
      },
      kind: "text",
      value: settings.exportFolder || defaultFolders(languageInUse()).export,
      placeholder: defaultFolders(languageInUse()).export,
      path: { chooseTitle: text.settings.exportFolderChooseTitle, clearTooltip: text.settings.pathClear },
    },
  ];
  new FormModal(host.app, t.title(host.courseName()), fields, t.create, async (v) => {
    const base = (v.folder ?? "").trim().replace(/\/+$/, "") || defaultFolders(languageInUse()).export;
    const problem = folderProblem(base);
    if (problem) return problem;
    const vaultPath = (host.app.vault.adapter as { getBasePath?: () => string }).getBasePath?.() ?? "";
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
    host.report({ message: t.written(inVault ? target.slice(vaultPath.length + 1) : target), canUndo: false, reveal: target });
    return null;
  }, undefined, "file-down", true).open();
}

/** One landscape sheet with everybody: single assessments, area averages, previous term, decimal and final grade. */
export function printGradeOverview(host: ExportHost): void {
  if (!host.store || !host.data) return void new Notice(text.noCourses);
  const env = environment();
  if (!env) return void new Notice(text.pdf.desktopOnly);
  const table = host.table();
  if (!table) return;
  const t = text.gradeOverview;
  const store = host.store;
  const data = host.data;
  const settings = host.settings;
  const hasNames = host.names.size > 0;
  if (table.rows.length === 0) return void new Notice(t.empty);
  const fields: FormField[] = [
    // Set once in the plugin settings; asked here only while it is still empty (as for the grade sheets).
    ...(settings.teacherName === "" ? [{ key: "teacher", label: text.pdf.teacher, description: text.pdf.teacherDescription, kind: "text" as const, value: "" }] : []),
    {
      key: "folder",
      label: text.pdf.folder,
      description: (value) => (value("display") === "names" && hasNames ? `${text.pdf.folderDescription} ${t.folderNames}` : text.pdf.folderDescription),
      kind: "text",
      value: settings.exportFolder || defaultFolders(languageInUse()).export,
      placeholder: defaultFolders(languageInUse()).export,
      path: { chooseTitle: text.settings.exportFolderChooseTitle, clearTooltip: text.settings.pathClear },
    },
    {
      key: "display",
      label: t.display,
      description: (value) => [value("display") === "ids" ? t.displayDescription : t.privacy, ...(hasNames ? [] : [t.idsOnly])].join(" "),
      kind: "select",
      // As the view is set: hidden names mean codes on the sheet.
      value: settings.showNames && hasNames ? "names" : "ids",
      options: [["names", t.displays.names], ["ids", t.displays.ids]],
    },
  ];
  new FormModal(host.app, t.title(host.courseName()), fields, t.create, async (v) => {
    const teacher = settings.teacherName || (v.teacher ?? "").trim();
    if (teacher === "") return text.pdf.teacherMissing;
    const base = (v.folder ?? "").trim().replace(/\/+$/, "") || defaultFolders(languageInUse()).export;
    const problem = folderProblem(base);
    if (problem) return problem;
    const vaultPath = (host.app.vault.adapter as { getBasePath?: () => string }).getBasePath?.() ?? "";
    const folder = absoluteFolder(exportFolderFor(base, data.course.term, data.course.className), vaultPath, env.home);
    settings.teacherName = teacher;
    settings.exportFolder = base;
    await host.saveSettings();
    const display = v.display === "ids" || !hasNames ? "ids" : "names";
    // Sorted as the grade table: by name, or by code while the names stay covered.
    const shown = buildTable(store, data, host.names, display === "names", host.sortKeys);
    const sorted = { ...shown, rows: sortRows(shown.rows, { column: "name", ascending: true }) };
    const overview = buildGradeOverview(sorted, { className: data.course.className, subject: data.course.subject, term: data.course.term, teacher, exportDate: today(), display, closed: host.isClosed() });
    const target = env.join(folder, gradeOverviewFileName(data.course.className, data.course.subject, data.course.term));
    try {
      await printPdf(env, gradeOverviewHtml(overview, languageInUse()), target);
    } catch (error) {
      return text.pdf.failed(error instanceof Error ? error.message.split("\n")[0]! : String(error));
    }
    const inVault = vaultPath !== "" && target.startsWith(`${vaultPath}/`);
    host.report({ message: t.written(inVault ? target.slice(vaultPath.length + 1) : target), canUndo: false, reveal: target });
    return null;
  }, undefined, "file-down", true).open();
}

export function exportDataSheets(host: ExportHost, studentId: string | null): void {
  if (!host.store || !host.data) return void new Notice(text.noCourses);
  const env = environment();
  if (!env) return void new Notice(text.pdf.desktopOnly);
  const settings = host.settings;
  const fields: FormField[] = [
    // Set once in the plugin settings; asked here only while it is still empty.
    ...(settings.teacherName === "" ? [{ key: "teacher", label: text.pdf.teacher, description: text.pdf.teacherDescription, kind: "text" as const, value: "" }] : []),
    {
      key: "folder",
      label: text.pdf.folder,
      description: host.names.size > 0 ? `${text.pdf.folderDescription} ${text.pdf.folderNames}` : text.pdf.folderDescription,
      kind: "text",
      value: settings.exportFolder || defaultFolders(languageInUse()).export,
      placeholder: defaultFolders(languageInUse()).export,
      path: { chooseTitle: text.settings.exportFolderChooseTitle, clearTooltip: text.settings.pathClear },
    },
    contentsField(settings.sheetContents),
  ];
  const store = host.store;
  const data = host.data;
  // The grade sheet has its own language (settings, PDF report); grade words stay German.
  const sheetLanguage = host.settings.sheetLanguage;
  const table = inLanguage(sheetLanguage, () => buildTable(store, data, host.names, true, host.sortKeys));
  const rows = studentId === null ? sortRows(table.rows, { column: "name", ascending: true }) : table.rows.filter((r) => r.studentId === studentId);
  const title = studentId === null ? text.pdf.titleCourse(host.courseName(), rows.length) : text.pdf.titleStudent(rows[0]?.label ?? studentId);
  new FormModal(host.app, title, fields, text.pdf.create, async (v) => {
    const teacher = settings.teacherName || (v.teacher ?? "").trim();
    if (teacher === "") return text.pdf.teacherMissing;
    const base = (v.folder ?? "").trim().replace(/\/+$/, "") || defaultFolders(languageInUse()).export;
    const problem = folderProblem(base);
    if (problem) return problem;
    const vaultPath = (host.app.vault.adapter as { getBasePath?: () => string }).getBasePath?.() ?? "";
    const folder = absoluteFolder(exportFolderFor(base, data.course.term, data.course.className), vaultPath, env.home);
    settings.teacherName = teacher;
    settings.exportFolder = base;
    await host.saveSettings();
    const options = { teacher, exportDate: today(), contents: parseContents(v.contents ?? ""), courseAverage: table.averages.decimal };
    const sheets = inLanguage(sheetLanguage, () => rows.map((row) => buildDataSheet(store, data, row, options)));
    const name = studentId === null ? null : (rows[0]?.label ?? studentId);
    const target = env.join(folder, dataSheetFileName(data.course.className, data.course.subject, data.course.term, name));
    // Inside the vault the short vault path is enough; outside it the full path.
    const done = () => {
      const inVault = vaultPath !== "" && target.startsWith(`${vaultPath}/`);
      host.report({ message: text.pdf.written(sheets.length, inVault ? target.slice(vaultPath.length + 1) : target), canUndo: false, reveal: target });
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
    new ConfirmModal(host.app, text.pdf.templateTitle, [typstProblem, text.pdf.templateOffer], text.pdf.useStandard, async () => {
      try {
        await standard();
      } catch (error) {
        new Notice(text.pdf.failed(reason(error)), 10000);
      }
    }).open();
    return null;
  }, undefined, "file-down", true).open();
}

/** The standard sheet of the first row, for the preview in the settings; the name is replaced. */
export function previewSheet(host: ExportHost): DataSheet | null {
  if (!host.store || !host.data) return null;
  const store = host.store;
  const data = host.data;
  const settings = host.settings;
  return inLanguage(settings.sheetLanguage, () => {
    const table = buildTable(store, data, new Map(), true, host.sortKeys);
    const row = table.rows[0];
    if (!row) return null;
    const sheet = buildDataSheet(store, data, row, { teacher: settings.teacherName || text.pdf.teacher, exportDate: today(), contents: settings.sheetContents, courseAverage: table.averages.decimal });
    return { ...sheet, name: messages.plugin.settings.previewName };
  });
}

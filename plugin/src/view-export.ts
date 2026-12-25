import { Notice, type App } from "obsidian";
import { inLanguage, languageInUse, messages } from "../../src/core/index.js";
import { buildDataSheet, dataSheetFileName, type DataSheet } from "./data-sheet.js";
import { contentsField, parseContents } from "./sheet-contents.js";
import { ConfirmModal, FormModal, type FormField } from "./form-modal.js";
import { absoluteFolder, exportFolderFor, folderProblem } from "./export-folder.js";
import { defaultFolders, lookOf, type PluginSettings } from "./settings-data.js";
import { environment, findTypst, hasTemplate as hasTemplateFolder, printHtml, printPdf, writeDataSheets } from "./pdf-export.js";
import { sheetsHtml } from "./sheet-html.js";
import { buildGradeOverview, gradeOverviewFileName } from "./grade-overview.js";
import { gradeOverviewHtml } from "./grade-overview-html.js";
import { buildStatsSheet, statsSheetFileName } from "./stats-sheet.js";
import { statsSheetHtml } from "./stats-sheet-html.js";
import { clampDates, keyListHtml, listPeople, MAX_DATES, MIN_DATES, OVERVIEW_DATES, participationListFileName, participationListHtml, type ListDisplay } from "./participation-list.js";
import { buildTable, sortRows, type Row, type Table } from "./table-model.js";
import type { CourseData, StoreData } from "./store.js";
import { today } from "./view-helpers.js";

const text = messages.plugin;

/** What the PDF export needs from the grades view; the view stays the owner of the state. */
export interface ExportHost {
  readonly app: App;
  readonly settings: PluginSettings;
  readonly store: StoreData | null;
  readonly data: CourseData | null;
  /** The official names. */
  readonly names: ReadonlyMap<string, string>;
  /** The names as shown on the screen, with nicknames in brackets. */
  readonly nicknamedNames: ReadonlyMap<string, string>;
  readonly sortKeys: ReadonlyMap<string, string>;
  table(): Table | null;
  /** The term is closed (read only). */
  isClosed(): boolean;
  courseName(): string;
  /** The category of the lesson grades (participation), for the lessons chart of the evaluation. */
  lessonCategoryId(): string | undefined;
  saveSettings(): Promise<void>;
  /** Shows a status line under the table, optionally with a file to reveal, and redraws. */
  report(status: { message: string; canUndo: boolean; reveal?: string }): void;
}

export type PrintWhat = "overview" | "stats" | "sheets" | "list-lesson" | "list-overview" | "list-key";
const ALL_WHATS: PrintWhat[] = ["overview", "stats", "sheets", "list-lesson", "list-overview", "list-key"];
const WITH_TEACHER: readonly string[] = ["overview", "stats", "sheets"];
const WITH_DISPLAY: readonly string[] = ["overview", "list-lesson", "list-overview"];

/** What one choice in the dialog makes: the page, its orientation and how the saved file is called and reported. */
interface Prepared {
  html: string;
  landscape: boolean;
  fileName: string;
  written: (path: string) => string;
}

const reasonOf = (error: unknown) => (error instanceof Error ? error.message.split("\n")[0]! : String(error));

/** What the dialog works on: the open course, the table as shown and the grade sheets in their own language. */
interface PrintContext {
  host: ExportHost;
  store: StoreData;
  data: CourseData;
  settings: PluginSettings;
  table: Table;
  /** Whether the course has any names at all (else only codes can be printed). */
  hasNames: boolean;
  /** Whether somebody has a nickname that differs from the official name. */
  hasNickname: boolean;
  hasTemplate: boolean;
  sheetLanguage: PluginSettings["sheetLanguage"];
  sheetTable: Table;
  sheetRows: Row[];
  studentId: string | null;
  vaultPath: string;
}

const namesFor = (ctx: PrintContext, useNicknames: boolean) => (useNicknames ? ctx.host.nicknamedNames : ctx.host.names);
const peopleFor = (ctx: PrintContext, display: ListDisplay, useNicknames = false) =>
  listPeople(ctx.table.rows, ctx.data.run.memberships, today(), namesFor(ctx, useNicknames), ctx.host.sortKeys, display);
const teacherOf = (ctx: PrintContext, v: Record<string, string>) => ctx.settings.teacherName || (v.teacher ?? "").trim();
const shortPath = (ctx: PrintContext, target: string) => (ctx.vaultPath !== "" && target.startsWith(`${ctx.vaultPath}/`) ? target.slice(ctx.vaultPath.length + 1) : target);
const headerOf = (ctx: PrintContext) => ({ className: ctx.data.course.className, subject: ctx.data.course.subject, term: ctx.data.course.term });

/** The context for a dialog, or the notice that says why there is nothing to print. */
function printContext(host: ExportHost, initial: PrintWhat, studentId: string | null): PrintContext | string {
  const lists = text.participationList;
  if (!host.store || !host.data) return text.noCourses;
  if (!environment()) return text.pdf.desktopOnly;
  const table = host.table();
  if (!table) return "";
  const settings = host.settings;
  // The grade sheets have their own language (settings, PDF report); grade words stay German.
  const sheetLanguage = settings.sheetLanguage;
  const { store, data } = { store: host.store, data: host.data };
  const sheetTable = inLanguage(sheetLanguage, () => buildTable(store, data, host.names, true, host.sortKeys));
  const ctx: PrintContext = {
    host,
    store,
    data,
    settings,
    table,
    hasNames: host.names.size > 0,
    hasNickname: table.rows.some((r) => host.nicknamedNames.get(r.studentId) !== host.names.get(r.studentId)),
    hasTemplate: settings.templateFolder !== "",
    sheetLanguage,
    sheetTable,
    sheetRows: studentId === null ? sortRows(sheetTable.rows, { column: "name", ascending: true }) : sheetTable.rows.filter((r) => r.studentId === studentId),
    studentId,
    vaultPath: (host.app.vault.adapter as { getBasePath?: () => string }).getBasePath?.() ?? "",
  };
  if (initial === "overview" && table.rows.length === 0) return text.gradeOverview.empty;
  if (initial.startsWith("list") && peopleFor(ctx, "ids").length === 0) return lists.empty;
  return ctx;
}

const showsNames = (ctx: PrintContext, value: (key: string) => string) =>
  value("what") === "list-key" || (WITH_DISPLAY.includes(value("what")) && value("display") === "names" && ctx.hasNames);

function whatField(ctx: PrintContext, initial: PrintWhat): FormField {
  const t = text.printDialog;
  const lists = text.participationList;
  const whats = ctx.studentId === null ? ALL_WHATS : (["sheets"] as PrintWhat[]);
  return {
    key: "what",
    label: t.what,
    description: (value) => {
      const what = value("what") as PrintWhat;
      const own = what.startsWith("list-") ? lists.templateDescriptions[what.slice(5) as "lesson" | "overview" | "key"] : t.whatDescriptions[what as "overview" | "stats" | "sheets"];
      return [own, ...(what === "sheets" && ctx.hasTemplate ? [t.typstSaveOnly] : [])].join(" ");
    },
    kind: "select",
    value: initial,
    options: whats.map((w) => [w, t.whats[w]] as const),
  };
}

function displayFields(ctx: PrintContext): FormField[] {
  const { hasNames, settings } = ctx;
  return [
    {
      key: "display",
      label: text.gradeOverview.display,
      description: (value) => {
        const overview = value("what") === "overview";
        return [value("display") === "ids" ? text.gradeOverview.displayDescription : overview ? text.gradeOverview.privacy : "", ...(hasNames ? [] : [text.gradeOverview.idsOnly])].filter(Boolean).join(" ");
      },
      kind: "select",
      // As the view is set: hidden names mean codes on the sheet.
      value: settings.showNames && hasNames ? "names" : "ids",
      options: [["names", text.gradeOverview.displays.names], ["ids", text.gradeOverview.displays.ids]],
      showWhen: { key: "what", value: WITH_DISPLAY },
    },
    {
      key: "nicknames",
      label: text.gradeOverview.nicknames,
      description: text.gradeOverview.nicknamesDescription,
      kind: "select",
      value: "no",
      options: [["no", text.admin.no], ["yes", text.admin.yes]],
      // Only where names are printed and somebody has a nickname; the grade sheets never carry it.
      visibleWhen: (value) => ctx.hasNickname && showsNames(ctx, value) && value("what") !== "sheets",
    },
  ];
}

function listAndSheetFields(ctx: PrintContext): FormField[] {
  const t = text.printDialog;
  const lists = text.participationList;
  const counts = Array.from({ length: MAX_DATES - MIN_DATES + 1 }, (_, i) => MIN_DATES + i);
  return [
    {
      key: "dates",
      label: lists.dates,
      description: lists.datesDescription,
      kind: "select",
      value: String(OVERVIEW_DATES),
      options: counts.map((n) => [String(n), lists.datesOption(n)] as const),
      showWhen: { key: "what", value: "list-overview" },
    },
    { ...contentsField(ctx.settings.sheetContents), showWhen: { key: "what", value: "sheets" } },
    {
      key: "folder",
      label: t.folder,
      description: (value) => [t.folderDescription, ...(showsNames(ctx, value) || value("what") === "sheets" ? [text.pdf.folderNames] : [])].join(" "),
      kind: "text",
      value: ctx.settings.exportFolder || defaultFolders(languageInUse()).export,
      placeholder: defaultFolders(languageInUse()).export,
      path: { chooseTitle: text.settings.exportFolderChooseTitle, clearTooltip: text.settings.pathClear },
    },
  ];
}

function printFields(ctx: PrintContext, initial: PrintWhat): FormField[] {
  return [
    whatField(ctx, initial),
    // Set once in the plugin settings; asked here only while it is still empty (as for the grade sheets).
    ...(ctx.settings.teacherName === ""
      ? [{ key: "teacher", label: text.pdf.teacher, description: text.pdf.teacherDescription, kind: "text" as const, value: "", showWhen: { key: "what", value: WITH_TEACHER } }]
      : []),
    ...displayFields(ctx),
    ...listAndSheetFields(ctx),
  ];
}

function prepareOverview(ctx: PrintContext, v: Record<string, string>, display: ListDisplay, useNicknames: boolean): Prepared {
  const { store, data, host } = ctx;
  // Sorted as the grade table: by name, or by code while the names stay covered.
  const shown = buildTable(store, data, namesFor(ctx, useNicknames), display === "names", host.sortKeys);
  const sorted = { ...shown, rows: sortRows(shown.rows, { column: "name", ascending: true }) };
  const overview = buildGradeOverview(sorted, { ...headerOf(ctx), teacher: teacherOf(ctx, v), exportDate: today(), display, closed: host.isClosed() });
  const course = data.course;
  return { html: gradeOverviewHtml(overview, languageInUse()), landscape: true, fileName: gradeOverviewFileName(course.className, course.subject, course.term), written: text.gradeOverview.written };
}

function prepareStats(ctx: PrintContext, v: Record<string, string>): Prepared {
  const { store, data, host } = ctx;
  const sheet = buildStatsSheet(buildTable(store, data, new Map(), false), host.lessonCategoryId(), { ...headerOf(ctx), teacher: teacherOf(ctx, v), exportDate: today(), closed: host.isClosed() });
  const course = data.course;
  return { html: statsSheetHtml(sheet, languageInUse()), landscape: true, fileName: statsSheetFileName(course.className, course.subject, course.term), written: text.statsSheet.written };
}

/** The data sheets of the rows in the dialog, in the language of the sheets. */
function buildSheets(ctx: PrintContext, v: Record<string, string>): DataSheet[] {
  const options = { teacher: teacherOf(ctx, v), exportDate: today(), contents: parseContents(v.contents ?? ""), courseAverage: ctx.sheetTable.averages.decimal };
  return inLanguage(ctx.sheetLanguage, () => ctx.sheetRows.map((row) => buildDataSheet(ctx.store, ctx.data, row, options)));
}

function prepareSheets(ctx: PrintContext, v: Record<string, string>): Prepared {
  const course = ctx.data.course;
  const sheets = buildSheets(ctx, v);
  const name = ctx.studentId === null ? null : (ctx.sheetRows[0]?.label ?? ctx.studentId);
  return {
    html: inLanguage(ctx.sheetLanguage, () => sheetsHtml(sheets, lookOf(ctx.settings), ctx.sheetLanguage)),
    landscape: false,
    fileName: dataSheetFileName(course.className, course.subject, course.term, name),
    written: (path) => text.pdf.written(sheets.length, path),
  };
}

function prepareList(ctx: PrintContext, v: Record<string, string>, what: PrintWhat, display: ListDisplay, useNicknames: boolean): Prepared | string {
  const lists = text.participationList;
  const course = ctx.data.course;
  const isKey = what === "list-key";
  if (isKey && !ctx.hasNames) return lists.noNamesForKey;
  const people = peopleFor(ctx, isKey ? "ids" : display, useNicknames);
  const header = { ...headerOf(ctx), term: text.term(course.term) };
  const html = isKey
    ? keyListHtml({ ...header, entries: people.map((p) => ({ studentId: p.studentId, name: p.name })) }, languageInUse())
    : participationListHtml(
        { ...header, names: people.map((p) => p.label), display, ...(what === "list-overview" ? { template: "overview" as const, dates: clampDates(Number(v.dates ?? OVERVIEW_DATES)) } : { template: "lesson" as const, dates: 1 }) },
        languageInUse(),
      );
  return { html, landscape: false, fileName: participationListFileName(course.className, course.subject, course.term, isKey ? "key" : "list"), written: lists.written };
}

/** The page for the choice, or the reason it cannot be made. */
function prepare(ctx: PrintContext, v: Record<string, string>): Prepared | string {
  const what = v.what as PrintWhat;
  if (WITH_TEACHER.includes(what) && teacherOf(ctx, v) === "") return text.pdf.teacherMissing;
  const display: ListDisplay = v.display === "ids" || !ctx.hasNames ? "ids" : "names";
  // Off unless asked; never for the grade sheets, and only where names are printed at all.
  const useNicknames = v.nicknames === "yes" && ctx.hasNickname && what !== "sheets" && (what === "list-key" || display === "names");
  if (what === "overview") return prepareOverview(ctx, v, display, useNicknames);
  if (what === "stats") return prepareStats(ctx, v);
  if (what === "sheets") return prepareSheets(ctx, v);
  return prepareList(ctx, v, what, display, useNicknames);
}

async function printAction(ctx: PrintContext, v: Record<string, string>): Promise<string | null> {
  const t = text.printDialog;
  const page = prepare(ctx, v);
  if (typeof page === "string") return page;
  if (WITH_TEACHER.includes(v.what!) && ctx.settings.teacherName === "") {
    ctx.settings.teacherName = teacherOf(ctx, v);
    await ctx.host.saveSettings();
  }
  try {
    const result = await printHtml(page.html, { landscape: page.landscape });
    // A cancelled dialog is no error: the dialog of Classbinder stays open for another try.
    if (result === "cancelled") return "";
    ctx.host.report({ message: t.sent, canUndo: false });
    return null;
  } catch (error) {
    return t.failed(reasonOf(error));
  }
}

/** The grade sheets through the own Typst template; a template that does not work is named, and the standard PDF offered, never taken silently. */
async function saveWithTemplate(ctx: PrintContext, v: Record<string, string>, env: NonNullable<ReturnType<typeof environment>>, page: Prepared, target: string, done: () => void, standard: () => Promise<void>): Promise<null> {
  const { settings } = ctx;
  let typstProblem: string | null = !findTypst(env, settings.typstPath) ? text.pdf.typstMissing : !hasTemplateFolder(env, settings.templateFolder) ? text.pdf.templateMissing : null;
  if (!typstProblem) {
    try {
      await writeDataSheets(env, { typstPath: settings.typstPath, templateFolder: settings.templateFolder, school: settings.schoolName, language: ctx.sheetLanguage }, buildSheets(ctx, v), target);
      done();
      return null;
    } catch (error) {
      typstProblem = text.pdf.templateProblem(reasonOf(error));
    }
  }
  new ConfirmModal(ctx.host.app, text.pdf.templateTitle, [typstProblem, text.pdf.templateOffer], text.pdf.useStandard, async () => {
    try {
      await standard();
    } catch (error) {
      new Notice(text.pdf.failed(reasonOf(error)), 10000);
    }
  }).open();
  return null;
}

async function saveAction(ctx: PrintContext, env: NonNullable<ReturnType<typeof environment>>, v: Record<string, string>): Promise<string | null> {
  const page = prepare(ctx, v);
  if (typeof page === "string") return page;
  const { settings } = ctx;
  const base = (v.folder ?? "").trim().replace(/\/+$/, "") || defaultFolders(languageInUse()).export;
  const problem = folderProblem(base);
  if (problem) return problem;
  const course = ctx.data.course;
  const folder = absoluteFolder(exportFolderFor(base, course.term, course.className), ctx.vaultPath, env.home);
  if (WITH_TEACHER.includes(v.what!)) settings.teacherName = teacherOf(ctx, v);
  settings.exportFolder = base;
  await ctx.host.saveSettings();
  const target = env.join(folder, page.fileName);
  const done = () => ctx.host.report({ message: page.written(shortPath(ctx, target)), canUndo: false, reveal: target });
  const standard = async () => {
    await printPdf(env, page.html, target);
    done();
  };
  if (v.what === "sheets" && ctx.hasTemplate) return saveWithTemplate(ctx, v, env, page, target, done, standard);
  try {
    await standard();
  } catch (error) {
    return text.pdf.failed(reasonOf(error));
  }
  return null;
}

/**
 * One dialog for everything that goes to paper or PDF: grade overview, evaluation, grade sheets and the lists.
 * "Print …" opens the print dialog of the system and writes no file; "Save as PDF" writes into the chosen folder.
 */
export function openPrintDialog(host: ExportHost, initial: PrintWhat, studentId: string | null = null): void {
  const t = text.printDialog;
  const ctx = printContext(host, initial, studentId);
  if (typeof ctx === "string") return void (ctx !== "" && new Notice(ctx));
  const env = environment()!;
  new FormModal(host.app, t.title(host.courseName()), printFields(ctx, initial), t.print, (v) => printAction(ctx, v), undefined, "printer", true, {
    second: { label: t.save, icon: "file-down", run: (v) => saveAction(ctx, env, v) },
    // Typst always makes a file: with an own template for the grade sheets there is nothing to print.
    mainVisible: (value) => !(value("what") === "sheets" && ctx.hasTemplate),
  }).open();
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

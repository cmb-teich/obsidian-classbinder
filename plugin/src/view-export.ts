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

/**
 * One dialog for everything that goes to paper or PDF: grade overview, evaluation, grade sheets and the lists.
 * "Print …" opens the print dialog of the system and writes no file; "Save as PDF" writes into the chosen folder.
 */
export function openPrintDialog(host: ExportHost, initial: PrintWhat, studentId: string | null = null): void {
  if (!host.store || !host.data) return void new Notice(text.noCourses);
  const env = environment();
  if (!env) return void new Notice(text.pdf.desktopOnly);
  const table = host.table();
  if (!table) return;
  const t = text.printDialog;
  const store = host.store;
  const data = host.data;
  const settings = host.settings;
  const hasNames = host.names.size > 0;
  const lists = text.participationList;
  const namesFor = (useNicknames: boolean) => (useNicknames ? host.nicknamedNames : host.names);
  const peopleFor = (display: ListDisplay, useNicknames = false) => listPeople(table.rows, data.run.memberships, today(), namesFor(useNicknames), host.sortKeys, display);
  const hasNickname = table.rows.some((r) => host.nicknamedNames.get(r.studentId) !== host.names.get(r.studentId));
  if (initial === "overview" && table.rows.length === 0) return void new Notice(text.gradeOverview.empty);
  if (initial.startsWith("list") && peopleFor("ids").length === 0) return void new Notice(lists.empty);
  // The grade sheets have their own language (settings, PDF report); grade words stay German.
  const sheetLanguage = settings.sheetLanguage;
  const sheetTable = inLanguage(sheetLanguage, () => buildTable(store, data, host.names, true, host.sortKeys));
  const sheetRows = studentId === null ? sortRows(sheetTable.rows, { column: "name", ascending: true }) : sheetTable.rows.filter((r) => r.studentId === studentId);
  const whats = studentId === null ? ALL_WHATS : (["sheets"] as PrintWhat[]);
  const label = (what: PrintWhat) => t.whats[what];
  const hasTemplate = settings.templateFolder !== "";
  const counts = Array.from({ length: MAX_DATES - MIN_DATES + 1 }, (_, i) => MIN_DATES + i);
  const showsNames = (value: (key: string) => string) => value("what") === "list-key" || (WITH_DISPLAY.includes(value("what")) && value("display") === "names" && hasNames);

  const fields: FormField[] = [
    {
      key: "what",
      label: t.what,
      description: (value) => {
        const what = value("what") as PrintWhat;
        const own = what.startsWith("list-") ? lists.templateDescriptions[what.slice(5) as "lesson" | "overview" | "key"] : t.whatDescriptions[what as "overview" | "stats" | "sheets"];
        return [own, ...(what === "sheets" && hasTemplate ? [t.typstSaveOnly] : [])].join(" ");
      },
      kind: "select",
      value: initial,
      options: whats.map((w) => [w, label(w)] as const),
    },
    // Set once in the plugin settings; asked here only while it is still empty (as for the grade sheets).
    ...(settings.teacherName === ""
      ? [{ key: "teacher", label: text.pdf.teacher, description: text.pdf.teacherDescription, kind: "text" as const, value: "", showWhen: { key: "what", value: WITH_TEACHER } }]
      : []),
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
      visibleWhen: (value) => hasNickname && showsNames(value) && value("what") !== "sheets",
    },
    {
      key: "dates",
      label: lists.dates,
      description: lists.datesDescription,
      kind: "select",
      value: String(OVERVIEW_DATES),
      options: counts.map((n) => [String(n), lists.datesOption(n)] as const),
      showWhen: { key: "what", value: "list-overview" },
    },
    { ...contentsField(settings.sheetContents), showWhen: { key: "what", value: "sheets" } },
    {
      key: "folder",
      label: t.folder,
      description: (value) => [t.folderDescription, ...(showsNames(value) || value("what") === "sheets" ? [text.pdf.folderNames] : [])].join(" "),
      kind: "text",
      value: settings.exportFolder || defaultFolders(languageInUse()).export,
      placeholder: defaultFolders(languageInUse()).export,
      path: { chooseTitle: text.settings.exportFolderChooseTitle, clearTooltip: text.settings.pathClear },
    },
  ];

  const teacherOf = (v: Record<string, string>) => settings.teacherName || (v.teacher ?? "").trim();
  /** The page for the choice, or the reason it cannot be made. */
  const prepare = (v: Record<string, string>): Prepared | string => {
    const what = v.what as PrintWhat;
    const course = data.course;
    const header = { className: course.className, subject: course.subject, term: course.term };
    if (WITH_TEACHER.includes(what) && teacherOf(v) === "") return text.pdf.teacherMissing;
    const display: ListDisplay = v.display === "ids" || !hasNames ? "ids" : "names";
    // Off unless asked; never for the grade sheets, and only where names are printed at all.
    const useNicknames = v.nicknames === "yes" && hasNickname && what !== "sheets" && (what === "list-key" || display === "names");
    if (what === "overview") {
      // Sorted as the grade table: by name, or by code while the names stay covered.
      const shown = buildTable(store, data, namesFor(useNicknames), display === "names", host.sortKeys);
      const sorted = { ...shown, rows: sortRows(shown.rows, { column: "name", ascending: true }) };
      const overview = buildGradeOverview(sorted, { ...header, teacher: teacherOf(v), exportDate: today(), display, closed: host.isClosed() });
      return { html: gradeOverviewHtml(overview, languageInUse()), landscape: true, fileName: gradeOverviewFileName(course.className, course.subject, course.term), written: text.gradeOverview.written };
    }
    if (what === "stats") {
      const sheet = buildStatsSheet(buildTable(store, data, new Map(), false), host.lessonCategoryId(), { ...header, teacher: teacherOf(v), exportDate: today(), closed: host.isClosed() });
      return { html: statsSheetHtml(sheet, languageInUse()), landscape: true, fileName: statsSheetFileName(course.className, course.subject, course.term), written: text.statsSheet.written };
    }
    if (what === "sheets") {
      const options = { teacher: teacherOf(v), exportDate: today(), contents: parseContents(v.contents ?? ""), courseAverage: sheetTable.averages.decimal };
      const sheets = inLanguage(sheetLanguage, () => sheetRows.map((row) => buildDataSheet(store, data, row, options)));
      const name = studentId === null ? null : (sheetRows[0]?.label ?? studentId);
      return {
        html: inLanguage(sheetLanguage, () => sheetsHtml(sheets, lookOf(settings), sheetLanguage)),
        landscape: false,
        fileName: dataSheetFileName(course.className, course.subject, course.term, name),
        written: (path) => text.pdf.written(sheets.length, path),
      };
    }
    const isKey = what === "list-key";
    if (isKey && !hasNames) return lists.noNamesForKey;
    const shownDisplay: ListDisplay = isKey ? "ids" : display;
    const people = peopleFor(shownDisplay, useNicknames);
    const html = isKey
      ? keyListHtml({ ...header, term: text.term(course.term), entries: people.map((p) => ({ studentId: p.studentId, name: p.name })) }, languageInUse())
      : participationListHtml(
          { ...header, term: text.term(course.term), names: people.map((p) => p.label), display, ...(what === "list-overview" ? { template: "overview" as const, dates: clampDates(Number(v.dates ?? OVERVIEW_DATES)) } : { template: "lesson" as const, dates: 1 }) },
          languageInUse(),
        );
    return { html, landscape: false, fileName: participationListFileName(course.className, course.subject, course.term, isKey ? "key" : "list"), written: lists.written };
  };

  const vaultPath = (host.app.vault.adapter as { getBasePath?: () => string }).getBasePath?.() ?? "";
  const shortPath = (target: string) => (vaultPath !== "" && target.startsWith(`${vaultPath}/`) ? target.slice(vaultPath.length + 1) : target);

  const print = async (v: Record<string, string>): Promise<string | null> => {
    const page = prepare(v);
    if (typeof page === "string") return page;
    if (WITH_TEACHER.includes(v.what!) && settings.teacherName === "") {
      settings.teacherName = teacherOf(v);
      await host.saveSettings();
    }
    try {
      const result = await printHtml(page.html, { landscape: page.landscape });
      // A cancelled dialog is no error: the dialog of Classbinder stays open for another try.
      if (result === "cancelled") return "";
      host.report({ message: t.sent, canUndo: false });
      return null;
    } catch (error) {
      return t.failed(reasonOf(error));
    }
  };

  const save = async (v: Record<string, string>): Promise<string | null> => {
    const page = prepare(v);
    if (typeof page === "string") return page;
    const base = (v.folder ?? "").trim().replace(/\/+$/, "") || defaultFolders(languageInUse()).export;
    const problem = folderProblem(base);
    if (problem) return problem;
    const course = data.course;
    const folder = absoluteFolder(exportFolderFor(base, course.term, course.className), vaultPath, env.home);
    if (WITH_TEACHER.includes(v.what!)) settings.teacherName = teacherOf(v);
    settings.exportFolder = base;
    await host.saveSettings();
    const target = env.join(folder, page.fileName);
    const done = () => host.report({ message: page.written(shortPath(target)), canUndo: false, reveal: target });
    const standard = async () => {
      await printPdf(env, page.html, target);
      done();
    };
    if (v.what !== "sheets" || !hasTemplate) {
      try {
        await standard();
      } catch (error) {
        return text.pdf.failed(reasonOf(error));
      }
      return null;
    }
    // An own template that does not work is named, and the standard PDF offered, never taken silently.
    const sheets = inLanguage(sheetLanguage, () => sheetRows.map((row) => buildDataSheet(store, data, row, { teacher: teacherOf(v), exportDate: today(), contents: parseContents(v.contents ?? ""), courseAverage: sheetTable.averages.decimal })));
    let typstProblem: string | null = !findTypst(env, settings.typstPath) ? text.pdf.typstMissing : !hasTemplateFolder(env, settings.templateFolder) ? text.pdf.templateMissing : null;
    if (!typstProblem) {
      try {
        await writeDataSheets(env, { typstPath: settings.typstPath, templateFolder: settings.templateFolder, school: settings.schoolName, language: sheetLanguage }, sheets, target);
        done();
        return null;
      } catch (error) {
        typstProblem = text.pdf.templateProblem(reasonOf(error));
      }
    }
    new ConfirmModal(host.app, text.pdf.templateTitle, [typstProblem, text.pdf.templateOffer], text.pdf.useStandard, async () => {
      try {
        await standard();
      } catch (error) {
        new Notice(text.pdf.failed(reasonOf(error)), 10000);
      }
    }).open();
    return null;
  };

  new FormModal(host.app, t.title(host.courseName()), fields, t.print, print, undefined, "printer", true, {
    second: { label: t.save, icon: "file-down", run: save },
    // Typst always makes a file: with an own template for the grade sheets there is nothing to print.
    mainVisible: (value) => !(value("what") === "sheets" && hasTemplate),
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

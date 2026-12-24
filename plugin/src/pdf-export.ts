/**
 * Writes data sheets as PDF (desktop only): by default with the PDF printer built into Obsidian (sheet-html.ts),
 * or, when a template folder is set, with the local Typst program and that template.
 * The sheets hold real names, so the data goes to a temporary folder that is removed again,
 * and the PDF only to the folder the user chose (see export-folder.ts).
 */
import type { DataSheet } from "./data-sheet.js";

type NodeRequire = (id: string) => unknown;
interface Fs {
  existsSync(path: string): boolean;
  readdirSync(path: string): string[];
  promises: { mkdtemp(prefix: string): Promise<string>; writeFile(path: string, data: string | Uint8Array): Promise<void>; mkdir(path: string, o: { recursive: true }): Promise<unknown>; rm(path: string, o: { recursive: true; force: true }): Promise<void> };
}
interface ChildProcess {
  execFile(file: string, args: string[], callback: (error: Error | null, stdout: string, stderr: string) => void): void;
}

const nodeRequire = (): NodeRequire | null => (window as unknown as { require?: NodeRequire }).require ?? null;

/** Typst from Homebrew is not on the PATH of apps started from the Dock. */
const TYPST_CANDIDATES = ["/opt/homebrew/bin/typst", "/usr/local/bin/typst", "/usr/bin/typst"];
/** The documented entry file of an own template (docs/typst-vorlage.md). */
export const TEMPLATE_ENTRY = "benotung.typ";

export interface PdfSetup {
  typstPath: string;
  templateFolder: string;
  /** Right part of the header; empty = the school from the template. */
  school: string;
  /** Language the sheets were built in; an own template may follow it. */
  language: "de" | "en";
}

export interface Environment {
  fs: Fs;
  home: string;
  tmp: string;
  join: (...parts: string[]) => string;
  run: (file: string, args: string[]) => Promise<void>;
  showInFolder: (path: string) => void;
}

/** Null on mobile: there is no local Typst there. */
export function environment(): Environment | null {
  const req = nodeRequire();
  if (!req) return null;
  const fs = req("fs") as Fs;
  const os = req("os") as { homedir(): string; tmpdir(): string };
  const path = req("path") as { join(...p: string[]): string };
  const child = req("child_process") as ChildProcess;
  const electron = req("electron") as { shell?: { showItemInFolder(path: string): void } };
  return {
    fs,
    home: os.homedir(),
    tmp: os.tmpdir(),
    join: (...parts) => path.join(...parts),
    run: (file, args) => new Promise((resolve, reject) => child.execFile(file, args, (error, _out, stderr) => (error ? reject(new Error(stderr || error.message)) : resolve()))),
    showInFolder: (p) => electron.shell?.showItemInFolder(p),
  };
}

export function findTypst(env: Environment, configured: string): string | null {
  return [configured, ...TYPST_CANDIDATES].find((p) => p !== "" && env.fs.existsSync(p)) ?? null;
}

/** Whether the folder holds an own template (benotung.typ). */
export const hasTemplate = (env: Environment, folder: string): boolean => folder !== "" && env.fs.existsSync(env.join(folder, TEMPLATE_ENTRY));

/** Typst with the template of the settings; the data go as JSON {school, sheets} in the input "daten". */
export async function writeDataSheets(env: Environment, setup: PdfSetup, sheets: DataSheet[], target: string): Promise<void> {
  const typst = findTypst(env, setup.typstPath);
  if (!typst) throw new Error("typst");
  const folder = setup.templateFolder;
  if (!hasTemplate(env, folder)) throw new Error(TEMPLATE_ENTRY);
  const work = await env.fs.promises.mkdtemp(env.join(env.tmp, "classbinder-"));
  try {
    const data = env.join(work, "daten.json");
    await env.fs.promises.writeFile(data, JSON.stringify({ school: setup.school === "" ? null : setup.school, language: setup.language, sheets }));
    await env.fs.promises.mkdir(target.slice(0, target.lastIndexOf("/")), { recursive: true });
    const main = env.join(folder, TEMPLATE_ENTRY);
    const fonts = env.join(folder, "fonts");
    const fontArgs = env.fs.existsSync(fonts) ? ["--font-path", fonts] : [];
    await env.run(typst, ["compile", "--root", "/", ...fontArgs, "--input", `daten=${data}`, main, target]);
  } finally {
    await env.fs.promises.rm(work, { recursive: true, force: true });
  }
}

/** The hidden window the HTML is printed from; replaced in tests so that no dialog ever opens. */
export interface PrintWindow {
  loadURL(url: string): Promise<void>;
  webContents: {
    printToPDF(options: object): Promise<Uint8Array>;
    print(options: object, callback: (success: boolean, failureReason: string) => void): void;
  };
  destroy(): void;
}
export type PrintWindowFactory = () => PrintWindow;

/** A window without a screen, no Node, no network: the page is only its own HTML. */
const hiddenWindow: PrintWindowFactory = () => {
  const remote = nodeRequire()!("@electron/remote") as { BrowserWindow: new (o: object) => PrintWindow };
  return new remote.BrowserWindow({ show: false, webPreferences: { javascript: true, nodeIntegration: false, contextIsolation: true, sandbox: true } });
};

const dataUrl = (html: string) => `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;

/**
 * The standard PDF: the HTML of sheet-html.ts printed by a hidden window of Obsidian, without a dialog.
 * Scripts run only for the fixed fit-to-page script; the page has no access to Node and loads nothing from outside.
 */
export async function printPdf(env: Environment, html: string, target: string, makeWindow: PrintWindowFactory = hiddenWindow): Promise<void> {
  const win = makeWindow();
  try {
    await win.loadURL(dataUrl(html));
    const pdf = await win.webContents.printToPDF({ pageSize: "A4", printBackground: true, preferCSSPageSize: true });
    await env.fs.promises.mkdir(target.slice(0, target.lastIndexOf("/")), { recursive: true });
    await env.fs.promises.writeFile(target, pdf);
  } finally {
    win.destroy();
  }
}

/**
 * The same HTML through the print dialog of the system; no file is written anywhere. The dialog is the system's own, so the
 * choice of printer, copies and page range is the person's. Size and orientation are given here because the page size of
 * the style sheet counts only for the PDF; the page margins come from the style sheet.
 * A cancelled dialog is an answer, not an error.
 */
export async function printHtml(html: string, options: { landscape: boolean }, makeWindow: PrintWindowFactory = hiddenWindow): Promise<"printed" | "cancelled"> {
  const win = makeWindow();
  try {
    await win.loadURL(dataUrl(html));
    return await new Promise((resolve, reject) => {
      win.webContents.print({ silent: false, printBackground: true, pageSize: "A4", landscape: options.landscape }, (success, reason) => {
        if (success) resolve("printed");
        else if (/cancel/i.test(reason)) resolve("cancelled");
        else reject(new Error(reason || "Print job failed"));
      });
    });
  } finally {
    win.destroy();
  }
}

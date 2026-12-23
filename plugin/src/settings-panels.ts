import { folderProblem } from "./export-folder.js";
import { FileSuggest, FolderSuggest } from "./folder-suggest.js";
import { normalizePath, Notice, Setting, TFile, TFolder, type App, type TextComponent } from "obsidian";
import { isOutsidePath, vaultRelative } from "./file-access.js";
import { parseKeyFilePeople } from "./key-file.js";
import { keyFileStatus, storeFolderStatus, type PathStatus } from "./settings-check.js";
import { REGISTER_PATH } from "./store.js";
import type { GradeColors } from "./grade-tone.js";
import { SHEET_CONTENT_KEYS } from "./data-sheet.js";
import { inLanguage, languageInUse, messages, type Language } from "../../src/core/index.js";
import { environment, findTypst, hasTemplate } from "./pdf-export.js";
import { lookOf } from "./settings-data.js";
import { sheetsHtml } from "./sheet-html.js";
import { Modal } from "obsidian";
import type ClassbinderPlugin from "./main.js";

import { defaultFolders } from "./settings-data.js";

const text = messages.plugin.settings;
const REDRAW_DELAY_MS = 200;

/** The settings as panels for the administration (one place for everything; Obsidian's own settings page only points here). */
export class SettingsPanels {
  constructor(
    private readonly app: App,
    private readonly plugin: ClassbinderPlugin,
    /** Draws the administration again, after the data store or the key file changed. */
    private readonly redraw: () => void,
  ) {}

  private storeStatus: HTMLElement | null = null;
  private keyStatus: HTMLElement | null = null;

  /** Whether the chosen folder and file are there and fit together; shown under the fields, never blocking. */
  private async check(): Promise<void> {
    const { storeFolder, keyFile } = this.plugin.settings;
    const folder = this.app.vault.getAbstractFileByPath(storeFolder);
    const hasCourses = this.app.vault.getAbstractFileByPath(`${storeFolder}/courses.json`) instanceof TFile;
    show(this.storeStatus, storeFolderStatus({ isFolder: folder instanceof TFolder, hasCourses }));
    if (keyFile === "") return show(this.keyStatus, null);
    const content = await this.plugin.files.read(keyFile);
    show(this.keyStatus, keyFileStatus(content === null ? null : parseKeyFilePeople(content), await this.registered(storeFolder)));
  }

  private async registered(storeFolder: string): Promise<string[]> {
    try {
      const list = JSON.parse((await this.plugin.files.read(REGISTER_PATH(storeFolder))) ?? "[]") as { studentId?: unknown }[];
      return list.map((r) => r.studentId).filter((id): id is string => typeof id === "string");
    } catch {
      return [];
    }
  }

  private async setKeyFile(value: string): Promise<void> {
    const path = value.trim();
    // normalizePath would drop the leading "/" of a path outside the vault.
    this.plugin.settings.keyFile = path === "" ? "" : isOutsidePath(path) ? path : normalizePath(path);
    await this.plugin.saveSettings();
    await this.check();
  }

  /** Where the data lives: the folder of the data store and the key file with the names. */
  storage(containerEl: HTMLElement): void {
    // Folder and key file decide which pages exist: draw the administration again once a field is left.
    let changed = false;
    containerEl.addEventListener("input", () => (changed = true));
    containerEl.addEventListener("focusout", (event) => {
      if (!changed || (event.relatedTarget instanceof Node && containerEl.contains(event.relatedTarget))) return;
      changed = false;
      // A moment later, so a click that caused the blur is not lost to the new page.
      window.setTimeout(() => this.redraw(), REDRAW_DELAY_MS);
    });
    new Setting(containerEl)
      .setName(text.storeFolder)
      .setDesc(text.storeFolderDescription)
      .addText((field) => {
        field.setPlaceholder(defaultFolders(languageInUse()).store).setValue(this.plugin.settings.storeFolder).onChange(async (value) => {
          this.plugin.settings.storeFolder = normalizePath(value.trim() || defaultFolders(languageInUse()).store);
          await this.plugin.saveSettings();
          await this.check();
        });
        new FolderSuggest(this.app, field.inputEl);
      });
    this.storeStatus = statusLine(containerEl.lastElementChild as HTMLElement);
    let keyField: TextComponent | null = null;
    new Setting(containerEl)
      .setName(text.keyFile)
      .setDesc(text.keyFileDescription)
      .addText((field) => {
        keyField = field;
        field.setValue(this.plugin.settings.keyFile).onChange((value) => void this.setKeyFile(value));
        new FileSuggest(this.app, field.inputEl, ["csv"]);
      })
      // One field for both places: the system dialog may pick any file, in the vault or outside.
      .addButton((button) =>
        button.setButtonText(text.keyFileChoose).onClick(async () => {
          const chosen = chooseCsv(text.keyFileChooseTitle);
          if (chosen === undefined) return void new Notice(text.keyFileChooseDesktopOnly);
          if (chosen === null) return;
          const path = vaultRelative(chosen, vaultPath(this.app));
          keyField?.setValue(path);
          await this.setKeyFile(path);
        }),
      );
    this.keyStatus = statusLine(containerEl.lastElementChild as HTMLElement);
    void this.check();
  }

  /** How the final grade looks in the table. */
  display(containerEl: HTMLElement): void {
    new Setting(containerEl)
      .setName(text.gradeColors)
      .setDesc(text.gradeColorsDescription)
      .addDropdown((drop) =>
        drop
          .addOptions(text.gradeColorModes)
          .setValue(this.plugin.settings.gradeColors)
          .onChange(async (value) => {
            this.plugin.settings.gradeColors = value as GradeColors;
            await this.plugin.saveSettings();
          }),
      );
  }

  /** Where the PDFs go. */
  printLocation(containerEl: HTMLElement): void {
    new Setting(containerEl)
      .setName(text.exportFolder)
      .setDesc(text.exportFolderDescription)
      .addText((field) => {
        field.setPlaceholder(defaultFolders(languageInUse()).export).setValue(this.plugin.settings.exportFolder).onChange(async (value) => {
          const folder = value.trim().replace(/\/+$/, "") || defaultFolders(languageInUse()).export;
          if (folderProblem(folder)) return;
          this.plugin.settings.exportFolder = folder;
          await this.plugin.saveData(this.plugin.settings);
        });
        new FolderSuggest(this.app, field.inputEl);
      });
  }

  /** A quiet note: the teacher answers for every grade. */
  about(containerEl: HTMLElement): void {
    new Setting(containerEl).setName(text.disclaimerTitle).setDesc(messages.plugin.disclaimer);
  }

  /** What stands on the sheet: signature name, content and the few choices of the standard PDF. */
  printSheet(containerEl: HTMLElement): void {
    const settings = this.plugin.settings;
    new Setting(containerEl)
      .setName(text.teacherName)
      .setDesc(text.teacherNameDescription)
      .addText((field) =>
        field.setValue(settings.teacherName).onChange(async (value) => {
          settings.teacherName = value.trim();
          await this.plugin.saveData(settings);
        }),
      );
    this.contentsSetting(containerEl);
    const save = () => this.plugin.saveData(settings);
    new Setting(containerEl)
      .setName(text.sheetLanguage)
      .setDesc(text.sheetLanguageDescription)
      .addDropdown((drop) =>
        drop
          .addOptions({ de: "Deutsch", en: "English" })
          .setValue(settings.sheetLanguage)
          .onChange(async (value) => {
            settings.sheetLanguage = value as Language;
            await save();
          }),
      );
    new Setting(containerEl)
      .setName(text.sheetTitle)
      .setDesc(text.sheetTitleDescription)
      .addText((field) => field.setPlaceholder(messages.plugin.dataSheet.title).setValue(settings.sheetTitle).onChange(async (value) => {
        settings.sheetTitle = value.trim();
        await save();
      }));
    new Setting(containerEl)
      .setName(text.schoolName)
      .setDesc(text.schoolNameDescription)
      .addText((field) => field.setValue(settings.schoolName).onChange(async (value) => {
        settings.schoolName = value.trim();
        await save();
      }));
    new Setting(containerEl)
      .setName(text.sheetFooter)
      .setDesc(text.sheetFooterDescription)
      .addTextArea((area) => {
        area.inputEl.rows = 2;
        area.setValue(settings.sheetFooter).onChange(async (value) => {
          settings.sheetFooter = value.trim();
          await save();
        });
      });
    new Setting(containerEl)
      .setName(text.sheetSignature)
      .setDesc(text.sheetSignatureDescription)
      .addToggle((toggle) => toggle.setValue(settings.sheetSignature).onChange(async (value) => {
        settings.sheetSignature = value;
        await save();
      }));
    new Setting(containerEl)
      .setName(text.preview)
      .setDesc(text.previewDescription)
      .addButton((button) => button.setButtonText(text.previewButton).onClick(() => {
        const sheet = this.plugin.gradesView()?.previewSheet() ?? null;
        if (!sheet) return void new Notice(text.previewNoCourse);
        new PreviewModal(this.app, inLanguage(settings.sheetLanguage, () => sheetsHtml([sheet], lookOf(settings), settings.sheetLanguage))).open();
      }));
  }

  /** An own Typst template instead of the standard PDF. */
  printTemplate(containerEl: HTMLElement): void {
    const settings = this.plugin.settings;
    const save = () => this.plugin.saveData(settings);
    const env = environment();
    const template = new Setting(containerEl).setName(text.templateFolder).setDesc(text.templateFolderDescription);
    const templateStatus = statusLine(template.settingEl);
    const showTemplate = () => {
      if (!env || settings.templateFolder === "") return show(templateStatus, null);
      const found = hasTemplate(env, settings.templateFolder);
      show(templateStatus, { text: found ? text.templateFound : text.templateNotFound, isProblem: !found });
    };
    let templateField: TextComponent | null = null;
    const setTemplate = async (value: string) => {
      settings.templateFolder = value.trim().replace(/^~(?=\/|$)/, env?.home ?? "~").replace(/\/+$/, "");
      showTemplate();
      await save();
    };
    template
      .addText((field) => {
        templateField = field;
        field.inputEl.addClass("classbinder-wide-input");
        field.setValue(settings.templateFolder).onChange((value) => void setTemplate(value));
      })
      .addButton((button) =>
        button.setButtonText(text.keyFileChoose).onClick(async () => {
          const chosen = chooseFolder(text.templateFolderChooseTitle);
          if (chosen === undefined) return void new Notice(text.keyFileChooseDesktopOnly);
          if (chosen === null) return;
          templateField?.setValue(chosen);
          await setTemplate(chosen);
        }),
      )
      // Empty again means the standard PDF.
      .addExtraButton((button) =>
        button.setIcon("x").setTooltip(text.templateFolderClear).onClick(async () => {
          templateField?.setValue("");
          await setTemplate("");
        }),
      );
    showTemplate();
    const typst = new Setting(containerEl).setName(text.typstPath).setDesc(text.typstPathDescription);
    const typstStatus = statusLine(typst.settingEl);
    const showTypst = () => {
      if (!env || settings.templateFolder === "") return show(typstStatus, null);
      const found = findTypst(env, settings.typstPath);
      show(typstStatus, { text: found ? text.typstFound(found) : text.typstNotFound, isProblem: !found });
    };
    let typstField: TextComponent | null = null;
    const setTypst = async (value: string) => {
      settings.typstPath = value.trim();
      showTypst();
      await save();
    };
    typst
      .addText((field) => {
        typstField = field;
        field.setPlaceholder("/opt/homebrew/bin/typst").setValue(settings.typstPath).onChange((value) => void setTypst(value));
      })
      .addButton((button) =>
        button.setButtonText(text.keyFileChoose).onClick(async () => {
          const chosen = chooseInDialog({ title: text.typstChooseTitle, properties: ["openFile"] });
          if (chosen === undefined) return void new Notice(text.keyFileChooseDesktopOnly);
          if (chosen === null) return;
          typstField?.setValue(chosen);
          await setTypst(chosen);
        }),
      );
    showTypst();
  }

  /** Default content of the grade sheet; notes are never offered. */
  private contentsSetting(containerEl: HTMLElement): void {
    const settings = this.plugin.settings;
    const setting = new Setting(containerEl).setName(text.sheetContents).setDesc(text.sheetContentsDescription);
    setting.settingEl.addClass("classbinder-setting-stacked");
    const group = setting.controlEl.createDiv({ cls: "classbinder-checklist", attr: { role: "group", "aria-label": text.sheetContents } });
    for (const key of SHEET_CONTENT_KEYS) {
      const row = group.createEl("label", { cls: "classbinder-check" });
      const box = row.createEl("input", { type: "checkbox" });
      box.checked = settings.sheetContents[key];
      row.createSpan({ text: messages.plugin.pdf.contentLabels[key] });
      box.addEventListener("change", async () => {
        settings.sheetContents = { ...settings.sheetContents, [key]: box.checked };
        await this.plugin.saveData(settings);
      });
    }
  }
}

const statusLine = (setting: HTMLElement): HTMLElement =>
  setting.querySelector(".setting-item-description")!.createDiv({ cls: "classbinder-path-status", attr: { "aria-live": "polite" } });

function show(el: HTMLElement | null, status: PathStatus | null): void {
  if (!el) return;
  el.setText(status?.text ?? "");
  el.toggleClass("mod-warning", status?.isProblem === true);
}

/** The vault's folder on the disk; empty on phones and tablets. */
function vaultPath(app: App): string {
  const adapter = app.vault.adapter as { getBasePath?: () => string };
  return adapter.getBasePath?.() ?? "";
}

/** The system's open dialog for a CSV file: the chosen path, null when cancelled, undefined without a desktop. */
const chooseCsv = (title: string) => chooseInDialog({ title, properties: ["openFile"], filters: [{ name: "CSV", extensions: ["csv"] }] });
/** The same for a folder. */
const chooseFolder = (title: string) => chooseInDialog({ title, properties: ["openDirectory"] });

function chooseInDialog(options: object): string | null | undefined {
  const req = (window as unknown as { require?: (id: string) => unknown }).require;
  if (!req) return undefined;
  try {
    const remote = req("@electron/remote") as { dialog: { showOpenDialogSync(options: object): string[] | undefined } };
    const chosen = remote.dialog.showOpenDialogSync(options);
    return chosen?.[0] ?? null;
  } catch {
    return undefined;
  }
}

/** The standard PDF on screen, scaled down; the frame runs no scripts. */
class PreviewModal extends Modal {
  constructor(app: App, private readonly html: string) {
    super(app);
  }

  onOpen(): void {
    this.setTitle(text.preview);
    this.modalEl.addClass("classbinder-preview-modal");
    const page = this.contentEl.createDiv({ cls: "classbinder-preview-page" });
    const frame = page.createEl("iframe", { cls: "classbinder-preview-frame", attr: { sandbox: "", title: text.preview } });
    frame.srcdoc = this.html;
  }
}

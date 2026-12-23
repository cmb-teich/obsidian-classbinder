import { folderProblem } from "./export-folder.js";
import { addPathField } from "./path-field.js";
import { styleButton } from "./admin-rows.js";
import { normalizePath, Notice, Setting, TFile, TFolder, type App } from "obsidian";
import { isOutsidePath } from "./file-access.js";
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
      if (!changed || (event.relatedTarget !== null && (event.relatedTarget as Node).instanceOf(Node) && containerEl.contains(event.relatedTarget as Node))) return;
      changed = false;
      // A moment later, so a click that caused the blur is not lost to the new page.
      window.setTimeout(() => this.redraw(), REDRAW_DELAY_MS);
    });
    const defaults = defaultFolders(languageInUse());
    const store = new Setting(containerEl).setName(text.storeFolder).setDesc(text.storeFolderDescription);
    addPathField(store, {
      app: this.app,
      value: this.plugin.settings.storeFolder,
      placeholder: defaults.store,
      kind: "folder",
      suggestFromVault: true,
      chooseTitle: text.storeFolderChooseTitle,
      where: "vault",
      keepInsideAsVaultPath: true,
      onChange: async (value) => {
        this.plugin.settings.storeFolder = normalizePath(value.trim() || defaults.store);
        await this.plugin.saveSettings();
        await this.check();
      },
    });
    this.storeStatus = statusLine(containerEl.lastElementChild as HTMLElement);
    const key = new Setting(containerEl).setName(text.keyFile).setDesc(text.keyFileDescription);
    addPathField(key, {
      app: this.app,
      value: this.plugin.settings.keyFile,
      kind: "file",
      extensions: ["csv"],
      suggestFromVault: true,
      chooseTitle: text.keyFileChooseTitle,
      where: "anywhere",
      keepInsideAsVaultPath: true,
      clearTooltip: text.pathClear,
      onChange: (value) => this.setKeyFile(value),
    });
    this.keyStatus = statusLine(containerEl.lastElementChild as HTMLElement);
    void this.check();
  }

  /** Where the notes go, and what to keep in mind about them. */
  notesLocation(containerEl: HTMLElement): void {
    const defaults = defaultFolders(languageInUse());
    const folder = new Setting(containerEl).setName(text.notesFolder).setDesc(text.notesFolderDescription);
    addPathField(folder, {
      app: this.app,
      value: this.plugin.settings.notesFolder,
      placeholder: defaults.notes,
      kind: "folder",
      suggestFromVault: true,
      chooseTitle: text.notesFolderChooseTitle,
      where: "vault",
      keepInsideAsVaultPath: true,
      onChange: async (value) => {
        this.plugin.settings.notesFolder = normalizePath(value.trim() || defaults.notes);
        await this.plugin.saveSettings();
      },
    });
    containerEl.createEl("p", { cls: "classbinder-muted classbinder-group-empty", text: text.notesBackupHint });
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
    const defaults = defaultFolders(languageInUse());
    const folder = new Setting(containerEl).setName(text.exportFolder).setDesc(text.exportFolderDescription);
    addPathField(folder, {
      app: this.app,
      value: this.plugin.settings.exportFolder,
      placeholder: defaults.export,
      kind: "folder",
      suggestFromVault: true,
      chooseTitle: text.exportFolderChooseTitle,
      where: "anywhere",
      keepInsideAsVaultPath: true,
      clearTooltip: text.pathClear,
      onChange: async (value) => {
        const trimmed = value.trim().replace(/\/+$/, "") || defaults.export;
        if (folderProblem(trimmed)) return;
        this.plugin.settings.exportFolder = trimmed;
        await this.plugin.saveData(this.plugin.settings);
      },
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
      .addButton((button) => (styleButton(button.buttonEl, text.previewButton, "eye"), button).onClick(() => {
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
    const setTemplate = async (value: string) => {
      settings.templateFolder = value.trim().replace(/^~(?=\/|$)/, env?.home ?? "~").replace(/\/+$/, "");
      showTemplate();
      await save();
    };
    addPathField(template, {
      app: this.app,
      value: settings.templateFolder,
      kind: "folder",
      suggestFromVault: true,
      chooseTitle: text.templateFolderChooseTitle,
      where: "anywhere",
      keepInsideAsVaultPath: false,
      clearTooltip: text.templateFolderClear,
      onChange: setTemplate,
    });
    showTemplate();
    const typst = new Setting(containerEl).setName(text.typstPath).setDesc(text.typstPathDescription);
    const typstStatus = statusLine(typst.settingEl);
    const showTypst = () => {
      if (!env || settings.templateFolder === "") return show(typstStatus, null);
      const found = findTypst(env, settings.typstPath);
      show(typstStatus, { text: found ? text.typstFound(found) : text.typstNotFound, isProblem: !found });
    };
    const setTypst = async (value: string) => {
      settings.typstPath = value.trim();
      showTypst();
      await save();
    };
    addPathField(typst, {
      app: this.app,
      value: settings.typstPath,
      placeholder: "/opt/homebrew/bin/typst",
      kind: "file",
      suggestFromVault: false,
      chooseTitle: text.typstChooseTitle,
      where: "anywhere",
      keepInsideAsVaultPath: false,
      clearTooltip: text.pathClear,
      onChange: setTypst,
    });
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
      box.addEventListener("change", () => {
        settings.sheetContents = { ...settings.sheetContents, [key]: box.checked };
        void this.plugin.saveData(settings);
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

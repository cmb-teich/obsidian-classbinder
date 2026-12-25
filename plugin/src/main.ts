import { getLanguage, Plugin, type WorkspaceLeaf } from "obsidian";
import { z } from "zod";
import { messages, pickLanguage, useLanguage } from "../../src/core/index.js";
import { desktopFiles, routedFiles, type FileAccess } from "./file-access.js";
import { trackedFiles, type TrackedFiles } from "./tracked-files.js";
import { DEFAULT_SETTINGS, ClassbinderSettingTab, migrateSettings, settingsNeedSaving, type PluginSettings } from "./settings.js";
import { CONVERSATION_VIEW, ConversationView } from "./conversation-view.js";
import type { AdminPage } from "./admin-areas.js";
import { NotesService } from "./notes-service.js";
import { GradesView, VIEW_TYPE } from "./view.js";

// No code generation at runtime: Obsidian's review forbids eval and new Function.
z.config({ jitless: true });

/** Set by the check build for pictures (CLASSBINDER_FORCE_LANGUAGE); replaced by `undefined` in every other build. */
declare const CLASSBINDER_FORCE_LANGUAGE: "de" | "en" | undefined;

const text = messages.plugin;

export default class ClassbinderPlugin extends Plugin {
  settings: PluginSettings = { ...DEFAULT_SETTINGS };
  notes!: NotesService;

  async onload(): Promise<void> {
    // The interface follows Obsidian's language (no language setting of its own).
    const language = pickLanguage(CLASSBINDER_FORCE_LANGUAGE ?? getLanguage());
    useLanguage(language);
    const stored = (await this.loadData()) as Record<string, unknown> | null;
    // Without settings, a store of 1.0.0 in its old folder keeps its place.
    const legacyStore = stored === null && (await this.app.vault.adapter.exists("Classbinder/courses.json"));
    this.settings = migrateSettings(stored, language, legacyStore);
    if (settingsNeedSaving(stored)) await this.saveData(this.settings);
    this.notes = new NotesService(this.app, () => this.settings.notesFolder);
    // An entry that was started and left empty goes away once another file is looked at.
    this.registerEvent(this.app.workspace.on("layout-change", () => void this.notes.clearPending()));
    this.registerEvent(this.app.workspace.on("active-leaf-change", () => void this.notes.clearPending()));
    this.registerView(VIEW_TYPE, (leaf) => new GradesView(leaf, this));
    this.registerView(CONVERSATION_VIEW, (leaf) => new ConversationView(leaf, () => this.gradesView()));
    this.addRibbonIcon("graduation-cap", text.ribbon, () => void this.openView());
    this.addCommand({ id: "open-view", name: text.commands.open, callback: () => void this.openView() });
    this.addCommand({ id: "grade-lesson", name: text.commands.gradeLesson, callback: () => void this.withView((v) => v.startLesson()) });
    this.addCommand({ id: "add-assessment", name: text.commands.addAssessment, callback: () => void this.withView((v) => v.startAssessment()) });
    this.addCommand({ id: "toggle-names", name: text.commands.toggleNames, callback: () => void this.withView((v) => v.toggleNames()) });
    this.addCommand({ id: "export-data-sheets", name: text.commands.exportDataSheets, callback: () => void this.withView((v) => v.exportDataSheets(null)) });
    this.addCommand({ id: "grade-overview", name: text.commands.gradeOverview, callback: () => void this.withView((v) => v.openPrint("overview")) });
    this.addCommand({ id: "stats-sheet", name: text.commands.statsSheet, callback: () => void this.withView((v) => v.openPrint("stats")) });
    this.addCommand({ id: "participation-list", name: text.commands.participationList, callback: () => void this.withView((v) => v.openPrint("list-lesson")) });
    // No default hotkey: the user chooses one, if wanted.
    this.addCommand({ id: "write-note", name: text.commands.writeNote, callback: () => void this.withView((v) => void v.writeNote()) });
    this.addCommand({ id: "open-admin", name: text.commands.admin, callback: () => void this.openAdmin() });
    this.addCommand({ id: "reload", name: text.commands.reload, callback: () => void this.withView((v) => void v.reload(true)) });
    this.addSettingTab(new ClassbinderSettingTab(this.app, this));
  }

  onunload(): void {
    void this.notes.clearPending();
  }

  /** Vault paths through the vault adapter (desktop and mobile); "/…" and "~/…" through Node's fs, desktop only. */
  get files(): TrackedFiles {
    this.tracked ??= trackedFiles(routedFiles(this.vaultFiles, desktopFiles()));
    return this.tracked;
  }

  private tracked: TrackedFiles | null = null;

  private get vaultFiles(): FileAccess {
    const adapter = this.app.vault.adapter;
    return {
      read: async (path) => ((await adapter.exists(path)) ? adapter.read(path) : null),
      write: async (path, content) => {
        const folder = path.slice(0, path.lastIndexOf("/"));
        if (folder !== "" && !(await adapter.exists(folder))) await adapter.mkdir(folder);
        await adapter.write(path, content);
      },
      list: async (folder) => ((await adapter.exists(folder)) ? (await adapter.list(folder)).files : []),
      folders: async (folder) => ((await adapter.exists(folder)) ? (await adapter.list(folder)).folders : []),
      // Undo of a created file also removes the folder it left empty (a new class or subject).
      remove: async (path) => {
        if (await adapter.exists(path)) await adapter.remove(path);
        const folder = path.slice(0, path.lastIndexOf("/"));
        if (folder === "" || !(await adapter.exists(folder))) return;
        const left = await adapter.list(folder);
        // rmdir without "recursive" fails on macOS (EISDIR); the folder is known to be empty here.
        if (left.files.length === 0 && left.folders.length === 0) await adapter.rmdir(folder, true);
      },
    };
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
      if (leaf.view instanceof GradesView) void leaf.view.reload(false);
    }
  }

  private async openView(): Promise<GradesView> {
    const { workspace } = this.app;
    let leaf: WorkspaceLeaf | null = workspace.getLeavesOfType(VIEW_TYPE)[0] ?? null;
    if (!leaf) {
      leaf = workspace.getLeaf("tab");
      await leaf.setViewState({ type: VIEW_TYPE, active: true });
    }
    await workspace.revealLeaf(leaf);
    return leaf.view as GradesView;
  }

  /** Opens the administration of the grades view, on a page if given. */
  async openAdmin(page?: AdminPage): Promise<void> {
    await this.withView((v) => void v.startAdmin(page));
  }

  private async withView(action: (view: GradesView) => void): Promise<void> {
    const view = await this.openView();
    await view.ready;
    action(view);
  }

  /** The open grades view, whose course the conversation view shows. */
  gradesView(): GradesView | null {
    const view = this.app.workspace.getLeavesOfType(VIEW_TYPE)[0]?.view;
    return view instanceof GradesView ? view : null;
  }

  /** Opens the conversation page for one student next to the table, or reuses an open one. */
  async openConversation(studentId: string): Promise<void> {
    const { workspace } = this.app;
    const leaf = workspace.getLeavesOfType(CONVERSATION_VIEW)[0] ?? workspace.getLeaf("tab");
    await leaf.setViewState({ type: CONVERSATION_VIEW, active: true, state: { studentId } });
    await workspace.revealLeaf(leaf);
  }
}

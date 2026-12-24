/** Notes in the vault: open (and create) a note for today, read the last dates, and clear an entry that stayed empty. */
import { MarkdownView, TFile, TFolder, type App, type WorkspaceLeaf } from "obsidian";
import { messages } from "../../src/core/index.js";
import { addDay, carriedPath, carryOver, foldersBelow, importedText, lastEntryDate, renamedSubjectNote, movedStudentNote, latestDayEnd, removeEmptyDay, trashKindOf, weekdayOf, type TrashKind } from "./notes.js";
import type { NoteListing } from "./notes-targets.js";
import { today } from "./view-helpers.js";

/** How long a freshly opened note may still move its cursor by itself (restoring the position of the last visit). */
const SETTLE_MS = 80;

/** A day opened by "+" that must disappear again if nothing was written into it. */
interface Pending {
  path: string;
  date: string;
  /** The file was created for this entry; it goes away with the empty entry. */
  created: boolean;
}

/** What a run of renames did: how many notes got the new name, and which stayed where they were. */
export interface RenameResult {
  renamed: number;
  skipped: string[];
}

export interface NoteState {
  exists: boolean;
  /** Date of the latest entry; null for a file without one. */
  last: string | null;
}

export class NotesService {
  /** Entries that were started here; each is looked at again when a leaf closes or changes. */
  private pending: Pending[] = [];
  /** Called when an empty entry or file was removed, so the list of notes can be drawn again. */
  onCleared: (() => void) | null = null;

  constructor(private readonly app: App, private readonly rootFolder: () => string = () => "") {}

  /** The file of a note, if there is one: under the names of the language in use or of another language. */
  private fileOf(listing: NoteListing): TFile | null {
    for (const path of [listing.path, ...listing.alternatives]) {
      const file = this.app.vault.getFileByPath(path);
      if (file) return file;
    }
    return null;
  }

  /** Opens the note with today's entry and puts the cursor into it; creates the file at the first entry. */
  async write(listing: NoteListing): Promise<void> {
    await this.clearPending();
    const date = today();
    const weekday = weekdayOf(date, messages.format.locale);
    const existing = this.fileOf(listing);
    const file = existing ?? (await this.createFile(listing.path, ""));
    let line = 0;
    let created = false;
    await this.app.vault.process(file, (text) => {
      const result = addDay(text, date, weekday);
      line = result.line;
      created = result.created;
      return result.text;
    });
    // An entry that was there before is only continued, never cleared.
    await this.open(file, line);
    // Registered after opening: a layout change while the leaf is made must not clear it.
    if (created) this.pending.push({ path: file.path, date, created: existing === null });
  }

  /** Adds an old note to the file of a person, in a day of its own date; the file is made if needed. Nothing is opened. */
  async takeOver(listing: NoteListing, item: { date: string; intro: string; note: string }): Promise<void> {
    const file = this.fileOf(listing) ?? (await this.createFile(listing.path, ""));
    const weekday = weekdayOf(item.date, messages.format.locale);
    await this.app.vault.process(file, (text) => importedText(text, { date: item.date, weekday, intro: item.intro, note: item.note }));
  }

  /** Copies the notes of a class into the next school year; files that exist there are left alone. Returns how many were copied. */
  async copyYear(root: string, className: string, fromYear: string, toYear: string, originLine: string): Promise<number> {
    const folder = this.app.vault.getFolderByPath(`${root.replace(/\/+$/, "")}/${fromYear}/${className}`);
    if (!folder) return 0;
    let copied = 0;
    const walk = async (parent: TFolder): Promise<void> => {
      for (const child of parent.children) {
        if (child instanceof TFolder) await walk(child);
        else if (child instanceof TFile && child.extension === "md") {
          const target = carriedPath(child.path, root, fromYear, toYear, className);
          if (target === null || this.app.vault.getFileByPath(target)) continue;
          await this.createFile(target, carryOver(await this.app.vault.read(child), originLine));
          copied++;
        }
      }
    };
    await walk(folder);
    return copied;
  }

  /** The markdown files below a folder, or none for a folder that is not there. */
  private markdownBelow(path: string): TFile[] {
    const folder = this.app.vault.getFolderByPath(path);
    const files: TFile[] = [];
    const collect = (parent: TFolder): void => {
      for (const child of parent.children) {
        if (child instanceof TFolder) collect(child);
        else if (child instanceof TFile && child.extension === "md") files.push(child);
      }
    };
    if (folder) collect(folder);
    return files;
  }

  /**
   * Renames files to the paths `target` gives. A file whose new name is taken, or whose rename fails (a file system that does not tell
   * upper from lower case, a locked file), keeps its name; the run goes on, and the paths that stayed are returned. Nothing is overwritten.
   */
  private async renameAll(files: readonly TFile[], target: (path: string) => string | null): Promise<RenameResult> {
    const result: RenameResult = { renamed: 0, skipped: [] };
    for (const file of files) {
      const path = file.path;
      const to = target(path);
      if (to === null) continue;
      try {
        if (this.app.vault.getFileByPath(to)) {
          result.skipped.push(path);
          continue;
        }
        await this.ensureFolder(to.slice(0, to.lastIndexOf("/")));
        await this.app.fileManager.renameFile(file, to);
        result.renamed++;
      } catch (error) {
        console.error("Classbinder: renaming a note failed", error);
        result.skipped.push(path);
      }
    }
    return result;
  }

  /** A subject got a new code: its notes in every class and year are renamed with it (Obsidian keeps links to them). */
  async renameSubjectCode(root: string, oldCode: string, newCode: string, subjectFolders: readonly string[]): Promise<RenameResult> {
    const files = this.markdownBelow(root.replace(/\/+$/, ""));
    return this.renameAll(files, (path) => renamedSubjectNote(path, oldCode, newCode, subjectFolders));
  }

  /** A person changed the class: the note of the school year goes with them into the folder of the new class. */
  async moveStudentNotes(root: string, year: string, code: string, fromClass: string, toClass: string, studentFolders: readonly string[]): Promise<RenameResult> {
    const files = this.markdownBelow(`${root.replace(/\/+$/, "")}/${year}/${fromClass}`);
    return this.renameAll(files, (path) => movedStudentNote(path, code, fromClass, toClass, studentFolders));
  }

  /** What Obsidian does with a deleted file, for the question before deleting. */
  trashKind(): TrashKind {
    const vault = this.app.vault as unknown as { getConfig?: (key: string) => unknown };
    return trashKindOf(vault.getConfig?.("trashOption"));
  }

  /** Deletes a note as Obsidian is set to (trash, never a hard delete of our own); open tabs of it close, a waiting empty entry is forgotten. */
  async remove(listing: NoteListing): Promise<void> {
    const file = this.fileOf(listing);
    if (!file) return;
    const { path } = file;
    this.pending = this.pending.filter((p) => p.path !== path);
    for (const leaf of this.app.workspace.getLeavesOfType("markdown")) if (leaf.view instanceof MarkdownView && leaf.view.file?.path === path) leaf.detach();
    await this.app.fileManager.trashFile(file);
    await this.removeEmptyFolders(path);
    this.onCleared?.();
  }

  /** Opens a note as it is, without adding anything. */
  async show(listing: NoteListing): Promise<boolean> {
    const file = this.fileOf(listing);
    if (!file) return false;
    await this.open(file, "latest");
    return true;
  }

  /** For the list: whether the file is there and the date of its last entry. */
  async state(listing: NoteListing): Promise<NoteState> {
    const file = this.fileOf(listing);
    if (!file) return { exists: false, last: null };
    return { exists: true, last: lastEntryDate(await this.app.vault.cachedRead(file)) };
  }

  /** The own notes of a class: the files next to the general note, which are not the general note. */
  ownTitles(classFolder: string, general: readonly string[]): string[] {
    const folder = this.app.vault.getFolderByPath(classFolder);
    if (!folder) return [];
    return folder.children
      .filter((child): child is TFile => child instanceof TFile && child.extension === "md")
      .map((file) => file.basename)
      .filter((name) => !general.includes(name));
  }

  /** Removes every started entry that is still empty once its file is no longer open anywhere; a file made only for it goes too. */
  async clearPending(): Promise<void> {
    const waiting = this.pending;
    this.pending = [];
    let removed = false;
    for (const pending of waiting) {
      const file = this.app.vault.getFileByPath(pending.path);
      if (!file) continue;
      // While the note is open the entry stays, even empty: the next keystroke goes under its heading.
      if (this.leafOf(file)) {
        this.pending.push(pending);
        continue;
      }
      let emptied = false;
      await this.app.vault.process(file, (text) => {
        const result = removeEmptyDay(text, pending.date);
        if (result === null) return text;
        removed = true;
        emptied = pending.created && result.trim() === "";
        return result;
      });
      if (emptied) {
        await this.app.fileManager.trashFile(file);
        await this.removeEmptyFolders(pending.path);
      }
    }
    if (removed) this.onCleared?.();
  }

  /** After a note is gone: the folders it leaves empty, up to but not including the notes folder. A folder with any file in it, hidden or not, stays. */
  private async removeEmptyFolders(filePath: string): Promise<void> {
    const root = this.rootFolder();
    if (root === "") return;
    for (const path of foldersBelow(filePath, root)) {
      const folder = this.app.vault.getFolderByPath(path);
      if (!folder) continue;
      // The adapter lists hidden files too, which the vault does not show.
      const listing = await this.app.vault.adapter.list(path);
      if (listing.files.length > 0 || listing.folders.length > 0) return;
      await this.app.fileManager.trashFile(folder);
    }
  }

  private async createFile(path: string, content: string): Promise<TFile> {
    await this.ensureFolder(path.slice(0, path.lastIndexOf("/")));
    return this.app.vault.create(path, content);
  }

  private async ensureFolder(path: string): Promise<void> {
    if (path === "" || this.app.vault.getAbstractFileByPath(path) instanceof TFolder) return;
    await this.ensureFolder(path.slice(0, Math.max(0, path.lastIndexOf("/"))));
    await this.app.vault.createFolder(path);
  }

  /**
   * In a leaf that shows the note already, else in a new one beside the plugin view; the cursor goes to the line asked for, with focus,
   * every time. A leaf that was just made restores its own cursor once it is loaded, so the position is set again a moment later.
   */
  private async open(file: TFile, where: number | "latest"): Promise<void> {
    const leaf = this.leafOf(file) ?? this.app.workspace.getLeaf("split", "vertical");
    await leaf.openFile(file);
    this.app.workspace.setActiveLeaf(leaf, { focus: true });
    const view = leaf.view;
    if (!(view instanceof MarkdownView)) return;
    const place = () => {
      if (leaf.view !== view) return;
      const { editor } = view;
      // Only the cursor moves; the file is not changed.
      const line = where === "latest" ? latestDayEnd(editor.getValue()) : where;
      const position = { line, ch: editor.getLine(line).length };
      editor.focus();
      editor.setCursor(position);
      editor.scrollIntoView({ from: position, to: position }, true);
    };
    place();
    const win = view.containerEl.win;
    await new Promise<void>((resolve) => win.requestAnimationFrame(() => resolve()));
    place();
    win.setTimeout(place, SETTLE_MS);
  }

  private leafOf(file: TFile): WorkspaceLeaf | null {
    return this.app.workspace.getLeavesOfType("markdown").find((l) => l.view instanceof MarkdownView && l.view.file?.path === file.path) ?? null;
  }
}

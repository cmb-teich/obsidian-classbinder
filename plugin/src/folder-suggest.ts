import { AbstractInputSuggest, TFile, TFolder, type App } from "obsidian";
import { openOnClick } from "./open-on-click.js";

/** Suggests vault folders when the field is clicked and while typing; a path outside the vault (/… or ~/…) is typed by hand. */
export class FolderSuggest extends AbstractInputSuggest<TFolder> {
  private showAll = false;
  /** Focuses the field and shows the folders: what the "choose" button does where there is no system dialog. */
  readonly reveal: () => void;

  constructor(app: App, private readonly input: HTMLInputElement) {
    super(app, input);
    this.reveal = openOnClick(input, (value) => (this.showAll = value));
  }

  protected getSuggestions(query: string): TFolder[] {
    if (query.startsWith("/") || query.startsWith("~")) return [];
    const needle = this.showAll ? "" : query.toLowerCase();
    return this.app.vault
      .getAllLoadedFiles()
      .filter((f): f is TFolder => f instanceof TFolder && !f.isRoot() && f.path.toLowerCase().includes(needle))
      .sort((a, b) => a.path.localeCompare(b.path, "de"));
  }

  renderSuggestion(folder: TFolder, el: HTMLElement): void {
    el.setText(folder.path);
  }

  selectSuggestion(folder: TFolder): void {
    this.setValue(folder.path);
    this.input.dispatchEvent(new Event("input", { bubbles: true }));
    this.close();
  }
}

/** Suggests vault files with one of the given extensions when the field is clicked and while typing, e.g. the key file (CSV). */
export class FileSuggest extends AbstractInputSuggest<TFile> {
  private showAll = false;
  readonly reveal: () => void;

  constructor(app: App, private readonly input: HTMLInputElement, private readonly extensions: readonly string[]) {
    super(app, input);
    this.reveal = openOnClick(input, (value) => (this.showAll = value));
  }

  protected getSuggestions(query: string): TFile[] {
    const needle = this.showAll ? "" : query.toLowerCase();
    return this.app.vault
      .getFiles()
      .filter((f) => this.extensions.includes(f.extension.toLowerCase()) && f.path.toLowerCase().includes(needle))
      .sort((a, b) => a.path.localeCompare(b.path, "de"));
  }

  renderSuggestion(file: TFile, el: HTMLElement): void {
    el.setText(file.path);
  }

  selectSuggestion(file: TFile): void {
    this.setValue(file.path);
    this.input.dispatchEvent(new Event("input", { bubbles: true }));
    this.close();
  }
}

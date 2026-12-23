import { AbstractInputSuggest, TFile, TFolder, type App } from "obsidian";

/** Suggests vault folders while typing; a path outside the vault (/… or ~/…) is typed by hand. */
export class FolderSuggest extends AbstractInputSuggest<TFolder> {
  constructor(app: App, private readonly input: HTMLInputElement) {
    super(app, input);
  }

  protected getSuggestions(query: string): TFolder[] {
    if (query.startsWith("/") || query.startsWith("~")) return [];
    const needle = query.toLowerCase();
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
    this.input.dispatchEvent(new Event("input"));
    this.close();
  }
}

/** Suggests vault files with one of the given extensions while typing, e.g. the key file (CSV). */
export class FileSuggest extends AbstractInputSuggest<TFile> {
  constructor(app: App, private readonly input: HTMLInputElement, private readonly extensions: readonly string[]) {
    super(app, input);
  }

  protected getSuggestions(query: string): TFile[] {
    const needle = query.toLowerCase();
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
    this.input.dispatchEvent(new Event("input"));
    this.close();
  }
}

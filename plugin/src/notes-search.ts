/** The quick search for "write note": class, subject or person, then today's entry opens. */
import { SuggestModal, type App } from "obsidian";
import { messages } from "../../src/core/index.js";
import { searchTargets, type NoteListing } from "./notes-targets.js";

const notes = messages.plugin.notesTab;

export class NoteSearchModal extends SuggestModal<NoteListing> {
  constructor(app: App, private readonly targets: readonly NoteListing[], private readonly choose: (listing: NoteListing) => void) {
    super(app);
    this.setPlaceholder(notes.searchPlaceholder);
    this.emptyStateText = notes.searchEmpty;
  }

  getSuggestions(query: string): NoteListing[] {
    return searchTargets(this.targets, query).slice(0, 50);
  }

  renderSuggestion(listing: NoteListing, el: HTMLElement): void {
    const { kind, className } = listing.target;
    // A person shows its name (or code) as the title; the class stands beside it.
    const title = kind === "student" ? listing.title : `${className} ${listing.title}`;
    el.createDiv({ text: title });
    el.createDiv({ cls: "classbinder-muted", text: kind === "student" ? `${className} · ${notes.kinds.student}` : notes.kinds[kind] });
  }

  onChooseSuggestion(listing: NoteListing): void {
    this.choose(listing);
  }
}

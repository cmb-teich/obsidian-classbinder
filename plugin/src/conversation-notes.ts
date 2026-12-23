/// <reference types="obsidian" />
import { conversationNotesSchema, messages, setConversationNote, type ConversationNote, type Course } from "../../src/core/index.js";
import type { FileAccess } from "./file-access.js";

const text = messages.plugin.notes;
const SAVE_DELAY_MS = 800;

export const notePath = (root: string, studentId: string) => `${root}/notes/${studentId}.json`;

export async function loadNotes(files: FileAccess, root: string, studentId: string): Promise<ConversationNote[]> {
  const content = await files.read(notePath(root, studentId));
  return content === null ? [] : conversationNotesSchema.parse(JSON.parse(content));
}

export interface HistoryEntry { course: string; updatedOn: string; text: string }

/** The notes of all other courses, newest first; a deleted course still shows its ID. */
export function noteHistory(notes: readonly ConversationNote[], courseId: string, courses: readonly Course[]): HistoryEntry[] {
  return notes
    .filter((n) => n.courseId !== courseId)
    .sort((a, b) => b.updatedOn.localeCompare(a.updatedOn))
    .map((n) => {
      const course = courses.find((c) => c.id === n.courseId);
      const label = course ? `${course.className} · ${course.subject} · ${messages.plugin.term(course.term)}` : n.courseId;
      return { course: label, updatedOn: n.updatedOn, text: n.text };
    });
}

export interface NoteContext { files: FileAccess; root: string; studentId: string; courseId: string; courses: readonly Course[]; today: () => string; shownDate: (iso: string) => string }

/**
 * Text field that saves by itself. Every open editor is listed here, so the table panel and the
 * conversation page show the same text, and a pending save is written before a page is redrawn.
 */
export class NoteEditor {
  private static readonly open = new Set<NoteEditor>();
  private timer: number | null = null;
  private readonly area: HTMLTextAreaElement;
  private readonly status: HTMLElement;
  private notes: ConversationNote[] = [];

  /** Writes what is still waiting; called before a page with an editor is drawn again or closed. */
  static async flushAll(): Promise<void> {
    await Promise.all([...NoteEditor.open].map((editor) => editor.flush()));
  }

  constructor(container: HTMLElement, private readonly ctx: NoteContext) {
    NoteEditor.open.add(this);
    this.area = container.createEl("textarea", { cls: "classbinder-note", attr: { rows: "8", "aria-label": text.fieldLabel, maxlength: "20000" } });
    this.status = container.createDiv({ cls: "classbinder-muted classbinder-note-status", attr: { "aria-live": "polite" } });
    container.createDiv({ cls: "classbinder-muted", text: text.privacy });
    const history = container.createDiv();
    this.area.addEventListener("input", () => this.schedule());
    this.area.addEventListener("blur", () => void this.flush());
    void this.load(history);
  }

  private async load(history: HTMLElement): Promise<void> {
    this.notes = await loadNotes(this.ctx.files, this.ctx.root, this.ctx.studentId);
    const own = this.notes.find((n) => n.courseId === this.ctx.courseId);
    if (activeDocument.activeElement !== this.area) this.area.value = own?.text ?? "";
    this.showSaved(own);
    const entries = noteHistory(this.notes, this.ctx.courseId, this.ctx.courses);
    if (entries.length === 0) return;
    const details = history.createEl("details", { cls: "classbinder-conversation-details" });
    details.createEl("summary", { text: text.history(entries.length) });
    for (const entry of entries) {
      const item = details.createDiv({ cls: "classbinder-note-history" });
      item.createDiv({ cls: "classbinder-muted", text: `${entry.course} · ${this.ctx.shownDate(entry.updatedOn)}` });
      item.createDiv({ cls: "classbinder-note-text", text: entry.text });
    }
  }

  private schedule(): void {
    if (this.timer !== null) window.clearTimeout(this.timer);
    this.status.setText(text.unsaved);
    this.timer = window.setTimeout(() => void this.flush(), SAVE_DELAY_MS);
  }

  async flush(): Promise<void> {
    if (this.timer === null) return this.forgetIfGone();
    window.clearTimeout(this.timer);
    this.timer = null;
    const { files, root, studentId, courseId, today } = this.ctx;
    const current = await loadNotes(files, root, studentId);
    this.notes = setConversationNote(current, courseId, this.area.value, today());
    await files.write(notePath(root, studentId), JSON.stringify(conversationNotesSchema.parse(this.notes), null, 2) + "\n");
    const own = this.notes.find((n) => n.courseId === courseId);
    this.showSaved(own);
    for (const other of NoteEditor.open) if (other !== this) other.update(studentId, courseId, this.area.value, own);
    this.forgetIfGone();
  }

  private update(studentId: string, courseId: string, value: string, own: ConversationNote | undefined): void {
    if (this.ctx.studentId !== studentId || this.ctx.courseId !== courseId) return;
    if (activeDocument.activeElement !== this.area && this.timer === null) this.area.value = value;
    this.showSaved(own);
  }

  private showSaved(own: ConversationNote | undefined): void {
    this.status.setText(own ? text.saved(this.ctx.shownDate(own.updatedOn)) : "");
  }

  private forgetIfGone(): void {
    if (!this.area.isConnected && this.timer === null) NoteEditor.open.delete(this);
  }
}

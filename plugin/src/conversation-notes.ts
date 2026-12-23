/// <reference types="obsidian" />
/** The conversation notes of versions before 1.3.0 (notes/<code>.json); they are only read, to be taken over into the Markdown notes. */
import { conversationNotesSchema, type ConversationNote } from "../../src/core/index.js";
import type { FileAccess } from "./file-access.js";

export const notePath = (root: string, studentId: string) => `${root}/notes/${studentId}.json`;

export async function loadNotes(files: FileAccess, root: string, studentId: string): Promise<ConversationNote[]> {
  const content = await files.read(notePath(root, studentId));
  return content === null ? [] : conversationNotesSchema.parse(JSON.parse(content));
}

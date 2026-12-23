/** The entries a path field offers: all of them until the user types, then those that contain the text. */
export function suggestedEntries(entries: readonly string[], query: string, showAll: boolean): string[] {
  // A path typed from the root or the home folder is outside the vault: nothing to offer.
  if (query.startsWith("/") || query.startsWith("~")) return [];
  const needle = showAll ? "" : query.trim().toLowerCase();
  return entries.filter((entry) => entry.toLowerCase().includes(needle));
}

/** The selected row after an arrow key; it stops at both ends. */
export function moveSelection(current: number, delta: 1 | -1, count: number): number {
  if (count === 0) return -1;
  return Math.min(count - 1, Math.max(0, current + delta));
}

/** What the user does at the field. A bare focus (a dialog focusing its first field) must not open the list. */
export type FieldAction = "focus" | "click" | "type" | "arrow-down";

export function opensList(action: FieldAction): boolean {
  return action !== "focus";
}

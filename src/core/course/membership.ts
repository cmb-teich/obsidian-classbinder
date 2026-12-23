import type { Hint } from "../errors.js";
import { messages } from "../messages.js";
import type { Entry } from "../schemas/entries.js";
import { OPEN_END, type Membership } from "../schemas/records.js";

/** Hint for dated entries outside the memberships of one student in one course. */
export function membershipHints(entries: readonly Entry[], periods: readonly Membership[]): Hint[] {
  if (periods.length === 0) return [];
  const isCovered = (date: string) => periods.some((p) => p.from <= date && date <= (p.to ?? OPEN_END));
  const outside = entries.filter((e) => e.date !== undefined && !isCovered(e.date)).map((e) => e.id);
  return outside.length === 0 ? [] : [{ code: "W06", message: messages.hints.outsideMembership(outside) }];
}

import type { Hint } from "../errors.js";
import { HUNDRED, sum } from "../math/statistics.js";
import { Fraction } from "../math/fraction.js";
import { messages } from "../messages.js";
import type { Entry, EntryStatus } from "../schemas/entries.js";
import type { Category } from "../schemas/profile.js";
import type { ExcludedCounts } from "./types.js";

const withStatus = (entries: readonly Entry[], status: EntryStatus) => entries.filter((e) => e.status === status);

export function countExcluded(entries: readonly Entry[]): ExcludedCounts {
  return {
    notGraded: withStatus(entries, "notGraded").length,
    excused: withStatus(entries, "excused").length,
    pending: withStatus(entries, "pending").length,
  };
}

export function weightSumHints(categories: Category[]): Hint[] {
  const total = sum(categories.filter((c) => c.isActive).map((c) => Fraction.fromNumber(c.weight)));
  return total.compare(HUNDRED) === 0 ? [] : [{ code: "W01", message: messages.hints.weightSum(total.toString()) }];
}

export function pendingWorkHints(entries: readonly Entry[]): Hint[] {
  const pending = withStatus(entries, "pending").map((e) => e.id);
  return pending.length === 0 ? [] : [{ code: "W04", message: messages.hints.pendingWork(pending) }];
}

/** Without any counting category there is no grade, not even from the previous term. */
export function missingResultHints(hasPreviousGrade: boolean): Hint[] {
  return hasPreviousGrade
    ? [{ code: "W03", message: messages.hints.onlyPreviousTerm() }]
    : [{ code: "W02", message: messages.hints.noCategory() }];
}

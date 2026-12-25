import type { AdminPage } from "./admin-areas.js";

/** What to do next on an empty start, so every empty page can offer exactly one sentence and one button. Pure. */

export type NextStep =
  | { kind: "create-store" }
  | { kind: "add-class" }
  | { kind: "add-catalog-subject" }
  | { kind: "assign-subject"; className: string }
  | { kind: "add-students"; className: string };

export interface StartState {
  hasStore: boolean;
  classes: { name: string; activeMembers: number; isArchived: boolean }[];
  courses: { className: string; term: string }[];
  /** Subjects in the catalogue (they are assigned to classes). */
  catalogSize: number;
  term: string;
}

/** Store, subject in the catalogue (nothing else works without one), class, subject for the class, subject for the class, students: the first step that is missing; null when none is. */
export function nextStep(state: StartState): NextStep | null {
  if (!state.hasStore) return { kind: "create-store" };
  const classes = state.classes.filter((c) => !c.isArchived);
  if (classes.length === 0) return state.catalogSize === 0 ? { kind: "add-catalog-subject" } : { kind: "add-class" };
  const hasSubject = (name: string) => state.courses.some((c) => c.className === name && c.term === state.term);
  const withoutSubject = classes.find((c) => !hasSubject(c.name));
  if (withoutSubject) return state.catalogSize === 0 ? { kind: "add-catalog-subject" } : { kind: "assign-subject", className: withoutSubject.name };
  const empty = classes.find((c) => c.activeMembers === 0);
  return empty ? { kind: "add-students", className: empty.name } : null;
}

/** What the administration does on arrival: the page, the class, and the dialog to open at once. */
export type PendingDialog = "add-class" | "add-catalog-subject" | "assign-subject" | "add-students";
export interface AdminTarget {
  page: AdminPage;
  className?: string;
  then: PendingDialog;
}

/** Where a step leads; the store is made in the view, so it has no target. */
export function adminTarget(step: Exclude<NextStep, { kind: "create-store" }>): AdminTarget {
  switch (step.kind) {
    case "add-class":
      return { page: "classes", then: "add-class" };
    case "add-catalog-subject":
      return { page: "subjects", then: "add-catalog-subject" };
    case "assign-subject":
      return { page: "class", className: step.className, then: "assign-subject" };
    case "add-students":
      return { page: "class", className: step.className, then: "add-students" };
  }
}

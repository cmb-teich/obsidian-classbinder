import { describe, expect, it } from "vitest";
import { adminTarget, nextStep } from "../../plugin/src/next-step.js";

const klass = (name: string, activeMembers = 0, isArchived = false) => ({ name, activeMembers, isArchived });
const course = (className: string, term = "2026-27-1") => ({ className, term });
const base = { hasStore: true, classes: [], courses: [], catalogSize: 0, term: "2026-27-1" };

describe("the next step on an empty start", () => {
  it("asks for the data store first", () => {
    expect(nextStep({ ...base, hasStore: false })).toEqual({ kind: "create-store" });
  });

  it("asks for a class when there is none, archived classes do not count", () => {
    expect(nextStep(base)).toEqual({ kind: "add-class" });
    expect(nextStep({ ...base, classes: [klass("AX22", 5, true)] })).toEqual({ kind: "add-class" });
  });

  it("asks for a subject in the catalogue when the class has no subject and the catalogue is empty", () => {
    expect(nextStep({ ...base, classes: [klass("AX23")] })).toEqual({ kind: "add-catalog-subject" });
  });

  it("asks to assign a subject to exactly the class that has none", () => {
    const step = nextStep({ ...base, classes: [klass("AX22", 3), klass("AX23")], courses: [course("AX22")], catalogSize: 2 });
    expect(step).toEqual({ kind: "assign-subject", className: "AX23" });
  });

  it("asks for students once a subject is assigned and nobody is in the class", () => {
    expect(nextStep({ ...base, classes: [klass("AX23")], courses: [course("AX23")], catalogSize: 1 })).toEqual({ kind: "add-students", className: "AX23" });
  });

  it("has nothing to ask when classes, subjects and students exist", () => {
    expect(nextStep({ ...base, classes: [klass("AX23", 4)], courses: [course("AX23")], catalogSize: 1 })).toBeNull();
  });

  it("looks at the subjects of the given term only", () => {
    const step = nextStep({ ...base, classes: [klass("AX23", 4)], courses: [course("AX23", "2025-26-2")], catalogSize: 1 });
    expect(step).toEqual({ kind: "assign-subject", className: "AX23" });
  });
});

describe("where a step leads", () => {
  it("opens the page of the step with its dialog, for exactly that class", () => {
    expect(adminTarget({ kind: "add-class" })).toEqual({ page: "classes", then: "add-class" });
    expect(adminTarget({ kind: "add-catalog-subject" })).toEqual({ page: "grades", then: "add-catalog-subject" });
    expect(adminTarget({ kind: "assign-subject", className: "AX23" })).toEqual({ page: "class", className: "AX23", then: "assign-subject" });
    expect(adminTarget({ kind: "add-students", className: "AX23" })).toEqual({ page: "class", className: "AX23", then: "add-students" });
  });
});

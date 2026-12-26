import { describe, expect, it } from "vitest";
import { adminTarget, nextStep } from "../../plugin/src/next-step.js";
import { inLanguage, messages } from "../../src/core/index.js";

const klass = (name: string, activeMembers = 0, isArchived = false) => ({ name, activeMembers, isArchived });
const course = (className: string, term = "2026-27-1") => ({ className, term });
const base = { hasStore: true, classes: [], courses: [], catalogSize: 0, term: "2026-27-1" };

describe("the hint after creating the data store", () => {
  it("names the subjects first, because the administration opens there, then the class", () => {
    expect(nextStep({ ...base, hasStore: true })).toEqual({ kind: "add-catalog-subject" });
    expect(inLanguage("de", () => messages.plugin.setup.created("Classbinder"))).toContain("deine Fächer an, danach die erste Klasse");
    expect(inLanguage("en", () => messages.plugin.setup.created("Classbinder"))).toContain("add your subjects, then the first class");
  });
});

describe("the next step on an empty start", () => {
  it("asks for the data store first", () => {
    expect(nextStep({ ...base, hasStore: false })).toEqual({ kind: "create-store" });
  });

  it("asks for the first subject while there is none and no class, then for a class", () => {
    expect(nextStep(base)).toEqual({ kind: "add-catalog-subject" });
    expect(nextStep({ ...base, catalogSize: 2 })).toEqual({ kind: "add-class" });
  });

  it("archived classes do not count as classes", () => {
    expect(nextStep({ ...base, catalogSize: 1, classes: [klass("AX22", 5, true)] })).toEqual({ kind: "add-class" });
    expect(nextStep({ ...base, classes: [klass("AX22", 5, true)] })).toEqual({ kind: "add-catalog-subject" });
  });

  it("lets a class be created before any subject; it then asks for the subject", () => {
    expect(nextStep({ ...base, classes: [klass("AX23")] })).toEqual({ kind: "add-catalog-subject" });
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
    expect(adminTarget({ kind: "add-catalog-subject" })).toEqual({ page: "subjects", then: "add-catalog-subject" });
    expect(adminTarget({ kind: "assign-subject", className: "AX23" })).toEqual({ page: "class", className: "AX23", then: "assign-subject" });
    expect(adminTarget({ kind: "add-students", className: "AX23" })).toEqual({ page: "class", className: "AX23", then: "add-students" });
  });
});

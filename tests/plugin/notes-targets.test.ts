import { describe, expect, it } from "vitest";
import { noteSections, ownListing, searchTargets, type SectionInput } from "../../plugin/src/notes-targets.js";
import { translations } from "../../src/core/index.js";

const names = (({ general, subjects, students }) => ({ general, subjects, students }))(translations.de!.plugin.noteFiles);

const input: SectionInput = {
  root: "Classbinder/Notizen",
  term: "2026/27-1",
  className: "AX23",
  subjects: ["M", "D"],
  studentIds: ["GV390", "AB123", "QQ777"],
  displayNames: new Map([["GV390", "Zora Zeder"], ["AB123", "Anna Beispiel"]]),
  sortKeys: new Map([["GV390", "zeder zora"], ["AB123", "beispiel anna"]]),
  showNames: true,
  names,
  ownTitles: ["Elternabend", "Fahrt"],
};

describe("note sections of a class", () => {
  it("lists general, own, subjects and students with their files", () => {
    const sections = noteSections(input);
    expect(sections.general.path).toBe("Classbinder/Notizen/2026-27/AX23/AX23 Allgemein.md");
    expect(sections.own.map((t) => [t.title, t.path])).toEqual([
      ["Elternabend", "Classbinder/Notizen/2026-27/AX23/Elternabend.md"],
      ["Fahrt", "Classbinder/Notizen/2026-27/AX23/Fahrt.md"],
    ]);
    expect(sections.subjects.map((t) => t.title)).toEqual(["D", "M"]);
    expect(sections.subjects[0]!.path).toBe("Classbinder/Notizen/2026-27/AX23/Fächer/AX23 D.md");
  });
  it("sorts students by name, then by code for those without a name, and shows the name only while names are shown", () => {
    expect(noteSections(input).students.map((t) => t.title)).toEqual(["Anna Beispiel", "Zora Zeder", "QQ777"]);
    expect(noteSections({ ...input, showNames: false }).students.map((t) => t.title)).toEqual(["AB123", "GV390", "QQ777"]);
  });
  it("never puts a name into a file path or the head", () => {
    for (const t of noteSections(input).students) expect(t.path).not.toMatch(/Anna|Zora/);
  });
});

describe("search", () => {
  const all = noteSections(input);
  it("finds by class and subject, by code and by name", () => {
    const targets = [all.general, ...all.subjects, ...all.students];
    expect(searchTargets(targets, "AX23 D").map((t) => t.title)).toEqual(["D"]);
    expect(searchTargets(targets, "gv39").map((t) => t.target.key)).toEqual(["GV390"]);
    expect(searchTargets(targets, "zora").map((t) => t.target.key)).toEqual(["GV390"]);
  });
  it("lists everything for an empty query", () => {
    expect(searchTargets([all.general, ...all.subjects], "")).toHaveLength(3);
  });
});

describe("own notes", () => {
  it("puts a new own note next to the general note, with a safe file name", () => {
    const own = ownListing(noteSections(input).general, "Eltern: 3/4");
    expect(own.path).toBe("Classbinder/Notizen/2026-27/AX23/Eltern 3-4.md");
    expect(own.title).toBe("Eltern: 3/4");
    expect(own.target).toEqual({ kind: "own", key: "Eltern: 3/4", className: "AX23", year: "2026-27" });
  });
});

describe("other languages", () => {
  const en = (({ general, subjects, students }) => ({ general, subjects, students }))(translations.en!.plugin.noteFiles);
  it("knows the file names of the other language for the same note", () => {
    const sections = noteSections({ ...input, otherNames: [en] });
    expect(sections.general.alternatives).toEqual(["Classbinder/Notizen/2026-27/AX23/AX23 General.md"]);
    expect(sections.subjects[0]!.alternatives).toEqual(["Classbinder/Notizen/2026-27/AX23/Subjects/AX23 D.md"]);
    expect(sections.students[0]!.alternatives[0]).toMatch(/\/Students\//);
  });
  it("has none when the names are the same", () => {
    expect(noteSections({ ...input, otherNames: [names] }).general.alternatives).toEqual([]);
  });
});

describe("subject names", () => {
  const named = { ...input, subjectNames: new Map([["M", "Mathematik"], ["D", "Deutsch"]]) };
  it("shows the name with the code in brackets, and the code alone without a name", () => {
    expect(noteSections(named).subjects.map((l) => l.title)).toEqual(["Deutsch (D)", "Mathematik (M)"]);
    expect(noteSections({ ...named, subjectNames: new Map([["D", "Deutsch"]]) }).subjects.map((l) => l.title)).toEqual(["Deutsch (D)", "M"]);
    expect(noteSections(input).subjects.map((l) => l.title)).toEqual(["D", "M"]);
  });
  it("names the file by class, name and code and finds the subject by class and code or by name", () => {
    const { subjects } = noteSections(named);
    expect(subjects[1]!.path).toBe("Classbinder/Notizen/2026-27/AX23/Fächer/AX23 Mathematik (M).md");
    expect(searchTargets(subjects, "AX23 M").map((l) => l.target.key)).toEqual(["M"]);
    expect(searchTargets(subjects, "mathe").map((l) => l.target.key)).toEqual(["M"]);
  });
});

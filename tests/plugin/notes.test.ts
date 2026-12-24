import { describe, expect, it } from "vitest";
import {
  addDay,
  carriedPath,
  foldersBelow,
  carryOver,
  latestDayEnd,
  dayHeading,
  findDays,
  subjectFileName,
  importedText,
  lastEntryDate,
  movedStudentNote,
  notePath,
  renamedSubjectNote,
  removeEmptyDay,
  schoolYearOf,
  type NoteTarget,
  trashKindOf,
  weekdayOf,
} from "../../plugin/src/notes.js";
import { translations } from "../../src/core/index.js";

const namesOf = (language: "de" | "en") => {
  const { general, subjects, students } = translations[language]!.plugin.noteFiles;
  return { general, subjects, students };
};

describe("school year", () => {
  it("is taken from the term", () => {
    expect(schoolYearOf("2026/27-1")).toBe("2026-27");
    expect(schoolYearOf("2026/27-2")).toBe("2026-27");
    expect(schoolYearOf("2099/00-1")).toBe("2099-00");
  });
  it("keeps an unknown term name as it is, safe for a folder name", () => {
    expect(schoolYearOf("Herbst/Kurs")).toBe("Herbst-Kurs");
  });
});

describe("paths", () => {
  const base = { root: "Classbinder/Notizen", year: "2026-27", className: "AX23" };
  const de = namesOf("de");
  const en = namesOf("en");
  it("puts the class, the subjects and the students in their own places (German)", () => {
    expect(notePath({ ...base, names: de, kind: "general" })).toBe("Classbinder/Notizen/2026-27/AX23/AX23 (Allgemein).md");
    expect(notePath({ ...base, names: de, kind: "subject", key: "D" })).toBe("Classbinder/Notizen/2026-27/AX23/Fächer/AX23 (D).md");
    expect(notePath({ ...base, names: de, kind: "student", key: "GV390" })).toBe("Classbinder/Notizen/2026-27/AX23/Schüler/AX23 (GV390).md");
  });
  it("uses English folder names for the English interface", () => {
    expect(notePath({ ...base, names: en, kind: "general" })).toBe("Classbinder/Notizen/2026-27/AX23/AX23 (General).md");
    expect(notePath({ ...base, names: en, kind: "subject", key: "D" })).toBe("Classbinder/Notizen/2026-27/AX23/Subjects/AX23 (D).md");
    expect(notePath({ ...base, names: en, kind: "student", key: "GV390" })).toBe("Classbinder/Notizen/2026-27/AX23/Students/AX23 (GV390).md");
  });
  it("makes the name of an own note safe for a file name", () => {
    expect(notePath({ ...base, names: de, kind: "own", key: 'Elternabend: 3/4 "Mai"?' })).toBe("Classbinder/Notizen/2026-27/AX23/Elternabend 3-4 Mai.md");
  });
  it("does not let a trailing slash of the root double", () => {
    expect(notePath({ ...base, root: "Notizen/", names: de, kind: "general" })).toBe("Notizen/2026-27/AX23/AX23 (Allgemein).md");
  });
  it("names a subject note by class and code, like the day headings: no subject name in the file name", () => {
    expect(subjectFileName("AX23", "D")).toBe("AX23 (D)");
    expect(notePath({ ...base, names: de, kind: "subject", key: "D" })).toBe("Classbinder/Notizen/2026-27/AX23/Fächer/AX23 (D).md");
  });
  it("keeps characters a file name or link would not take out of a subject code", () => {
    expect(subjectFileName("AX23", "W/P #1")).toBe("AX23 (W-P 1)");
  });
  it("names a person by class and code, never by name", () => {
    expect(notePath({ ...base, names: de, kind: "student", key: "GV390" })).toBe("Classbinder/Notizen/2026-27/AX23/Schüler/AX23 (GV390).md");
    expect(notePath({ ...base, names: en, kind: "student", key: "GV390" })).toBe("Classbinder/Notizen/2026-27/AX23/Students/AX23 (GV390).md");
  });
});

describe("renaming a subject's notes with its code", () => {
  const folders = ["Fächer", "Subjects"];
  const base = "Classbinder/Notizen/2026-27/AX23";
  it("renames the subject note of every class and year", () => {
    expect(renamedSubjectNote(`${base}/Fächer/AX23 (D).md`, "D", "DE", folders)).toBe(`${base}/Fächer/AX23 (DE).md`);
    expect(renamedSubjectNote("Notes/2025-26/BY25/Subjects/BY25 (D).md", "D", "DE", folders)).toBe("Notes/2025-26/BY25/Subjects/BY25 (DE).md");
  });
  it("leaves every other file alone", () => {
    expect(renamedSubjectNote(`${base}/Fächer/AX23 (M).md`, "D", "DE", folders)).toBeNull();
    expect(renamedSubjectNote(`${base}/AX23 (D).md`, "D", "DE", folders)).toBeNull();
    expect(renamedSubjectNote(`${base}/Schüler/AX23 (D).md`, "D", "DE", folders)).toBeNull();
    expect(renamedSubjectNote(`${base}/Fächer/BY25 (D).md`, "D", "DE", folders)).toBeNull();
    expect(renamedSubjectNote(`${base}/Fächer/AX23 (D) Kopie.md`, "D", "DE", folders)).toBeNull();
    expect(renamedSubjectNote("D.md", "D", "DE", folders)).toBeNull();
  });
});

describe("day headings", () => {
  it("has a fixed form with the weekday in brackets", () => {
    expect(dayHeading("2026-12-23", "Mi")).toBe("## 2026-12-23 (Mi)");
    expect(dayHeading("2026-12-23", "")).toBe("## 2026-12-23");
  });
  it("reads the bracketed, the bare weekday and no weekday as the same day", () => {
    expect(findDays("## 2026-12-23 (Mi)\n## 2026-12-22 Di\n## 2026-12-21").map((d) => d.date)).toEqual(["2026-12-23", "2026-12-22", "2026-12-21"]);
  });
  it("finds the days outside the head and outside code fences", () => {
    const text = ["---", "title: x", "## 2020-01-01 Mi", "---", "intro", "## 2026-12-23 Mi", "a", "```", "## 2025-01-01", "```", "## 2026-12-01", "b", "## not a day", "c"].join("\n");
    expect(findDays(text).map((d) => d.date)).toEqual(["2026-12-23", "2026-12-01"]);
  });
  it("reads the weekday as optional and ignores other levels", () => {
    expect(findDays("## 2026-12-23\n### 2026-12-22 Di\n# 2026-12-21").map((d) => d.date)).toEqual(["2026-12-23"]);
  });
  it("finds the latest date, not the first", () => {
    expect(lastEntryDate("## 2026-12-01 Di\n\n## 2026-12-23 Mi\n")).toBe("2026-12-23");
    expect(lastEntryDate("nothing")).toBeNull();
  });
});

describe("adding a day", () => {
  it("starts a new text with the day", () => {
    const result = addDay("", "2026-12-23", "Mi");
    expect(result.text).toBe("## 2026-12-23 (Mi)\n\n\n");
    expect(result.line).toBe(2);
    expect(result.created).toBe(true);
  });
  it("leaves a blank line between the heading and the text, and the cursor in the paragraph below", () => {
    for (const before of ["", "intro\n", "## 2026-12-01 Di\nold\n", "intro\n\n## 2026-12-01 (Di)\nold\n"]) {
      const { text, line } = addDay(before, "2026-12-23", "Mi");
      const lines = text.split("\n");
      expect(lines[line]).toBe("");
      expect(lines[line - 1]).toBe("");
      expect(lines[line - 2]).toBe("## 2026-12-23 (Mi)");
    }
  });
  it("puts the newest day on top, below the head and the introduction", () => {
    const before = ["---", "studentId: GV390", "---", "Intro line", "", "## 2026-12-01 Di", "old", ""].join("\n");
    const result = addDay(before, "2026-12-23", "Mi");
    expect(result.text).toBe(["---", "studentId: GV390", "---", "Intro line", "", "## 2026-12-23 (Mi)", "", "", "", "## 2026-12-01 Di", "old", ""].join("\n"));
    expect(result.text.split("\n")[result.line]).toBe("");
    expect(result.text.split("\n")[result.line - 2]).toBe("## 2026-12-23 (Mi)");
  });
  it("sorts an earlier date below a later one", () => {
    const before = "## 2026-12-23 Mi\nnew\n\n## 2026-12-01 Di\nold\n";
    const result = addDay(before, "2026-12-10", "Do");
    expect(findDays(result.text).map((d) => d.date)).toEqual(["2026-12-23", "2026-12-10", "2026-12-01"]);
    expect(result.text).toContain("new\n");
    expect(result.text).toContain("old\n");
  });
  it("writes on in the day that exists and does not add another heading", () => {
    const before = "## 2026-12-23 Mi\nfirst\n\n## 2026-12-01 Di\nold\n";
    const result = addDay(before, "2026-12-23", "Mi");
    expect(result.text).toBe(before);
    expect(result.created).toBe(false);
    expect(result.text.split("\n")[result.line]).toBe("first");
  });
  it("finds a day written with the weekday in brackets and does not add a second one", () => {
    const before = "## 2026-12-23 (Mi)\nfirst\n";
    const result = addDay(before, "2026-12-23", "Mi");
    expect(result.text).toBe(before);
    expect(result.created).toBe(false);
  });
  it("puts the cursor into a paragraph below the heading of an existing empty day, without calling it new", () => {
    const before = "## 2026-12-23 Mi\n\n## 2026-12-01 Di\nold\n";
    const result = addDay(before, "2026-12-23", "Mi");
    expect(result.created).toBe(false);
    expect(result.text).toBe("## 2026-12-23 Mi\n\n\n## 2026-12-01 Di\nold\n");
    expect(result.text.split("\n")[result.line]).toBe("");
    expect(result.line).toBe(2);
    // Asked again, nothing is added.
    expect(addDay(result.text, "2026-12-23", "Mi").text).toBe(result.text);
  });
  it("appends below an introduction when there is no day yet and keeps every foreign line", () => {
    const before = "# My notes\n- [ ] call parents\nsome text";
    const result = addDay(before, "2026-12-23", "Mi");
    expect(result.text.startsWith(before)).toBe(true);
    expect(findDays(result.text)).toHaveLength(1);
  });
  it("keeps Windows line breaks and umlauts", () => {
    const before = "---\r\nclass: AX23\r\n---\r\n## 2026-12-01 Di\r\nÜbung läuft gut\r\n";
    const result = addDay(before, "2026-12-23", "Mi");
    expect(result.text.includes("\r\n")).toBe(true);
    expect(result.text.replace(/\r\n/g, "").includes("\n")).toBe(false);
    expect(result.text).toContain("Übung läuft gut");
    expect(findDays(result.text).map((d) => d.date)).toEqual(["2026-12-23", "2026-12-01"]);
  });
  it("does not take a heading in the head for a day", () => {
    const before = "---\n## 2026-12-23 Mi\n---\n";
    expect(findDays(before)).toHaveLength(0);
  });
});

describe("removing an empty day", () => {
  it("takes a day away that is still empty and leaves all else", () => {
    const before = ["---", "a: 1", "---", "Intro", "", "## 2026-12-01 Di", "old", ""].join("\n");
    const added = addDay(before, "2026-12-23", "Mi").text;
    const removed = removeEmptyDay(added, "2026-12-23");
    expect(removed).not.toBeNull();
    expect(findDays(removed!).map((d) => d.date)).toEqual(["2026-12-01"]);
    expect(removed).toContain("Intro");
    expect(removed).toContain("old");
  });
  it("returns the original for the typical case of a text that has a blank line before its days", () => {
    const before = "Intro\n\n## 2026-12-01 Di\nold\n";
    expect(removeEmptyDay(addDay(before, "2026-12-23", "Mi").text, "2026-12-23")).toBe(before);
  });
  it("keeps a day that has any text, a task or even a space of text", () => {
    expect(removeEmptyDay("## 2026-12-23 Mi\nx\n", "2026-12-23")).toBeNull();
    expect(removeEmptyDay("## 2026-12-23 Mi\n- [ ] task\n", "2026-12-23")).toBeNull();
  });
  it("does nothing when the day is not there", () => {
    expect(removeEmptyDay("## 2026-12-01 Di\nold\n", "2026-12-23")).toBeNull();
  });
  it("works with Windows line breaks", () => {
    const added = addDay("## 2026-12-01 Di\r\nold\r\n", "2026-12-23", "Mi").text;
    const removed = removeEmptyDay(added, "2026-12-23");
    expect(removed).not.toBeNull();
    expect(removed).toContain("old\r\n");
    expect(findDays(removed!)).toHaveLength(1);
  });
});

describe("taking over old conversation notes", () => {
  it("writes the old text into a day of its date, below an own line of origin", () => {
    const text = importedText("", { date: "2026-11-03", weekday: "Di", intro: translations.de!.plugin.noteFiles.importedFrom("D · 1. Halbjahr 2026/27"), note: "Spricht ungern.\nZweite Zeile" });
    expect(text).toContain("## 2026-11-03 (Di)\n\nAus der Gesprächsnotiz");
    expect(text).toContain("Aus der Gesprächsnotiz (D · 1. Halbjahr 2026/27):");
    expect(text).toContain("Spricht ungern.\nZweite Zeile");
  });
  it("adds to a day that exists without touching its text", () => {
    const before = "## 2026-11-03 Di\nmy own text\n";
    const text = importedText(before, { date: "2026-11-03", weekday: "Di", intro: "From", note: "old" });
    expect(text.startsWith(before.trimEnd())).toBe(true);
    expect(text).toContain("old");
    expect(findDays(text)).toHaveLength(1);
  });
});

describe("carrying a note over to the next school year", () => {
  it("marks the origin below the head and above the first day, and keeps every day", () => {
    const before = "---\naliases:\n  - AX23 D\n---\n## 2026-12-23 Mi\ntext\n";
    const after = carryOver(before, "Übernommen aus 2026-27");
    expect(after.startsWith("---\naliases:\n  - AX23 D\n---\n")).toBe(true);
    expect(after).toContain("Übernommen aus 2026-27");
    expect(after.indexOf("Übernommen aus")).toBeLessThan(after.indexOf("## 2026-12-23 Mi"));
    expect(after).toContain("## 2026-12-23 Mi\ntext\n");
  });
  it("handles a file without a head", () => {
    const after = carryOver("## 2026-12-23 Mi\ntext\n", "Übernommen aus 2026-27");
    expect(after.startsWith("Übernommen aus 2026-27")).toBe(true);
    expect(after).toContain("## 2026-12-23 Mi\ntext");
  });
});

describe("weekday", () => {
  it("is short and without a dot", () => {
    expect(weekdayOf("2026-12-23", "de-DE")).toBe("Mi");
    expect(weekdayOf("2026-12-23", "en-US")).toBe("Wed");
  });
});

describe("carried path", () => {
  it("moves a note of the class folder into the next year, with its subfolder", () => {
    expect(carriedPath("N/2026-27/AX23/Schüler/AX23 (GV390).md", "N", "2026-27", "2027-28", "AX23")).toBe("N/2027-28/AX23/Schüler/AX23 (GV390).md");
    expect(carriedPath("N/2026-27/AX23/Allgemein.md", "N/", "2026-27", "2027-28", "AX23")).toBe("N/2027-28/AX23/Allgemein.md");
  });
  it("leaves other classes and years alone", () => {
    expect(carriedPath("N/2026-27/AX24/Allgemein.md", "N", "2026-27", "2027-28", "AX23")).toBeNull();
    expect(carriedPath("N/2025-26/AX23/Allgemein.md", "N", "2026-27", "2027-28", "AX23")).toBeNull();
  });
});

describe("where the cursor goes when a note is opened", () => {
  it("is the end of the text of the newest day, not its heading", () => {
    const text = "---\naliases:\n  - x\n---\n## 2026-12-23 Mi\nfirst\nsecond\n\n## 2026-12-01 Di\nold\n";
    expect(linesAt(text, latestDayEnd(text))).toBe("second");
  });
  it("takes the newest date even when the days are not sorted", () => {
    const text = "## 2026-12-01 Di\nold\n\n## 2026-12-23 Mi\nnew\n";
    expect(linesAt(text, latestDayEnd(text))).toBe("new");
  });
  it("goes below the heading of an empty day", () => {
    const text = "## 2026-12-23 Mi\n\n## 2026-12-01 Di\nold\n";
    expect(latestDayEnd(text)).toBe(1);
  });
  it("goes into the paragraph below the heading of an empty day that has one", () => {
    expect(latestDayEnd("## 2026-12-23 (Mi)\n\n\n## 2026-12-01 Di\nold\n")).toBe(2);
  });
  it("is the end of the text for a file without days and 0 for an empty file", () => {
    expect(linesAt("Intro\nmore\n", latestDayEnd("Intro\nmore\n"))).toBe("more");
    expect(latestDayEnd("")).toBe(0);
  });
  it("works with Windows line breaks", () => {
    const text = "## 2026-12-23 Mi\r\nline\r\n";
    expect(linesAt(text, latestDayEnd(text))).toBe("line");
  });
});

const linesAt = (text: string, line: number) => text.split(/\r?\n/)[line];

describe("what deleting does", () => {
  it("is read from Obsidian's trash setting and neutral when it cannot be read", () => {
    expect(trashKindOf("system")).toBe("system");
    expect(trashKindOf("local")).toBe("local");
    expect(trashKindOf("none")).toBe("none");
    expect(trashKindOf(undefined)).toBe("unknown");
    expect(trashKindOf("other")).toBe("unknown");
  });
});

describe("foldersBelow", () => {
  it("lists the folders between the file and the notes folder, deepest first", () => {
    expect(foldersBelow("Notes/2026-27/AX23/Students/AB123.md", "Notes")).toEqual(["Notes/2026-27/AX23/Students", "Notes/2026-27/AX23", "Notes/2026-27"]);
  });
  it("never names the notes folder itself", () => {
    expect(foldersBelow("Notes/Allgemein.md", "Notes")).toEqual([]);
    expect(foldersBelow("Notes/2026-27/x.md", "Notes/")).toEqual(["Notes/2026-27"]);
  });
  it("names nothing for a file outside the notes folder", () => {
    expect(foldersBelow("Other/2026-27/x.md", "Notes")).toEqual([]);
    expect(foldersBelow("NotesExtra/2026-27/x.md", "Notes")).toEqual([]);
  });
});

describe("movedStudentNote", () => {
  const folders = ["Schüler", "Students"];
  it("moves the note of a person into the new class, folder and file name", () => {
    expect(movedStudentNote("N/2026-27/AX23/Schüler/AX23 (GV390).md", "GV390", "AX23", "BY25", folders)).toBe("N/2026-27/BY25/Schüler/BY25 (GV390).md");
    expect(movedStudentNote("N/2026-27/AX23/Students/AX23 (GV390).md", "GV390", "AX23", "BY25", folders)).toBe("N/2026-27/BY25/Students/BY25 (GV390).md");
  });
  it("leaves other files alone", () => {
    expect(movedStudentNote("N/2026-27/AX23/Schüler/AX23 (TE667).md", "GV390", "AX23", "BY25", folders)).toBeNull();
    expect(movedStudentNote("N/2026-27/AX23/Fächer/AX23 (GV390).md", "GV390", "AX23", "BY25", folders)).toBeNull();
    expect(movedStudentNote("N/2026-27/AX23/AX23 (GV390).md", "GV390", "AX23", "BY25", folders)).toBeNull();
  });
});

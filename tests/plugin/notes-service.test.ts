import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("obsidian", async () => await import("../support/fake-obsidian.js"));

import { messages } from "../../src/core/index.js";
import { NotesService } from "../../plugin/src/notes-service.js";
import type { NoteListing } from "../../plugin/src/notes-targets.js";
import { today } from "../../plugin/src/view-helpers.js";
import { FakeApp } from "../support/fake-obsidian.js";

const ROOT = "Classbinder/Notizen";
const folders = ["Fächer", "Subjects"];
const studentFolders = ["Schüler", "Students"];

let app: FakeApp;
let service: NotesService;
const vault = () => app.vault;
const listing = (path: string): NoteListing => ({ path, alternatives: [] }) as unknown as NoteListing;

beforeEach(() => {
  app = new FakeApp();
  service = new NotesService(app as never, () => ROOT);
});

describe("renameSubjectCode", () => {
  it("renames the notes of the subject in every class and year, with their text", async () => {
    vault().put(`${ROOT}/2026-27/AX23/Fächer/AX23 (D).md`, "## 2026-12-01 (Di)\n\nAlpha\n");
    vault().put(`${ROOT}/2026-27/BY25/Fächer/BY25 (D).md`, "Beta");
    vault().put(`${ROOT}/2025-26/AX23/Subjects/AX23 (D).md`, "Gamma");
    vault().put(`${ROOT}/2026-27/AX23/Fächer/AX23 (E).md`, "other subject");
    vault().put(`${ROOT}/2026-27/AX23/Schüler/AX23 (D).md`, "a person whose code is D");
    const result = await service.renameSubjectCode(ROOT, "D", "DE", folders);
    expect(result.skipped).toEqual([]);
    expect(vault().text(`${ROOT}/2026-27/AX23/Fächer/AX23 (DE).md`)).toBe("## 2026-12-01 (Di)\n\nAlpha\n");
    expect(vault().text(`${ROOT}/2026-27/BY25/Fächer/BY25 (DE).md`)).toBe("Beta");
    expect(vault().text(`${ROOT}/2025-26/AX23/Subjects/AX23 (DE).md`)).toBe("Gamma");
    expect(vault().text(`${ROOT}/2026-27/AX23/Fächer/AX23 (E).md`)).toBe("other subject");
    expect(vault().text(`${ROOT}/2026-27/AX23/Schüler/AX23 (D).md`)).toBe("a person whose code is D");
  });

  it("never overwrites a note whose new name is taken, and reports it", async () => {
    vault().put(`${ROOT}/2026-27/AX23/Fächer/AX23 (D).md`, "old");
    vault().put(`${ROOT}/2026-27/AX23/Fächer/AX23 (DE).md`, "already there");
    const result = await service.renameSubjectCode(ROOT, "D", "DE", folders);
    expect(vault().text(`${ROOT}/2026-27/AX23/Fächer/AX23 (DE).md`)).toBe("already there");
    expect(vault().text(`${ROOT}/2026-27/AX23/Fächer/AX23 (D).md`)).toBe("old");
    expect(result.skipped).toEqual([`${ROOT}/2026-27/AX23/Fächer/AX23 (D).md`]);
  });

  it("goes on after a rename that fails, and reports it", async () => {
    vault().put(`${ROOT}/2026-27/AX23/Fächer/AX23 (D).md`, "one");
    vault().put(`${ROOT}/2026-27/BY25/Fächer/BY25 (D).md`, "two");
    vault().failRename.add(`${ROOT}/2026-27/AX23/Fächer/AX23 (D).md`);
    const result = await service.renameSubjectCode(ROOT, "D", "DE", folders);
    expect(vault().text(`${ROOT}/2026-27/BY25/Fächer/BY25 (DE).md`)).toBe("two");
    expect(vault().text(`${ROOT}/2026-27/AX23/Fächer/AX23 (D).md`)).toBe("one");
    expect(result.skipped).toEqual([`${ROOT}/2026-27/AX23/Fächer/AX23 (D).md`]);
  });

  it("does not stop on a file system that does not tell upper from lower case", async () => {
    vault().caseInsensitive = true;
    vault().put(`${ROOT}/2026-27/AX23/Fächer/AX23 (D).md`, "one");
    vault().put(`${ROOT}/2026-27/AX23/Fächer/ax23 (de).md`, "two");
    const result = await service.renameSubjectCode(ROOT, "D", "DE", folders);
    expect(vault().text(`${ROOT}/2026-27/AX23/Fächer/AX23 (D).md`)).toBe("one");
    expect(vault().text(`${ROOT}/2026-27/AX23/Fächer/ax23 (de).md`)).toBe("two");
    expect(result.skipped).toHaveLength(1);
  });

  it("does nothing when the notes folder is missing", async () => {
    expect(await service.renameSubjectCode(ROOT, "D", "DE", folders)).toEqual({ renamed: 0, skipped: [] });
  });
});

describe("moveStudentNotes", () => {
  const from = `${ROOT}/2026-27/AX23/Schüler/AX23 (GV390).md`;
  const to = `${ROOT}/2026-27/BY25/Schüler/BY25 (GV390).md`;

  it("takes the note along into the new class, folder made if needed, text unchanged", async () => {
    vault().put(from, "---\ntags: a\n---\r\n## 2026-12-24 (Do)\r\n\r\nText\r\n");
    vault().put(`${ROOT}/2026-27/AX23/Schüler/AX23 (TE667).md`, "someone else");
    const result = await service.moveStudentNotes(ROOT, "2026-27", "GV390", "AX23", "BY25", studentFolders);
    expect(result.skipped).toEqual([]);
    expect(vault().text(to)).toBe("---\ntags: a\n---\r\n## 2026-12-24 (Do)\r\n\r\nText\r\n");
    expect(vault().text(from)).toBeUndefined();
    expect(vault().text(`${ROOT}/2026-27/AX23/Schüler/AX23 (TE667).md`)).toBe("someone else");
  });

  it("leaves the notes of other years with the old class", async () => {
    vault().put(`${ROOT}/2025-26/AX23/Schüler/AX23 (GV390).md`, "last year");
    await service.moveStudentNotes(ROOT, "2026-27", "GV390", "AX23", "BY25", studentFolders);
    expect(vault().text(`${ROOT}/2025-26/AX23/Schüler/AX23 (GV390).md`)).toBe("last year");
  });

  it("never overwrites a note in the new class and keeps the old one, reported", async () => {
    vault().put(from, "mine");
    vault().put(to, "theirs");
    const result = await service.moveStudentNotes(ROOT, "2026-27", "GV390", "AX23", "BY25", studentFolders);
    expect(vault().text(to)).toBe("theirs");
    expect(vault().text(from)).toBe("mine");
    expect(result.skipped).toEqual([from]);
  });

  it("reports a failing rename and keeps the note", async () => {
    vault().put(from, "mine");
    vault().failRename.add(from);
    const result = await service.moveStudentNotes(ROOT, "2026-27", "GV390", "AX23", "BY25", studentFolders);
    expect(vault().text(from)).toBe("mine");
    expect(result.skipped).toEqual([from]);
  });
});

describe("copyYear", () => {
  it("copies every note of the class with a line of origin and leaves the old year alone", async () => {
    vault().put(`${ROOT}/2026-27/AX23/AX23 (Allgemein).md`, "## 2026-12-01 (Di)\n\nA\n");
    vault().put(`${ROOT}/2026-27/AX23/Schüler/AX23 (GV390).md`, "B");
    vault().put(`${ROOT}/2026-27/BY25/BY25 (Allgemein).md`, "other class");
    const copied = await service.copyYear(ROOT, "AX23", "2026-27", "2027-28", "From 2026-27");
    expect(copied).toBe(2);
    expect(vault().text(`${ROOT}/2027-28/AX23/AX23 (Allgemein).md`)).toBe("From 2026-27\n\n## 2026-12-01 (Di)\n\nA\n");
    expect(vault().text(`${ROOT}/2027-28/AX23/Schüler/AX23 (GV390).md`)).toBe("From 2026-27\n\nB");
    expect(vault().text(`${ROOT}/2026-27/AX23/AX23 (Allgemein).md`)).toBe("## 2026-12-01 (Di)\n\nA\n");
    expect(vault().text(`${ROOT}/2027-28/BY25/BY25 (Allgemein).md`)).toBeUndefined();
  });

  it("run twice copies nothing the second time and never touches what was written since", async () => {
    vault().put(`${ROOT}/2026-27/AX23/Schüler/AX23 (GV390).md`, "B");
    await service.copyYear(ROOT, "AX23", "2026-27", "2027-28", "From");
    vault().put(`${ROOT}/2027-28/AX23/Schüler/AX23 (GV390).md`, "written in the new year");
    expect(await service.copyYear(ROOT, "AX23", "2026-27", "2027-28", "From")).toBe(0);
    expect(vault().text(`${ROOT}/2027-28/AX23/Schüler/AX23 (GV390).md`)).toBe("written in the new year");
  });

  it("copies nothing for a class without notes", async () => {
    expect(await service.copyYear(ROOT, "AX23", "2026-27", "2027-28", "From")).toBe(0);
  });
});

describe("write and clear", () => {
  const path = `${ROOT}/2026-27/AX23/Schüler/AX23 (GV390).md`;

  it("makes the file with today's day and removes both again when nothing was written", async () => {
    await service.write(listing(path));
    expect(vault().text(path)).toMatch(/^## \d{4}-\d{2}-\d{2} \(/);
    vault().leaves = [];
    await service.clearPending();
    expect(vault().text(path)).toBeUndefined();
    // the folders of this one note are gone too, but never the notes folder itself
    expect(vault().folderPaths()).toContain(ROOT);
    expect(vault().folderPaths()).not.toContain(`${ROOT}/2026-27`);
  });

  it("keeps the empty entry while the note is still open", async () => {
    await service.write(listing(path));
    await service.clearPending();
    expect(vault().text(path)).toBeDefined();
  });

  it("never removes a file or a day that holds text", async () => {
    await service.write(listing(path));
    const text = vault().text(path)!;
    vault().put(path, `${text.trimEnd()}\n\nWritten by hand\n`);
    vault().leaves = [];
    await service.clearPending();
    expect(vault().text(path)).toContain("Written by hand");
  });

  it("keeps a folder that holds a hidden file", async () => {
    await service.write(listing(path));
    vault().hidden.add(`${ROOT}/2026-27/AX23/Schüler/.keep`);
    vault().leaves = [];
    await service.clearPending();
    expect(vault().folderPaths()).toContain(`${ROOT}/2026-27/AX23/Schüler`);
  });

  it("adds a day to a note the teacher wrote by hand: text before the first heading, own headings, front matter, Windows line breaks", async () => {
    const hand = "---\r\ntags: [a]\r\n---\r\nIntro written by me\r\n\r\n## My own heading\r\n\r\nstuff\r\n\r\n## 2020-01-01 Mi\r\n\r\nold day\r\n";
    vault().put(path, hand);
    await service.write(listing(path));
    const next = vault().text(path)!;
    expect(next.startsWith("---\r\ntags: [a]\r\n---\r\nIntro written by me")).toBe(true);
    expect(next).toContain("## My own heading\r\n\r\nstuff");
    expect(next).toContain("old day");
    expect(next).not.toMatch(/[^\r]\n/);
    // my own text is never lost: removing the entry again gives back what was there
    vault().leaves = [];
    await service.clearPending();
    expect(vault().text(path)).toBe(hand);
  });

  it("continues a day that exists instead of adding a second one", async () => {
    await service.write(listing(path));
    vault().leaves = [];
    await service.write(listing(path));
    const days = vault().text(path)!.split("\n").filter((l) => l.startsWith("## "));
    expect(days).toHaveLength(1);
  });

  it("continues a day written in the old way, with the weekday without brackets, instead of adding a second one", async () => {
    const date = today();
    vault().put(path, `## ${date} Do\n\nearlier text\n`);
    await service.write(listing(path));
    const days = vault().text(path)!.split("\n").filter((l) => l.startsWith("## "));
    expect(days).toEqual([`## ${date} Do`]);
    expect(vault().text(path)).toContain("earlier text");
  });

  it("finds a note that is in the file of another language", async () => {
    const other = `${ROOT}/2026-27/AX23/Students/AX23 (GV390).md`;
    vault().put(other, "english note");
    await service.write({ path, alternatives: [other] } as unknown as NoteListing);
    expect(vault().text(path)).toBeUndefined();
    expect(vault().text(other)).toContain("english note");
  });
});

describe("remove", () => {
  const path = `${ROOT}/2026-27/AX23/Schüler/AX23 (GV390).md`;

  it("trashes the note, closes its tabs and removes only the folders it leaves empty", async () => {
    vault().put(path, "text");
    vault().put(`${ROOT}/2026-27/AX23/AX23 (Allgemein).md`, "class note");
    await service.show(listing(path));
    expect(vault().leaves).toHaveLength(1);
    await service.remove(listing(path));
    expect(vault().leaves).toHaveLength(0);
    expect(vault().text(path)).toBeUndefined();
    expect(vault().trashed).toContain(path);
    expect(vault().folderPaths()).not.toContain(`${ROOT}/2026-27/AX23/Schüler`);
    expect(vault().text(`${ROOT}/2026-27/AX23/AX23 (Allgemein).md`)).toBe("class note");
  });

  it("works with the notes folder changed: it never removes that folder", async () => {
    const other = new NotesService(app as never, () => "Mein Ordner");
    vault().put("Mein Ordner/2026-27/AX23/Schüler/AX23 (GV390).md", "text");
    await other.remove(listing("Mein Ordner/2026-27/AX23/Schüler/AX23 (GV390).md"));
    expect(vault().folderPaths()).toContain("Mein Ordner");
    expect(vault().folderPaths()).not.toContain("Mein Ordner/2026-27");
  });

  it("leaves a missing note alone", async () => {
    await expect(service.remove(listing(path))).resolves.toBeUndefined();
  });
});

describe("takeOver", () => {
  const path = `${ROOT}/2026-27/AX23/Schüler/AX23 (GV390).md`;
  it("adds an old note as a day of its date, keeping what is there", async () => {
    vault().put(path, "My text\n");
    await service.takeOver(listing(path), { date: "2026-10-05", intro: "From old notes", note: "Old\nlines" });
    const text = vault().text(path)!;
    expect(text.startsWith("My text\n")).toBe(true);
    expect(text).toContain("## 2026-10-05");
    expect(text).toContain("From old notes\nOld\nlines");
    expect(text.includes(messages.format.locale)).toBe(false);
  });
});

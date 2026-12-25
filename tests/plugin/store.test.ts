import { describe, expect, it } from "vitest";
import { loadClasses, loadCourse, loadStore, StoreError } from "../../plugin/src/store.js";
import { MemoryFiles } from "./memory-files.js";
import SHIPPED_A from "../../fixtures/grade-keys/anlage-a.json" with { type: "json" };

const ROOT = "Classbinder";
const vault = () => MemoryFiles.fromFolder("fixtures/store", ROOT);

describe("plugin: reading the data store", () => {
  it("reads courses, settings and the shipped grade keys", async () => {
    const store = await loadStore(vault(), ROOT);
    expect(store.courses.courses.map((c) => c.id)).toEqual(["AX23-D", "AX23-E", "BY25-M", "CZ24-IF", "AX23-D-26-27-2"]);
    expect(store.gradeKeys.map((k) => k.id).sort()).toEqual(["anlage-a", "anlage-b-c", "anlage-d-ef", "anlage-d-q", "ihk"]);
  });

  it("ships the keys of all Anlagen and the IHK key: D-EF has the limits of B/C, IHK counts in percent, Q1/Q2 brings its rounding", async () => {
    const { gradeKeys } = await loadStore(vault(), ROOT);
    const by = (id: string) => gradeKeys.find((k) => k.id === id)!;
    expect(by("anlage-d-ef").steps).toEqual(by("anlage-b-c").steps);
    expect(by("ihk")).toMatchObject({ type: "percentSteps", calc: "percent" });
    expect(by("ihk").steps.map((s) => s.minPercent)).toEqual([92, 81, 67, 50, 30, 0]);
    expect(by("anlage-a").steps.map((s) => s.minPercent)).toEqual([92, 81, 67, 50, 30, 0]);
    expect(by("anlage-d-q")).toMatchObject({ type: "pointSteps", rounding: "halfToBetter", writtenName: "Klausuren" });
  });

  it("reads stores written before the grade keys were renamed (cmb-… → anlage-…)", async () => {
    const files = vault();
    const legacy = (path: string) => files.files.set(path, files.files.get(path)!.replaceAll('"anlage-', '"cmb-'));
    legacy(`${ROOT}/settings.json`);
    files.files.set(`${ROOT}/grade-keys/cmb-a.json`, JSON.stringify({ ...SHIPPED_A, id: "cmb-a", name: "Anlage A (eigene)" }));
    const store = await loadStore(files, ROOT);
    expect(store.settings.defaults.gradeKeyId).toBe("anlage-b-c");
    expect(store.gradeKeys.map((k) => [k.id, k.name])).toContainEqual(["anlage-a", "Anlage A (eigene)"]);
    expect(store.gradeKeys).toHaveLength(5);
    const course = await loadCourse(files, store, "BY25-M");
    expect(course.result.students).toHaveLength(20);
  });

  it("calculates a course with the class list as members", async () => {
    const files = vault();
    const store = await loadStore(files, ROOT);
    const course = await loadCourse(files, store, "BY25-M");
    expect(course.result.students).toHaveLength(20);
    expect(course.result.students.filter((s) => s.finalGrade === null)).toHaveLength(1);
  });

  it("uses the course's own list for a support course", async () => {
    const files = vault();
    const store = await loadStore(files, ROOT);
    const course = await loadCourse(files, store, "AX23-E");
    expect(course.result.students).toHaveLength(7);
  });

  it("reads the lesson notes of a course, or none", async () => {
    const files = vault();
    files.files.set(`${ROOT}/courses/AX23-D/lesson-notes.json`, '[{"courseId":"AX23-D","date":"2026-12-15","note":"Test"}]');
    const store = await loadStore(files, ROOT);
    expect((await loadCourse(files, store, "AX23-D")).lessonNotes).toHaveLength(1);
    expect((await loadCourse(files, store, "BY25-M")).lessonNotes).toEqual([]);
  });

  it("reads the ID register and finds no problems in the dummy store", async () => {
    const store = await loadStore(vault(), ROOT);
    expect(store.register).toHaveLength(60);
    expect(store.idProblems).toEqual([]);
  });

  it("reports an ID in a class list that is not registered", async () => {
    const files = vault();
    const path = `${ROOT}/student-ids.json`;
    const register = JSON.parse(files.files.get(path)!) as { studentId: string }[];
    const [missing] = register.splice(0, 1);
    files.files.set(path, JSON.stringify(register));
    const store = await loadStore(files, ROOT);
    expect(store.idProblems).toEqual([{ studentId: missing!.studentId, kind: "notRegistered", where: `${ROOT}/classes/AX23/members.json` }]);
  });

  it("opens files of a 1.5 preview that still carry the programme and drops the field", async () => {
    const files = vault();
    const courses = JSON.parse(files.files.get(`${ROOT}/courses.json`)!);
    courses.courses = courses.courses.map((c: object) => ({ ...c, program: "AV" }));
    files.files.set(`${ROOT}/courses.json`, JSON.stringify(courses));
    files.files.set(`${ROOT}/classes/AX24/class.json`, '{"program":"AV","gradeKeyId":"anlage-b-c"}');
    files.files.set(`${ROOT}/classes/AX24/members.json`, "[]");
    const store = await loadStore(files, ROOT);
    expect(store.courses.courses.every((c) => !("program" in c))).toBe(true);
    const classes = await loadClasses(files, ROOT, store.courses);
    expect(classes.find((c) => c.name === "AX24")!.info).toEqual({ gradeKeyId: "anlage-b-c" });
  });

  it("lists every class with its info and members, also a new class without courses", async () => {
    const files = vault();
    files.files.set(`${ROOT}/classes/AX24/class.json`, '{"gradeKeyId":"anlage-b-c"}');
    files.files.set(`${ROOT}/classes/AX24/members.json`, "[]");
    const store = await loadStore(files, ROOT);
    const classes = await loadClasses(files, ROOT, store.courses);
    expect(classes.map((c) => [c.name, c.info?.gradeKeyId ?? null, c.members.length])).toEqual([
      ["AX23", "anlage-b-c", 24], ["AX24", "anlage-b-c", 0], ["BY25", "anlage-b-c", 20], ["CZ24", "anlage-d-q", 16],
    ]);
  });

  it("names the file and the field when a file is broken", async () => {
    const files = vault();
    files.files.set(`${ROOT}/courses/AX23-D/entries.json`, '{"schema":3,"term":"2026/27-1","entries":[{"id":"x"}]}');
    const store = await loadStore(files, ROOT);
    const error = await loadCourse(files, store, "AX23-D").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(StoreError);
    expect((error as StoreError).message).toContain(`${ROOT}/courses/AX23-D/entries.json`);
  });

  it("says where the store is missing", async () => {
    const error = await loadStore(new MemoryFiles(), ROOT).catch((e: unknown) => e);
    expect((error as StoreError).message).toContain(`${ROOT}/courses.json`);
  });
});

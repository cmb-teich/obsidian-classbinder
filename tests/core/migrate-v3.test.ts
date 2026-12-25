import { describe, expect, it } from "vitest";
import { calculateCourse, classInfoSchema, coursesSchema, entriesSchema, manualGradesSchema, previousGradesSchema, settingsSchema } from "../../src/core/index.js";
import { migrateToV3, type StoreV2 } from "../../src/core/migrate/v3.js";
import { legacyCalculate } from "../support/legacy-v2.js";

import { dataFor, v2Defaults, ownKey, ownReplacingDQ, shippedKeys, storeV2 as store, TRACK_OF, v2Course, type Json } from "../support/store-v2.js";

/** The results before (1.4 logic on the old data) and after (the real code on the migrated data) for every course. */
function compare(input: StoreV2) {
  const migrated = migrateToV3(input);
  const courses = coursesSchema.parse(migrated.courses);
  const settings = settingsSchema.parse(migrated.settings);
  const out: { before: Json; after: Json }[] = [];
  for (const old of (input.courses as Json).courses as Json[]) {
    const data = dataFor(old);
    const before = legacyCalculate({ settings: input.settings as Json, course: old, ...data, gradeKeys: input.gradeKeys });
    const after = calculateCourse({
      courseId: old.id, term: old.term, settings, courses,
      entries: entriesSchema.parse({ schema: 3, term: old.term, entries: data.entries }),
      manualGrades: manualGradesSchema.parse(data.manualGrades),
      previousGrades: previousGradesSchema.parse(data.previousGrades),
      gradeKeys: input.gradeKeys,
    });
    out.push({ before, after });
  }
  return { migrated, courses, settings, out };
}

const defaultsOf = () => ({ ...v2Defaults });
const withoutProfile = (students: Json[]) => students.map(({ profile: _p, origins: _o, ...rest }) => rest);
const profileCore = (p: Json) => ({
  gradeKeyId: p.gradeKeyId, rounding: p.rounding, previousTerm: p.previousTerm, allowsDecimalGrades: p.allowsDecimalGrades,
  categories: p.categories.map((c: Json) => ({ id: c.id, name: c.name, weight: c.weight, isActive: c.isActive, isRequired: c.isRequired, scale: c.scale })),
});

describe("migration 1.4 → 1.5: the grades stay exactly as they were", () => {
  it.each(Object.keys(TRACK_OF))("track %s: same results and same effective settings before and after", (track) => {
    const { out } = compare(store([track]));
    const { before, after } = out[0]!;
    expect(withoutProfile(after.students)).toEqual(withoutProfile(before.students));
    expect(after.students.map((s: Json) => profileCore(s.profile))).toEqual(before.students.map((s: Json) => profileCore(s.profile)));
  });

  it("all six tracks in one store, with own assignment, course and student deviation, previous term and set grades", () => {
    const settings = {
      trackGradeKeys: { "A-AV": "key-1" },
      courses: {
        "BY25-M": { gradeKeyId: "anlage-a", categories: [{ id: "assessment2", weight: 5 }], previousTerm: { isActive: false } },
        "EV21-IT": { rounding: { gradeFromAverage: "commercial" }, categories: { written: { isRequired: false } } },
        "CZ21-IF": { categories: { written: { name: "Arbeiten" } } },
        "CZ24-IF": { categories: { written: { weight: 60 } } },
      },
      students: { "AX23-D": { S02: { gradeKeyId: "anlage-a", previousTerm: { isActive: false } } }, "CZ24-IF": { S03: { rounding: { gradeFromAverage: "alwaysWorse" } } } },
    };
    const { out } = compare(store(Object.keys(TRACK_OF), { settings }));
    for (const { before, after } of out) {
      expect(withoutProfile(after.students)).toEqual(withoutProfile(before.students));
      expect(after.students.map((s: Json) => profileCore(s.profile))).toEqual(before.students.map((s: Json) => profileCore(s.profile)));
    }
  });

  it("an own key that replaced the shipped Anlage D key (without rounding and Klausuren) loses nothing", () => {
    const { out, settings } = compare(store(["D-Q"], { keys: [shippedKeys[0]!, shippedKeys[1]!, ownReplacingDQ] }));
    expect(withoutProfile(out[0]!.after.students)).toEqual(withoutProfile(out[0]!.before.students));
    expect(settings.courses["CZ24-IF"]?.rounding).toEqual({ gradeFromAverage: "halfToBetter" });
  });

  it("another track that was given the points key keeps its own rounding", () => {
    const { out, settings } = compare(store(["B"], { settings: { courses: { "EV21-IT": { gradeKeyId: "anlage-d-q" } } } }));
    expect(withoutProfile(out[0]!.after.students)).toEqual(withoutProfile(out[0]!.before.students));
    expect(settings.courses["EV21-IT"]?.rounding).toEqual({ gradeFromAverage: "truncateDecimal" });
  });
});

describe("migration 1.4 → 1.5: the new data form", () => {
  const { courses, settings, migrated } = compare(store(Object.keys(TRACK_OF), { settings: { trackGradeKeys: { "A-AV": "key-1" }, courses: { "BY25-M": { gradeKeyId: "anlage-a", hoursPerWeek: 2 } } } }));
  const key = (id: string) => courses.courses.find((c) => c.id === id)!.gradeKeyId;

  it("gives every subject its grade key and drops track and profile", () => {
    expect(Object.fromEntries(courses.courses.map((c) => [c.id, c.gradeKeyId]))).toEqual({
      "DW21-IT": "anlage-a", "AX23-D": "key-1", "EV21-IT": "anlage-b-c", "BY25-M": "anlage-a", "CZ21-IF": "anlage-b-c", "CZ24-IF": "anlage-d-q",
    });
    for (const course of (migrated.courses as Json).courses) expect(Object.keys(course).sort()).toEqual(["className", "gradeKeyId", "id", "subject", "term"]);
    expect(key("AX23-D")).toBe("key-1");
  });

  it("moves a course's own key out of its settings and removes the track assignment", () => {
    expect(settings.courses["BY25-M"]).not.toHaveProperty("gradeKeyId");
    expect(settings).not.toHaveProperty("trackGradeKeys");
    expect(settings.schema).toBe(3);
    expect(settings.defaults.schema).toBe(3);
  });

  it("gives the class the key of its track and drops the programme", () => {
    const infos = Object.fromEntries(Object.entries(migrated.classes).map(([name, info]) => [name, classInfoSchema.parse(info)]));
    expect(infos.AX23).toEqual({ gradeKeyId: "key-1" });
    expect(infos.CZ24).toEqual({ gradeKeyId: "anlage-d-q" });
    expect(infos.DW21!.gradeKeyId).toBe("anlage-a");
  });

  it("makes the written note a duty by default; only the A-AV subject says otherwise", () => {
    expect(settings.defaults.categories.find((c) => c.id === "written")?.isRequired).toBe(true);
    expect(settings.courses["AX23-D"]?.categories).toEqual({ written: { isRequired: false } });
    expect(settings.courses["DW21-IT"]).toBeUndefined();
  });

  it("writes the numbers 1.4 suggested as the subject's own planned numbers", () => {
    // BY25-M (Anlage C, 2 hours a week): 1 written, 2 part assessments per written (spread: 1 + 1).
    const cats = settings.courses["BY25-M"]?.categories as Json;
    expect(cats.written).toMatchObject({ plannedCount: 1 });
    expect(cats.assessment1).toMatchObject({ plannedCount: 1 });
    expect(cats.assessment2).toMatchObject({ plannedCount: 1 });
    // Anlage D Q: two Klausuren.
    expect((settings.courses["CZ24-IF"]?.categories as Json).written).toMatchObject({ plannedCount: 2 });
  });

  it("drops the lessons per week (they only fed the suggestions)", () => {
    expect(JSON.stringify(settings)).not.toContain("hoursPerWeek");
    const withDefault = compare(store(["A-AV"], { settings: { defaults: { ...defaultsOf(), hoursPerWeek: 4 } } }));
    expect(JSON.stringify(withDefault.settings)).not.toContain("hoursPerWeek");
    expect((withDefault.settings.courses["AX23-D"]?.categories as Json).written).toMatchObject({ plannedCount: 2, plannedMax: 3 });
  });

  it("keeps a number the teacher set and never invents one for a subject without hours", () => {
    const own = compare(store(["A-AV"], { settings: { courses: { "AX23-D": { hoursPerWeek: 4, categories: { written: { plannedCount: 5 } } } } } }));
    expect((own.settings.courses["AX23-D"]?.categories as Json).written).toMatchObject({ plannedCount: 5 });
    const none = compare(store(["A-AV"]));
    expect(JSON.stringify(none.settings.courses["AX23-D"])).not.toContain("plannedCount");
  });

  it("reads the list form of category patches too", () => {
    const listed = compare(store(["A-AV"], { settings: { courses: { "AX23-D": { categories: [{ id: "assessment2", weight: 5 }] } } } }));
    expect(withoutProfile(listed.out[0]!.after.students)).toEqual(withoutProfile(listed.out[0]!.before.students));
  });

  it("does not change its input", () => {
    const input = store(Object.keys(TRACK_OF));
    const snapshot = JSON.stringify(input);
    migrateToV3(input);
    expect(JSON.stringify(input)).toBe(snapshot);
  });

  it("leaves a class without class.json without one", () => {
    const input = { ...store(["B"]), classes: { EV21: null } };
    expect(migrateToV3(input).classes).toEqual({});
  });
  describe("names of the grades: one setting now", () => {
    const own = { 1: "Spitze", 2: "gut", 3: "befriedigend", 4: "ausreichend", 5: "mangelhaft", 6: "ungenügend" };
    const standard = { 1: "sehr gut", 2: "gut", 3: "befriedigend", 4: "ausreichend", 5: "mangelhaft", 6: "ungenügend" };

    it("takes the names of the first used key that differs from the usual wording", () => {
      const input = { ...store(["B"], { settings: { trackGradeKeys: { B: "key-1" } } }), keyLabels: { "anlage-a": standard, "key-1": own, "key-2": { ...own, 1: "Unbenutzt" } } };
      expect(migrateToV3(input).settings.gradeLabels).toEqual(own);
    });

    it("stores nothing where every key has the usual wording or the key with other names is not used", () => {
      const used = { ...store(["B"]), keyLabels: { "anlage-b-c": standard, "key-1": own } };
      expect(migrateToV3(used).settings).not.toHaveProperty("gradeLabels");
      expect(migrateToV3(store(["B"])).settings).not.toHaveProperty("gradeLabels");
    });

    it("ignores the names of a point key; they come from the six names now", () => {
      const points = { ...store(["D-Q"]), keyLabels: { "anlage-d-q": { 0: "x", 1: "y" } } };
      expect(migrateToV3(points).settings).not.toHaveProperty("gradeLabels");
    });
  });
});

import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { gradeKey, read } from "./support/fixtures.js";

interface Template {
  noten: { stufen: [string, number][] }[];
}

/** Lowest percentage bound per grade group; the groups run from grade 1 to 6. */
const fromYaml = (file: string) =>
  (parse(read(`fixtures/grade-key-yaml/${file}.yaml`)) as Template).noten.map((group, i) => ({
    grade: i + 1,
    minPercent: Math.min(...group.stufen.map(([, minimum]) => minimum)),
  }));

interface PointTemplate {
  noten: { stufen: [string, number][] }[];
}

/** Every point step of the Q-phase template, 15 down to 0. */
const pointsFromYaml = (file: string) =>
  (parse(read(`fixtures/grade-key-yaml/${file}.yaml`)) as PointTemplate).noten.flatMap((group) =>
    group.stufen.map(([points, minimum]) => ({ grade: Number(points), minPercent: minimum })),
  );

describe("grade key JSON follows the YAML templates", () => {
  it("anlage-d-q from anlage-d-q.yaml, every point step", () => {
    expect(gradeKey("anlage-d-q").steps).toEqual(pointsFromYaml("anlage-d-q"));
  });
  it.each([
    ["anlage-a", "anlage-a"],
    ["anlage-b-c", "anlage-b-c"],
    ["anlage-b-c", "anlage-b-c-kurz"],
  ] as const)("%s from %s.yaml", (id, file) => {
    expect(gradeKey(id).steps).toEqual(fromYaml(file));
  });
});

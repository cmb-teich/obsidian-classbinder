/**
 * Background colour of a final grade: only the final grade column, optional.
 * Orange from 4 and red from 5, so red means "at risk"; points follow the grade they stand for.
 */
export type GradeColors = "off" | "notable" | "all";
export type Tone = "good" | "fair" | "weak" | "poor";

const TONE_OF_GRADE: Record<number, Tone> = { 1: "good", 2: "good", 3: "fair", 4: "weak", 5: "poor", 6: "poor" };
const NOTABLE: ReadonlySet<Tone> = new Set(["weak", "poor"]);

/** 15–13 points are a 1, 12–10 a 2, 9–7 a 3, 6–4 a 4, 3–1 a 5, 0 a 6. */
const gradeOfPoints = (points: number) => 6 - Math.ceil(points / 3);

export function gradeTone(final: number | null, unit: "grade" | "points", mode: GradeColors): Tone | null {
  if (mode === "off" || final === null) return null;
  const tone = TONE_OF_GRADE[unit === "points" ? gradeOfPoints(final) : final] ?? null;
  return tone && (mode === "all" || NOTABLE.has(tone)) ? tone : null;
}

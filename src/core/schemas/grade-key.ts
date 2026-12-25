import { z } from "zod";
import { messages } from "../messages.js";
import { BEST_GRADE, HIGHEST_MARK, id, LOWEST_MARK, schemaVersion, WORST_GRADE } from "./common.js";

const stepSchema = z.strictObject({ grade: z.number().int(), minPercent: z.number().min(0).max(100) });
type Step = z.infer<typeof stepSchema>;

/** Every value from best to worst in order, lower bounds strictly falling and ending at 0. */
const isCompleteScale = (best: number, worst: number) => (steps: Step[]) => {
  const direction = Math.sign(worst - best);
  return (
    steps.length === Math.abs(worst - best) + 1 &&
    steps.every((step, i) => step.grade === best + i * direction && (i === 0 || step.minPercent < steps[i - 1]!.minPercent)) &&
    steps.at(-1)!.minPercent === 0
  );
};

const labelsFor = (best: number, worst: number) => {
  const values = Array.from({ length: Math.abs(worst - best) + 1 }, (_, i) => String(Math.min(best, worst) + i));
  return z.strictObject(Object.fromEntries(values.map((v) => [v, z.string()])));
};

const rounding = z.enum(["truncateDecimal", "halfToBetter", "commercial", "alwaysBetter", "alwaysWorse"]);
/** `rounding` and `writtenName`: what a subject with this key uses unless its own settings say otherwise (Q1/Q2: x,5 to the better point, "Klausuren"). */
const common = {
  schema: schemaVersion,
  id,
  name: z.string().min(1),
  rounding: rounding.optional(),
  writtenName: z.string().min(1).optional(),
  /** Whether exactly x,5 counts to the better grade; missing: on for grades and points, off for percent (see halfToBetterOf). */
  halfToBetter: z.boolean().optional(),
};

/** "percentSteps": grades 1 to 6; "pointSteps": points 15 to 0 (Anlage D, Q1/Q2). */
const keyUnion = z.discriminatedUnion("type", [
  z.strictObject({
    ...common,
    type: z.literal("percentSteps"),
    /** "percent": the grade comes once, at the end, from the exact percent (IHK); grades are turned into percent first. */
    calc: z.enum(["marks", "percent"]).optional(),
    steps: z.array(stepSchema).refine(isCompleteScale(BEST_GRADE, WORST_GRADE), messages.validation.gradeKeySteps),
    labels: labelsFor(BEST_GRADE, WORST_GRADE),
  }),
  z.strictObject({
    ...common,
    type: z.literal("pointSteps"),
    calc: z.literal("marks").optional(),
    steps: z.array(stepSchema).refine(isCompleteScale(HIGHEST_MARK, LOWEST_MARK), messages.validation.pointKeySteps),
    labels: labelsFor(LOWEST_MARK, HIGHEST_MARK),
  }),
]);

/** A key of a 1.5 preview carried "percentHalf" ("better" or "worse") for the percent way; that setting is taken over as the switch. */
const takeOverPercentHalf = (raw: unknown): unknown => {
  if (typeof raw !== "object" || raw === null || !("percentHalf" in raw)) return raw;
  const { percentHalf, ...rest } = raw as Record<string, unknown>;
  return { ...rest, ...(rest.halfToBetter === undefined && (percentHalf === "better" || percentHalf === "worse") ? { halfToBetter: percentHalf === "better" } : {}) };
};

export const gradeKeySchema = z.preprocess(takeOverPercentHalf, keyUnion);

export type GradeKey = z.infer<typeof keyUnion>;

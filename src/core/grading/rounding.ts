import { Fraction } from "../math/fraction.js";
import type { RoundingRule } from "../schemas/profile.js";
import { clampTo, GRADE_SCALE, towardsBetterIsLower, type GradeScale } from "./grade-scale.js";

const HALF = Fraction.of(1, 2);
const TENTHS_PER_GRADE = 10;
/** Shifts the decimal grade so that x.5 still belongs to the better grade (on); off, x.5 belongs to the worse one. */
const bandOffset = (halfToBetter: boolean) => (halfToBetter ? 4n : 5n);

/**
 * One strategy per rounding rule; a new rule is a new entry.
 * Each works on a value where lower is better; points are turned around before and after (see grade-scale.ts).
 */
const directed: Record<Exclude<RoundingRule, "commercial">, (value: Fraction, halfToBetter: boolean) => bigint> = {
  truncateDecimal: (value, halfToBetter) => {
    const tenths = value.times(Fraction.of(TENTHS_PER_GRADE)).floor();
    return Fraction.of(tenths + bandOffset(halfToBetter), TENTHS_PER_GRADE).floor();
  },
  halfToBetter: (value, halfToBetter) => (halfToBetter ? value.minus(HALF).ceil() : value.plus(HALF).floor()),
  alwaysBetter: (value) => value.floor(),
  alwaysWorse: (value) => value.ceil(),
};

function rounded(average: Fraction, rule: RoundingRule, scale: GradeScale, halfToBetter: boolean): number {
  // Commercial rounding is plain arithmetic: x.5 goes up, a worse grade or a better point.
  if (rule === "commercial") return Number(average.plus(HALF).floor());
  const turned = towardsBetterIsLower(scale, average);
  return Number(towardsBetterIsLower(scale, Fraction.of(directed[rule](turned, halfToBetter))).floor());
}

export interface RoundedGrade {
  /** One decimal place, truncated. */
  decimalGrade: string;
  grade: number;
}

/** `halfToBetter`: whether exactly x,5 counts to the better grade; it matters for "truncateDecimal" and "halfToBetter" only. */
export function gradeFromAverage(average: Fraction, rule: RoundingRule, scale: GradeScale = GRADE_SCALE, halfToBetter = true): RoundedGrade {
  return {
    decimalGrade: average.truncate(1).toDecimal(1),
    grade: clampTo(scale, rounded(average, rule, scale, halfToBetter)),
  };
}

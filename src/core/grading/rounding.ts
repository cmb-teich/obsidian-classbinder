import { Fraction } from "../math/fraction.js";
import type { RoundingRule } from "../schemas/profile.js";
import { clampTo, GRADE_SCALE, towardsBetterIsLower, type GradeScale } from "./grade-scale.js";

const HALF = Fraction.of(1, 2);
const TENTHS_PER_GRADE = 10;
/** Shifts the decimal grade so that x.5 still belongs to the better grade. */
const BAND_OFFSET = 4n;

/**
 * One strategy per rounding rule; a new rule is a new entry.
 * Each works on a value where lower is better; points are turned around before and after (see grade-scale.ts).
 */
const directed: Record<Exclude<RoundingRule, "commercial">, (value: Fraction) => bigint> = {
  truncateDecimal: (value) => {
    const tenths = value.times(Fraction.of(TENTHS_PER_GRADE)).floor();
    return Fraction.of(tenths + BAND_OFFSET, TENTHS_PER_GRADE).floor();
  },
  halfToBetter: (value) => value.minus(HALF).ceil(),
  alwaysBetter: (value) => value.floor(),
  alwaysWorse: (value) => value.ceil(),
};

function rounded(average: Fraction, rule: RoundingRule, scale: GradeScale): number {
  // Commercial rounding is plain arithmetic: x.5 goes up, a worse grade or a better point.
  if (rule === "commercial") return Number(average.plus(HALF).floor());
  const turned = towardsBetterIsLower(scale, average);
  return Number(towardsBetterIsLower(scale, Fraction.of(directed[rule](turned))).floor());
}

export interface RoundedGrade {
  /** One decimal place, truncated. */
  decimalGrade: string;
  grade: number;
}

export function gradeFromAverage(average: Fraction, rule: RoundingRule, scale: GradeScale = GRADE_SCALE): RoundedGrade {
  return {
    decimalGrade: average.truncate(1).toDecimal(1),
    grade: clampTo(scale, rounded(average, rule, scale)),
  };
}

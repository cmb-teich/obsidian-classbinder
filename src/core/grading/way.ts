import type { Fraction } from "../math/fraction.js";
import type { Category } from "../schemas/profile.js";
import type { CategoryContext, CategoryEvaluation } from "./category.js";
import type { GradeScale } from "./grade-scale.js";

/**
 * What differs between calculating with grades (Anlagen, points) and in percent (IHK): the value of an area,
 * the previous grade in the unit of the average, and the grade a total gives. Everything else is shared (calculate-student.ts).
 */
export interface Way {
  basis: "grades" | "percent";
  /** The scale the grade of a total lies on, for comparing grades (lenient previous term). */
  scale: GradeScale;
  evaluate(category: Category, context: CategoryContext): CategoryEvaluation;
  /** The previous grade as a number of the unit of the averages. */
  previousValue(grade: number): Fraction;
  /** The grade of a total and the total cut to one decimal for display. */
  gradeOf(total: Fraction): { grade: number; decimalGrade: string };
}

import type { Fraction } from "../math/fraction.js";
import { shownDecimal } from "../messages.js";

/** Places shown for averages and weights; the calculation itself stays exact. */
export const DISPLAY_PLACES = 2;

/** Display of an exact value in the language in use, e.g. 49/15 → "3,27". */
export const formatFraction = (value: Fraction, places = DISPLAY_PLACES): string =>
  shownDecimal(value.toDecimal(places));

/** Display of a number from an input file, e.g. 37.5 → "37,5". */
export const formatNumber = (value: number): string => shownDecimal(String(value));

/** Display of a decimal string from the core, e.g. "2.4" → "2,4". */
export const formatDecimalString = (value: string): string => shownDecimal(value);

/** Shares in percent without needless zeros: 50 → "50", 200/3 → "66,67". */
export const formatShare = (value: Fraction): string => shownDecimal(value.toDecimal(DISPLAY_PLACES).replace(/\.?0+$/, ""));

/** A percent cut to one place, like the decimal grade: 81,3 % or 85 %. */
export const formatPercent = (value: Fraction): string => `${shownDecimal(value.truncate(1).toDecimal(1).replace(/\.0$/, ""))} %`;

/** A set grade as entered: 2,3 or 2 (at most one decimal, see the schema of manual grades). */
export const formatSetGrade = (value: Fraction): string => shownDecimal(value.toDecimal(1).replace(/\.0$/, ""));

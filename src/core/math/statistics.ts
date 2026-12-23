import { Fraction } from "./fraction.js";

export interface Weighted {
  weight: Fraction;
  value: Fraction;
}

export const HUNDRED = Fraction.of(100);

export const sum = (values: Fraction[]): Fraction => values.reduce((a, b) => a.plus(b), Fraction.of(0));

export const weightedMean = (items: Weighted[]): Fraction | null =>
  items.length === 0
    ? null
    : sum(items.map((i) => i.weight.times(i.value))).dividedBy(sum(items.map((i) => i.weight)));

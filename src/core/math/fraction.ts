/** Exact fraction based on BigInt: immutable, always reduced, denominator positive. */
export class Fraction {
  private constructor(
    readonly numerator: bigint,
    readonly denominator: bigint,
  ) {}

  private static reduced(numerator: bigint, denominator: bigint): Fraction {
    if (denominator === 0n) throw new RangeError("A fraction must not have the denominator 0.");
    const sign = denominator < 0n ? -1n : 1n;
    let a = abs(numerator);
    let b = abs(denominator);
    while (b !== 0n) [a, b] = [b, a % b];
    return new Fraction((sign * numerator) / a, (sign * denominator) / a);
  }

  static of(numerator: number | bigint, denominator: number | bigint = 1): Fraction {
    return Fraction.reduced(BigInt(numerator), BigInt(denominator));
  }

  /** Reads a number as the decimal it is written as in JSON (89.99 → 8999/100). */
  static fromNumber(value: number): Fraction {
    const parts = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(String(value));
    if (!parts) throw new RangeError(`Not a finite number: ${value}`);
    const [, minus = "", integer = "", decimals = "", exponent = "0"] = parts;
    const digits = BigInt(minus + integer + decimals);
    const shift = Number(exponent) - decimals.length;
    return shift >= 0 ? Fraction.reduced(digits * powerOfTen(shift), 1n) : Fraction.reduced(digits, powerOfTen(-shift));
  }

  plus(other: Fraction): Fraction {
    return Fraction.reduced(
      this.numerator * other.denominator + other.numerator * this.denominator,
      this.denominator * other.denominator,
    );
  }
  minus(other: Fraction): Fraction {
    return this.plus(new Fraction(-other.numerator, other.denominator));
  }
  times(other: Fraction): Fraction {
    return Fraction.reduced(this.numerator * other.numerator, this.denominator * other.denominator);
  }
  dividedBy(other: Fraction): Fraction {
    return Fraction.reduced(this.numerator * other.denominator, this.denominator * other.numerator);
  }

  compare(other: Fraction): -1 | 0 | 1 {
    const difference = this.numerator * other.denominator - other.numerator * this.denominator;
    return difference < 0n ? -1 : difference > 0n ? 1 : 0;
  }

  /** Largest integer that is not greater. */
  floor(): bigint {
    const quotient = this.numerator / this.denominator;
    return this.numerator < 0n && this.numerator % this.denominator !== 0n ? quotient - 1n : quotient;
  }
  /** Smallest integer that is not smaller. */
  ceil(): bigint {
    const floor = this.floor();
    return this.numerator % this.denominator === 0n ? floor : floor + 1n;
  }

  /** Commercial rounding to n decimal places (a half moves away from zero). */
  round(places: number): Fraction {
    const factor = powerOfTen(places);
    const quotient = (abs(this.numerator) * factor * 2n + this.denominator) / (this.denominator * 2n);
    return Fraction.reduced(this.numerator < 0n ? -quotient : quotient, factor);
  }
  /** Cuts off further decimal places (towards zero). */
  truncate(places: number): Fraction {
    const factor = powerOfTen(places);
    return Fraction.reduced((this.numerator * factor) / this.denominator, factor);
  }

  /** Display with n decimal places and a dot as separator, commercially rounded. */
  toDecimal(places: number): string {
    const rounded = this.round(places);
    const scaled = (rounded.numerator * powerOfTen(places)) / rounded.denominator;
    const digits = String(abs(scaled)).padStart(places + 1, "0");
    const cut = digits.length - places;
    const decimals = places > 0 ? "." + digits.slice(cut) : "";
    return (scaled < 0n ? "-" : "") + digits.slice(0, cut) + decimals;
  }

  toString(): string {
    return this.denominator === 1n ? `${this.numerator}` : `${this.numerator}/${this.denominator}`;
  }
}

const abs = (value: bigint) => (value < 0n ? -value : value);
const powerOfTen = (exponent: number) => 10n ** BigInt(exponent);

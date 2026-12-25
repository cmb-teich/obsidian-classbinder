"""Reference for the percent way (IHK), written from the rules in the specification alone.

Independent of the TypeScript core. Exact arithmetic with fractions.Fraction, never floats.
Rules: points and percent stay exact; grades of an area are averaged (weighted), cut to one decimal and turned into
whole percent from the bounds of the key; that number counts with the weight of those entries together with the
percent entries of the area. Set area grades and the previous term are turned into percent the same way.
The grade comes only at the end, from the exact percent.
"""
import math
from fractions import Fraction

IHK_BOUNDS = {1: 92, 2: 81, 3: 67, 4: 50, 5: 30, 6: 0}


def to_fraction(number):
    return Fraction(str(number))


def percent_of_grade(grade, bounds, half="better"):
    """Grade (exact, e.g. Fraction(23, 10)) -> whole percent."""
    grade = Fraction(grade)
    # band: 1 up to below 1.5, 2 from 1.5 up to below 2.5, ... 6 from 5.5
    band = min(6, max(1, math.floor(grade + Fraction(1, 2))))
    if half == "better" and band > 1 and grade == band - Fraction(1, 2):
        return bounds[band - 1]
    low = bounds[band]
    high = 100 if band == 1 else bounds[band - 1] - 1
    upper = Fraction(1) if band == 1 else band - Fraction(1, 2)
    lower = Fraction(6) if band == 6 else band + Fraction(2, 5)
    percent = low + (lower - grade) / (lower - upper) * (high - low)
    rounded = math.floor(percent + Fraction(1, 2))  # a half goes up (commercial; percent is never negative here)
    return min(high, max(low, rounded))


def grade_from_percent(percent, bounds):
    for grade in sorted(bounds):
        if percent >= bounds[grade]:
            return grade
    return 6


def weighted_mean(pairs):
    pairs = list(pairs)
    weight = sum(w for w, _ in pairs)
    return sum(w * v for w, v in pairs) / weight if pairs else None


def area_percent(entries, bounds, half, manual=None):
    """entries: dicts with scale (grade | percent | points), value, optional max and weight."""
    if manual is not None:
        return Fraction(percent_of_grade(to_fraction(manual), bounds, half))
    pairs, notes = [], []
    for e in entries:
        w = to_fraction(e.get("weight", 1))
        if e["scale"] == "grade":
            notes.append((w, to_fraction(e["value"])))
        elif e["scale"] == "percent":
            pairs.append((w, to_fraction(e["value"])))
        else:
            pairs.append((w, to_fraction(e["value"]) / to_fraction(e["max"]) * 100))
    if notes:
        mean = weighted_mean(notes)
        cut = Fraction(math.floor(mean * 10), 10)
        pairs.append((sum(w for w, _ in notes), Fraction(percent_of_grade(cut, bounds, half))))
    return weighted_mean(pairs)


def student_total(areas, weights, bounds, half="better", previous=None, share=Fraction(0), lenient=False):
    """areas: area id -> (entries, manual grade or None); weights: area id -> weight. Returns (percent, grade)."""
    counted = []
    for area, (entries, manual) in areas.items():
        value = area_percent(entries, bounds, half, manual) if (entries or manual is not None) else None
        if value is not None and weights[area] > 0:
            counted.append((Fraction(weights[area]), value))
    current = weighted_mean(counted)
    if current is None:
        return None, None
    if previous is None:
        return current, grade_from_percent(current, bounds)
    prev_percent = Fraction(percent_of_grade(Fraction(previous), bounds, half))
    included = share * prev_percent + (1 - share) * current
    if lenient and grade_from_percent(included, bounds) >= grade_from_percent(current, bounds):
        return current, grade_from_percent(current, bounds)
    return included, grade_from_percent(included, bounds)

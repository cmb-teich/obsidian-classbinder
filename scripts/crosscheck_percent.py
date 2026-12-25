"""Cross-check of the percent way: hand-calculated cases plus seeded random cases.

Writes fixtures/crosscheck/percent.json, which tests/core/percent-crosscheck.test.ts compares with the TypeScript core.
Uses only reference_percent.py (written from the rules alone).
"""
import json
import random
from fractions import Fraction
from pathlib import Path

from reference_percent import IHK_BOUNDS, percent_of_grade, student_total

TARGET = Path(__file__).resolve().parent.parent / "fixtures" / "crosscheck" / "percent.json"
WEIGHTS = {"written": 50, "participation": 20, "assessment1": 20, "assessment2": 10}
FIRST_SEED = 4200
CASES = 400


def check_table():
    """The 51 values of the IHK table are the same for 'worse'; 'better' differs only at x,5."""
    halves = {Fraction(3, 2): 92, Fraction(5, 2): 81, Fraction(7, 2): 67, Fraction(9, 2): 50, Fraction(11, 2): 30}
    for tenths in range(10, 61):
        grade = Fraction(tenths, 10)
        better = percent_of_grade(grade, IHK_BOUNDS, "better")
        worse = percent_of_grade(grade, IHK_BOUNDS, "worse")
        assert better == halves.get(grade, worse), (grade, better, worse)


def entry(rng, area):
    kind = rng.choice(["grade", "grade", "percent", "points"] if area != "written" else ["percent", "points", "grade"])
    weight = rng.choice([None, None, 1, 2, 3])
    result = {"categoryId": area}
    if kind == "grade":
        result.update(scale="grade", value=rng.choice([1, 2, 3, 4, 5, 6, 1.5, 2.5, 3.3, 4.7]))
    elif kind == "percent":
        result.update(scale="percent", value=round(rng.uniform(0, 100), rng.choice([0, 1, 2])))
    else:
        maximum = rng.choice([20, 30, 45, 60])
        result.update(scale="points", max=maximum, value=rng.randint(0, maximum))
    if weight is not None:
        result["weight"] = weight
    return result


def random_case(seed):
    rng = random.Random(seed)
    areas = {a: [entry(rng, a) for _ in range(rng.choice([0, 0, 1, 2, 3, 5]))] for a in WEIGHTS}
    manual = {a: rng.choice([1, 2, 2.3, 3.5, 4, 5.5, 6]) for a in WEIGHTS if rng.random() < 0.1}
    previous = rng.choice([None, None, 1, 2, 3, 4, 5, 6])
    case = {"id": f"seed-{seed}", "areas": areas, "manual": manual, "previous": previous,
            "lenient": rng.random() < 0.3, "share": rng.choice([10, 20, 30]), "half": rng.choice(["better", "worse"])}
    result = {}
    total, grade = student_total({a: (areas[a], manual.get(a)) for a in WEIGHTS}, WEIGHTS, IHK_BOUNDS, case["half"],
                                 case["previous"], Fraction(case["share"], 100), case["lenient"])
    result["total"] = None if total is None else f"{total.numerator}/{total.denominator}" if total.denominator != 1 else str(total.numerator)
    result["grade"] = grade
    case["expected"] = result
    return case


def main():
    check_table()
    cases = [random_case(FIRST_SEED + i) for i in range(CASES)]
    assert sum(c["expected"]["grade"] is not None for c in cases) > CASES // 2
    TARGET.write_text(json.dumps({"schema": 3, "cases": cases}, indent=None) + "\n", encoding="utf-8")
    print(f"IHK table ok; {CASES} percent cases -> {TARGET}")


if __name__ == "__main__":
    main()

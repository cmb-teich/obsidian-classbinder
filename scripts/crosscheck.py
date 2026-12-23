#!/usr/bin/env python3
"""Independent cross-check of the grading core.

Written from the grading rules alone, without reading the TypeScript core.
1. Checks the reference against the hand-calculated cases (fixtures/cases/appendix-a.json).
2. Writes fixtures/crosscheck/start.json (A1, A9) and fixtures/crosscheck/random.json
   (random dummy datasets with fixed seeds and their expected results).
tests/core/crosscheck.test.ts runs the CLI on every dataset and compares result.json.

Usage: python3 scripts/crosscheck.py [--datasets N]
"""
import argparse
import json
from fractions import Fraction
from pathlib import Path

from crosscheck_cases import dataset
from reference_grading import calculate_course, course_hints, decimal_grade_text, grade_from_mean

ROOT = Path(__file__).resolve().parent.parent
TARGET = ROOT / "fixtures" / "crosscheck"
DEFAULT_DATASETS = 60
FIRST_SEED = 1000
MIN_STUDENT_CASES = 500

STANDARD_PROFILE = {
    "schema": 2, "name": "AV-Standard", "gradeKeyId": "anlage-b-c", "allowsDecimalGrades": False,
    "categories": [
        {"id": "written", "name": "Schriftliche Leistung", "weight": 50, "scale": "percent", "aggregation": "mean", "isActive": True, "isRequired": False},
        {"id": "participation", "name": "Mitarbeit", "weight": 20, "scale": "grade", "aggregation": "mean", "isActive": True},
        {"id": "assessment1", "name": "Teilleistung 1", "weight": 20, "scale": "grade", "aggregation": "mean", "isActive": True},
        {"id": "assessment2", "name": "Teilleistung 2", "weight": 10, "scale": "grade", "aggregation": "mean", "isActive": True},
    ],
    "previousTerm": {"isActive": True, "mode": "share", "value": 20, "basis": "final", "isLenient": False},
    "rounding": {"gradeFromAverage": "truncateDecimal"},
}
AV_COURSE = {"id": "AX23-D", "className": "AX23", "subject": "D", "program": "AV", "track": "A-AV", "term": "2026/27-1", "profileId": "av"}


def appendix_entries(written, participation, assessment1, assessment2, written_scale="percent"):
    raw = [] if written is None else [("written", written_scale, written)]
    raw += [("participation", "grade", g) for g in participation]
    raw += [("assessment1", "grade", g) for g in assessment1]
    raw += [("assessment2", "grade", g) for g in assessment2]
    return [{"id": f"e{i:03d}", "studentId": "S01", "courseId": "AX23-D", "categoryId": c, "scale": s, "value": v}
            for i, (c, s, v) in enumerate(raw, 1)]


Q_COURSE = {"id": "AX23-D", "className": "CZ24", "subject": "IF", "program": "BG", "track": "D-Q", "term": "2026/27-1", "profileId": "track-d-q"}


def appendix_data(entries, previous=None, mode="share", value=20, lenient=False, course=AV_COURSE):
    profile = json.loads(json.dumps(STANDARD_PROFILE))
    profile["previousTerm"].update({"mode": mode, "value": value, "isLenient": lenient})
    previous_grades = [] if previous is None else [{"studentId": "S01", "suggested": previous}]
    return {"course": course, "settings": {"schema": 2, "defaults": profile, "courses": {}, "students": {}},
            "entries": {"schema": 2, "term": "2026/27-1", "entries": entries},
            "manualGrades": [], "previousGrades": previous_grades}


# Hand-calculated cases: (id, data, exact total or None, standard grade or None).
APPENDIX_A = [
    ("A1", appendix_data(appendix_entries(70, [2, 3, 2, 3], [2], [3])), "27/10", 3),
    ("A2", appendix_data(appendix_entries(95, [], [], [])), "1", 1),
    ("A3", appendix_data(appendix_entries(None, [2, 2], [3], [])), "5/2", 2),
    ("A4", appendix_data(appendix_entries(1, [3], [5], [4], "grade")), "5/2", 2),
    ("A5", appendix_data(appendix_entries(1, [1, 1, 1, 2], [2], [4], "grade")), "31/20", 1),
    ("A6", appendix_data(appendix_entries(1, [1, 1, 1, 2], [2], [5], "grade")), "33/20", 2),
    ("A7", appendix_data(appendix_entries(1, [1, 1, 2, 5], [5], [5], "grade")), "49/20", 2),
    ("A8", appendix_data(appendix_entries(1, [1, 1, 4, 5], [5], [5], "grade")), "51/20", 2),
    ("A9 share", appendix_data(appendix_entries(75, [2], [2], [2]), previous=5), "13/5", 3),
    ("A9 weight", appendix_data(appendix_entries(75, [2], [2], [2]), previous=5, mode="weight"), "5/2", 2),
    ("A11", appendix_data([{"id": "e001", "studentId": "S01", "courseId": "AX23-D", "categoryId": "written", "scale": "percent", "value": 50, "status": "notGraded"}], previous=3), None, None),
    ("A12", appendix_data(appendix_entries(74, [3], [], [])), "3", 3),
    ("A13", appendix_data(appendix_entries(75, [2], [2], [2]), previous=5, lenient=True), "2", 2),
    ("A14", appendix_data(appendix_entries(50, [4], [4], [4]), previous=1, lenient=True), "17/5", 3),
    # Points (Q1/Q2), by hand: Klausuren 87 % = 13 and 72 % = 10 -> 23/2; Mitarbeit grades 2, 3 = 11, 8 -> 19/2;
    # (23/2 * 50 + 19/2 * 20) / 70 = 153/14 = 10.93 -> 11 points.
    ("Q1", appendix_data(appendix_entries(87, [2, 3], [], []) + [{"id": "e099", "studentId": "S01", "courseId": "AX23-D", "categoryId": "written", "scale": "percent", "value": 72}], course=Q_COURSE), "153/14", 11),
    # Exactly x.5: grades 2 and 3 = 11 and 8 points -> 19/2 -> halfToBetter gives the higher point, 10.
    ("Q2", appendix_data(appendix_entries(None, [2, 3], [], []), course=Q_COURSE), "19/2", 10),
    # Lenient previous term in points: 14 raises grade 3 = 8 (share 20 %: 2.8 + 6.4 = 9.2 -> 9) -> included.
    ("Q3", appendix_data(appendix_entries(None, [3], [], []), previous=14, lenient=True, course=Q_COURSE), "46/5", 9),
]


def check_appendix_a():
    for case_id, data, total, grade in APPENDIX_A:
        result = calculate_course(data)[0]
        actual = (result["total"], result["suggestedGrade"])
        assert actual == (total, grade), f"{case_id}: expected {(total, grade)}, reference gives {actual}"


def start_cases():
    """Step 1 skeleton format, kept for tests/core/appendix-a.test.ts."""
    cases = []
    for case_id, previous in (("A1", None), ("A9", 5)):
        entries = appendix_entries(*((70, [2, 3, 2, 3], [2], [3]) if case_id == "A1" else (75, [2], [2], [2])))
        result = calculate_course(appendix_data(entries, previous=previous))[0]
        total = Fraction(result["total"])
        cases.append({"id": case_id, "entries": entries, "previousGrade": previous,
                      "expected": {"average": result["currentAverage"], "total": result["total"],
                                   "decimalGrade": decimal_grade_text(total),
                                   "grade": grade_from_mean(total, "truncateDecimal")}})
    return cases


def write_json(path, content, indent=2):
    path.write_text(json.dumps(content, ensure_ascii=False, indent=indent) + "\n", encoding="utf-8")


def random_datasets(count):
    datasets = []
    for seed in range(FIRST_SEED, FIRST_SEED + count):
        data = dataset(seed)
        data["expected"] = calculate_course(data)
        data["expectedCourseHints"] = course_hints(data)
        datasets.append(data)
    return datasets


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--datasets", type=int, default=DEFAULT_DATASETS)
    count = parser.parse_args().datasets
    check_appendix_a()
    write_json(TARGET / "start.json", {"schema": 2, "cases": start_cases()})
    datasets = random_datasets(count)
    cases = sum(len(d["expected"]) for d in datasets)
    assert cases >= MIN_STUDENT_CASES, f"only {cases} student cases, need {MIN_STUDENT_CASES}"
    write_json(TARGET / "random.json", {"schema": 2, "firstSeed": FIRST_SEED, "datasets": datasets}, indent=None)
    print(f"Hand-calculated cases ok; {count} datasets, {cases} student cases -> {TARGET / 'random.json'}")


if __name__ == "__main__":
    main()

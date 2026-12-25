"""Random dummy input for the cross-check: invented student IDs, invented grades, fixed seeds.

Each dataset is one complete CLI input (settings, courses, entries, manual and previous grades)
for one course. Python's random.Random(seed) is reproducible across runs and platforms.
"""
import random

from reference_grading import ANLAGEN, ROUNDING_RULES

TERM = "2026/27-1"
OTHER_TERM = "2025/26-2"
COURSE_BY_TRACK = {"A": ("DW21", "AE"), "A-AV": ("AX23", "D"), "B": ("EV21", "IT"), "C": ("BY25", "M"), "D-EF": ("CZ21", "IF"),
                   "D-Q": ("CZ24", "IF")}
POINT_TRACKS = {"D-Q"}
OTHER_COURSE = {"id": "XY61-ZZ", "className": "XY61", "subject": "ZZ", "term": TERM, "gradeKeyId": "anlage-b-c"}
CATEGORY_IDS = ("written", "participation", "assessment1", "assessment2")
CATEGORY_NAMES = {"written": "Schriftliche Leistung", "participation": "Mitarbeit", "assessment1": "Teilleistung 1", "assessment2": "Teilleistung 2"}
STANDARD_WEIGHTS = {"written": 50, "participation": 20, "assessment1": 20, "assessment2": 10}
# Percent values right on, just below and just above the key bounds.
EDGE_PERCENTS = [0, 19.99, 20, 29.99, 30, 44.99, 45, 49.99, 50, 59.99, 60, 66.99, 67, 74.5, 74.99, 75,
                 80.99, 81, 89.99, 90, 90.01, 91.99, 92, 100]


def chance(rng, probability):
    return rng.random() < probability


def category_weights(rng):
    if chance(rng, 0.4):
        return dict(STANDARD_WEIGHTS)
    return {cid: rng.choice([0, 5, 10, 15, 20, 25, 30, 40, 50, 60]) for cid in CATEGORY_IDS}


def previous_term_settings(rng):
    mode = rng.choice(["share", "weight"])
    value = rng.choice([0, 10, 20, 25, 33, 50, 100]) if mode == "share" else rng.choice([0, 10, 20, 30, 50])
    return {"isActive": chance(rng, 0.8), "mode": mode, "value": value,
            "basis": rng.choice(["final", "calculated"]), "isLenient": chance(rng, 0.35)}


def default_profile(rng):
    weights = category_weights(rng)
    categories = [
        {"id": cid, "name": CATEGORY_NAMES[cid], "weight": weights[cid],
         "scale": "percent" if cid == "written" else "grade", "aggregation": "mean", "isActive": True}
        for cid in CATEGORY_IDS
    ]
    categories[0]["isRequired"] = False
    return {"schema": 3, "name": "Profil", "gradeKeyId": "anlage-b-c", "allowsDecimalGrades": chance(rng, 0.15),
            "categories": categories, "previousTerm": previous_term_settings(rng),
            "rounding": {"gradeFromAverage": rng.choice(sorted(ROUNDING_RULES))}}


def category_patch(rng):
    patch = {}
    for cid in rng.sample(CATEGORY_IDS, rng.randint(1, 2)):
        if chance(rng, 0.5):
            patch[cid] = {"weight": rng.choice([0, 10, 15, 30, 45])}
        else:
            patch[cid] = {"isActive": chance(rng, 0.3)}
    return patch


NEW_CATEGORY = {"name": "Projekt", "weight": 15, "scale": "grade", "aggregation": "mean", "isActive": True}


def course_patch(rng):
    patch = {}
    if chance(rng, 0.5):
        patch["categories"] = category_patch(rng)
    if chance(rng, 0.25):
        patch.setdefault("categories", {})["project"] = dict(NEW_CATEGORY)
    if chance(rng, 0.3):
        patch["rounding"] = {"gradeFromAverage": rng.choice(sorted(ROUNDING_RULES))}
    if chance(rng, 0.3):
        patch["previousTerm"] = {"isLenient": chance(rng, 0.5), "value": rng.choice([10, 20, 30])}
    if chance(rng, 0.15) and "categories" in patch:
        # Array form of the category patch.
        patch["categories"] = [{"id": cid, **fields} for cid, fields in patch["categories"].items()]
    return patch


def student_patch(rng):
    options = [
        lambda: {"previousTerm": {"isActive": False}},
        lambda: {"previousTerm": {"isLenient": True}},
        lambda: {"categories": category_patch(rng)},
        lambda: {"rounding": {"gradeFromAverage": rng.choice(sorted(ROUNDING_RULES))}},
    ]
    return rng.choice(options)()


def mark(rng, points):
    """A whole grade 1 to 6, or whole points 0 to 15 in Q1/Q2."""
    return rng.randint(0, 15) if points else rng.randint(1, 6)


def entry_value(rng, category_id, allows_decimal, points):
    # Entries with scale "grade" are grades 1 to 6 in every track (4.9); only set grades and the previous term are points.
    if category_id != "written" and chance(rng, 0.85):
        if points and category_id != "participation" and chance(rng, 0.3):
            # Notenpunkte for a test or presentation
            return {"scale": "mark", "value": rng.randint(0, 30) / 2 if allows_decimal else rng.randint(0, 15)}
        if allows_decimal and chance(rng, 0.3):
            return {"scale": "grade", "value": rng.randint(10, 60) / 10}
        return {"scale": "grade", "value": rng.randint(1, 6)}
    kind = rng.choice(["percent", "percent", "points", "grade"])
    if kind == "grade":
        return {"scale": "grade", "value": rng.randint(1, 6)}
    if kind == "points":
        maximum = rng.choice([20, 30, 40, 50, 60, 100])
        return {"scale": "points", "value": rng.randint(0, 2 * maximum) / 2, "max": maximum}
    if chance(rng, 0.4):
        return {"scale": "percent", "value": rng.choice(EDGE_PERCENTS)}
    return {"scale": "percent", "value": rng.randint(0, 1000) / 10}


def entry_extras(rng, points):
    extras = {}
    if chance(rng, 0.15):
        extras["weight"] = rng.choice([2, 3, 0.5])
    if chance(rng, 0.12):
        extras["status"] = rng.choice(["notGraded", "excused", "pending", "graded"])
    if chance(rng, 0.05) and not points:  # a key of the other system is an error (4.9)
        extras["gradeKeyId"] = rng.choice(["anlage-a", "anlage-b-c"])
        extras["origin"] = {"courseId": OTHER_COURSE["id"], "note": "mitgebracht"}
    if chance(rng, 0.04):
        extras["term"] = OTHER_TERM
    return extras


def student_entries(rng, student_id, course_id, category_ids, allows_decimal, points):
    entries = []
    for category_id in category_ids:
        if chance(rng, 0.2):
            continue
        for _ in range(rng.randint(1, 5)):
            other_course = chance(rng, 0.04)
            entries.append({"studentId": student_id, "courseId": OTHER_COURSE["id"] if other_course else course_id,
                            "categoryId": category_id, **entry_value(rng, category_id, allows_decimal, points), **entry_extras(rng, points)})
    return entries


def manual_grades(rng, student_id, course_id, category_ids, points):
    grades = []
    if chance(rng, 0.12):
        grades.append({"level": "overall"})
    if chance(rng, 0.12):
        grades.append({"level": rng.choice(category_ids)})
    return [{"studentId": student_id, "courseId": course_id, "term": TERM, **g,
             "grade": mark(rng, points), "setOn": "2026-12-18"} for g in grades]


def previous_grade(rng, student_id, points):
    if chance(rng, 0.2):
        return []
    record = {"studentId": student_id, "suggested": mark(rng, points)}
    if chance(rng, 0.2):
        record["manual"] = mark(rng, points)
    if "manual" in record and chance(rng, 0.25):
        del record["suggested"]  # last run had only a manual grade
    return [record]


def dataset(seed):
    rng = random.Random(seed)
    track = rng.choice(sorted(ANLAGEN))
    class_name, subject = COURSE_BY_TRACK[track]
    course = {"id": f"{class_name}-{subject}", "className": class_name, "subject": subject,
              "term": TERM, "gradeKeyId": ANLAGEN[track]["gradeKeyId"]}
    defaults = default_profile(rng)
    # A new store sets the duty to grade the written area in the defaults; a subject may change it in its own settings.
    next(c for c in defaults["categories"] if c["id"] == "written")["isRequired"] = ANLAGEN[track]["writtenRequired"]
    patch = course_patch(rng)
    category_ids = list(CATEGORY_IDS) + (["project"] if "project" in str(patch) else [])
    students = [f"S{n:02d}" for n in range(1, rng.randint(8, 12) + 1)]
    student_patches = {s: student_patch(rng) for s in students if chance(rng, 0.3)}

    entries, manual, previous = [], [], []
    points = track in POINT_TRACKS
    for student_id in students:
        entries += student_entries(rng, student_id, course["id"], category_ids, defaults["allowsDecimalGrades"], points)
        manual += manual_grades(rng, student_id, course["id"], category_ids, points)
        previous += previous_grade(rng, student_id, points)
    for number, entry in enumerate(entries, 1):
        entry["id"] = f"e{number:03d}"

    settings = {"schema": 3, "defaults": defaults,
                "courses": {course["id"]: patch} if patch else {},
                "students": {course["id"]: student_patches} if student_patches else {}}
    return {
        "seed": seed,
        "halfToBetter": chance(rng, 0.5),  # the switch of the key of the course: on is the old behaviour
        "course": course,
        "settings": settings,
        "courses": {"schema": 3, "courses": [course, OTHER_COURSE]},
        "entries": {"schema": 3, "term": TERM, "entries": [{"id": e.pop("id"), **e} for e in entries]},
        "manualGrades": manual,
        "previousGrades": previous,
    }

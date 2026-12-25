"""Reference grading, written from the grading rules alone.

Independent of the TypeScript core: this module was written without reading src/core.
Pure functions only; exact arithmetic with fractions.Fraction, never floats.
"""
import copy
import math
from fractions import Fraction

GRADE_MIN, GRADE_MAX = 1, 6
POINTS_MIN, POINTS_MAX = 0, 15
COUNTED_STATUS = "graded"
EXCLUDED_STATUSES = ("notGraded", "excused", "pending")

# The six Anlagen of the vocational college as they are set up in a new store: which key a subject has and whether
# the written note is expected. The data of a subject carries only the key (gradeKeyId); "writtenRequired" is
# a setting of the defaults or of the subject. Used to invent datasets, not to resolve them.
ANLAGEN = {
    "A": {"gradeKeyId": "anlage-a", "writtenRequired": True},
    "A-AV": {"gradeKeyId": "anlage-b-c", "writtenRequired": False},
    "B": {"gradeKeyId": "anlage-b-c", "writtenRequired": True},
    "C": {"gradeKeyId": "anlage-b-c", "writtenRequired": True},
    "D-EF": {"gradeKeyId": "anlage-b-c", "writtenRequired": True},
    "D-Q": {"gradeKeyId": "anlage-d-q", "writtenRequired": True},
}
# What a key brings along unless the settings of the subject say otherwise.
KEY_SETTINGS = {
    "anlage-d-q": {"rounding": "halfToBetter", "writtenName": "Klausuren"},
}

# inclusive lower bounds, best grade first.
GRADE_KEYS = {
    "anlage-a": [(1, 92), (2, 81), (3, 67), (4, 50), (5, 30), (6, 0)],
    "anlage-b-c": [(1, 90), (2, 75), (3, 60), (4, 45), (5, 20), (6, 0)],
    # best points first.
    "anlage-d-q": [(15, 95), (14, 90), (13, 85), (12, 80), (11, 75), (10, 70), (9, 65), (8, 60), (7, 55),
                (6, 50), (5, 45), (4, 40), (3, 33), (2, 27), (1, 20), (0, 0)],
}
POINT_KEYS = {"anlage-d-q"}


def uses_points(profile):
    return profile["gradeKeyId"] in POINT_KEYS


def exact(number):
    """JSON number -> exact fraction (via its decimal text, so 89.99 stays 8999/100)."""
    return Fraction(str(number))


def clamp(grade, points=False):
    low, high = (POINTS_MIN, POINTS_MAX) if points else (GRADE_MIN, GRADE_MAX)
    return min(high, max(low, grade))


# --- rounding rules -------------------------------------------------------

def truncate_tenths(mean):
    return math.floor(10 * mean)


def truncate_decimal(mean, half=True):
    """Cut to one decimal, then the band; half: exactly x.5 still belongs to the better grade (offset 4), else to the worse (5)."""
    return (truncate_tenths(mean) + (4 if half else 5)) // 10


def half_to_better(mean, half=True):
    return math.ceil(mean - Fraction(1, 2)) if half else math.floor(mean + Fraction(1, 2))


def commercial(mean):
    return math.floor(mean + Fraction(1, 2))


ROUNDING_RULES = {
    "truncateDecimal": truncate_decimal,
    "halfToBetter": half_to_better,
    "commercial": commercial,
    "alwaysBetter": math.floor,
    "alwaysWorse": math.ceil,
}


def apply_rule(rule, mean, half):
    """The switch "exactly x.5 counts to the better grade" matters for truncateDecimal and halfToBetter only."""
    if rule in ("truncateDecimal", "halfToBetter"):
        return ROUNDING_RULES[rule](mean, half)
    return ROUNDING_RULES[rule](mean)


def grade_from_mean(mean, rule, points=False, half=True):
    """Points (4.9): commercial stays floor(M + 1/2); every other rule works on N = -M, the result r gives -r."""
    if not points:
        return clamp(apply_rule(rule, mean, half))
    if rule == "commercial":
        return clamp(commercial(mean), True)
    return clamp(-apply_rule(rule, -mean, half), True)


def is_better(a, b, points=False):
    return a > b if points else a < b


def decimal_grade_text(mean):
    tenths = truncate_tenths(mean)
    return f"{tenths // 10}.{tenths % 10}"


# --- settings hierarchy ---------------------------------------------------

LEVELS = ("default", "course", "student")


def categories_as_dict(categories):
    """Patches may name categories as an object by id or as an array."""
    if isinstance(categories, list):
        return {c["id"]: {k: v for k, v in c.items() if k != "id"} for c in categories}
    return categories


def apply_patch(profile, origins, patch, level):
    for field, value in patch.items():
        if field == "categories":
            for category_id, fields in categories_as_dict(value).items():
                target = profile["categories"].setdefault(category_id, {})
                for name, item in fields.items():
                    target[name] = item
                    origins[f"categories.{category_id}.{name}"] = level
        elif isinstance(value, dict):
            for name, item in value.items():
                profile[field][name] = item
                origins[f"{field}.{name}"] = level
        else:
            profile[field] = value
            origins[field] = level


def resolve_profile(settings, course, student_id):
    """Default (with the key of the course and what it brings along) + course patch + student patch, with origins."""
    defaults = copy.deepcopy(settings["defaults"])
    defaults.pop("schema", None)
    key = KEY_SETTINGS.get(course["gradeKeyId"], {})
    defaults["gradeKeyId"] = course["gradeKeyId"]
    profile = {k: v for k, v in defaults.items() if k != "categories"}
    profile["categories"] = {}
    origins = {}
    apply_patch(profile, origins, {k: v for k, v in defaults.items()}, "default")
    if "written" in profile["categories"] and "writtenName" in key:
        profile["categories"]["written"]["name"] = key["writtenName"]
    if "rounding" in key:
        profile["rounding"]["gradeFromAverage"] = key["rounding"]
    apply_patch(profile, origins, settings.get("courses", {}).get(course["id"], {}), "course")
    student_patch = settings.get("students", {}).get(course["id"], {}).get(student_id, {})
    apply_patch(profile, origins, student_patch, "student")
    return profile, origins


# --- entries, categories, current mean -----------------------------

def percent_of(entry):
    if entry["scale"] == "points":
        return exact(entry["value"]) / exact(entry["max"]) * 100
    return exact(entry["value"])


def grade_from_percent(percent, key_id):
    return next(grade for grade, minimum in GRADE_KEYS[key_id] if minimum <= percent)


def points_of_grade(grade):
    """P = 17 - 3*N, within 0 to 15, exact."""
    return min(Fraction(POINTS_MAX), max(Fraction(POINTS_MIN), 17 - 3 * grade))


def entry_grade(entry, profile):
    if entry["scale"] == "mark":
        # Notenpunkte 0 to 15, only in a course with points (4.9).
        return exact(entry["value"])
    if entry["scale"] == "grade":
        grade = exact(entry["value"])
        return points_of_grade(grade) if uses_points(profile) else grade
    key_id = entry.get("gradeKeyId", profile["gradeKeyId"])
    return Fraction(grade_from_percent(percent_of(entry), key_id))


def weighted_mean(pairs):
    pairs = list(pairs)
    total_weight = sum(w for w, _ in pairs)
    if not pairs or total_weight == 0:
        return None
    return sum(w * v for w, v in pairs) / total_weight


def counts_in_run(entry, student_id, course_id, term, file_term):
    return (
        entry["studentId"] == student_id
        and entry["courseId"] == course_id
        and entry.get("term", file_term) == term
    )


def category_values(entries, profile, manual_by_level):
    values = {}
    for category_id, category in profile["categories"].items():
        if category_id in manual_by_level:
            values[category_id] = Fraction(manual_by_level[category_id])
            continue
        graded = [e for e in entries if e["categoryId"] == category_id and e.get("status", COUNTED_STATUS) == COUNTED_STATUS]
        values[category_id] = weighted_mean((exact(e.get("weight", 1)), entry_grade(e, profile)) for e in graded)
    return values


def counted_categories(profile, values):
    return {
        cid: Fraction(c["weight"])
        for cid, c in profile["categories"].items()
        if c["isActive"] and exact(c["weight"]) > 0 and values[cid] is not None
    }


# --- previous term --------------------------------------------------------

def previous_grade(previous_entry, settings_previous):
    if previous_entry is None or not settings_previous["isActive"]:
        return None
    if settings_previous["basis"] == "final":
        return previous_entry.get("manual", previous_entry.get("suggested"))
    return previous_entry.get("suggested")


def total_with_previous(weights, values, previous, settings_previous):
    current = weighted_mean((w, values[cid]) for cid, w in weights.items())
    if current is None:
        return None
    value = exact(settings_previous["value"])
    if settings_previous["mode"] == "share":
        part = value / 100
        return part * previous + (1 - part) * current
    pairs = [(w, values[cid]) for cid, w in weights.items()] + [(value, Fraction(previous))]
    return weighted_mean(pairs)


# --- hints --------------------------------------------------------

FULL_WEIGHT = 100


def student_hints(profile, entries, manual, values, current, previous):
    """Hint codes of one student, sorted (W01 to W08 as far as the spec and section 13 define them)."""
    categories = profile["categories"]
    codes = set()
    if sum(exact(c["weight"]) for c in categories.values() if c["isActive"]) != FULL_WEIGHT:
        codes.add("W01")
    if current is None:
        codes.add("W02" if previous is None else "W03")
    if any(e.get("status") == "pending" for e in entries):
        codes.add("W04")
    if any(c.get("isRequired") and c["isActive"] and values[cid] is None for cid, c in categories.items()):
        codes.add("W07")
    # A manual category grade in a switched-off category does not count either.
    used_categories = [e["categoryId"] for e in entries] + [level for level in manual if level in categories]
    if any(not categories[cid]["isActive"] for cid in used_categories if cid in categories):
        codes.add("W08")
    return sorted(codes)


def course_hints(data):
    """W05: entries of the course from another term are left out (count in the message)."""
    course = data["course"]
    file_term = data["entries"]["term"]
    other = [e for e in data["entries"]["entries"] if e["courseId"] == course["id"] and e.get("term", file_term) != course["term"]]
    return ["W05"] if other else []


# --- One student ------------------------------------------------------------------------------

def calculate_student(student_id, data):
    """Expected result for one student of the run's course (data as in the CLI input files)."""
    course = data["course"]
    term = course["term"]
    profile, origins = resolve_profile(data["settings"], course, student_id)
    entries = [
        e for e in data["entries"]["entries"]
        if counts_in_run(e, student_id, course["id"], term, data["entries"]["term"])
    ]
    manual = {
        m["level"]: m["grade"] for m in data["manualGrades"]
        if m["studentId"] == student_id and m["courseId"] == course["id"] and m["term"] == term
    }
    values = category_values(entries, profile, manual)
    weights = counted_categories(profile, values)
    weight_sum = sum(weights.values())
    current = weighted_mean((w, values[cid]) for cid, w in weights.items())

    previous_entry = next((p for p in data["previousGrades"] if p["studentId"] == student_id), None)
    previous = previous_grade(previous_entry, profile["previousTerm"])
    rule = profile["rounding"]["gradeFromAverage"]
    points = uses_points(profile)
    half = data.get("halfToBetter", True)  # the switch of the key of the course

    total, path = current, "none"
    if previous is not None and current is not None:
        with_previous = total_with_previous(weights, values, previous, profile["previousTerm"])
        path = "included"
        total = with_previous
        if profile["previousTerm"]["isLenient"]:
            better_with = is_better(grade_from_mean(with_previous, rule, points, half), grade_from_mean(current, rule, points, half), points)
            path = "included" if better_with else "excluded"
            total = with_previous if better_with else current

    hints = student_hints(profile, entries, manual, values, current, previous)
    if current is None and previous is not None:
        path = "excluded"  # W03: shown, but cannot count without current work 
    suggested = None if total is None else grade_from_mean(total, rule, points, half)
    final = manual.get("overall", suggested)
    return {
        "studentId": student_id,
        "categories": {
            cid: {
                "value": None if values[cid] is None else str(values[cid]),
                "effectiveWeight": str(weights[cid] / weight_sum * 100) if cid in weights else "0",
                "isManual": cid in manual,
            }
            for cid in profile["categories"]
        },
        "currentAverage": None if current is None else str(current),
        "previousGrade": previous,
        "previousPath": path,
        "total": None if total is None else str(total),
        "decimalGrade": None if total is None else decimal_grade_text(total),
        "suggestedGrade": suggested,
        "manualGrade": manual.get("overall"),
        "finalGrade": final,
        "hints": hints,
        # Only settings changed by a patch; every other path has the origin "default".
        "origins": {path: level for path, level in sorted(origins.items()) if level != "default"},
    }


def students_of_course(data):
    """Every student with an entry or manual grade in the run's course or a previous grade.

    The previous-grades file belongs to the run's course, so its students are rows too
   .
    """
    course_id = data["course"]["id"]
    ids = {e["studentId"] for e in data["entries"]["entries"] if e["courseId"] == course_id}
    ids |= {m["studentId"] for m in data["manualGrades"] if m["courseId"] == course_id}
    ids |= {p["studentId"] for p in data["previousGrades"]}
    return sorted(ids)


def calculate_course(data):
    return [calculate_student(student_id, data) for student_id in students_of_course(data)]

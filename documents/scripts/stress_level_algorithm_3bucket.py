#!/usr/bin/env python3
"""
Stress Level Algorithm – Three Buckets (All Questions)
CSE 442 Research Card #104

Uses ALL survey questions: Bucket 1 (Academic), Bucket 2 (Outside), Bucket 3 (Contextual).
Run: python3 stress_level_algorithm_3bucket.py "Stress Levels CSE 442.csv"
"""

import csv
import sys
from pathlib import Path

# Task type base weights (Bucket 1)
TASK_WEIGHTS = {
    "Homework / Assignments": 1.0,
    "Quizzes": 1.5,
    "Midterm / Final Exam": 4.0,
    "Lab Report": 1.5,
    "Project (group or solo)": 3.0,
    "Essay / Research Paper": 2.5,
    "Presentation / Demo": 2.0,
}

# Q11(i) deadline type weight
DEADLINE_WEIGHTS = {
    "Midterm / Final Exam": 1.0,
    "Major Project (group or solo)": 0.8,
    "Essay / Research Paper": 0.7,
    "Research Paper or Essay": 0.7,
    "Lab Report or Assignment": 0.5,
    "Lab Report": 0.5,
    "Presentation / Demo": 0.6,
    "Job / Interview": 0.4,
    "I don't have a major deadline this week": 0.0,
    "": 0.0,
}

# Q11(ii) procrastination multiplier
PREP_MULTIPLIERS = {
    "I haven't started yet": 2.0,
    "Started the same day it's due": 1.8,
    "Started 1-2 days before": 1.3,
    "Started 3-5 days before": 1.0,
    "Started more than a week ago": 0.7,
    "Not applicable - no major deadline this week": 0.0,
    "": 0.5,
}

# Q8 academic field multiplier
FIELD_MULTIPLIERS = {
    "Medical": 1.15, "Health": 1.15, "Law": 1.10,
    "Engineering": 1.05, "Architecture": 1.05, "Economics": 1.0, "Business": 1.0,
    "Arts": 0.95, "Design": 0.95, "Sciences": 0.95,
}

# Q12 outside commitment weights (Bucket 2)
COMMITMENT_WEIGHTS = {
    "Part-time job (desk/office)": 0.6,
    "Part-time job (physical/labor)": 1.2,
    "Varsity/club athletics": 1.3,
    "Research assistant/TA": 0.8,
    "Student club/organization": 0.5,
    "Family responsibilities": 0.9,
    "Religious/community": 0.4,
    "Other commitments": 0.6,
}

# Q12 hours: 0 hrs (N/A), 1-5 hrs, 6-10 hrs, 11-15 hrs, 16+ hrs
HOURS_MAP_Q12 = {
    "0": 0, "0 hrs (n/a)": 0, "n/a": 0,
    "1-5": 3, "1-5 hrs": 3,
    "6-10": 8, "6-10 hrs": 8, "6–10 hours": 8, "6-10 hours": 8,
    "11-15": 13, "11-15 hrs": 13,
    "16+": 18, "16+ hrs": 18,
}

# Q13 exam sensitivity: 1 exam=5, 2=3, 3=2, 4+=0.5
EXAM_SENSITIVITY = {"1": 5, "2": 3, "3": 2, "4": 0.5, "4+": 0.5, "5": 0.5}

# Q14 lecture hours, Q15 career prep - parse ranges
HOURS_MAP_Q14 = {"0-5": 1, "6-10": 3, "6–10": 3, "11-15": 4, "16+": 6}
HOURS_MAP_Q15 = {"none": 0, "0": 0, "1-5": 3, "6-10": 5, "11+": 8}

MEDIANS = {"q1": 7.0, "q3": 5.0}


def _safe_float(s, default=0.5):
    s = str(s).strip()
    if not s or s.lower() == "n/a":
        return default
    try:
        return float(s)
    except ValueError:
        return default


def _cap(value, median):
    return min(value, 2.0 * median)


def _map_count(s):
    s = str(s).strip().lower()
    if not s or s == "none":
        return 0
    if s == "1":
        return 1
    if s == "2":
        return 2
    if s == "3":
        return 3
    if s == "4+":
        return 4
    return 2  # default


def _map_hours_q12(s):
    s = str(s).strip().lower()
    if "0" in s and ("n/a" in s or "na" in s):
        return 0
    if "1-5" in s or "1–5" in s:
        return 3
    if "6-10" in s or "6–10" in s:
        return 8
    if "11-15" in s or "11–15" in s:
        return 13
    if "16+" in s:
        return 18
    return 0


def _map_q13_exams(s):
    s = str(s).strip().lower()
    for k, v in EXAM_SENSITIVITY.items():
        if k in s or s.startswith(k):
            return v
    if s and s[0].isdigit():
        n = int(s[0])
        return EXAM_SENSITIVITY.get(str(min(n, 4)), 1)
    return 1  # default


def _map_hours_range(s, mapping, default=0):
    s = str(s).strip().lower().replace(" ", "").replace("hours", "").replace("hrs", "")
    for k, v in mapping.items():
        if k in s or k.replace("-", "–") in s:
            return v
    return default


def _parse_number(s):
    import re
    m = re.search(r"\d+", str(s))
    return int(m.group()) if m else 0


def get_col(row, col_names, key):
    for c in col_names:
        if key in c:
            return row.get(c, "")
    return ""


def _find_col(col_names, *keys):
    for c in col_names:
        if all(k in c for k in keys):
            return c
    return None


# --- Bucket 1: Academic Workload (0-40) ---
def bucket1_academic(row, col_names):
    task_types = [
        "Homework / Assignments", "Quizzes", "Midterm / Final Exam",
        "Lab Report", "Project (group or solo)", "Essay / Research Paper",
        "Presentation / Demo",
    ]
    total = 0.0
    for task in task_types:
        count_key = None
        stress_key = None
        for c in col_names:
            if "10. (i)" in c and f"[{task}]" in c:
                count_key = c
            if "10. (ii)" in c and f"[{task}]" in c:
                stress_key = c
        count_val = _map_count(row.get(count_key, "")) if count_key else 0
        stress_raw = row.get(stress_key, "") if stress_key else ""
        stress_val = _safe_float(stress_raw, 3.0) / 5.0 if str(stress_raw).strip().lower() != "n/a" else 0.5
        base = TASK_WEIGHTS.get(task, 1.0)
        total += count_val * base * stress_val

    # Deadline urgency: Q11(i) × Q11(ii)
    q11i_col = next((c for c in col_names if "11. (i)" in c and "deadline" in c.lower()), "")
    q11ii_col = next((c for c in col_names if "11. (ii)" in c and "advance" in c.lower()), "")
    q11i_raw = row.get(q11i_col, "") if q11i_col else ""
    q11ii_raw = row.get(q11ii_col, "") if q11ii_col else ""
    type_weight = 0.5
    for k, v in DEADLINE_WEIGHTS.items():
        if k in str(q11i_raw):
            type_weight = v
            break
    proc_mult = 0.5
    for k, v in PREP_MULTIPLIERS.items():
        if k in str(q11ii_raw) or str(q11ii_raw).strip() in k:
            proc_mult = v
            break
    total += type_weight * proc_mult * 10

    # Field multiplier (Q8)
    field = str(get_col(row, col_names, "8. What is your academic field") or row.get("8. What is your academic field?", "")).strip()
    field_mult = 1.0
    for k, v in FIELD_MULTIPLIERS.items():
        if k.lower() in field.lower():
            field_mult = v
            break
    total *= field_mult

    return min(40.0, total * 2.5)  # Normalize to 0-40


# --- Bucket 2: Outside Commitments (0-25) ---
def bucket2_commitments(row, col_names):
    commitment_types = [
        "Part-time job (desk/office)", "Part-time job (physical/labor)",
        "Varsity/club athletics", "Research assistant/TA",
        "Student club/organization", "Family responsibilities",
        "Religious/community", "Other commitments",
    ]
    total = 0.0
    for ct in commitment_types:
        key = next((c for c in col_names if "12." in c and f"[{ct}]" in c), None)
        val = str(row.get(key, "")).strip() if key else ""
        if not val:
            continue
        hrs = _map_hours_q12(val)
        w = COMMITMENT_WEIGHTS.get(ct, 0.6)
        total += hrs * w

    # Q15 Career prep hours (0-8 pts)
    q15_col = next((c for c in col_names if "15." in c and "career" in c.lower()), None)
    q15_val = str(row.get(q15_col, "")).strip().lower() if q15_col else ""
    if "none" in q15_val or not q15_val:
        total += 0
    elif "1-5" in q15_val or "1–5" in q15_val:
        total += 3
    elif "6-10" in q15_val or "6–10" in q15_val:
        total += 5
    elif "11" in q15_val or "16" in q15_val:
        total += 8
    else:
        total += 3

    return min(25.0, total * 0.6)  # Normalize to 0-25


# --- Bucket 3: Contextual (0-35) ---
def bucket3_contextual(row, col_names):
    pts = 0.0

    # Q2 Commute (0-10 pts)
    commute = str(get_col(row, col_names, "2. What is your typical daily commute") or "").strip()
    if "campus" in commute.lower():
        pts += 0
    elif "< 15" in commute or "15 mins" in commute:
        pts += 2
    elif "15-30" in commute:
        pts += 4
    elif "30-60" in commute:
        pts += 7
    elif "60+" in commute:
        pts += 10
    else:
        pts += 4

    # Q3 Travel exhaustion (0-8 pts)
    q3_raw = _safe_float(get_col(row, col_names, "3. On a scale of 1-10"), 5.0)
    q3 = _cap(q3_raw / 10.0, MEDIANS["q3"] / 10.0) * 8
    pts += q3

    # Q4 Clarity (0-4.5 pts)
    clarity_map = {"Never": 0, "Rarely": 1, "Occasionally": 2, "Frequently": 3}
    q4i = str(get_col(row, col_names, "4. (i)") or "").strip()
    q4ii = "Yes" in str(get_col(row, col_names, "4. (ii)") or "")
    clarity_pts = clarity_map.get(q4i, 1) * (1.5 if q4ii else 1.0)
    pts += min(4.5, clarity_pts)

    # Q5+Q6 Recovery (0-4.5 pts)
    recovery_map = {"None": 3, "Short": 2, "Moderate": 1, "Long": 0}
    q5 = str(get_col(row, col_names, "5. After completing") or "").strip()
    q6 = "Yes" in str(get_col(row, col_names, "6. Do you find") or "")
    rec_pts = 1
    for k, v in recovery_map.items():
        if k.lower() in q5.lower():
            rec_pts = v
            break
    rec_pts *= 1.5 if q6 else 1.0
    pts += min(4.5, rec_pts)

    # Q7 Classwork hours (0-6 pts)
    q7 = str(get_col(row, col_names, "7. How many hours") or "").strip()
    if "0-5" in q7 or "0–5" in q7:
        pts += 1
    elif "6-10" in q7 or "6–10" in q7:
        pts += 2
    elif "11-20" in q7 or "11–20" in q7:
        pts += 4
    elif "20+" in q7:
        pts += 6
    else:
        pts += 2

    # Q13 Exam sensitivity (0-5 pts)
    q13_col = next((c for c in col_names if "13." in c and "exams" in c.lower()), None)
    q13_val = str(row.get(q13_col, "")).strip() if q13_col else ""
    pts += _map_q13_exams(q13_val)

    # Q14 Lecture hours (0-6 pts)
    q14_col = next((c for c in col_names if "14." in c and "lectures" in c.lower()), None)
    q14_val = str(row.get(q14_col, "")).strip().lower() if q14_col else ""
    if not q14_val:
        pts += 2
    elif "0-5" in q14_val or "0–5" in q14_val:
        pts += 1
    elif "6-10" in q14_val or "6–10" in q14_val:
        pts += 3
    elif "11-15" in q14_val or "11–15" in q14_val:
        pts += 4
    elif "16" in q14_val:
        pts += 6
    else:
        pts += 3

    # Q16 Overwhelm (0-5 pts): ratio Q14/Q16
    q16_col = next((c for c in col_names if "16." in c and "overwhelm" in c.lower()), None)
    q16_val = str(row.get(q16_col, "")).strip() if q16_col else ""
    q14_hrs = 3 if "0-5" in q14_val else (8 if "6" in q14_val and "10" in q14_val else (13 if "11" in q14_val else (18 if "16" in q14_val else 8)))
    q16_hrs = _parse_number(q16_val)
    if q16_hrs > 0:
        ratio = q14_hrs / q16_hrs
        if ratio >= 1.0:
            pts += 5
        elif ratio >= 0.8:
            pts += 3
        elif ratio >= 0.6:
            pts += 1

    # Q9 Credits multiplier
    credits = str(get_col(row, col_names, "9. How many college credits") or "").strip()
    if "1-11" in credits or "1–11" in credits:
        pts *= 1.1
    elif "19+" in credits:
        pts *= 1.3
    elif "15-18" in credits or "15–18" in credits:
        pts *= 1.15

    return min(35.0, pts * 1.2)  # Normalize to 0-35


def assess_stress_3bucket(row, col_names):
    b1 = bucket1_academic(row, col_names)
    b2 = bucket2_commitments(row, col_names)
    b3 = bucket3_contextual(row, col_names)
    raw = b1 + b2 + b3
    score = round(min(100.0, raw), 1)  # Round for consistent category display
    if score <= 30:
        category = "Low"
    elif score <= 55:
        category = "Moderate"
    elif score <= 75:
        category = "High"
    else:
        category = "Critical"
    return score, category


def process_csv(csv_path):
    """Process CSV and return results for programmatic use. Returns dict with keys:
    results, scores, distribution, mean, valid_rows, col_names, correlation."""
    csv_path = Path(csv_path)
    if not csv_path.exists():
        return None
    with open(csv_path, newline="", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        rows = list(reader)
        col_names = list(reader.fieldnames or [])

    valid = [r for r in rows if str(r.get(col_names[1] if col_names else "", "")).strip() and str(r.get(col_names[1] if col_names else "", "")).strip().replace(".", "").isdigit()]
    if not valid:
        valid = rows

    results = []
    for i, row in enumerate(valid):
        try:
            score, category = assess_stress_3bucket(row, col_names)
            ts = row.get(col_names[0], f"Row {i+1}")
            results.append((ts, score, category))
        except Exception as e:
            results.append((row.get(col_names[0], f"Row {i+1}"), None, f"Error: {e}"))

    scores = [r[1] for r in results if r[1] is not None]
    low = sum(1 for s in scores if s <= 30)
    mod = sum(1 for s in scores if 30 < s <= 55)
    high = sum(1 for s in scores if 55 < s <= 75)
    crit = sum(1 for s in scores if s > 75)
    distribution = {"Low": low, "Moderate": mod, "High": high, "Critical": crit}
    mean = sum(scores) / len(scores) if scores else 0

    q1_col = next((c for c in col_names if "1. How stressed" in c), "")
    data = [(r[1], r[2], _safe_float(row.get(q1_col, ""), None)) for row, r in zip(valid, results) if q1_col and r[1] is not None]
    data = [(s, c, q) for s, c, q in data if q is not None and 1 <= q <= 10]
    correlation = 0.0
    if len(data) >= 3:
        scores_v, q1s = [d[0] for d in data], [d[2] for d in data]
        n = len(scores_v)
        mx, my = sum(scores_v) / n, sum(q1s) / n
        sx = (sum((a - mx) ** 2 for a in scores_v) / n) ** 0.5
        sy = (sum((b - my) ** 2 for b in q1s) / n) ** 0.5
        correlation = sum((a - mx) * (b - my) for a, b in zip(scores_v, q1s)) / (n * sx * sy) if sx and sy else 0

    return {
        "results": results,
        "scores": scores,
        "distribution": distribution,
        "mean": mean,
        "valid_rows": len(valid),
        "col_names": col_names,
        "correlation": correlation,
    }


def run(csv_path):
    csv_path = Path(csv_path)
    if not csv_path.exists():
        print(f"File not found: {csv_path}")
        return
    data = process_csv(csv_path)
    if not data:
        return

    print("=" * 70)
    print("Stress Level Algorithm – THREE BUCKETS (All Questions)")
    print(f"File: {csv_path.name} | Responses: {data['valid_rows']}")
    print("=" * 70)

    for ts, score, category in data["results"][:15]:
        if score is not None:
            print(f"  {str(ts)[:28]:28} | Score: {score:5.1f} | {category}")
        else:
            print(f"  {str(ts)[:28]:28} | {category}")
    if len(data["results"]) > 15:
        print(f"  ... and {len(data['results']) - 15} more")

    d = data["distribution"]
    print()
    print("Distribution:")
    print(f"  Low (0–30):      {d['Low']:2}")
    print(f"  Moderate (31–55): {d['Moderate']:2}")
    print(f"  High (56–75):    {d['High']:2}")
    print(f"  Critical (76+):  {d['Critical']:2}")
    print(f"  Mean score:      {data['mean']:.1f}")
    print()
    print(f"Validation: Correlation with Q1 (self-reported stress): r = {data['correlation']:.3f}")
    print("=" * 70)


if __name__ == "__main__":
    default = Path(__file__).parent.parent.parent / "Stress Levels CSE 442.csv"
    path = sys.argv[1] if len(sys.argv) > 1 else default
    run(path)

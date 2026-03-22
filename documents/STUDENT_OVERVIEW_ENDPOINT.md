# Student Overview Endpoint (My Performance)

This document defines the backend endpoint that powers the **Student Overview / My Performance** experience. The goal is to keep the **API contract stable** while allowing the **algorithm to be replaced** in a future sprint.

## Endpoint

- **Method**: `GET`
- **Path (local)**: `http://localhost:8000/backend/api/student_performance.php`
- **Path (production)**: `/CSE442/2026-Spring/cse-442b/backend/api/student_performance.php`
- **Auth**: Required (uses cookie `auth_token`)
- **CORS**: Supports credentialed requests (`Access-Control-Allow-Credentials: true`)

## Authentication / Authorization

- The endpoint uses `backend/api/auth_helper.php`:
  - `get_authenticated_user()` reads `$_COOKIE['auth_token']` and validates it against the `users` table.
  - If no valid cookie exists, the endpoint returns **401 Unauthorized**.
- Role is determined by `users.role` (defaults to `student` if missing).

## Response Contract (Stable)

The endpoint always returns JSON with the following top-level structure:

```json
{
  "success": true,
  "role": "student",
  "summary": { },
  "weekly_load": [ ],
  "courses": [ ]
}
```

### `weekly_load`

- Always includes **7 items**, in this order: `Mon, Tue, Wed, Thu, Fri, Sat, Sun`.
- Each item **must** include `day`, `load`, and `stress_level` (required for the “click a day to view aggregated stress” feature):

```json
{ "day": "Mon", "load": 1.0, "stress_level": "High" }
```

- **`stress_level`**: one of `"Low"`, `"Medium"`, `"High"` — shown when the user clicks that day in the Weekly Workload Trend chart (aggregated across enrolled students for students; across instructor’s students for instructors).

Notes:
- **Current implementation**: `weekly_load` is produced by the **algorithm layer** (`backend/lib/performance_algorithm.php`). Until the algorithm is designed, that layer returns **dummy data** (fixed values per day). Replace the implementation in that file when the real algorithm is ready; the API response shape stays the same.

### `summary`

For `role = "student"`:

```json
{
  "workload_level": "Low|Moderate|High",
  "stress_trend": "Stable|Rising",
  "completion_rate": 0.0
}
```

For `role = "instructor"`:

```json
{
  "workload_level": "Low|Moderate|High",
  "stress_trend": "Stable|Rising",
  "completion_rate": 0.0,
  "num_students": 0,
  "num_courses": 0,
  "upcoming_deadlines": 0
}
```

Notes:
- `completion_rate` is a float in \([0, 1]\).
- In the current implementation, `workload_level`/`stress_trend` are **simple heuristics** derived from upcoming deadlines counts (see “Current data + dummy logic”).

### `courses`

For `role = "student"`:

```json
[
  {
    "code": "CSE 442",
    "title": "Database Systems",
    "progress": 68,
    "upcoming_deadlines": 3
  }
]
```

For `role = "instructor"`:

```json
[
  {
    "code": "CSE 442",
    "title": "Database Systems",
    "avg_progress": 74,
    "num_students": 12,
    "upcoming_deadlines": 19
  }
]
```

Notes:
- Student `progress` is sourced from `courses.progress`.
- Instructor `avg_progress` is computed as average of `courses.progress` for that course code/title across all users (rounded to an integer).
- `upcoming_deadlines` counts deadlines with `due_date >= NOW()`.

## Error Responses

- **401**: Not authenticated

```json
{ "success": false, "message": "Unauthorized" }
```

- **405**: Wrong method (anything other than `GET` / `OPTIONS`)
- **500**: Database connection failure / DB error

## Current data + dummy logic (today)

The endpoint uses these MySQL tables when they exist:

- `users`
- `courses`
- `deadlines`

If `courses` or `deadlines` tables are missing (early dev / fresh DB), the endpoint still returns a valid payload with empty arrays and dummy defaults.

### Where the algorithm lives: `backend/lib/performance_algorithm.php`

**`weekly_load`** (all 7 days, each with `day`, `load`, `stress_level`) is **not** computed in `student_performance.php`. It is produced by the algorithm layer:

| Role       | Function                      | Purpose                                                                 |
|-----------|-------------------------------|-------------------------------------------------------------------------|
| Student   | `get_student_weekly_load($user_id, $conn, $course_codes)`   | Per-day load + aggregated stress for that day across enrolled students |
| Instructor| `get_instructor_weekly_load($conn, $course_codes)`           | Per-day load + aggregated stress across instructor’s students           |

**Right now** both functions return **static dummy data** (same 7-day array every time). When the algorithm is designed, change **only** the implementation inside `backend/lib/performance_algorithm.php`; do not change the function signatures or the response shape so the frontend keeps working.

### Summary and courses (still in `student_performance.php`)

- **Course list**: `SELECT code, title, progress FROM courses WHERE user_id = ?` (student) or aggregated by course code (instructor).
- **Upcoming deadlines per course**: count of `deadlines` per `course_code` where `due_date >= NOW()`.
- **Summary.completion_rate**: average course progress / 100 (fallback `0.82` / `0.76` if no courses).
- **Summary.workload_level**: `High` if upcoming deadlines ≥ 8, `Moderate` if ≥ 4, else `Low`.
- **Summary.stress_trend**: `Rising` if deadlines due within 72 hours ≥ 3, else `Stable`.
- Instructor **num_students**, **num_courses**, **upcoming_deadlines**: from DB as today.

## Where to plug in the real algorithm (next sprint)

1. **Single place to change**: `backend/lib/performance_algorithm.php`.
2. **Functions to replace** (keep the same signatures and return shape):
   - **Student**: `get_student_weekly_load($user_id, $conn, $course_codes)`  
     Return an array of 7 items: `['day' => 'Mon'|'Tue'|...|'Sun', 'load' => float, 'stress_level' => 'Low'|'Medium'|'High']`.
   - **Instructor**: `get_instructor_weekly_load($conn, $course_codes)`  
     Same structure.
3. **Inputs you can use** when implementing the real algorithm:
   - `$conn`: DB connection (e.g. query `deadlines` by `course_code`, `DAYOFWEEK(due_date)`, or future activity tables).
   - `$user_id` (student): to resolve “enrolled students” (e.g. users who share course codes with this user).
   - `$course_codes`: course codes for the current user (student) or instructor’s courses (instructor).
4. **Do not** change the JSON keys or value types for `weekly_load`; the frontend depends on `day`, `load`, and `stress_level`.

### Non-breaking change rule

- Keep top-level keys: `success`, `role`, `summary`, `weekly_load`, `courses`.
- Keep `weekly_load` to exactly 7 items with **`day`**, **`load`**, and **`stress_level`** each.
- Keep `stress_level` as one of `"Low"`, `"Medium"`, `"High"`.
- Keep `completion_rate` in \([0, 1]\).

You can add new optional fields later (e.g. `summary.confidence`, `courses[].risk_level`) as long as existing fields remain.

## Local testing

After DB setup + seeding (see `documents/LOCAL_SETUP.md`):

1) Login and store cookie:

```bash
curl -c cookies.txt -X POST http://localhost:8000/backend/api/login.php \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"testpassword123"}'
```

2) Call the endpoint:

```bash
curl -b cookies.txt http://localhost:8000/backend/api/student_performance.php
```


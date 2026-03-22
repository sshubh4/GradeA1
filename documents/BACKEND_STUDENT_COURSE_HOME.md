# Backend: Student course home

This note is for whoever owns **server-side** work for the **student course home** page (`/course/:courseId`). The React app calls the endpoints below with the session cookie (`credentials: 'include'`).

---

## 1. Database migration (required on existing DBs)

New columns support the course header and **Reminders** (assignment vs exam).

| Table | Column | Purpose |
|-------|--------|--------|
| `courses` | `instructor_name` | Optional string; shown as `Instructor: …` on course home |
| `deadlines` | `event_kind` | `'assignment'` or `'exam'`; drives reminder badges and filtering |

- **SQL files:** `backend/schema/migrate_course_home.sql`, `migrate_course_home_event_kind_only.sql` (partial fixes)
- **Teammate doc:** [STUDENT_COURSE_HOME_DATABASE_MIGRATION.md](./STUDENT_COURSE_HOME_DATABASE_MIGRATION.md)
- **Fresh installs:** `backend/schema/courses.sql` and `deadlines.sql` already include these columns if you recreate tables from scratch.

**Your job:** Ensure Aptitude/production DBs run the migration once; keep `CREATE TABLE` snapshots in sync for new environments.

---

## 2. `GET course.php`

**Path (local):** `http://localhost:8000/backend/api/course.php?course_id=<int>`

**Auth:** Same as other APIs — valid `auth_token` cookie; otherwise **401**.

**Rules:**

- `course_id` is required (**400** if missing/invalid).
- Course must belong to the authenticated user (`courses.user_id`); otherwise **404**.

**Success JSON:**

```json
{
  "success": true,
  "course": {
    "id": 1,
    "code": "CSE 442",
    "title": "Database Systems",
    "next": "Tomorrow, 10:00 AM",
    "progress": 68,
    "enrolled_course_count": 3,
    "instructor_name": "Dr. Anderson"
  }
}
```

- `instructor_name` is `null` if the column is missing or unset.
- `next` may use `schedule_days` / `schedule_start` when those columns exist (see `course.php`).

**Implementation file:** `backend/api/course.php`

---

## 3. `GET deadlines.php`

**Path:** `…/deadlines.php`  
**Optional query:** `course_id=<int>` (same ID as in `courses.id`).

**Behavior:**

- **No `course_id`:** All deadlines for the user (unchanged homepage behavior).
- **With `course_id`:** Resolve `courses.code` for that id + user; return only `deadlines` rows where `course_code` matches. Invalid or other user’s course → **404**.

**Success JSON (each item):**

| Field | Notes |
|-------|--------|
| `id`, `title`, `course` | `course` is `course_code` |
| `date` | e.g. `Feb 8 · 11:59 PM` |
| `date_short` | e.g. `Feb 8` |
| `due_date_iso` | ISO 8601 for sorting / table “long” dates on the client |
| `color` | `red` / `yellow` / `green` (seed / schedule upload) |
| `status` | `upcoming` \| `overdue` \| `completed` (derived from `due_date` vs now; see code) |
| `stress_weight` | `heavy` \| `moderate` \| `light` (derived from `color`) |
| `event_kind` | `assignment` \| `exam` (column if present; else title heuristics) |

**Implementation file:** `backend/api/deadlines.php`

**Related:** `schedule_upload.php` inserts into `deadlines`; if you add columns, keep inserts compatible (defaults or explicit values).

---

## 4. Optional / follow-up (frontend-ready hooks)

The UI can already read these if you add them to **`course.php`** JSON (no route change required):

| Field | Use on UI |
|-------|-----------|
| `credits` | Integer; hero line `… • Credits: N` (today the client defaults to `4` if absent) |
| `term_label` | e.g. `"Fall 2026"` instead of client-side `"Spring {year}"` |

Suggested approach:

1. Add nullable `credits` (and optionally `term_label` or `semester`) to `courses` via migration.
2. Extend `SELECT` / response in `course.php`.
3. Update `create_course.php` (and any admin tools) if instructors should set these fields.

---

## 5. Seed & testing

- **Seed:** `backend/scripts/seed_demo_data.php` — creates sample `instructor_name` and `event_kind` for demo users (run after migrations).
- **Quick checks:**
  - `curl` with cookie: `course.php?course_id=1` and `deadlines.php?course_id=1`.
  - Confirm **404** when `course_id` belongs to another user.

---

## 6. Contract stability

- Do **not** rename or remove the JSON keys above without coordinating with the frontend owner.
- New fields on `course` or deadline objects are fine if they are additive and optional.

If you change **status** or **stress** rules, tell the frontend team — the UI maps them to labels and colors (e.g. table status pills).

# Backend API reference

Contracts for selected PHP endpoints. **Migrations:** [DATABASE_MIGRATIONS.md](./DATABASE_MIGRATIONS.md). **Local run:** [LOCAL_SETUP.md](./LOCAL_SETUP.md).

---

## Part A — Instructor classlist (`course_roster.php`)

This note is for **manual student enrollment** on `/course/:courseSlug/classlist`. All calls use the session cookie (`credentials: 'include'`) and CORS from `auth_helper.php`.

### A.1 Responsibilities

| Responsibility | Notes |
|----------------|--------|
| Run **migrations** on every environment | See [DATABASE_MIGRATIONS.md](./DATABASE_MIGRATIONS.md) (`course_roster`, `users.role`). |
| Deploy **`course_roster.php`** with the API bundle | Same path pattern as `courses.php`, `me.php`. |
| **`users.role`** + instructor policy | Endpoint allows known demo emails if `role` is missing; see A.4. |

**Files:** `backend/api/course_roster.php` · `backend/schema/course_roster.sql`, `migrate_course_roster.sql`

### A.2 Table `course_roster`

| Column | Purpose |
|--------|---------|
| `instructor_course_id` | FK → `courses.id` (instructor’s course) |
| `student_user_id` | FK → `users.id` |

`UNIQUE (instructor_course_id, student_user_id)`. `ON DELETE CASCADE` from `courses` and `users`.

Apply migration: [DATABASE_MIGRATIONS.md](./DATABASE_MIGRATIONS.md) §4. If missing → **503**.

### A.3 API

**Paths:** `http://localhost:8000/backend/api/course_roster.php` · production `/CSE442/2026-Spring/cse-442b/backend/api/course_roster.php`

**Auth:** Valid `auth_token` → **401** if missing.

**Who may call:** Instructors only (`users.role === 'instructor'` or emails `testinstructor@example.com`, `instructor@example.com`) → **403** otherwise.

**Course access:** `course_id` must be owned by the authenticated user → **404** if not.

#### GET — list roster

Query: `course_id=<int>` (required).

| Status | When |
|--------|------|
| 400 | Bad/missing `course_id` |
| 401 | Not authenticated |
| 403 | Not instructor |
| 404 | Course not found |
| 503 | Table missing |
| 200 | Success |

**Success JSON:**

```json
{
  "success": true,
  "roster": [
    {
      "student_user_id": 2,
      "email": "student@example.com",
      "username": "studentuser",
      "added_at": "2026-03-24 12:34:56"
    }
  ]
}
```

#### POST — add student by email

Body: `{"course_id": 1, "email": "student@example.com"}`

Rules: valid email; student must exist; target not instructor; not self; duplicate → **409**.

| Status | When |
|--------|------|
| 201 | Success |
| 400 / 401 / 403 / 404 / 409 / 503 | As above |

### A.4 Product notes

- Roster-only enrollment does not auto-create student `courses` rows for the student’s dashboard.
- No pending-email invite if address is not registered (**404**).
- **Smoke tests:** login, then `curl -b cookies.txt "…/course_roster.php?course_id=1"` and POST with JSON body.

**Frontend:** `ClasslistSettingsPage.jsx`, `CourseHomePage.jsx` → classlist route.

---

## Part B — Student course home (`course.php`, `deadlines.php`)

For `/course/:courseId`. Cookie auth on all calls.

### B.1 Migrations

`instructor_name`, `event_kind` — see [DATABASE_MIGRATIONS.md](./DATABASE_MIGRATIONS.md) §3. Fresh `courses.sql` / `deadlines.sql` may already include columns.

### B.2 `GET course.php?course_id=<int>`

**401** without session. **400** bad id. **404** if course not owned by user.

**Success:** `course` with `id`, `code`, `title`, `next`, `progress`, `enrolled_course_count`, `instructor_name` (nullable).

**File:** `backend/api/course.php`

### B.3 `GET deadlines.php` (optional `?course_id=`)

- No `course_id`: all deadlines for user (homepage).
- With `course_id`: deadlines for that course only; **404** if invalid/not owned.

**Deadline fields:** `id`, `title`, `course`, `date`, `date_short`, `due_date_iso`, `color` (`red`/`yellow`/`green`), `status`, `stress_weight`, `event_kind`.

**File:** `backend/api/deadlines.php`

### B.4 Contract stability

Do not rename/remove JSON keys without frontend coordination. Additive optional fields are OK.

---

## Part C — Student performance (`student_performance.php`)

Powers **My Performance**. Keep the **response shape** stable; replace logic in `backend/lib/performance_algorithm.php` for `weekly_load` when the real algorithm exists.

### C.1 Endpoint

- **GET** `http://localhost:8000/backend/api/student_performance.php` (local)
- Production: `/CSE442/2026-Spring/cse-442b/backend/api/student_performance.php`
- **Auth:** `auth_token` cookie → **401** if missing

### C.2 Response shape

```json
{
  "success": true,
  "role": "student",
  "summary": { },
  "weekly_load": [ ],
  "courses": [ ]
}
```

### C.3 `weekly_load`

Exactly **7** items: `Mon` … `Sun`, each with:

```json
{ "day": "Mon", "load": 1.0, "stress_level": "High" }
```

`stress_level`: `"Low"` \| `"Medium"` \| `"High"`.

**Implementation:** `get_student_weekly_load` / `get_instructor_weekly_load` in `performance_algorithm.php` (currently dummy data).

### C.4 `summary` / `courses`

Student `summary`: `workload_level`, `stress_trend`, `completion_rate` (0–1). Instructor adds `num_students`, `num_courses`, `upcoming_deadlines`.

`courses` arrays differ by role (student progress vs instructor aggregates). See implementation in `student_performance.php`.

### C.5 Errors

**401** unauthorized · **405** wrong method · **500** DB failure

### C.6 Local test

```bash
curl -c cookies.txt -X POST http://localhost:8000/backend/api/login.php \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"testpassword123"}'
curl -b cookies.txt http://localhost:8000/backend/api/student_performance.php
```

### C.7 Student tracking (My Performance habit log)

Requires migration `backend/schema/migrate_student_performance_tracking.sql`. **Students only** (instructors get **403**).

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `daily_stress.php` | GET | Today’s check-in (`?date=` optional `Y-m-d`) → `{ success, checkin \| null }` |
| `daily_stress.php` | POST | Body `{ score_1_5, mood?, date? }` — upsert |
| `activity_log.php` | GET | `?start=&end=` (`Y-m-d`) → `{ success, entries: [...] }` |
| `activity_log.php` | POST | Create log: `occurred_date`, `duration_minutes`, optional `course_code`, `deadline_id`, `label`, `notes` |
| `activity_log.php` | PUT | Body includes `id` + fields to update |
| `activity_log.php` | DELETE | `?id=` |
| `activity_insights.php` | GET | `?week_start=` (Monday `Y-m-d`) → aggregates + `insights[]` strings |

**503** if tracking tables are missing.

---

## Non-breaking rules (performance endpoint)

- Keep keys: `success`, `role`, `summary`, `weekly_load`, `courses`.
- Keep `weekly_load` length 7 with `day`, `load`, `stress_level` each.

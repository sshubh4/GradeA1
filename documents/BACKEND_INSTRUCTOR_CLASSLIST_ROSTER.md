# Backend: Instructor classlist (manual student enrollment)

This note is for whoever owns **server-side** work for **Add Manual Student Enrollment to Classlist**. The React app route is `/course/:courseSlug/classlist`. All calls use the session cookie (`credentials: 'include'`) and the same CORS rules as other APIs (`get_cors_origin()` in `auth_helper.php`).

---

## 1. What you are responsible for

| Responsibility | Notes |
|----------------|--------|
| Run the **database migration** on every environment | Local, shared dev, Aptitude, production. |
| Ensure **`course_roster.php`** is deployed with the PHP API bundle | Same path pattern as `courses.php`, `me.php`, etc. |
| Confirm **`users.role`** (and instructor policy) matches product | The endpoint treats some emails as instructors if `role` is missing; see §4. |
| Document any **changes** to the JSON contract for the frontend | The UI expects the shapes below. |

**Implementation files (already in repo):**

- API: `backend/api/course_roster.php`
- Schema / migration: `backend/schema/course_roster.sql`, `backend/schema/migrate_course_roster.sql`

---

## 2. Database migration

### New table: `course_roster`

| Column | Type | Purpose |
|--------|------|--------|
| `id` | PK | Surrogate key |
| `instructor_course_id` | FK → `courses.id` | The **instructor’s** course row (the one they manage). |
| `student_user_id` | FK → `users.id` | Enrolled student account. |
| `created_at` | timestamp | When the row was added |

**Constraints:**

- `UNIQUE (instructor_course_id, student_user_id)` — one row per student per class.
- `ON DELETE CASCADE` from `courses` and `users` — deleting the course or user removes roster rows.

### Apply on an existing database

**Teammate checklist (deploy user/DB):** [INSTRUCTOR_CLASSLIST_DATABASE_MIGRATION_TO_RUN.md](./INSTRUCTOR_CLASSLIST_DATABASE_MIGRATION_TO_RUN.md)

Credentials and database name must match `backend/db_connection.php` (see [LOCAL_SETUP.md](./LOCAL_SETUP.md) if present).

From the repository root:

```bash
mysql -u root -p cse442_2026_spring_team_b_db < backend/schema/migrate_course_roster.sql
```

**Fresh installs:** Run the same SQL or include `backend/schema/course_roster.sql` in your canonical schema load order after `courses` and `users` exist.

### Verify

```bash
mysql -u root -p cse442_2026_spring_team_b_db -e "SHOW TABLES LIKE 'course_roster'; SHOW CREATE TABLE course_roster\G"
```

If the table is missing, `course_roster.php` responds with **503** and a message pointing at the migration file.

---

## 3. API: `course_roster.php`

**Path (local):** `http://localhost:8000/backend/api/course_roster.php`  
**Path (production example):** `/CSE442/2026-Spring/cse-442b/backend/api/course_roster.php`

**Auth:** Valid `auth_token` cookie → **401** if absent/invalid.

**Who may call:** Only **instructors** → **403** for everyone else. An instructor in this codebase is:

- `users.role === 'instructor'` (after COALESCE where applicable), **or**
- Email (lowercased) in `['testinstructor@example.com', 'instructor@example.com']` (fallback for demos / legacy DBs).

**Course access:** For both GET and POST, `course_id` must refer to a row where `courses.user_id` equals the authenticated user’s id. Otherwise → **404** (`Course not found`).

---

### 3.1 `GET` — list roster

**Query:** `course_id=<int>` (required)

| Status | When |
|--------|------|
| 400 | Missing/invalid `course_id` |
| 401 | Not authenticated |
| 403 | Not an instructor |
| 404 | Course not found / not owned |
| 503 | Table `course_roster` missing |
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

`roster` may be an empty array.

---

### 3.2 `POST` — add student by email

**Body:** JSON `application/json`

```json
{
  "course_id": 1,
  "email": "student@example.com"
}
```

**Rules:**

- `email` must pass `FILTER_VALIDATE_EMAIL`.
- Student must exist in `users` (match `LOWER(email)`). If not → **404** `No account found for that email`.
- Target user must **not** have `role === 'instructor'` → **400**.
- Cannot add yourself → **400**.
- Duplicate `(instructor_course_id, student_user_id)` → **409** `That student is already on the roster` (MySQL errno **1062**).

| Status | When |
|--------|------|
| 400 | Invalid JSON, missing `course_id`/email, invalid email, instructor target, self-add |
| 401 | Not authenticated |
| 403 | Not an instructor |
| 404 | Course not found / not owned, or no user for email |
| 409 | Already on roster |
| 503 | Table missing |
| 201 | Success |

**Success JSON (201):**

```json
{
  "success": true,
  "message": "Student added to roster",
  "student": {
    "student_user_id": 2,
    "email": "student@example.com",
    "username": "studentuser"
  },
  "roster": [ … ]
}
```

`roster` is the **full** list for that course after insert (same shape as GET).

---

## 4. Product / data-model notes (for backlog triage)

- **Enrollment is roster-only today.** A row in `course_roster` does **not** automatically create a `courses` row on the student’s account. If the product requires the student to **see the course on their dashboard** after being added, that needs a separate design (e.g. create or link `courses` for `student_user_id`).
- **No “pending invite by email”.** If the email is not registered, the API returns **404**. Pending invites would require new tables or columns and API changes.
- **No remove-student or bulk import** in the current endpoint; add new methods or endpoints if required.

---

## 5. Smoke tests (curl)

After logging in, save cookies (example: `cookies.txt`).

```bash
# List roster
curl -b cookies.txt \
  "http://localhost:8000/backend/api/course_roster.php?course_id=1"

# Add student
curl -b cookies.txt -X POST \
  -H "Content-Type: application/json" \
  -d '{"course_id":1,"email":"test@example.com"}' \
  http://localhost:8000/backend/api/course_roster.php
```

Replace `course_id`, email, and base URL for your environment.

---

## 6. Related frontend (for contract sanity checks)

- Classlist UI: `frontend/src/pages/ClasslistSettingsPage.jsx`
- Instructor entry from course home: `frontend/src/pages/CourseHomePage.jsx` → navigates to `/course/:courseSlug/classlist`

The frontend resolves `course_id` via `courses.php` and the same slug rules as the course home page; the backend must continue to accept that numeric `courses.id` for the authenticated instructor.

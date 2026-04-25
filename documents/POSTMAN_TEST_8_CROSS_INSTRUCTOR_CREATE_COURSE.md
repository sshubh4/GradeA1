# Postman / manual test — Test 8: Cross-instructor duplicate code (same term) → 409

**API:** `POST …/backend/api/create_course.php`  
**Policy:** The same `course_code` + `term` cannot be used by two different **instructors** (see `create_course.php` cross-check).

**Prerequisites:** UB VPN or eduroam. Two accounts that are **instructors** in the `users` table (role `instructor` or known instructor fallback emails). Example pairs your team may already have: `testinstructor@example.com` + a second instructor created for QA.

**Unique code:** Pick a fresh code for the run (e.g. `CROSSINST409`) so it does not collide with old rows.

---

## Postman flow (Collection 83 — add as Test 8)

### Task 1 — Login as **Instructor A**

- **POST** `{{baseUrl}}/login.php`
- Body (JSON), e.g.:

```json
{
  "email": "testinstructor@example.com",
  "password": "password"
}
```

**Assert:** `200`, `Set-Cookie` includes `auth_token`, body `"success": true`.

---

### Task 2 — Instructor A creates a course (seed the conflict)

- **POST** `{{baseUrl}}/create_course.php`
- Same session cookies as Task 1.
- Body (JSON) — use a **unique** `course_code` (here `CROSSINST409`); adjust dates if your DB does not have `course_start_date` / `course_end_date` columns yet:

```json
{
  "course_name": "Cross-instructor seed course",
  "course_code": "CROSSINST409",
  "term": "Spring 2026",
  "department": "CSE",
  "course_description": "Seed row for Postman Test 8",
  "schedule_days": ["Wed"],
  "schedule_start": "10:00 AM",
  "schedule_end": "11:00 AM",
  "course_start_date": "2026-01-20",
  "course_end_date": "2026-05-15"
}
```

**Assert:** `201`, `"success": true`, `"message": "Course created successfully"`, `course` object present.

---

### Task 3 — Clear cookies / new tab — Login as **Instructor B**

- **POST** `{{baseUrl}}/login.php`
- Body (JSON) with **second instructor** credentials (your team’s QA instructor #2).

**Assert:** `200`, `success: true`, cookie set.

---

### Task 4 — Instructor B tries the **same** code + term

- **POST** `{{baseUrl}}/create_course.php`
- Instructor B’s cookies only.
- Same JSON as Task 2 except you may change `course_name` / `course_description`; **`course_code` and `term` must match Task 2** (`CROSSINST409`, `Spring 2026`).

**Assert:**

- Status **`409`**
- JSON `"success": false`
- `message` contains **`Another instructor has already created a course with this code for Spring 2026`** (exact wording from API).

---

## curl (replace BASE, passwords, and Instructor B email)

```bash
BASE='https://aptitude.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/backend/api'
CODE='CROSSINST409'

# --- Instructor A: login + create ---
curl -sS -c /tmp/pm8-a.jar -X POST "$BASE/login.php" \
  -H 'Content-Type: application/json' \
  -d '{"email":"testinstructor@example.com","password":"password"}' -w '\nHTTP %{http_code}\n'

curl -sS -b /tmp/pm8-a.jar -X POST "$BASE/create_course.php" \
  -H 'Content-Type: application/json' \
  -d "{\"course_name\":\"Cross-instructor seed\",\"course_code\":\"$CODE\",\"term\":\"Spring 2026\",\"department\":\"CSE\",\"course_description\":\"seed\",\"schedule_days\":[\"Wed\"],\"schedule_start\":\"10:00 AM\",\"schedule_end\":\"11:00 AM\",\"course_start_date\":\"2026-01-20\",\"course_end_date\":\"2026-05-15\"}" \
  -w '\nHTTP %{http_code}\n'

# --- Instructor B: login + duplicate (expect 409) ---
curl -sS -c /tmp/pm8-b.jar -X POST "$BASE/login.php" \
  -H 'Content-Type: application/json' \
  -d '{"email":"SECOND_INSTRUCTOR@example.com","password":"SECOND_PASSWORD"}' -w '\nHTTP %{http_code}\n'

curl -sS -b /tmp/pm8-b.jar -X POST "$BASE/create_course.php" \
  -H 'Content-Type: application/json' \
  -d "{\"course_name\":\"Should fail\",\"course_code\":\"$CODE\",\"term\":\"Spring 2026\",\"department\":\"CSE\",\"course_description\":\"dup\",\"schedule_days\":[\"Thu\"],\"schedule_start\":\"2:00 PM\",\"schedule_end\":\"3:00 PM\",\"course_start_date\":\"2026-01-20\",\"course_end_date\":\"2026-05-15\"}" \
  -w '\nHTTP %{http_code}\n'
```

Replace `SECOND_INSTRUCTOR@example.com` / `SECOND_PASSWORD` with a real second instructor. If dates are not required on your server, remove `course_start_date` and `course_end_date` from the JSON.

---

## Cleanup (optional)

Delete the seed course from `courses` for `CROSSINST409` / Spring 2026, or use a new `CODE` next run.

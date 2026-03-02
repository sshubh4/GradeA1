# Full Aptitude Deployment Guide

Deploy all pages, backend, password reset, Create Course, and related features to Aptitude.

**Prerequisites:** UB VPN or eduroam, UBIT credentials (ss695)

---

## Step 1: Build the Frontend

From your **local machine** in the project root:

```bash
cd frontend
npm run build
cd ..
```

This creates `frontend/dist/` with the built app.

---

## Step 2: Upload Backend (all API + scripts)

From your **local machine** (project root):

```bash
# Upload entire backend folder
scp -r backend/ ss695@aptitude.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/
```

This uploads:
- `backend/api/` – login, logout, me, courses, deadlines, **forgot_password**, **reset_password**, **create_course**, register, etc.
- `backend/scripts/` – create_test_user, seed_demo_data, clear_seed, **create_instructor_user**, **migrate_add_password_reset.sql**, **migrate_add_course_schedule.sql**
- `backend/schema/` – users.sql, courses.sql, deadlines.sql
- `backend/db_connection.php`, `backend/logout_redirect.php`

---

## Step 3: Upload Frontend (dist contents)

From your **local machine** (project root):

```bash
# Upload dist contents (includes .htaccess, index.html, assets/)
scp -r frontend/dist/. ss695@aptitude.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/
```

Or upload individually:

```bash
scp frontend/dist/index.html ss695@aptitude.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/
scp frontend/dist/.htaccess ss695@aptitude.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/
scp -r frontend/dist/assets ss695@aptitude.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/
```

**Note:** The `.htaccess` enables SPA routing so routes like `/homepage`, `/create_course`, `/forgot-password`, `/create-account` work on direct URL access.

---

## Step 4: Run Database Migrations (SSH into Aptitude)

SSH in and run the migrations:

```bash
ssh ss695@aptitude.cse.buffalo.edu
cd /data/web/CSE442/2026-Spring/cse-442b/backend
```

### 4a. Password Reset Migration

Adds `password_reset_token` and `password_reset_expires` to `users` table (needed for Forgot Password):

```bash
mysql -u murray87 -p cse442_2026_spring_team_b_db < scripts/migrate_add_password_reset.sql
```

Replace `murray87` with your team’s MySQL user if different. Enter the DB password when prompted.

**If you see "Duplicate column" errors:** The columns already exist; safe to ignore.

### 4b. Create Course Schedule Migration (if needed)

Adds `schedule_days`, `schedule_start`, `schedule_end` to `courses` table. **Only run if your `courses` table was created before these columns existed:**

```bash
mysql -u murray87 -p cse442_2026_spring_team_b_db < scripts/migrate_add_course_schedule.sql
```

**If you see "Duplicate column" errors:** The columns already exist; safe to ignore.

---

## Step 5: Create Instructor User (optional)

If you need the instructor account for Create Course:

```bash
cd /data/web/CSE442/2026-Spring/cse-442b/backend
php scripts/create_instructor_user.php
```

This creates `testinstructor@example.com` / `password`.

---

## Quick Reference: What Gets Deployed

| Component | Location | Purpose |
|-----------|----------|---------|
| Backend API | `backend/api/` | login, logout, me, courses, deadlines, forgot_password, reset_password, create_course, etc. |
| Backend scripts | `backend/scripts/` | create_test_user, create_instructor_user, seed_demo_data, migrations |
| Frontend build | `frontend/dist/*` → project root | index.html, assets/, route dirs |
| .htaccess | `frontend/public/.htaccess` | SPA routing for React Router |

---

## Troubleshooting

- **404 on /create_course or other routes:** Ensure `.htaccess` is in place and Apache `mod_rewrite` is enabled.
- **Forgot Password fails:** Run `migrate_add_password_reset.sql` (Step 4a).
- **Create Course fails (schedule):** Run `migrate_add_course_schedule.sql` (Step 4b).
- **DB connection fails:** Check `backend/db_connection.php` and `config.local.php` on the server for correct credentials.

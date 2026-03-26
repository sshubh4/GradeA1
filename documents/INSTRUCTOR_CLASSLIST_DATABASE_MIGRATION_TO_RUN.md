# Instructor classlist — database migration to run

Instructions for whoever **deploys or updates the database** so **manual student enrollment** (`course_roster` and `course_roster.php`) works. Use the same **database name and credentials** as `backend/db_connection.php`. Local defaults are in [LOCAL_SETUP.md](./LOCAL_SETUP.md).

**API / contract:** [BACKEND_INSTRUCTOR_CLASSLIST_ROSTER.md](./BACKEND_INSTRUCTOR_CLASSLIST_ROSTER.md)

---

## 1. Migration to run (instructor classlist)

Creates table `course_roster` (links instructor `courses.id` to student `users.id`).

From the **repository root**:

```bash
cd /path/to/s26-gradea1

mysql -u YOUR_USER -p YOUR_DATABASE < backend/schema/migrate_course_roster.sql
```

**Example** (common local DB name; adjust user/password as needed):

```bash
mysql -u root -p cse442_2026_spring_team_b_db < backend/schema/migrate_course_roster.sql
```

- **SQL sources:** `backend/schema/migrate_course_roster.sql` (existing DBs) and `backend/schema/course_roster.sql` (reference `CREATE TABLE`).
- If the table **already exists**, MySQL may report an error; confirm with the check below—nothing else to do.

### Verify classlist table

```bash
mysql -u YOUR_USER -p YOUR_DATABASE -e "SHOW TABLES LIKE 'course_roster'; SHOW CREATE TABLE course_roster\G"
```

You should see one table `course_roster` with columns including `instructor_course_id`, `student_user_id`, and `created_at`. Without this table, the API returns **503** with a message to run the migration.

---

## 2. Related: `users.role` (instructors)

The classlist API treats users as instructors when `users.role = 'instructor'` (or known demo emails in code). If `role` is missing on your DB:

```bash
mysql -u YOUR_USER -p YOUR_DATABASE < backend/scripts/migrate_add_role.sql
```

---

## 3. Other project migrations (full deploy checklist)

If this environment is catching up on **all** schema changes (password reset, course schedule, course home, onboarding, syllabi, etc.), see the ordered list and copy-paste block below. Many steps use `ALTER TABLE`—if you see **Duplicate column** / **already exists**, skip that file and verify.

| Order | File | Purpose |
|------:|------|--------|
| 1 | `backend/scripts/migrate_add_role.sql` | `users.role` |
| 2 | `backend/scripts/migrate_add_password_reset.sql` | Password reset columns on `users` |
| 3 | `backend/scripts/migrate_add_course_schedule.sql` | `courses` schedule columns |
| 4 | `backend/schema/migrate_course_home.sql` | `instructor_name`, `deadlines.event_kind` |
| 4b | `backend/schema/migrate_course_home_event_kind_only.sql` | **Only if** partial course-home migration |
| 5 | `backend/schema/migrate_add_onboarding.sql` | Onboarding columns + `user_onboarding` |
| 6 | `backend/schema/course_syllabi.sql` | Table `course_syllabi` |
| 7 | `backend/schema/migrate_course_roster.sql` | **`course_roster` (instructor classlist)** |

**Copy-paste (from repo root; replace `YOUR_USER` / `YOUR_DATABASE`):**

```bash
mysql -u YOUR_USER -p YOUR_DATABASE < backend/scripts/migrate_add_role.sql
mysql -u YOUR_USER -p YOUR_DATABASE < backend/scripts/migrate_add_password_reset.sql
mysql -u YOUR_USER -p YOUR_DATABASE < backend/scripts/migrate_add_course_schedule.sql
mysql -u YOUR_USER -p YOUR_DATABASE < backend/schema/migrate_course_home.sql
# mysql -u YOUR_USER -p YOUR_DATABASE < backend/schema/migrate_course_home_event_kind_only.sql

mysql -u YOUR_USER -p YOUR_DATABASE < backend/schema/migrate_add_onboarding.sql
mysql -u YOUR_USER -p YOUR_DATABASE < backend/schema/course_syllabi.sql
mysql -u YOUR_USER -p YOUR_DATABASE < backend/schema/migrate_course_roster.sql
```

**More detail:** [STUDENT_COURSE_HOME_DATABASE_MIGRATION.md](./STUDENT_COURSE_HOME_DATABASE_MIGRATION.md) (course home / deadlines).

---

## 4. Full verification query (optional)

```bash
mysql -u YOUR_USER -p YOUR_DATABASE -e "
SHOW COLUMNS FROM users LIKE 'role';
SHOW COLUMNS FROM courses LIKE 'schedule_days';
SHOW COLUMNS FROM courses LIKE 'instructor_name';
SHOW COLUMNS FROM deadlines LIKE 'event_kind';
SHOW TABLES LIKE 'user_onboarding';
SHOW TABLES LIKE 'course_syllabi';
SHOW TABLES LIKE 'course_roster';
"
```

---

## 5. Fresh database

If you bootstrap from `backend/schema/*.sql` baselines, compare `SHOW CREATE TABLE` to those files and run only migrations that are still missing. Duplicate errors usually mean that step is already applied.

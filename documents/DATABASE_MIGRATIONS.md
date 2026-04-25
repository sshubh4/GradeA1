# Database migrations

Single checklist for **existing** databases (local, Aptitude, Cattle). Use the same **database name and credentials** as `backend/db_connection.php`. For a **fresh** install from current `backend/schema/*.sql` files, skip steps you already have (duplicate column errors usually mean that migration ran).

**Related:** API contracts are in [BACKEND_API.md](./BACKEND_API.md).

---

## 1. Ordered migration list

Run in this order when catching up an old database. Many steps use `ALTER TABLE` — if you see **Duplicate column** / **already exists**, skip that file and verify with the queries in §4.

| Order | File | Purpose |
|------:|------|--------|
| 1 | `backend/scripts/migrate_add_role.sql` | `users.role` |
| 2 | `backend/scripts/migrate_add_password_reset.sql` | Password reset columns on `users` |
| 3 | `backend/scripts/migrate_add_course_schedule.sql` | `courses` schedule columns |
| 4 | `backend/schema/migrate_course_home.sql` | `instructor_name`, `deadlines.event_kind` |
| 4b | `backend/schema/migrate_course_home_event_kind_only.sql` | **Only if** `instructor_name` already exists but `event_kind` does not |
| 5 | `backend/schema/migrate_add_onboarding.sql` | Onboarding columns + `user_onboarding` |
| 6 | `backend/schema/course_syllabi.sql` | Table `course_syllabi` |
| 7 | `backend/schema/migrate_course_roster.sql` | **`course_roster` (instructor classlist)** |
| 8 | `backend/schema/migrate_student_performance_tracking.sql` | **`daily_stress_checkin` + `student_activity_logs` (My Performance student tracking)** |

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
mysql -u YOUR_USER -p YOUR_DATABASE < backend/schema/migrate_student_performance_tracking.sql
```

---

## 2. Password reset columns (`migrate_add_password_reset.sql`)

Adds `password_reset_token`, `password_reset_expires`, and an index on the token.

- **Run** if the `users` table existed **before** those columns were added.
- **Skip** if you created `users` from the latest `backend/schema/users.sql` that already includes them.

**On Aptitude/Cattle** (after `scripts/deploy/deploy-backend.sh`), from `backend/`:

```bash
mysql -u YOUR_DB_USER -p cse442_2026_spring_team_b_db < scripts/migrate_add_password_reset.sql
```

Duplicate column errors on re-run are safe to ignore.

---

## 3. Course home (`instructor_name`, `event_kind`)

Adds optional `courses.instructor_name` and `deadlines.event_kind` (`assignment` vs `exam`).

**Full migration:**

```bash
mysql -u root -p cse442_2026_spring_team_b_db < backend/schema/migrate_course_home.sql
```

**If you see “Duplicate column”** on a partial run:

- **`Duplicate column 'instructor_name'`** — run only:

  ```bash
  mysql -u root -p cse442_2026_spring_team_b_db < backend/schema/migrate_course_home_event_kind_only.sql
  ```

- **`Duplicate column 'event_kind'`** — both columns already exist.

**Verify:**

```bash
mysql -u root -p cse442_2026_spring_team_b_db -e "SHOW COLUMNS FROM courses LIKE 'instructor_name'; SHOW COLUMNS FROM deadlines LIKE 'event_kind';"
```

---

## 4. Instructor classlist (`course_roster`)

Creates `course_roster` (instructor course ↔ student user). Required for `course_roster.php`.

```bash
mysql -u YOUR_USER -p YOUR_DATABASE < backend/schema/migrate_course_roster.sql
```

**Verify:**

```bash
mysql -u YOUR_USER -p YOUR_DATABASE -e "SHOW TABLES LIKE 'course_roster'; SHOW CREATE TABLE course_roster\G"
```

Without this table, the API returns **503** with a message to run the migration.

---

## 5. Full verification query (optional)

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

## 6. Fresh database

If you bootstrap from `backend/schema/*.sql` baselines, compare `SHOW CREATE TABLE` to those files and run only migrations that are still missing.

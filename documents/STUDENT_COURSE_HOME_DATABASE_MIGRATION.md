# Student course home — database migration

Use these commands when the team adds SQL changes for an **existing** local database to support the **student course home** feature (course page, reminders, assignment vs exam). If you just created the DB from current `backend/schema/*.sql` files and never ran older schemas, you may already have the new columns—skip the migration and verify with the checks at the bottom.

**Credentials and database name** must match `backend/db_connection.php` (defaults in [MYSQL_SETUP.md](./MYSQL_SETUP.md)).

---

## Course home (`instructor_name`, `event_kind`)

Adds:

- `courses.instructor_name` — optional instructor label on the course home page  
- `deadlines.event_kind` — `assignment` vs `exam` for reminders and labels  

**Files**

| File | Purpose |
|------|--------|
| `backend/schema/migrate_course_home.sql` | Full migration (both columns) |
| `backend/schema/migrate_course_home_event_kind_only.sql` | Only `event_kind` (use if `instructor_name` already exists) |

### From the repository root

Replace the user, password prompt, and database name if yours differ.

```bash
cd /path/to/s26-gradea1

mysql -u root -p cse442_2026_spring_team_b_db < backend/schema/migrate_course_home.sql
```

### From the `backend` directory

```bash
cd /path/to/s26-gradea1/backend

mysql -u root -p cse442_2026_spring_team_b_db < schema/migrate_course_home.sql
```

### If you see “Duplicate column”

MySQL stops at the first error, so a **partial** run can leave one column missing.

- **`Duplicate column 'instructor_name'`** — the first statement already ran. Run only the event-kind migration:

  ```bash
  mysql -u root -p cse442_2026_spring_team_b_db < backend/schema/migrate_course_home_event_kind_only.sql
  ```

  (Use `backend/` path if you are not inside `backend/`.)

- **`Duplicate column 'event_kind'`** — both columns are already present; nothing left to run.

### Verify

```bash
mysql -u root -p cse442_2026_spring_team_b_db -e "SHOW COLUMNS FROM courses LIKE 'instructor_name'; SHOW COLUMNS FROM deadlines LIKE 'event_kind';"
```

You should see one row for each.

---

## After migrating

Restart or refresh nothing special—PHP reads the schema on each request. Re-seed only if your team’s docs say to (e.g. `php backend/scripts/seed_demo_data.php …`).

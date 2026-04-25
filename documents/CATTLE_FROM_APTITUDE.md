# Cattle deploy + full copy from Aptitude

Use this when **Cattle is broken or empty** and you want the **same app code as Aptitude** plus **the same MySQL data** (all tables, including `users` password hashes so existing logins work) and **uploaded files** not stored in SQL.

**Prerequisites:** UB VPN or eduroam, SSH to both hosts, MySQL credentials on **each** server (often your UBIT + 8-digit person number; team may use one shared DB user like `murray87` per `db_connection.php`). Replace placeholders below.

**Security:** Dump files contain **password hashes and personal data**. Keep dumps off public shares; delete when done.

---

## 1. Deploy application code to Cattle

From your **laptop**, repo root (same as Aptitude):

```bash
chmod +x scripts/deploy/*.sh
# If scripts still say ss695, either edit REMOTE_USER in the cattle scripts or:
# (example) run the same scp commands manually with YOUR_UBIT

./scripts/deploy/deploy-all-cattle.sh
```

That runs `deploy-backend-cattle.sh` + `deploy-frontend-cattle.sh` (builds frontend, uploads `backend/`, `dist` assets, route `index.html` copies).

**Permissions on Cattle** (if SCP fails or uploads break):

```bash
ssh YOUR_UBIT@cattle.cse.buffalo.edu
cd /data/web/CSE442/2026-Spring/cse-442b
chgrp -R cse-442b .
chmod -R g+w .
chmod g+s backend backend/api
mkdir -p backend/uploads/submissions backend/uploads/assignment_attachments
chmod 775 backend/uploads/submissions backend/uploads/assignment_attachments
```

**PHP DB config on Cattle:** ensure `backend/config.local.php` exists (gitignored) with the **Cattle** MySQL password for the user in `db_connection.php`. Without it, APIs return DB errors even if the data import succeeded.

---

## 2. Copy the **entire** MySQL database from Aptitude → Cattle

This copies **every table and row** that exists in Aptitude’s `cse442_2026_spring_team_b_db`, including `users` (emails, bcrypt hashes, roles), courses, deadlines, rosters, forum, blobs in `course_syllabi`, etc.

### 2a. Dump on Aptitude

SSH to Aptitude, dump to a file (compress if large):

```bash
ssh YOUR_UBIT@aptitude.cse.buffalo.edu
cd /tmp
mysqldump -u YOUR_MYSQL_USER -p \
  --single-transaction \
  --no-tablespaces \
  --routines \
  --triggers \
  --default-character-set=utf8mb4 \
  cse442_2026_spring_team_b_db | gzip -c > cse442_aptitude_clone.sql.gz
```

- `--single-transaction` avoids locking InnoDB tables during the dump (good for live Aptitude).
- `--no-tablespaces` avoids needing the **`PROCESS`** privilege (without it, mysqldump can fail with “Access denied … PROCESS … tablespaces” for typical course DB users).
- If `mysqldump` warns about `DEFINER` on views/procedures and import on Cattle fails, ask course staff or re-dump with options your MySQL version supports, or strip `DEFINER` lines with `sed` (last resort).

### 2b. Move the dump to Cattle

From **Aptitude** (push to Cattle):

```bash
scp /tmp/cse442_aptitude_clone.sql.gz YOUR_UBIT@cattle.cse.buffalo.edu:/tmp/
```

Or download to your laptop then `scp` to Cattle.

### 2c. Import on Cattle (overwrites matching objects in that database)

SSH to **Cattle**:

```bash
ssh YOUR_UBIT@cattle.cse.buffalo.edu
# Optional: take a backup of current Cattle DB before clobbering
mysqldump -u YOUR_MYSQL_USER -p cse442_2026_spring_team_b_db | gzip -c > /tmp/cse442_cattle_before_restore.sql.gz

gunzip -c /tmp/cse442_aptitude_clone.sql.gz | mysql -u YOUR_MYSQL_USER -p cse442_2026_spring_team_b_db
```

If the database on Cattle **does not exist** yet, create it first in MySQL (`CREATE DATABASE ... utf8mb4`), grant your user privileges, then run the `mysql ... <` import.

**Do not** run `scripts/deploy/setup-cattle.sh` after a full clone unless you want **extra** demo users/seeds on top of cloned data—it is meant for empty DBs.

Verify:

```bash
cd /data/web/CSE442/2026-Spring/cse-442b/backend && php db_connection.php
mysql -u YOUR_MYSQL_USER -p cse442_2026_spring_team_b_db -e "SHOW TABLES; SELECT COUNT(*) AS users FROM users;"
```

---

## 3. Copy **files on disk** (submissions + assignment attachments)

These are **not** inside MySQL (only paths/metadata are). Copy from Aptitude web tree to Cattle:

```bash
# From laptop (two hops) or from Aptitude if you can SSH cattle from there:
rsync -avz YOUR_UBIT@aptitude.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/backend/uploads/ \
  YOUR_UBIT@cattle.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/backend/uploads/
```

Or `scp -r` the `uploads/submissions` and `uploads/assignment_attachments` folders. Then fix ownership/group and `chmod` as in §1 so the web server can read/write.

---

## 4. Schema parity (only if you did **not** do a full dump)

If you ever import **only** code and an **empty** Cattle DB, run all migrations in order on Cattle—see [DATABASE_MIGRATIONS.md](./DATABASE_MIGRATIONS.md). A **full** `mysqldump` from Aptitude already includes schema + data, so you normally **skip** re-running migrations after restore.

---

## 5. Smoke test on Cattle

1. Open `https://cattle.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/`
2. Log in with an account that existed on **Aptitude** (same password as Aptitude—hashes were copied).
3. Home, one course page, submission download if you copied `uploads/`.

---

## 6. Checklist summary

| Step | Action |
|------|--------|
| Code | `./scripts/deploy/deploy-all-cattle.sh` from repo root |
| DB | `mysqldump` on Aptitude → transfer → `mysql` import on Cattle |
| Files | `rsync`/`scp` `backend/uploads/` |
| Config | `backend/config.local.php` on Cattle with correct DB password |
| Perms | `chgrp`/`chmod` on `backend/` and `uploads/` per [DEPLOY_SERVERS.md](./DEPLOY_SERVERS.md) |
| Avoid | `setup-cattle.sh` after a full DB clone (unless you intend extra seeds) |

If something still fails on Cattle, compare **Apache path**, **PHP errors** in server logs, and **`php db_connection.php`** on Cattle against Aptitude line-for-line.

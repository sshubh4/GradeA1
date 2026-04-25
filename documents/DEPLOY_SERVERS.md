# Deploy to Aptitude & Cattle

UB VPN or **eduroam** required. Replace `YOUR_UBIT` with your UBIT username (examples use `murray87` / `ss695`).

---

## 1. Servers and URLs

| Server | Host | Web root (team folder) | Public URL |
|--------|------|------------------------|------------|
| **Aptitude** (test) | `aptitude.cse.buffalo.edu` | `/data/web/CSE442/2026-Spring/cse-442b/` | https://aptitude.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/ |
| **Cattle** (production) | `cattle.cse.buffalo.edu` | same path | https://cattle.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/ |

**MySQL (on each server):** user = your UBIT, password = **8-digit person number**, database = `cse442_2026_spring_team_b_db`, host = `localhost` from PHP.

**PhpMyAdmin:** https://aptitude.cse.buffalo.edu/phpmyadmin/ · https://cattle.cse.buffalo.edu/phpmyadmin/

---

## 2. SSH and upload (quick reference)

```bash
ssh YOUR_UBIT@aptitude.cse.buffalo.edu
cd /data/web/CSE442/2026-Spring/cse-442b/
```

**SCP from your laptop (project root):**

```bash
scp -r backend/ YOUR_UBIT@aptitude.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/
scp -r frontend/dist/. YOUR_UBIT@aptitude.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/
```

Use **`cattle.cse.buffalo.edu`** the same way for production. Team deploy scripts (from repo root): `scripts/deploy/deploy-backend.sh`, `scripts/deploy/deploy-backend-cattle.sh`, `scripts/deploy/deploy-all.sh`, `scripts/deploy/deploy-all-cattle.sh`.

**Test DB from server:**

```bash
cd /data/web/CSE442/2026-Spring/cse-442b/backend
php db_connection.php
```

---

## 3. Full deploy (Aptitude example)

**Prerequisites:** Node, UB VPN/eduroam.

### 3.1 Build frontend

```bash
cd frontend
npm run build
cd ..
```

### 3.2 Upload backend

```bash
scp -r backend/ YOUR_UBIT@aptitude.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/
```

Includes `backend/api/`, `backend/scripts/`, `backend/schema/`, `db_connection.php`, etc.

### 3.3 Upload frontend build

Upload **contents** of `frontend/dist/` to the project web root (or `frontend/` subfolder per your Apache layout — match what the course server expects). Example:

```bash
scp -r frontend/dist/. YOUR_UBIT@aptitude.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/
```

Ensure `.htaccess` is present for SPA routing (`frontend/public/.htaccess` is copied into `dist` when configured).

### 3.4 Run migrations (SSH)

```bash
ssh YOUR_UBIT@aptitude.cse.buffalo.edu
cd /data/web/CSE442/2026-Spring/cse-442b/backend
mysql -u YOUR_DB_USER -p cse442_2026_spring_team_b_db < scripts/migrate_add_password_reset.sql
mysql -u YOUR_DB_USER -p cse442_2026_spring_team_b_db < scripts/migrate_add_course_schedule.sql
```

Use your team’s MySQL user if not your UBIT. **Duplicate column** errors usually mean the migration already ran. For the full ordered list see [DATABASE_MIGRATIONS.md](./DATABASE_MIGRATIONS.md).

### 3.5 Optional: instructor demo user

```bash
cd /data/web/CSE442/2026-Spring/cse-442b/backend
php scripts/create_instructor_user.php
```

---

## 4. What gets deployed

| Component | Location | Notes |
|-----------|----------|--------|
| Backend API | `backend/api/` | login, courses, deadlines, etc. |
| Scripts | `backend/scripts/` | seeds, migrations |
| Frontend | `dist` → server | `index.html`, `assets/`, `.htaccess` |

---

## 5. Teammate deploy access (permission denied on SCP)

If SCP fails with **Permission denied** on `index.html` or `assets/`, the project directory must be **group-writable**.

**Aptitude (example):**

```bash
cd /data/web/CSE442/2026-Spring/cse-442b
chgrp -R cse-442b backend
chmod -R g+w backend
chmod g+s backend backend/api
```

**Cattle (whole tree):**

```bash
cd /data/web/CSE442/2026-Spring/cse-442b
chgrp -R cse-442b .
chmod -R g+w .
chmod g+s backend backend/api assets
```

The teammate’s UBIT must be in the project group (course staff). Each person should deploy **as their own user** with `REMOTE_USER` set to their UBIT in deploy scripts.

---

## 6. Troubleshooting

- **404 on client routes** (`/homepage`, etc.): Ensure `.htaccess` and `mod_rewrite` on Apache.
- **Forgot password fails:** Run password-reset migration ([DATABASE_MIGRATIONS.md](./DATABASE_MIGRATIONS.md) §2).
- **Create course / schedule errors:** Run `migrate_add_course_schedule.sql`.
- **DB connection fails:** `config.local.php` or `DB_PASSWORD` on the server; see [LOCAL_SETUP.md](./LOCAL_SETUP.md) (config section).

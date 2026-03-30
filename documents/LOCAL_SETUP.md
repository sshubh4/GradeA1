# Local Setup Guide – Run Wellness Hub Locally

Complete steps to run the project on your machine.

---

## Prerequisites

- **Node.js** (v18+)
- **PHP** (7.4+)
- **MySQL** or **MariaDB**

---

## Step 1: Database Setup

### 1.1 Start MySQL

```bash
# macOS (Homebrew)
brew services start mysql

# Or MAMP/XAMPP – start MySQL from the app
```

### 1.2 Create Database

```bash
mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS cse442_2026_spring_team_b_db;"
```

### 1.3 Configure Credentials

Edit `backend/db_connection.php`. For local development it uses:

- **Host:** `localhost`
- **User:** `root`
- **Password:** `root`
- **Database:** `cse442_2026_spring_team_b_db`

If your MySQL uses different credentials, update lines 34–37 in `db_connection.php`:

```php
$host = 'localhost';
$user = 'root';      // Your MySQL username
$pass = 'root';     // Your MySQL password
$db_name = 'cse442_2026_spring_team_b_db';
```

### 1.4 Create Tables

From the project root:

```bash
cd backend
mysql -u root -proot cse442_2026_spring_team_b_db < schema/users.sql
mysql -u root -proot cse442_2026_spring_team_b_db < schema/courses.sql
mysql -u root -proot cse442_2026_spring_team_b_db < schema/deadlines.sql
```

_(Change `-proot` if your password is different.)_

### 1.5 Create Users and Seed Data

```bash
cd backend
php scripts/create_test_user.php test@example.com testpassword123 test
php scripts/create_instructor_user.php
php scripts/seed_demo_data.php test@example.com
```

**Test accounts:**

| Email                      | Password        | Role       |
| -------------------------- | --------------- | ---------- |
| test@example.com           | testpassword123 | Student    |
| testinstructor@example.com | password        | Instructor |

---

## Step 2: Backend (PHP)

From the project root:

```bash
php -S localhost:8000
```

Leave this running. The API will be at `http://localhost:8000/backend/api/`.

---

## Step 3: Frontend (React/Vite)

In a new terminal:

```bash
cd frontend
npm install
npm run dev
```

The app will be at **http://localhost:5173** (or the URL shown in the terminal).

---

## Step 4: Open the App

1. Open **http://localhost:5173** in your browser.
2. If the app does not load, try **http://localhost:5173/CSE442/2026-Spring/cse-442b/** (Vite base path).
3. Log in with:
   - **Student:** `test@example.com` / `testpassword123`
   - **Instructor:** `testinstructor@example.com` / `password`

---

## Troubleshooting

### "Failed to load courses (500) (DB not set up? Run seed on server)"

- MySQL is not running, or
- Wrong credentials in `db_connection.php`, or
- Tables not created, or
- Users/seed data not created.

**Fix:** Repeat Step 1 (database setup).

### "Connection failed" when running scripts

- Check MySQL is running: `brew services list` or `mysql -u root -proot -e "SELECT 1;"`
- Check credentials in `backend/db_connection.php`.

### Login works but homepage shows 500

- Run: `php scripts/seed_demo_data.php test@example.com`
- Ensure `courses` and `deadlines` tables exist.

### Backend not reachable (CORS / network errors)

- Backend must run on port 8000: `php -S localhost:8000`
- Frontend must run on port 5173 (Vite default).

### Logged in but redirects to login on page reload

- The app uses a Vite proxy so API requests go through the same origin (localhost:5173), which keeps cookies working.
- Ensure you access the app at **http://localhost:5173** (or the URL Vite shows). Restart `npm run dev` if you changed the proxy config.

### Blank page or wrong routes

- **Local dev:** Open **http://localhost:5173/** then go to e.g. **http://localhost:5173/my-performance**. Do not open `/my-performance` on a different host/port or you may get 404.
- On production (Aptitude) use **http://localhost:5173/CSE442/2026-Spring/cse-442b/** (or the URL Vite shows).

### "Content DefaultConnector" / "message port closed" in console

- This comes from a **browser extension** (e.g. password manager), not from the app. Safe to ignore.

---

## Quick Reference

| Service  | Command                     | URL                   |
| -------- | --------------------------- | --------------------- |
| Backend  | `php -S localhost:8000`     | http://localhost:8000 |
| Frontend | `npm run dev` (in frontend) | http://localhost:5173 |

---

## `config.local.php` (Aptitude / Cattle)

Secrets are **not** committed. Use the template:

- **`backend/config.local.php.example`** — in git; shows variables.
- **`backend/config.local.php`** — copy from example, set `$db_password` (e.g. 8-digit person number on UB servers). **Gitignored — never commit.**

```bash
cd backend
cp config.local.php.example config.local.php
# Edit config.local.php — db_connection.php loads it before connecting
```

`db_connection.php` also accepts **`DB_PASSWORD`** in the environment if `config.local.php` is absent.

---

## Optional: dummy syllabus PDFs (local)

After normal user + seed (`seed_demo_data.php`), you can seed PDF blobs for **Download Syllabus** on course home:

```bash
php backend/scripts/seed_syllabus_demo_data.php test@example.com
```

Requires MySQL running and `course_syllabi` migration applied (see [DATABASE_MIGRATIONS.md](./DATABASE_MIGRATIONS.md)).

---

## Reset local MySQL `root` password (macOS Homebrew)

If you locked yourself out while matching `db_connection.php` defaults (`root` / `root`):

1. Stop MySQL: `brew services stop mysql` (or `sudo killall mysqld`).
2. Start safe mode: `mysqld_safe --skip-grant-tables --skip-networking &`
3. `mysql -u root` then: `FLUSH PRIVILEGES; ALTER USER 'root'@'localhost' IDENTIFIED BY 'root';`
4. Kill safe-mode processes, then `brew services start mysql`.
5. Test: `mysql -u root -proot -e "SELECT 1;"`

If safe mode fails, see MySQL docs for `--init-file` reset or check error logs under `opt/homebrew/var/mysql/`.

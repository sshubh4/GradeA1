# Test User Sign-In Locally

Follow these steps to test the login feature on your machine.

**Project path:** `/Users/shubhamsharma/VSCode/s26-gradea1`

---

## Part 1: MySQL Setup

### 1. Install MySQL (if needed)

```bash
brew install mysql
```

### 2. Start MySQL

```bash
brew services start mysql
```

Wait 5–10 seconds for it to start.

### 3. Set root password to `root`

**Fresh install:**
```bash
mysql -u root -e "ALTER USER 'root'@'localhost' IDENTIFIED BY 'root';"
```

**If you get "Access denied":** See `documents/RESET_MYSQL_PASSWORD.md` to reset the password.

### 4. Create the database

```bash
mysql -u root -proot -e "CREATE DATABASE IF NOT EXISTS cse442_2026_spring_team_b_db;"
```

### 5. Verify the database

```bash
mysql -u root -proot -e "SHOW DATABASES;"
```

`cse442_2026_spring_team_b_db` should appear in the list.

---

## Part 2: Backend Setup

### 6. Go to project root

```bash
cd /Users/shubhamsharma/VSCode/s26-gradea1
```

### 7. Test database connection

```bash
php backend/db_connection.php
```

**Expected:** `Connected successfully to Local`

### 8. Create users table and test user

```bash
php backend/scripts/create_test_user.php
```

**Test user credentials:**
- **Email:** test@example.com
- **Password:** testpassword123

### 9. (Optional) Seed demo courses and deadlines for test user

To see courses and deadlines on the homepage, seed demo data for the test user:

```bash
php backend/scripts/seed_demo_data.php test@example.com
```

- **With seed:** Homepage shows CSE 442, MTH 309, and sample deadlines.
- **Without seed:** Homepage shows empty (no courses, no deadlines).

---

## Part 3: Start Servers

### 9. Start PHP backend (Terminal 1)

```bash
cd /Users/shubhamsharma/VSCode/s26-gradea1
php -S localhost:8000
```

**Expected:** `PHP 8.x Development Server (http://localhost:8000) started`

Leave this running.

### 11. Start the frontend (Terminal 2)

```bash
cd /Users/shubhamsharma/VSCode/s26-gradea1/frontend
npm install
npm run dev
```

**Expected:** App at `http://localhost:5173`

Leave this running.

---

## Part 4: Test Login

### 12. Open the app

**On localhost:** `http://localhost:5173` or `http://localhost:5173/login`

(On localhost, the app redirects `/` to `/login` automatically.)

### 12. Log in

- **Email:** test@example.com  
- **Password:** testpassword123  

### 14. Confirm redirect

You should be redirected to the **Homepage** (Wellness Hub dashboard).

---

## Troubleshooting

| Problem | What to do |
|--------|------------|
| MySQL won't connect | Use `documents/RESET_MYSQL_PASSWORD.md` |
| "Unknown database" | Run Step 4 again to create the database |
| PHP server 404 | Run `php -S localhost:8000` from project root (where `backend/` is) |
| Login fails / CORS errors | Confirm both PHP (port 8000) and Vite (port 5173) are running |
| No test user | Run `php backend/scripts/create_test_user.php` again |
| "command not found: php" | Install PHP: `brew install php` |
| "command not found: mysql" | Install MySQL: `brew install mysql` |

---

## Quick Reference

**Test user:**
- Email: `test@example.com`
- Password: `testpassword123`

**URLs:**
- Frontend: http://localhost:5173
- Login page: http://localhost:5173/login
- PHP API: http://localhost:8000

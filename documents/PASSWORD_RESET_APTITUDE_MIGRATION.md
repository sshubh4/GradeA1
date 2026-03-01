# Password Reset: MySQL Migration on Aptitude

This note is for teammates who deploy or update the app on Aptitude. The **Forgot Password** feature needs two extra columns on the `users` table. If the database on Aptitude was created before this feature was added, you must run the migration once.

## Which migration file to run

**File:** `backend/scripts/migrate_add_password_reset.sql`

It adds:

- `password_reset_token` (VARCHAR 64, nullable)
- `password_reset_expires` (DATETIME, nullable)
- An index on `password_reset_token` for reset lookups

## When to run it

- **Run it** if the `users` table on Aptitude **already existed** before the password-reset feature was merged (i.e. you did not create the database from the current `backend/schema/users.sql` after the reset columns were added).
- **Skip it** if the database was created from scratch using the latest `backend/schema/users.sql`, which already includes these columns.

## How to run it on Aptitude

1. Deploy the backend (including scripts) so the migration file is on the server, e.g.:
   ```bash
   ./deploy-backend.sh
   ```
   This copies `backend/scripts/migrate_add_password_reset.sql` to Aptitude.

2. SSH into Aptitude and go to the project backend:
   ```bash
   ssh YOUR_UBIT@aptitude.cse.buffalo.edu
   cd /data/web/CSE442/2026-Spring/cse-442b/backend
   ```

3. Run the migration with MySQL. Use the same database name and user as your app (see `backend/db_connection.php` / `config.local.php` on the server). Typically:
   - Database: `cse442_2026_spring_team_b_db`
   - User: your team’s DB user (e.g. `murray87`)
   - Password: 8-digit person number (from server’s `config.local.php` or env)

   **From the server (Aptitude), run:**
   ```bash
   mysql -u murray87 -p cse442_2026_spring_team_b_db < scripts/migrate_add_password_reset.sql
   ```
   Replace `murray87` with your team’s MySQL user if different. When prompted, enter the database password.

4. **One-time only.** If you run it again after the columns exist, MySQL will report “Duplicate column” errors; that’s expected and safe to ignore.

## After the migration

The Forgot Password flow will work: `forgot_password.php` and `reset_password.php` use these columns. No further database changes are needed for this feature.

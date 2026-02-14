# SQL Database Setup Guide

This guide explains how to set up the MySQL database for local development and testing.

## Prerequisites

- macOS (for local development)
- Homebrew installed
- PHP installed (via Homebrew: `brew install php`)
- Access to UB VPN or eduroam network (for server access)

## Local Development Setup

### Step 1: Install MySQL

Install MySQL using Homebrew:

```bash
brew install mysql
```

### Step 2: Start MySQL Service

Start the MySQL service:

```bash
brew services start mysql
```

Wait a few seconds for MySQL to fully start.

### Step 3: Set Root Password

The `db_connection.php` script expects the MySQL root password to be `'root'`. Set it using one of these methods:

#### Method A: If MySQL has no password (fresh install)

```bash
mysql -u root -e "ALTER USER 'root'@'localhost' IDENTIFIED BY 'root';"
```

#### Method B: If MySQL password is unknown or incorrect

1. Stop MySQL:
   ```bash
   brew services stop mysql
   ```

2. Start MySQL in safe mode (bypasses authentication):
   ```bash
   mysqld_safe --skip-grant-tables --skip-networking &
   ```

3. Wait a few seconds, then connect without password:
   ```bash
   mysql -u root
   ```

4. Once in MySQL prompt, run:
   ```sql
   FLUSH PRIVILEGES;
   ALTER USER 'root'@'localhost' IDENTIFIED BY 'root';
   exit;
   ```

5. Stop safe mode MySQL:
   ```bash
   mysqladmin -u root shutdown
   ```

6. Start MySQL normally:
   ```bash
   brew services start mysql
   ```

### Step 4: Create Database

Create the required database:

```bash
mysql -u root -proot -e "CREATE DATABASE IF NOT EXISTS cse442_2026_spring_team_b_db;"
```

**Note:** The `-proot` flag passes the password directly (no space between `-p` and password). For security, you can omit it and enter the password when prompted.

### Step 5: Verify Setup

Verify the database was created:

```bash
mysql -u root -proot -e "SHOW DATABASES;"
```

You should see `cse442_2026_spring_team_b_db` in the list.

### Step 6: Test PHP Connection

Test the database connection script:

```bash
cd "/Users/alex/Classes/CSE 442/s26-gradea1"
php backend/db_connection.php
```

**Expected output:** `Connected successfully to Local`

## Server Setup (Aptitude/Cattle)

The database is already configured on the UB servers. The `db_connection.php` script automatically detects the server environment and uses the appropriate credentials:

- **Host:** localhost
- **Username:** Your UBIT username (e.g., `murray87`)
- **Password:** Your 8-digit person number
- **Database:** `cse442_2026_spring_team_b_db`

### Testing on Aptitude Server

1. Connect to UB VPN or eduroam
2. SSH into the test server:
   ```bash
   ssh murray87@aptitude.cse.buffalo.edu
   ```
3. Navigate to shared folder:
   ```bash
   cd /data/web/CSE442/2026-Spring/cse-442b/
   ```
4. Run the connection test:
   ```bash
   php backend/db_connection.php
   ```

**Expected output:** `Connected successfully to Aptitude`

## Database Configuration

### Local Configuration

- **Host:** `localhost`
- **Username:** `root`
- **Password:** `root`
- **Database:** `cse442_2026_spring_team_b_db`

### Server Configuration

- **Host:** `localhost`
- **Username:** Your UBIT username
- **Password:** Your 8-digit person number
- **Database:** `cse442_2026_spring_team_b_db`

## Troubleshooting

### Error: "Can't connect to local MySQL server through socket"

**Solution:** MySQL service is not running. Start it with:
```bash
brew services start mysql
```

### Error: "Access denied for user 'root'@'localhost'"

**Solution:** The password is incorrect. Follow Step 3 above to reset the password to `'root'`.

### Error: "Unknown database 'cse442_2026_spring_team_b_db'"

**Solution:** The database doesn't exist. Create it using Step 4 above.

### PHP script outputs "Connection failed"

**Possible causes:**
1. MySQL service is not running
2. Database doesn't exist
3. Wrong password
4. Wrong username

**Debug steps:**
1. Verify MySQL is running: `brew services list | grep mysql`
2. Verify database exists: `mysql -u root -proot -e "SHOW DATABASES;"`
3. Test connection manually: `mysql -u root -proot cse442_2026_spring_team_b_db`

## Security Notes

- The `db_connection.php` script disables error reporting to prevent credential leakage
- Error messages are generic ("Connection failed") and do not expose usernames or passwords
- Never commit actual passwords to version control
- Use environment variables or configuration files excluded from git for production

## Additional Resources

- **PhpMyAdmin on Aptitude:** https://aptitude.cse.buffalo.edu/phpmyadmin/
- **PhpMyAdmin on Cattle:** https://cattle.cse.buffalo.edu/phpmyadmin/
- **MySQL Documentation:** https://dev.mysql.com/doc/

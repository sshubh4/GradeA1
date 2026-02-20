# Reset MySQL Root Password

Follow these steps to reset your MySQL root password to 'root':

## Step 1: Stop MySQL Service

```bash
# Try this first:
brew services stop mysql

# If that doesn't work, kill the MySQL process:
sudo pkill -9 mysqld
# or
sudo killall mysqld
```

## Step 2: Start MySQL in Safe Mode (No Password Required)

```bash
mysqld_safe --skip-grant-tables --skip-networking &
```

Wait 5-10 seconds for MySQL to start.

## Step 3: Connect Without Password

```bash
mysql -u root
```

You should now be in the MySQL prompt (`mysql>`).

## Step 4: Reset Password

In the MySQL prompt, run these commands:

```sql
FLUSH PRIVILEGES;
ALTER USER 'root'@'localhost' IDENTIFIED BY 'root';
exit;
```

## Step 5: Stop Safe Mode MySQL

```bash
sudo killall mysqld_safe
sudo killall mysqld
```

## Step 6: Start MySQL Normally

```bash
brew services start mysql
```

## Step 7: Test Connection

```bash
mysql -u root -proot -e "SELECT 1;"
```

If this works, you're all set! The password is now 'root'.

## Alternative: If Safe Mode Doesn't Work

If you can't start MySQL in safe mode, try:

1. **Find MySQL data directory:**
   ```bash
   mysql --help | grep "Default options" -A 1
   ```
   Usually it's `/opt/homebrew/var/mysql` or `/usr/local/var/mysql`

2. **Create a reset file:**
   ```bash
   echo "ALTER USER 'root'@'localhost' IDENTIFIED BY 'root';" > /tmp/mysql-reset.sql
   ```

3. **Start MySQL with init file:**
   ```bash
   mysqld_safe --init-file=/tmp/mysql-reset.sql &
   ```
   
4. Wait a few seconds, then stop it:
   ```bash
   sudo killall mysqld_safe mysqld
   ```

5. Start MySQL normally:
   ```bash
   brew services start mysql
   ```

## Troubleshooting

- If MySQL won't start, check logs: `tail -f /opt/homebrew/var/mysql/*.err`
- Make sure no other MySQL instances are running: `ps aux | grep mysql`
- If you get "Access denied", make sure you killed all MySQL processes before starting safe mode

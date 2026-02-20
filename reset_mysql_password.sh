#!/bin/bash
# Reset MySQL root password to 'root'

echo "Step 1: Stopping MySQL..."
brew services stop mysql 2>/dev/null || sudo killall mysqld 2>/dev/null || sudo killall mysqld_safe 2>/dev/null
sleep 2

echo "Step 2: Starting MySQL in safe mode (no password required)..."
mysqld_safe --skip-grant-tables --skip-networking > /dev/null 2>&1 &
sleep 5

echo "Step 3: Resetting password..."
mysql -u root <<EOF
FLUSH PRIVILEGES;
ALTER USER 'root'@'localhost' IDENTIFIED BY 'root';
exit
EOF

echo "Step 4: Stopping safe mode MySQL..."
sudo killall mysqld_safe 2>/dev/null
sudo killall mysqld 2>/dev/null
sleep 2

echo "Step 5: Starting MySQL normally..."
brew services start mysql
sleep 3

echo "Step 6: Testing connection..."
if mysql -u root -proot -e "SELECT 1;" > /dev/null 2>&1; then
    echo "✅ Success! MySQL root password is now 'root'"
else
    echo "❌ Failed. You may need to run this script with sudo or manually follow the steps in RESET_MYSQL_PASSWORD.md"
fi

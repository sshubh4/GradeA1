#!/bin/bash
# Run on Cattle: create_test_user, create_instructor_user, seed_demo_data
# Migrations must be run manually (need DB password)
# Run from repo root: ./scripts/deploy/setup-cattle.sh

REMOTE_USER="ss695"
REMOTE_HOST="cattle.cse.buffalo.edu"
REMOTE_PATH="/data/web/CSE442/2026-Spring/cse-442b"
DB_USER="murray87"
DB_NAME="cse442_2026_spring_team_b_db"

set -e
REPO_ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$REPO_ROOT"

echo "=== Run MIGRATIONS first (SSH in and run these - need DB password): ==="
echo "  ssh $REMOTE_USER@$REMOTE_HOST"
echo "  cd $REMOTE_PATH/backend"
echo "  mysql -u $DB_USER -p $DB_NAME < scripts/migrate_add_password_reset.sql"
echo "  mysql -u $DB_USER -p $DB_NAME < scripts/migrate_add_course_schedule.sql"
echo "  mysql -u $DB_USER -p $DB_NAME < scripts/migrate_add_role.sql"
echo ""
read -p "Have you run the migrations? (y to continue, anything else to exit): " ans
[[ "$ans" != "y" && "$ans" != "Y" ]] && echo "Exiting. Run migrations first, then run this script again." && exit 1

echo ""
echo "=== Creating test user (test@example.com / testpassword123) ==="
ssh "$REMOTE_USER@$REMOTE_HOST" "cd $REMOTE_PATH/backend && php scripts/create_test_user.php test@example.com testpassword123 test"

echo ""
echo "=== Creating instructor user (testinstructor@example.com / password) ==="
ssh "$REMOTE_USER@$REMOTE_HOST" "cd $REMOTE_PATH/backend && php scripts/create_instructor_user.php"

echo ""
echo "=== Seeding demo data (student) ==="
ssh "$REMOTE_USER@$REMOTE_HOST" "cd $REMOTE_PATH/backend && php scripts/seed_demo_data.php test@example.com"

echo ""
echo "=== Seeding demo data (instructor) ==="
ssh "$REMOTE_USER@$REMOTE_HOST" "cd $REMOTE_PATH/backend && php scripts/seed_demo_data.php testinstructor@example.com"

echo ""
echo "=== Testing DB connection ==="
ssh "$REMOTE_USER@$REMOTE_HOST" "cd $REMOTE_PATH/backend && php db_connection.php" && echo "DB connection OK" || echo "DB connection failed - check config.local.php on server"

echo ""
echo "Setup complete."
echo "  Student: test@example.com / testpassword123"
echo "  Instructor: testinstructor@example.com / password"
echo "  App: https://cattle.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/"

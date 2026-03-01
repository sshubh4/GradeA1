#!/bin/bash
# Deploy backend API to .../cse-442b/backend/ on Aptitude
# Used by Login (login.php, logout.php) and Homepage (courses.php, deadlines.php)
# Run from project root: ./deploy-backend.sh

# Change to murray87 if that user owns backend/; or your UBIT if you have write access
REMOTE_USER="ss695"
REMOTE_HOST="aptitude.cse.buffalo.edu"
REMOTE_PATH="/data/web/CSE442/2026-Spring/cse-442b"

set -e
cd "$(dirname "$0")"

echo "Deploying backend to Aptitude ($REMOTE_USER@$REMOTE_HOST)..."

ssh "$REMOTE_USER@$REMOTE_HOST" "mkdir -p $REMOTE_PATH/backend/api $REMOTE_PATH/backend/schema $REMOTE_PATH/backend/scripts"

# API endpoints (Login, Logout, Homepage, Forgot/Reset Password, Create Course)
scp backend/api/login.php backend/api/logout.php \
    backend/api/me.php \
    backend/api/courses.php backend/api/deadlines.php \
    backend/api/forgot_password.php backend/api/reset_password.php \
# API endpoints (Login, Logout, Homepage courses/deadlines, Create Course)
scp backend/api/login.php backend/api/logout.php \
    backend/api/me.php \
    backend/api/courses.php backend/api/deadlines.php \
    backend/api/create_course.php \
    backend/api/auth_helper.php \
    "$REMOTE_USER@$REMOTE_HOST:$REMOTE_PATH/backend/api/"

# Database connection, logout redirect, schema, and scripts (for one-time setup)
scp backend/db_connection.php backend/logout_redirect.php "$REMOTE_USER@$REMOTE_HOST:$REMOTE_PATH/backend/"
scp backend/schema/users.sql backend/schema/courses.sql backend/schema/deadlines.sql \
    backend/schema/add_course_schedule_columns.sql \
    "$REMOTE_USER@$REMOTE_HOST:$REMOTE_PATH/backend/schema/"
scp backend/scripts/create_test_user.php backend/scripts/seed_demo_data.php backend/scripts/clear_seed.php backend/scripts/migrate_add_password_reset.sql \
    "$REMOTE_USER@$REMOTE_HOST:$REMOTE_PATH/backend/scripts/"

echo ""
echo "Backend deploy complete."
echo "  Login:     .../cse-442b/backend/api/login.php"
echo "  Courses:   .../cse-442b/backend/api/courses.php"
echo "  Deadlines: .../cse-442b/backend/api/deadlines.php"
echo ""
echo "=== To fix 'nothing on homepage' - run on Aptitude (SSH): ==="
echo "  ssh $REMOTE_USER@$REMOTE_HOST"
echo "  cd $REMOTE_PATH/backend"
echo "  php scripts/create_test_user.php"
echo "  php scripts/seed_demo_data.php test@example.com"
echo ""
echo "Then log in with test@example.com / testpassword123 and visit homepage."

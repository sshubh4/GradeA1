#!/bin/bash
# Deploy backend API to .../cse-442b/backend/ on Aptitude
# Used by Login (login.php, logout.php) and Homepage (courses.php, deadlines.php)
# Run from project root: ./deploy-backend.sh

# Change to murray87 if that user owns backend/; or your UBIT if you have write access
REMOTE_USER="murray87"
REMOTE_HOST="aptitude.cse.buffalo.edu"
REMOTE_PATH="/data/web/CSE442/2026-Spring/cse-442b"

set -e
cd "$(dirname "$0")"

echo "Deploying backend to Aptitude ($REMOTE_USER@$REMOTE_HOST)..."

# API endpoints (Login, Logout, Homepage courses/deadlines)
scp backend/api/login.php backend/api/logout.php \
    backend/api/courses.php backend/api/deadlines.php \
    backend/api/auth_helper.php \
    "$REMOTE_USER@$REMOTE_HOST:$REMOTE_PATH/backend/api/"

# Database connection (required by auth_helper)
scp backend/db_connection.php "$REMOTE_USER@$REMOTE_HOST:$REMOTE_PATH/backend/"

echo "Backend deploy complete."
echo "  Login:  .../cse-442b/backend/api/login.php"
echo "  Logout: .../cse-442b/backend/api/logout.php"
echo "  Courses:  .../cse-442b/backend/api/courses.php"
echo "  Deadlines: .../cse-442b/backend/api/deadlines.php"

#!/bin/bash
# Deploy frontend to .../cse-442b/ on Cattle (.htaccess handles routing)
# Run from repo root: ./scripts/deploy/deploy-frontend-cattle.sh

REMOTE_USER="ss695"
REMOTE_HOST="cattle.cse.buffalo.edu"
REMOTE_PATH="/data/web/CSE442/2026-Spring/cse-442b"

set -e
REPO_ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$REPO_ROOT"

echo "Building frontend..."
cd frontend
npm run build
cd ..

echo "Uploading to Cattle ($REMOTE_USER@$REMOTE_HOST)..."
scp frontend/dist/index.html frontend/dist/.htaccess "$REMOTE_USER@$REMOTE_HOST:$REMOTE_PATH/"

echo "Uploading assets..."
scp -r frontend/dist/assets "$REMOTE_USER@$REMOTE_HOST:$REMOTE_PATH/"

echo "Creating route directories and uploading index.html (for direct URL access)..."
ssh "$REMOTE_USER@$REMOTE_HOST" "mkdir -p $REMOTE_PATH/homepage $REMOTE_PATH/login $REMOTE_PATH/forgot-password $REMOTE_PATH/reset-password $REMOTE_PATH/create-account $REMOTE_PATH/onboarding $REMOTE_PATH/create_course $REMOTE_PATH/student_schedule_upload $REMOTE_PATH/my-performance $REMOTE_PATH/course_settings $REMOTE_PATH/course/CSE442-Database-Systems $REMOTE_PATH/course/MTH309-Linear-Algebra"

scp frontend/dist/index.html "$REMOTE_USER@$REMOTE_HOST:$REMOTE_PATH/homepage/index.html"
scp frontend/dist/index.html "$REMOTE_USER@$REMOTE_HOST:$REMOTE_PATH/login/index.html"
scp frontend/dist/index.html "$REMOTE_USER@$REMOTE_HOST:$REMOTE_PATH/forgot-password/index.html"
scp frontend/dist/index.html "$REMOTE_USER@$REMOTE_HOST:$REMOTE_PATH/reset-password/index.html"
scp frontend/dist/index.html "$REMOTE_USER@$REMOTE_HOST:$REMOTE_PATH/create-account/index.html"
scp frontend/dist/index.html "$REMOTE_USER@$REMOTE_HOST:$REMOTE_PATH/onboarding/index.html"
scp frontend/dist/index.html "$REMOTE_USER@$REMOTE_HOST:$REMOTE_PATH/create_course/index.html"
scp frontend/dist/index.html "$REMOTE_USER@$REMOTE_HOST:$REMOTE_PATH/student_schedule_upload/index.html"
scp frontend/dist/index.html "$REMOTE_USER@$REMOTE_HOST:$REMOTE_PATH/my-performance/index.html"
scp frontend/dist/index.html "$REMOTE_USER@$REMOTE_HOST:$REMOTE_PATH/course_settings/index.html"
scp frontend/dist/index.html "$REMOTE_USER@$REMOTE_HOST:$REMOTE_PATH/course/CSE442-Database-Systems/index.html"
scp frontend/dist/index.html "$REMOTE_USER@$REMOTE_HOST:$REMOTE_PATH/course/MTH309-Linear-Algebra/index.html"

echo "Deploy complete."
echo "  Main (Login): https://cattle.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/"
echo "  Homepage: .../cse-442b/homepage"
echo "  Login: .../cse-442b/login"
echo "  Forgot Password: .../cse-442b/forgot-password"
echo "  Reset Password: .../cse-442b/reset-password"
echo "  Create Account: .../cse-442b/create-account"
echo "  Onboarding: .../cse-442b/onboarding"
echo "  Create Course: .../cse-442b/create_course"
echo "  Work Schedule: .../cse-442b/student_schedule_upload"
echo "  My Performance: .../cse-442b/my-performance"
echo "  Course Settings: .../cse-442b/course_settings"
echo "  CSE 442 Course: .../cse-442b/course/CSE442-Database-Systems"
echo "  MTH 309 Course: .../cse-442b/course/MTH309-Linear-Algebra"
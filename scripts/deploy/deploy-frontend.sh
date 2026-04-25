#!/bin/bash
# Deploy frontend to .../cse-442b/ on Aptitude (.htaccess handles routing)
# Run from repo root: ./scripts/deploy/deploy-frontend.sh

set -e
REPO_ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$REPO_ROOT"

echo "Building frontend..."
cd frontend
npm run build
cd ..

echo "Uploading to Aptitude (ss695@aptitude.cse.buffalo.edu)..."
scp frontend/dist/index.html frontend/dist/.htaccess ss695@aptitude.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/

echo "Uploading assets..."
scp -r frontend/dist/assets ss695@aptitude.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/

echo "Creating route directories and uploading index.html (for direct URL access)..."
ssh ss695@aptitude.cse.buffalo.edu "mkdir -p /data/web/CSE442/2026-Spring/cse-442b/homepage /data/web/CSE442/2026-Spring/cse-442b/login /data/web/CSE442/2026-Spring/cse-442b/forgot-password /data/web/CSE442/2026-Spring/cse-442b/reset-password /data/web/CSE442/2026-Spring/cse-442b/create-account /data/web/CSE442/2026-Spring/cse-442b/onboarding /data/web/CSE442/2026-Spring/cse-442b/create_course /data/web/CSE442/2026-Spring/cse-442b/student_schedule_upload /data/web/CSE442/2026-Spring/cse-442b/my-performance /data/web/CSE442/2026-Spring/cse-442b/course_settings /data/web/CSE442/2026-Spring/cse-442b/course/CSE442-Database-Systems /data/web/CSE442/2026-Spring/cse-442b/course/MTH309-Linear-Algebra"

scp frontend/dist/index.html ss695@aptitude.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/homepage/index.html
scp frontend/dist/index.html ss695@aptitude.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/login/index.html
scp frontend/dist/index.html ss695@aptitude.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/forgot-password/index.html
scp frontend/dist/index.html ss695@aptitude.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/reset-password/index.html
scp frontend/dist/index.html ss695@aptitude.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/create-account/index.html
scp frontend/dist/index.html ss695@aptitude.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/onboarding/index.html
scp frontend/dist/index.html ss695@aptitude.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/create_course/index.html
scp frontend/dist/index.html ss695@aptitude.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/student_schedule_upload/index.html
scp frontend/dist/index.html ss695@aptitude.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/my-performance/index.html
scp frontend/dist/index.html ss695@aptitude.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/course_settings/index.html
scp frontend/dist/index.html ss695@aptitude.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/course/CSE442-Database-Systems/index.html
scp frontend/dist/index.html ss695@aptitude.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/course/MTH309-Linear-Algebra/index.html

echo "Deploy complete."
echo "  Main (Login): https://aptitude.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/"
echo "  Homepage: .../cse-442b/homepage"
echo "  Login: .../cse-442b/login"
echo "  Forgot Password: .../cse-442b/forgot-password"
echo "  Reset Password: .../cse-442b/reset-password"
echo "  Create Account: .../cse-442b/create-account"
echo "  Create Course: .../cse-442b/create_course"
echo "  Work Schedule: .../cse-442b/student_schedule_upload"
echo "  My Performance: .../cse-442b/my-performance"
echo "  Course Settings: .../cse-442b/course_settings"
echo "  CSE 442 Course: .../cse-442b/course/CSE442-Database-Systems"
echo "  MTH 309 Course: .../cse-442b/course/MTH309-Linear-Algebra"


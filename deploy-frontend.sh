#!/bin/bash
# Deploy frontend to .../cse-442b/frontend/ on Aptitude (ss695 owns this folder)
# Run from project root: ./deploy-frontend.sh

set -e
cd "$(dirname "$0")"

echo "Building frontend..."
cd frontend
npm run build
cd ..

echo "Uploading to Aptitude (ss695@aptitude.cse.buffalo.edu)..."
scp frontend/dist/index.html frontend/dist/.htaccess ss695@aptitude.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/frontend/

echo "Uploading assets..."
scp -r frontend/dist/assets ss695@aptitude.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/frontend/

echo "Creating route directories and uploading index.html (for direct URL access)..."
ssh ss695@aptitude.cse.buffalo.edu "mkdir -p /data/web/CSE442/2026-Spring/cse-442b/frontend/homepage /data/web/CSE442/2026-Spring/cse-442b/frontend/login /data/web/CSE442/2026-Spring/cse-442b/frontend/forgot-password /data/web/CSE442/2026-Spring/cse-442b/frontend/create-account"

scp frontend/dist/index.html ss695@aptitude.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/frontend/homepage/index.html
scp frontend/dist/index.html ss695@aptitude.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/frontend/login/index.html
scp frontend/dist/index.html ss695@aptitude.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/frontend/forgot-password/index.html
scp frontend/dist/index.html ss695@aptitude.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/frontend/create-account/index.html

echo "Deploy complete."
echo "  Main (Login): https://aptitude.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/frontend/"
echo "  Homepage: .../frontend/homepage/"
echo "  Login: .../frontend/login/"
echo "  Forgot Password: .../frontend/forgot-password/"
echo "  Create Account: .../frontend/create-account/"

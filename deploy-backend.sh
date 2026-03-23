#!/bin/bash
# Deploy backend to Aptitude (API, schema, scripts)
# Run from project root: ./deploy-backend.sh

REMOTE_USER="ss695"
REMOTE_HOST="aptitude.cse.buffalo.edu"
REMOTE_PATH="/data/web/CSE442/2026-Spring/cse-442b"

set -e
cd "$(dirname "$0")"

echo "Deploying backend to $REMOTE_USER@$REMOTE_HOST..."
scp -r backend/ "$REMOTE_USER@$REMOTE_HOST:$REMOTE_PATH/"

echo ""
echo "Backend deployed. Run setup-aptitude.sh for migrations, users, and seed data."

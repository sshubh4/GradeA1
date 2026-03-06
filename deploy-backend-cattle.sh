#!/bin/bash
# Deploy backend to Cattle (API, schema, scripts)
# Run from project root: ./deploy-backend-cattle.sh

REMOTE_USER="ss695"
REMOTE_HOST="cattle.cse.buffalo.edu"
REMOTE_PATH="/data/web/CSE442/2026-Spring/cse-442b"

set -e
cd "$(dirname "$0")"

echo "Deploying backend to $REMOTE_USER@$REMOTE_HOST..."
scp -r backend/ "$REMOTE_USER@$REMOTE_HOST:$REMOTE_PATH/"

echo ""
echo "Backend deployed. Run ./setup-cattle.sh for migrations, users, and seed data."

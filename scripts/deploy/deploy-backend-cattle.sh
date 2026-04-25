#!/bin/bash
# Deploy backend to Cattle (API, schema, scripts)
# Run from repo root: ./scripts/deploy/deploy-backend-cattle.sh

REMOTE_USER="ss695"
REMOTE_HOST="cattle.cse.buffalo.edu"
REMOTE_PATH="/data/web/CSE442/2026-Spring/cse-442b"

set -e
REPO_ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$REPO_ROOT"

echo "Deploying backend to $REMOTE_USER@$REMOTE_HOST..."
scp -r backend/ "$REMOTE_USER@$REMOTE_HOST:$REMOTE_PATH/"

echo ""
echo "Backend deployed. Run scripts/deploy/setup-cattle.sh for migrations, users, and seed data."

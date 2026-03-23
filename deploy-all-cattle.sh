#!/bin/bash
# Deploy backend + frontend + setup to Cattle (like Aptitude flow)
# Run from project root: ./deploy-all-cattle.sh [--setup]
#
# Usage:
#   ./deploy-all-cattle.sh          # Deploy backend + frontend only
#   ./deploy-all-cattle.sh --setup  # Deploy everything + run migrations/users/seed (prompts for migration confirmation)

set -e
cd "$(dirname "$0")"

RUN_SETUP=false
[[ "${1:-}" == "--setup" ]] && RUN_SETUP=true

echo "=== 1. Deploying backend to Cattle ==="
./deploy-backend-cattle.sh

echo ""
echo "=== 2. Deploying frontend to Cattle ==="
./deploy-frontend-cattle.sh

if $RUN_SETUP; then
  echo ""
  echo "=== 3. Running setup (migrations, users, seed) ==="
  ./setup-cattle.sh
else
  echo ""
  echo "Done. To run migrations, users, and seed data: ./setup-cattle.sh"
  echo "Or run everything including setup: ./deploy-all-cattle.sh --setup"
fi

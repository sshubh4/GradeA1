#!/bin/bash
# Deploy backend + frontend + setup to Cattle (like Aptitude flow)
# Run from repo root: ./scripts/deploy/deploy-all-cattle.sh [--setup]
#
# Usage:
#   scripts/deploy/deploy-all-cattle.sh          # Deploy backend + frontend only
#   scripts/deploy/deploy-all-cattle.sh --setup  # Deploy everything + run migrations/users/seed (prompts for migration confirmation)

set -e
D="$(cd "$(dirname "$0")" && pwd)"
R="$(cd "$D/../.." && pwd)"
cd "$R"

RUN_SETUP=false
[[ "${1:-}" == "--setup" ]] && RUN_SETUP=true

echo "=== 1. Deploying backend to Cattle ==="
"$D/deploy-backend-cattle.sh"

echo ""
echo "=== 2. Deploying frontend to Cattle ==="
"$D/deploy-frontend-cattle.sh"

if $RUN_SETUP; then
  echo ""
  echo "=== 3. Running setup (migrations, users, seed) ==="
  "$D/setup-cattle.sh"
else
  echo ""
  echo "Done. To run migrations, users, and seed data: scripts/deploy/setup-cattle.sh"
  echo "Or run everything including setup: scripts/deploy/deploy-all-cattle.sh --setup"
fi

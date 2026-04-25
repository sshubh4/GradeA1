#!/bin/bash
# Deploy backend + frontend to Aptitude
# Run from repo root: ./scripts/deploy/deploy-all.sh

set -e
D="$(cd "$(dirname "$0")" && pwd)"
R="$(cd "$D/../.." && pwd)"
cd "$R"

echo "=== 1. Deploying backend ==="
"$D/deploy-backend.sh"

echo ""
echo "=== 2. Deploying frontend ==="
"$D/deploy-frontend.sh"

echo ""
echo "Done. Run scripts/deploy/setup-aptitude.sh for migrations, users, and seed data."
echo ""
echo "For Cattle (production): scripts/deploy/deploy-all-cattle.sh [--setup]"

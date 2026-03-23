#!/bin/bash
# Deploy backend + frontend to Aptitude
# Run from project root: ./deploy-all.sh

set -e
cd "$(dirname "$0")"

echo "=== 1. Deploying backend ==="
./deploy-backend.sh

echo ""
echo "=== 2. Deploying frontend ==="
./deploy-frontend.sh

echo ""
echo "Done. Run ./setup-aptitude.sh for migrations, users, and seed data."
echo ""
echo "For Cattle (production): ./deploy-all-cattle.sh [--setup]"

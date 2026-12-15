#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if ! command -v node >/dev/null 2>&1; then
  echo 'Node.js is missing. Install it with: pkg install nodejs-lts'
  exit 1
fi

bash scripts/check-environment.sh
npm ci --no-audit --no-fund
npm run check
npm test

if [ ! -f apps/api/.env ]; then
  cp apps/api/.env.example apps/api/.env
  echo 'Created apps/api/.env. Review it before connecting a database.'
fi

echo 'Installation completed. Start mobile with: npm run dev:mobile'
echo 'Start API in another Termux session with: npm run dev:api'

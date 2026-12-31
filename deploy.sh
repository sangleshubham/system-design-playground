#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")"

# Use the same Node runtime for the build, PM2 CLI, and native SQLite module.
production_node="$(node -p "require('./sd-deployment.config.cjs').apps.find(app => app.name === 'sd-playground').interpreter")"
test -x "$production_node"
export PATH="$(dirname "$production_node"):$PATH"

git pull --ff-only
npm run build
# Read the config again so the pinned interpreter is applied to existing processes.
pm2 startOrRestart sd-deployment.config.cjs --only sd-playground --update-env

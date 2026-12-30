#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

echo "[OmniMony] Starting Multi-OS Mobile Studio on Linux..."
if [ ! -d "node_modules" ]; then
  echo "[OmniMony] Installing workspace dependencies..."
  npm install
fi

[ -f "server/dist/index.js" ] || npm run build:server
[ -f "web/dist/index.html" ] || npm run build:web

if [ "${1:-}" = "--web" ] || [ -z "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ]; then
  echo "[OmniMony] Launching Web Studio on http://0.0.0.0:${OMNIMONY_PORT:-8787}"
  exec npm run start
else
  if ! npm --workspace=@omnimony/desktop run ensure-electron; then
    echo "[OmniMony] Electron unavailable; falling back to Web Studio on http://0.0.0.0:${OMNIMONY_PORT:-8787}"
    exec npm run start
  fi
  echo "[OmniMony] Launching Linux Desktop Client..."
  exec npm run desktop:dev
fi

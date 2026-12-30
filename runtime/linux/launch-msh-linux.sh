#!/usr/bin/env bash
# Launch Droidmony / OmniMony msh user-space runtime natively on an ARM64 Linux desktop/SBC.
set -euo pipefail

ARCH="$(uname -m)"
if [ "$ARCH" != "aarch64" ] && [ "$ARCH" != "arm64" ]; then
  echo "[OmniMony] Native msh runtime requires an ARM64 (aarch64) Linux host; detected: $ARCH." >&2
  echo "[OmniMony] On x86_64 Linux, select backend=qemu-kvm or linux-container in OmniMony Studio." >&2
  exit 2
fi

MSH_BIN="${MSH_BIN:-$(dirname "$0")/../../build/msh}"
MSH_ROOT="${MSH_ROOT:-}"

if [ ! -x "$MSH_BIN" ]; then
  echo "[OmniMony] msh binary not found at $MSH_BIN. Build it first with: sh runtime/build.sh" >&2
  exit 3
fi

if [ -z "$MSH_ROOT" ] || [ ! -d "$MSH_ROOT/system" ]; then
  echo "[OmniMony] MSH_ROOT must point to an extracted HarmonyOS container root/ directory." >&2
  exit 4
fi

echo "[OmniMony] Starting native ARM64 Linux msh runtime..."
echo "  Binary:  $MSH_BIN"
echo "  RootFS:  $MSH_ROOT"
echo "  Display: ${WAYLAND_DISPLAY:-${DISPLAY:-headless}}"

exec "$MSH_BIN" "$MSH_ROOT" "$@"

#!/usr/bin/env bash
# Cloud environment setup for Beyond the Known agent sessions.
#
# The environment's setup script calls this from the folder that holds the checkout:
#   if [ -d beyond-the-known ]; then bash beyond-the-known/tools/cloud/setup.sh; fi
# Add --blender for sessions that run Blender headless (Agent 4, optionally Agent 2).
# Use --all for Blender, Playwright Chromium, basisu and ffmpeg together.
#
# It must never fail the session start: every step warns instead of exiting non-zero.
set -u

repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
want_blender=false
want_all=false
for arg in "$@"; do
  case "$arg" in
    --all) want_all=true; want_blender=true ;;
    --blender) want_blender=true ;;
    *) echo "setup: unknown option $arg (ignored)" ;;
  esac
done

echo "setup: installing npm dependencies in $repo"
if ! (cd "$repo" && npm ci --no-audit --no-fund); then
  echo "setup: WARNING npm ci failed; run it by hand in the session"
fi

if [ "$want_blender" = true ]; then
  if ! bash "$repo/tools/blender/install.sh"; then
    echo "setup: WARNING Blender install failed; see tools/blender/README.md"
  fi
fi

if [ "$want_all" != true ]; then exit 0; fi

# Prefer the same provided browser as playwright.config.ts. Use the locked CLI
# only, even when npm ci failed. A missing package must not trigger npx installs.
install_chromium() {
  local browser="${PLAYWRIGHT_CHROMIUM_PATH:-/opt/pw-browsers/chromium}"
  if [ -x "$browser" ] && "$browser" --version; then return 0; fi
  local cli="$repo/node_modules/.bin/playwright"
  if [ ! -x "$cli" ]; then return 1; fi
  if [ -n "${PLAYWRIGHT_CHROMIUM_PATH:-}" ]; then
    echo "setup: WARNING invalid PLAYWRIGHT_CHROMIUM_PATH; unset it to use the downloaded browser"
  fi
  if [ "$EUID" -eq 0 ]; then
    "$cli" install --with-deps chromium && return 0
    echo "setup: WARNING Chromium system dependencies unavailable; trying browser only"
  fi
  "$cli" install chromium
}

install_ffmpeg() {
  if command -v ffmpeg >/dev/null && ffmpeg -version >/dev/null; then return 0; fi
  if ! command -v apt-get >/dev/null; then return 1; fi
  local -a elevate=()
  if [ "$EUID" -ne 0 ]; then
    if ! command -v sudo >/dev/null; then return 1; fi
    elevate=(sudo -n)
  fi
  "${elevate[@]}" apt-get update -qq ||
    echo "setup: WARNING apt update failed; trying existing package lists"
  "${elevate[@]}" apt-get install -y --no-remove ffmpeg && ffmpeg -version >/dev/null
}

echo "setup: checking Playwright Chromium"
install_chromium || echo "setup: WARNING Chromium install failed; see playwright.config.ts"

echo "setup: checking basisu"
if ! command -v basisu >/dev/null || ! basisu -version >/dev/null; then
  bash "$repo/tools/asset-pipeline/install-basisu.sh" ||
    echo "setup: WARNING basisu install failed; see tools/asset-pipeline/README.md"
fi

echo "setup: checking ffmpeg"
install_ffmpeg || echo "setup: WARNING ffmpeg unavailable; install it with the system package manager"

exit 0

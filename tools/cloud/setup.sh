#!/usr/bin/env bash
# Cloud environment setup for Beyond the Known agent sessions.
#
# The environment's setup script calls this from the folder that holds the checkout:
#   if [ -d beyond-the-known ]; then bash beyond-the-known/tools/cloud/setup.sh; fi
# Add --blender for sessions that run Blender headless (Agent 4, optionally Agent 2).
#
# It must never fail the session start: every step warns instead of exiting non-zero.
set -u

repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
want_blender=false
for arg in "$@"; do
  case "$arg" in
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

exit 0

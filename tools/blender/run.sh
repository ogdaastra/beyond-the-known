#!/usr/bin/env bash
# Runs a Blender Python script headless with the bpy install from install.sh.
# Usage: bash tools/blender/run.sh path/to/script.py [args...]
set -euo pipefail

PREFIX="${BTK_BLENDER_PREFIX:-/opt/btk-blender}"
if [ ! -x "$PREFIX/bin/python" ]; then
  echo "blender: not installed; run: bash tools/blender/install.sh" >&2
  exit 1
fi
if [ $# -lt 1 ]; then
  echo "usage: bash tools/blender/run.sh script.py [args...]" >&2
  exit 2
fi
exec "$PREFIX/bin/python" "$@"

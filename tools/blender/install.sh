#!/usr/bin/env bash
# Installs Blender as a Python module (bpy, from PyPI) for headless use in cloud sessions,
# plus Mesa's software OpenGL so EEVEE and Workbench can render without a GPU.
# Idempotent. Usage: bash tools/blender/install.sh
#
# bpy only works with the exact Python version its Blender release was built for.
# Change both lines together (see https://pypi.org/project/bpy/ "Requires: Python").
set -euo pipefail

BPY_VERSION="5.3.1"
PYTHON_VERSION="3.13"
PREFIX="${BTK_BLENDER_PREFIX:-/opt/btk-blender}"

if [ -x "$PREFIX/bin/python" ] && "$PREFIX/bin/python" -c "import bpy, sys; sys.exit(bpy.app.version_string.split()[0] != '$BPY_VERSION')" 2>/dev/null; then
  echo "blender: bpy $BPY_VERSION already installed in $PREFIX"
  exit 0
fi

if command -v apt-get >/dev/null 2>&1; then
  echo "blender: installing Mesa software OpenGL (EGL) libraries"
  sudo_cmd=""
  if [ "$(id -u)" -ne 0 ] && command -v sudo >/dev/null 2>&1; then sudo_cmd="sudo"; fi
  $sudo_cmd apt-get update -qq || echo "blender: WARNING apt-get update failed"
  DEBIAN_FRONTEND=noninteractive $sudo_cmd apt-get install -y -qq \
    libegl1 libegl-mesa0 libgl1-mesa-dri libgles2 >/dev/null \
    || echo "blender: WARNING Mesa install failed; Cycles still works, EEVEE and Workbench will not"
fi

rm -rf "$PREFIX"
if python3 -c "import sys; sys.exit(f'{sys.version_info[0]}.{sys.version_info[1]}' != '$PYTHON_VERSION')"; then
  echo "blender: creating $PREFIX with system Python $PYTHON_VERSION"
  python3 -m venv "$PREFIX"
  "$PREFIX/bin/pip" install -q --disable-pip-version-check "bpy==$BPY_VERSION"
elif command -v uv >/dev/null 2>&1; then
  echo "blender: system Python is not $PYTHON_VERSION; creating $PREFIX with uv"
  uv venv -q --python "$PYTHON_VERSION" "$PREFIX"
  uv pip install -q --python "$PREFIX/bin/python" "bpy==$BPY_VERSION"
else
  echo "blender: ERROR need Python $PYTHON_VERSION (or uv to fetch it) for bpy $BPY_VERSION" >&2
  exit 1
fi

"$PREFIX/bin/python" -c "import bpy; print('blender: installed', bpy.app.version_string)"

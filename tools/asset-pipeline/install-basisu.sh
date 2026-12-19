#!/usr/bin/env bash
# Official Linux x86-64 CLI from the v1.15_rel2 GitHub release.
set -euo pipefail
if [[ "$(uname -sm)" != "Linux x86_64" ]] || ! grep -qw sse4_1 /proc/cpuinfo; then
  echo 'This Basis Universal build needs Linux x86-64 with SSE4.1.' >&2
  exit 1
fi
url=https://github.com/BinomialLLC/basis_universal/releases/download/v1.15_rel2/basisu_exes_1_15.zip
archive_sha=688138d2e3878dd3aae70b051e5958056932043a54e351569ddb703ac317fd8b
binary_sha=3788cfd4fb25f4c90434a42e00071d63b33375f817a73f78e7d7fef362c3fa75
prefix="${BTK_BASISU_PREFIX:-$HOME/.cache/btk-basisu/v1.15_rel2}"
mkdir -p "$prefix"
if [[ -x "$prefix/basisu" ]] && printf '%s  %s\n' "$binary_sha" "$prefix/basisu" | sha256sum --check --status; then
  echo "$prefix/basisu"
  exit 0
fi
temp=$(mktemp -d "$prefix/.install.XXXXXXXX")
trap 'rm -rf "$temp"' EXIT
curl --fail --silent --show-error --location --proto '=https' --retry 2 "$url" -o "$temp/release.zip"
(
  cd "$temp"
  printf '%s  release.zip\n' "$archive_sha" | sha256sum --check --quiet
  unzip -p release.zip basisu > basisu
  printf '%s  basisu\n' "$binary_sha" | sha256sum --check --quiet
  chmod 755 basisu
  ./basisu -version >&2
)
mv -fT "$temp/basisu" "$prefix/basisu"
echo "$prefix/basisu"

# Cloud setup

Run `bash tools/cloud/setup.sh` for the locked npm packages. Add `--blender` to
include the existing headless Blender installer. Use `--all` to include Blender,
Chromium, basisu and ffmpeg. The script reports warnings and continues so a
missing optional tool never prevents starting a session.

- Chromium follows `PLAYWRIGHT_CHROMIUM_PATH` or the image's
  `/opt/pw-browsers/chromium`. Without a working binary, setup uses the local
  Playwright CLI. Root can install system libraries too. On non-root images
  provide the browser libraries at image build time. Unset a stale override
  before running tests.
- A working `basisu` on PATH is reused. Otherwise the [pinned installer](../asset-pipeline/install-basisu.sh)
  prints its verified executable path. Use that path from the asset tools.
- If ffmpeg is missing, setup tries apt with root or non-interactive sudo.
  Images without either should supply ffmpeg in advance.

Run `npm test -- tools/cloud/setup.test.ts` on Linux to exercise installer
selection and failures with isolated command stubs.

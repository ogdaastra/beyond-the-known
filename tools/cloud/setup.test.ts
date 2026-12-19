import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Never reach the host's installer, network or package manager.
function setup(args: string[], mode: 'installed' | 'fresh' | 'broken') {
  const root = mkdtempSync(join(tmpdir(), 'btk setup-'));
  const bin = join(root, 'bin');
  try {
    for (const dir of [
      'bin',
      'tools/cloud',
      'tools/asset-pipeline',
      'tools/blender',
      'node_modules/.bin',
    ]) {
      mkdirSync(join(root, dir), { recursive: true });
    }
    const script = join(root, 'tools/cloud/setup.sh');
    copyFileSync('tools/cloud/setup.sh', script);
    symlinkSync('/bin/bash', join(bin, 'bash'));
    symlinkSync('/usr/bin/dirname', join(bin, 'dirname'));
    const stub = (file: string, body: string) => {
      writeFileSync(join(root, file), '#!/bin/bash\n' + body + '\n', { mode: 0o755 });
    };
    const fail = mode === 'broken' ? 'exit 1' : 'exit 0';
    stub('bin/npm', 'echo "npm $*"\n' + fail);
    stub('tools/blender/install.sh', 'echo blender\n' + fail);
    stub('tools/asset-pipeline/install-basisu.sh', 'echo basis-installer\n' + fail);
    stub('node_modules/.bin/playwright', 'echo "playwright $*"\n' + fail);
    stub('bin/sudo', '[[ "$1" == -n ]] || exit 1\nshift\nexec "$@"');
    stub('bin/apt-get', 'echo "apt-get $*"\n' + fail);
    if (mode === 'installed') {
      for (const name of ['chromium', 'ffmpeg', 'basisu']) stub('bin/' + name, 'exit 0');
    } else if (mode === 'fresh') {
      stub('bin/ffmpeg', '[[ -f "$PATH/installed" ]]');
      stub(
        'bin/apt-get',
        'echo "apt-get $*"\nif [[ "$1" == install ]]; then : > "$PATH/installed"; fi',
      );
    }
    return execFileSync('/bin/bash', [script, ...args], {
      encoding: 'utf8',
      cwd: bin,
      env: { PATH: bin, PLAYWRIGHT_CHROMIUM_PATH: join(bin, 'chromium') },
    });
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
}

describe.skipIf(process.platform !== 'linux')('cloud setup', () => {
  it('leaves default and Blender-only starts lightweight', () => {
    const basic = setup([], 'fresh');
    expect(basic).toContain('npm ci');
    expect(basic).not.toMatch(/blender|playwright|basis-installer|apt-get/);
    const blender = setup(['--blender'], 'fresh');
    expect(blender).toContain('blender');
    expect(blender).not.toMatch(/playwright|basis-installer|apt-get/);
  });
  it('reuses the configured browser and tools', () => {
    const text = setup(['--all'], 'installed');
    expect(text).toContain('blender');
    expect(text).not.toMatch(/WARNING|playwright install|basis-installer|apt-get/);
  });
  it('uses the project installers and apt when missing', () => {
    const text = setup(['--all'], 'fresh');
    expect(text).toMatch(/playwright install (?:--with-deps )?chromium/);
    expect(text).toContain('basis-installer');
    expect(text).toContain('apt-get install -y --no-remove ffmpeg');
    expect(text).not.toContain('ffmpeg unavailable');
  });
  it('warns for every failed step and still exits successfully', () => {
    const text = setup(['--all'], 'broken');
    for (const name of [
      'npm ci',
      'Blender',
      'Chromium install',
      'basisu install',
      'ffmpeg unavailable',
    ])
      expect(text).toContain('WARNING ' + name);
  });
});

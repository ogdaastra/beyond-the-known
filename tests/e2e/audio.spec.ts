import type { Page } from '@playwright/test';
import { expect, test } from './play';
import type { AudioCueId, GameServices } from '../../src/contracts';

type AudioWindow = Window & { __BTK__?: GameServices; panners?: PannerNode[] };

/** A recording is silent until it has been downloaded. */
const downloaded = (page: Page, cue: string) =>
  expect
    .poll(() =>
      page.evaluate(
        (name) => !!(window as AudioWindow).__BTK__?.audio.play(name as AudioCueId, { volume: 0 }),
        cue,
      ),
    )
    .toBe(true);

test('a gesture unlocks sound and a positional cue uses the live camera', async ({ page }) => {
  await page.addInitScript(() => {
    const nodes: PannerNode[] = [];
    (window as AudioWindow).panners = nodes;
    AudioContext.prototype.createPanner = function (this: AudioContext) {
      const panner = new PannerNode(this);
      nodes.push(panner);
      return panner;
    };
  });
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean((window as AudioWindow).__BTK__));
  const unlocked = () => page.evaluate(() => (window as AudioWindow).__BTK__?.audio.unlocked);
  await expect.poll(unlocked).toBe(false);
  await page.keyboard.press('z');
  await expect.poll(unlocked).toBe(true);
  await downloaded(page, 'range_pulse');
  const sample = await page.evaluate(() => {
    const { __BTK__: game, panners } = window as AudioWindow;
    if (!game || !panners) throw new Error('Audio boot failed');
    game.bus.emit('audio:cue', { cue: 'range_pulse' as AudioCueId, position: [2, 3, 4] });
    // Each panner holds a direction from the head, and the last one made is the one for this sound.
    const node = panners.at(-1);
    if (!node) throw new Error('Missing panner');
    const { camera } = game.render;
    const [x, y, z] = [2, 3, 4].map((v, i) => v - camera.position.toArray()[i as 0 | 1 | 2]);
    const seen = camera.position.clone().set(x ?? 0, y ?? 0, z ?? 0);
    seen.applyQuaternion(camera.quaternion.clone().invert()).normalize();
    return {
      position: [node.positionX.value, node.positionY.value, node.positionZ.value],
      seen: seen.toArray(),
      listener: node.context.listener.positionZ.value,
    };
  });
  for (const [i, value] of sample.position.entries())
    expect(value).toBeCloseTo(sample.seen[i] ?? NaN, 2);
  // The browser's own listener never moves, because every sound there is would crackle.
  expect(sample.listener).toBe(0);
});

test('water cues follow the camera and respect captions even before unlock', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  type WaterWindow = AudioWindow & { filters?: BiquadFilterNode[]; filter?: BiquadFilterNode };
  await page.addInitScript(() => {
    const filters: BiquadFilterNode[] = [];
    (window as WaterWindow).filters = filters;
    AudioContext.prototype.createBiquadFilter = function (this: AudioContext) {
      const node = new BiquadFilterNode(this);
      filters.push(node);
      return node;
    };
  });
  await page.goto('/?debug&content=mock');
  await page.waitForFunction(() => Boolean((window as WaterWindow).__BTK__));
  const medium = (wet: boolean) =>
    page.evaluate((underwater) => {
      (window as WaterWindow).__BTK__?.bus.emit('player:medium-changed', {
        medium: underwater ? 'water' : 'air',
        depth: underwater ? 3.5 : 0,
      });
    }, wet);
  // Many filters shape the mix. The water's is the one that is shut when the explorer is deep.
  const cutoff = () =>
    page.evaluate(() => {
      const game = window as WaterWindow;
      const found = game.filters?.find(
        ({ type, frequency }) => type === 'lowpass' && frequency.value === 180,
      );
      if (!game.filter && found) game.filter = found;
      return game.filter?.frequency.value;
    });
  const captions = page.locator('.hud-notifications');
  await medium(true);
  await expect(captions).toContainText('Underwater');
  await expect(captions).toContainText('Deep water');
  await page.keyboard.press('z');
  await expect
    .poll(() => page.evaluate(() => (window as AudioWindow).__BTK__?.audio.unlocked))
    .toBe(true);
  await expect.poll(cutoff).toBe(180);
  await medium(false);
  await expect(captions).toContainText('Surfacing');
  await expect.poll(cutoff).toBeGreaterThan(19000);

  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByLabel('Captions for sounds').uncheck();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  const observed = await page.evaluate(() => {
    const notices: string[] = [];
    const bus = (window as WaterWindow).__BTK__?.bus;
    const off = bus?.on('ui:notification', ({ text }) => notices.push(text));
    bus?.emit('player:medium-changed', { medium: 'water', depth: 4 });
    bus?.emit('player:dive-changed', { phase: 'low', breath: 0.2, depth: 4 });
    off?.();
    return notices;
  });
  expect(observed).toEqual([]);
  await expect.poll(cutoff).toBeLessThan(200);
});

test('basin dive cues sound once per phase and recover on a real swim', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean((window as AudioWindow).__BTK__));
  await page.keyboard.press('z');
  await expect
    .poll(() => page.evaluate(() => (window as AudioWindow).__BTK__?.audio.unlocked))
    .toBe(true);
  for (const cue of ['breath_low', 'breath_ascent']) await downloaded(page, cue);
  const warnings = await page.evaluate(() => {
    const game = (window as AudioWindow).__BTK__;
    if (!game) throw new Error('No basin');
    const messages: string[] = [];
    const off = game.bus.on('ui:notification', ({ text }) => messages.push(text));
    const descriptor = Object.getOwnPropertyDescriptor(
      BaseAudioContext.prototype,
      'createBufferSource',
    );
    if (!descriptor) throw new Error('Missing source factory');
    let tones = 0;
    BaseAudioContext.prototype.createBufferSource = function () {
      tones++;
      return new AudioBufferSourceNode(this);
    };
    try {
      for (const breath of [0.24, 0.1, 0]) {
        game.bus.emit('player:dive-changed', {
          depth: 2,
          breath,
          phase: breath ? 'low' : 'ascending',
        });
      }
    } finally {
      off();
      Object.defineProperty(BaseAudioContext.prototype, 'createBufferSource', descriptor);
    }
    return { messages, tones };
  });
  expect(warnings).toEqual({
    messages: [
      'Breath low · falling tone.',
      'Assisted ascent · rising tone.',
      'You breathe in, and nothing comes.',
    ],
    tones: 2,
  });
  // Recovery can finish between two driver polls. Record the actual HUD insertions,
  // including their order, before moving the player.
  await page.evaluate(() => {
    const game = (window as AudioWindow).__BTK__;
    const stack = document.querySelector('.hud-notifications');
    if (!game || !stack) throw new Error('Missing dive HUD');
    const arrivals: string[] = [];
    new MutationObserver((changes) => {
      for (const change of changes)
        for (const item of change.addedNodes) arrivals.push(item.textContent ?? '');
      stack.setAttribute('data-arrivals', arrivals.join('|'));
    }).observe(stack, { childList: true });
    game.bus.on('player:dive-changed', ({ phase, breath }) => {
      if (phase === 'submerged' && breath < 0.95) stack.setAttribute('data-diving', 'yes');
    });
    game.bus.emit('debug:teleport-requested', {
      position: [-46, -3, -14],
    });
  });
  const hud = page.locator('.hud-notifications');
  // Neutral buoyancy holds this depth until the swimmer chooses to rise.
  await page.waitForFunction(() => {
    const camera = (window as AudioWindow).__BTK__?.render.camera;
    return camera && camera.position.y < 0;
  });
  await expect(hud).toHaveAttribute('data-diving', 'yes', { timeout: 90000 });
  await page.keyboard.down('Space');
  try {
    await expect(hud).toHaveAttribute('data-arrivals', /Catching breath/, { timeout: 90000 });
  } finally {
    await page.keyboard.up('Space');
  }
  await expect(hud).toHaveAttribute('data-arrivals', /Catching breath.*Breath restored/, {
    timeout: 90000,
  });
});

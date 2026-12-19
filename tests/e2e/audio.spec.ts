import { expect, test } from '@playwright/test';
import type { AudioCueId, GameServices } from '../../src/contracts';

type AudioWindow = Window & { __BTK__?: GameServices; panners?: PannerNode[] };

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
  const unlocked = () => page.evaluate(() => (window as AudioWindow).__BTK__?.audio.unlocked);
  await expect.poll(unlocked).toBe(false);
  await page.keyboard.press('z');
  await expect.poll(unlocked).toBe(true);
  const sample = await page.evaluate(() => {
    const { __BTK__: game, panners } = window as AudioWindow;
    if (!game || !panners) throw new Error('Audio boot failed');
    game.bus.emit('audio:cue', { cue: 'range_pulse' as AudioCueId, position: [2, 3, 4] });
    const [node] = panners;
    if (!node) throw new Error('Missing panner');
    return {
      position: [node.positionX.value, node.positionY.value, node.positionZ.value],
      listener: node.context.listener.positionZ.value,
      camera: game.render.camera.position.z,
    };
  });
  expect(sample.position).toEqual([2, 3, 4]);
  expect(sample.listener).toBeCloseTo(sample.camera, 3);
});

test('water cues follow the camera and respect captions even before unlock', async ({ page }) => {
  type WaterWindow = AudioWindow & { filter?: BiquadFilterNode };
  await page.addInitScript(() => {
    AudioContext.prototype.createBiquadFilter = function (this: AudioContext) {
      const node = new BiquadFilterNode(this);
      (window as WaterWindow).filter = node;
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
  const cutoff = () => page.evaluate(() => (window as WaterWindow).filter?.frequency.value);
  const captions = page.locator('.hud-notifications');
  await medium(true);
  await expect(captions).toContainText('Underwater');
  await expect(captions).toContainText('Deep water');
  await page.keyboard.press('z');
  await expect.poll(cutoff).toBe(180);
  await medium(false);
  await expect(captions).toContainText('Surfacing');
  await expect.poll(cutoff).toBeGreaterThan(19000);

  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByLabel('Sound captions').uncheck();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  const observed = await page.evaluate(() => {
    const notices: string[] = [];
    const bus = (window as WaterWindow).__BTK__?.bus;
    const off = bus?.on('ui:notification', ({ text }) => notices.push(text));
    bus?.emit('player:medium-changed', { medium: 'water', depth: 4 });
    off?.();
    return notices;
  });
  expect(observed).toEqual([]);
  await expect.poll(cutoff).toBeLessThan(200);
});

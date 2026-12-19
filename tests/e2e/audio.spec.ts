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

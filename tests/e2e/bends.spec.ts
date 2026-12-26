import { expect, test } from './play';
import { enter, noticed, outfit, watchNotices, type Host } from './field';

test('going down too fast warns, blacks out and ends in the survey craft', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await enter(page);
  await watchNotices(page);
  await outfit(page, { worn: { body: 'itm_fathom_suit' } }, 300, { warmth: 1, condition: 1 });
  await page.evaluate(() =>
    (window as Host).__BTK__?.bus.emit('debug:teleport-requested', { position: [0, -6, -380] }),
  );
  await page.waitForFunction(
    () => ((window as Host).__BTK__?.render.camera.position.z ?? 0) < -379,
  );
  await page.keyboard.down('Shift');
  await page.keyboard.down('c');
  const seen = await page.evaluate(async () => {
    const game = (window as Host).__BTK__;
    if (!game?.survival) throw new Error('Missing player');
    const { clock, survival, render } = game;
    const { camera } = render;
    const start = [clock.elapsed, camera.position.y] as const;
    const at: Record<string, readonly [seconds: number, metres: number]> = {};
    const mark = (name: string, so: boolean) => {
      if (so) at[name] ??= [clock.elapsed - start[0], start[1] - camera.position.y];
    };
    while (!clock.paused && clock.elapsed - start[0] < 60) {
      const { bends, condition } = survival;
      mark('warned', bends.warnings > 0);
      mark('dark', bends.dark(1) > 0.05);
      mark('hurt', condition < 0.97);
      await new Promise((done) => requestAnimationFrame(done));
    }
    mark('gone', true);
    return at;
  });
  await page.keyboard.up('c');
  await page.keyboard.up('Shift');
  const { warned, dark, hurt, gone } = seen;
  if (!warned || !dark || !hurt || !gone) throw new Error('It never came to that');
  expect(warned[0]).toBeGreaterThan(3);
  expect(dark[0]).toBeGreaterThan(warned[0] + 3);
  expect(hurt[0]).toBeGreaterThan(dark[0] + 1);
  expect(gone[0]).toBeLessThan(45);
  await expect(page.locator('.rest-veil').first()).toContainText('Everything goes black.');
  await noticed(page, 'You are going down too fast. Slow down.');
  await noticed(page, 'You come round in the survey craft.', 60000);
  // Nothing of it is left once they are home.
  expect(await page.evaluate(() => (window as Host).__BTK__?.survival?.bends.level)).toBe(0);
  expect(errors).toEqual([]);
});

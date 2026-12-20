import { expect, test } from '@playwright/test';
import type { GameServices } from '../../src/contracts';

type Host = Window & {
  __BTK__?: GameServices;
  focused?: string | null;
  checkpoints?: number;
};

test('all basin observation paths survive a single journey and reload', async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 480, height: 270 });
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  const panel = page.locator('.save-controls');
  await expect(panel).toContainText('Autosaves');
  await page.locator('#game-canvas').click();
  await page.waitForFunction(() => document.pointerLockElement !== null);
  const sites = await page.evaluate(() => {
    const host = window as Host;
    const game = host.__BTK__;
    if (!game) throw new Error('No game');
    host.checkpoints = 0;
    game.bus.on('interaction:focus-changed', ({ target }) => {
      host.focused = target;
    });
    game.bus.on('save:completed', ({ reason }) => {
      if (reason === 'checkpoint') host.checkpoints = (host.checkpoints ?? 0) + 1;
    });
    return game.content.bundle.discoveries.flatMap(
      ({ region, deprecated, id, location, trigger }) =>
        region === 'arrival_basin' && !deprecated && location
          ? [{ id, trigger, position: location.position }]
          : [],
    );
  });
  expect(sites.length).toBeGreaterThanOrEqual(16);
  const move = async (x: number, y: number, z: number) => {
    await page.evaluate(
      ([x, y, z]: [number, number, number]) => {
        const game = (window as Host).__BTK__;
        if (!game) throw new Error('No game');
        const ground = game.world.heightAt(x, z);
        if (ground === null) throw new Error('Missing terrain');
        game.bus.emit('debug:teleport-requested', { position: [x, Math.max(ground, y), z] });
      },
      [x, y, z] as [number, number, number],
    );
    await page.waitForFunction(
      ({ x, z }) => {
        const game = (window as Host).__BTK__;
        if (!game) return false;
        const p = game.render.camera.position;
        const ground = game.world.heightAt(x, z);
        return (
          Math.abs(p.x - x) < 0.05 &&
          Math.abs(p.z - z) < 0.05 &&
          ground !== null &&
          (p.y - ground < 1.66 || game.world.sampleWater([p.x, p.y, p.z]).submerged)
        );
      },
      { x, z },
      { timeout: 10000 },
    );
  };
  const aim = async (id: string, x: number, y: number, z: number) => {
    // A teleport consumes the current input frame. Aim on a fresh one.
    await page.evaluate(
      async ({ x, y, z }) => {
        for (let i = 0; i < 2; i++)
          await new Promise<number>((resolve) => requestAnimationFrame(resolve));
        const camera = (window as Host).__BTK__?.render.camera;
        if (!camera) throw new Error('No camera');
        const { position: p, rotation: r } = camera;
        const yaw = Math.atan2(p.x - x, p.z - z);
        const pitch = Math.atan2(y - p.y, Math.hypot(x - p.x, z - p.z));
        document.dispatchEvent(
          new MouseEvent('mousemove', {
            movementX: Math.round((r.y - yaw) / 0.002),
            movementY: Math.round((r.x - pitch) / 0.002),
          }),
        );
      },
      { x, y, z },
    );
    await page.waitForFunction((id) => (window as Host).focused === id, id, { timeout: 5000 });
  };
  let checkpoint = '';
  for (const [
    index,
    {
      id,
      trigger,
      position: [x, y, z],
    },
  ] of sites.entries()) {
    await test.step('Input path ' + String(index + 1), async () => {
      const before = await page.evaluate(() => (window as Host).checkpoints ?? 0);
      if (trigger === 'interact') {
        await move(x, y, z + 2);
        for (const control of [2, 3, 3]) {
          await aim('basin_control_' + String(control), x + (control - 2) * 1.1, y + 0.45, z);
          const n = await page.evaluate(() => (window as Host).checkpoints ?? 0);
          await page.keyboard.press('e');
          await page.waitForFunction((n) => ((window as Host).checkpoints ?? 0) > n, n, {
            timeout: 8000,
          });
        }
      } else {
        await move(x, y, z + (trigger === 'proximity' ? 0 : 2.25));
        if (trigger !== 'proximity') {
          await aim(id, x, y + 0.9, z);
          const key = trigger === 'scan' ? 'q' : trigger === 'listen' ? 'f' : 'e';
          await page.keyboard.down(key);
          try {
            await page.waitForFunction((n) => ((window as Host).checkpoints ?? 0) > n, before, {
              timeout: 15000,
            });
          } finally {
            await page.keyboard.up(key);
          }
        }
      }
      await page.waitForFunction((n) => ((window as Host).checkpoints ?? 0) > n, before, {
        timeout: 8000,
      });
      expect(
        await page.evaluate(
          (id) =>
            (window as Host).__BTK__?.discovery
              .recordedDiscoveries()
              .some((r) => r.discovery === id),
          id,
        ),
      ).toBe(true);
      if (index === 0) {
        checkpoint = await page.evaluate(async () => {
          const game = (window as Host).__BTK__;
          const slot = (await game?.persistence.list())?.[0]?.slot;
          if (!game || !slot) throw new Error('Missing checkpoint');
          return game.persistence.exportSlot(slot);
        });
      }
    });
  }
  await page.reload();
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  await expect(panel).toContainText('Local save restored');
  expect(
    await page.evaluate(
      (ids) => {
        const records = (window as Host).__BTK__?.discovery.recordedDiscoveries() ?? [];
        return ids.every((id) => records.filter((r) => r.discovery === id).length === 1);
      },
      sites.map((s) => s.id),
    ),
  ).toBe(true);
  await page.keyboard.press('j');
  const journal = page.getByRole('dialog', { name: 'Journal' });
  const entries = journal.getByRole('checkbox');
  await entries.nth(0).check();
  await entries.nth(1).check();
  await journal.getByRole('button', { name: 'Connect observations' }).click();
  await expect(journal.getByRole('status')).toHaveText(/Selection cleared|New insight recorded/);

  await page.keyboard.press('j');
  await expect(journal).toBeHidden();
  // Replace later progress with the earlier, unmodified checkpoint via
  // the normal file picker. No direct writes to discovery or player state.
  await panel.locator('summary').click();
  page.once('dialog', async (dialog) => {
    await dialog.accept();
  });
  await panel.locator('input').setInputFiles({
    name: 'checkpoint.json',
    mimeType: 'application/json',
    buffer: Buffer.from(checkpoint),
  });
  await expect(panel).toContainText('Save imported and restored', { timeout: 15000 });
  const restored = () =>
    page.evaluate((id) => {
      const game = (window as Host).__BTK__;
      const entries = game?.discovery.recordedDiscoveries();
      return entries?.length === 1 && entries[0]?.discovery === id;
    }, sites[0]?.id);
  expect(await restored()).toBe(true);
  await page.reload();
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  await expect(panel).toContainText('Local save restored', { timeout: 15000 });
  expect(await restored()).toBe(true);
});

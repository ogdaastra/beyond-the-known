import { expect, test, type Page } from '@playwright/test';
import type { GameServices } from '../../src/contracts';

type Host = Window & {
  __BTK__?: GameServices;
  focused?: string | null;
  checkpoints?: number;
  music?: string[];
};

test('all basin observation paths survive a single journey and reload', async ({ page }) => {
  await journey(page, 'arrival_basin');
});

test('second-region field inputs follow a full basin journey and survive reload', async ({
  page,
}) => {
  await journey(page, 'submerged_ruins');
});

async function journey(page: Page, destination: 'arrival_basin' | 'submerged_ruins') {
  test.setTimeout(destination === 'arrival_basin' ? 300_000 : 420_000);
  await page.setViewportSize({ width: 480, height: 270 });
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  const panel = page.locator('.save-controls');
  await expect(panel).toContainText('Autosaves');
  await page.locator('#game-canvas').click();
  await page.waitForFunction(() => document.pointerLockElement !== null);
  const sites = await page.evaluate((destination) => {
    const host = window as Host;
    const game = host.__BTK__;
    if (!game) throw new Error('No game');
    host.checkpoints = 0;
    host.music = [];
    game.bus.on('ui:notification', ({ text }) => {
      if (text === 'A low chord swells and fades.' || text === 'A muffled rattle.')
        host.music?.push(text);
    });
    game.bus.on('interaction:focus-changed', ({ target }) => {
      host.focused = target;
    });
    game.bus.on('save:completed', ({ reason }) => {
      if (reason === 'checkpoint') host.checkpoints = (host.checkpoints ?? 0) + 1;
    });
    const active = game.content.bundle.discoveries.filter((d) => !d.deprecated && d.location);
    const local = active.filter((d) => d.region === destination);
    // Start with the full basin, including records unrelated to prerequisites.
    const prior =
      destination === 'submerged_ruins' ? active.filter((d) => d.region === 'arrival_basin') : [];
    return [...prior, ...local].flatMap(({ id, trigger, location, region, type }) =>
      location ? [{ id, trigger, position: location.position, region, type }] : [],
    );
  }, destination);
  expect(sites.filter((s) => s.region === destination).length).toBeGreaterThanOrEqual(
    destination === 'arrival_basin' ? 16 : 7,
  );
  const move = async (x: number, y: number, z: number) => {
    await page.evaluate(
      ([x, y, z]: [number, number, number]) => {
        const game = (window as Host).__BTK__;
        if (!game) throw new Error('No game');
        const ground = game.world.heightAt(x, z);
        game.bus.emit('debug:teleport-requested', { position: [x, Math.max(ground ?? y, y), z] });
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
      { timeout: 45000 },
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
    await page.waitForFunction((id) => (window as Host).focused === id, id, { timeout: 20000 });
  };
  let checkpoint = '';
  for (const [
    index,
    {
      id,
      trigger,
      region,
      type,
      position: [x, y, z],
    },
  ] of sites.entries()) {
    await test.step('Input path ' + String(index + 1), async () => {
      const before = await page.evaluate(() => (window as Host).checkpoints ?? 0);
      if (trigger === 'interact' && region === 'submerged_ruins') {
        await move(x + 2.1, y + 0.5, z);
        await page.waitForFunction(
          () => (window as Host).__BTK__?.render.scene.getObjectByName('vent-plumes')?.visible,
        );
        for (const [i, control] of ['outer', 'inner'].entries()) {
          await aim(
            'ruins_sluice_valve_' + control,
            x + 0.46,
            y + 1.55,
            z + (i === 0 ? -1.62 : 1.62),
          );
          const n = await page.evaluate(() => (window as Host).checkpoints ?? 0);
          await page.keyboard.press('e');
          await page.waitForFunction((n) => ((window as Host).checkpoints ?? 0) > n, n, {
            timeout: 60000,
          });
        }
        expect(await page.evaluate(() => (window as Host).music)).toEqual([
          'A muffled rattle.',
          'A low chord swells and fades.',
        ]);
        await page.waitForFunction(
          () =>
            (window as Host).__BTK__?.render.scene.getObjectByName('shelf-panel')?.visible ===
            false,
        );
        expect(
          await page.evaluate(() => (window as Host).__BTK__?.render.camera.position.z),
        ).toBeCloseTo(z, 1);
      } else if (trigger === 'interact') {
        await move(x, y, z + 2);
        for (const control of [2, 3, 3]) {
          await aim('basin_control_' + String(control), x + (control - 2) * 1.1, y + 0.45, z);
          const n = await page.evaluate(() => (window as Host).checkpoints ?? 0);
          await page.keyboard.press('e');
          await page.waitForFunction((n) => ((window as Host).checkpoints ?? 0) > n, n, {
            timeout: 45000,
          });
        }
      } else {
        await move(
          x,
          region === 'submerged_ruins' ? y + 1.25 : y,
          z + (trigger === 'proximity' ? 0 : 2.25),
        );
        if (region === 'submerged_ruins' && type === 'organism' && trigger === 'scan') {
          // The swimmer can leave scan range during a hold. Approach the
          // live mesh, then keep aiming with mouse input until recorded.
          await page.waitForFunction(
            (id) => (window as Host).__BTK__?.render.scene.getObjectByName(id)?.visible,
            id,
          );
          const [sx, sy, sz] = await page.evaluate((id) => {
            const game = (window as Host).__BTK__;
            const p = game?.render.scene.getObjectByName(id)?.position;
            if (!game || !p) throw new Error('Missing swimmer');
            const z = p.z + 3;
            return [p.x, Math.max(p.y - 1.62, game.world.heightAt(p.x, z) ?? p.y), z] as const;
          }, id);
          await move(sx, sy, sz);
          await page.keyboard.down('q');
          try {
            await page.waitForFunction(
              (id) => {
                const game = (window as Host).__BTK__;
                const view = game?.render.scene.getObjectByName(id);
                if (!game || !view?.visible) return false;
                if (game.discovery.recordedDiscoveries().some((r) => r.discovery === id))
                  return true;
                const { position: p, rotation: r } = game.render.camera;
                const { x, y, z } = view.position;
                const yaw = Math.atan2(p.x - x, p.z - z);
                const pitch = Math.atan2(y - p.y, Math.hypot(x - p.x, z - p.z));
                document.dispatchEvent(
                  new MouseEvent('mousemove', {
                    movementX: Math.round((r.y - yaw) / 0.002),
                    movementY: Math.round((r.x - pitch) / 0.002),
                  }),
                );
                return false;
              },
              id,
              { polling: 'raf', timeout: 0 },
            );
          } finally {
            await page.keyboard.up('q');
          }
        } else if (trigger !== 'proximity') {
          await aim(id, x, y + 0.9, z);
          const key = trigger === 'scan' ? 'q' : trigger === 'listen' ? 'f' : 'e';
          await page.keyboard.down(key);
          try {
            if (region === 'submerged_ruins' && trigger === 'listen')
              await expect(page.locator('.field-bearing')).toContainText('RX');
            await page.waitForFunction((n) => ((window as Host).checkpoints ?? 0) > n, before, {
              timeout: 60000,
            });
          } finally {
            await page.keyboard.up(key);
          }
        }
      }
      await page.waitForFunction((n) => ((window as Host).checkpoints ?? 0) > n, before, {
        timeout: 60000,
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
      if (destination === 'arrival_basin' && index === 0) {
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
  if (destination !== 'arrival_basin') {
    expect(
      await page.evaluate(
        () => (window as Host).__BTK__?.render.scene.getObjectByName('shelf-panel')?.visible,
      ),
    ).toBe(false);
    expect(
      await page.evaluate(
        () => (window as Host).__BTK__?.render.scene.getObjectByName('shelf-reveal')?.visible,
      ),
    ).toBe(true);
    await page.keyboard.press('j');
    const counts = page.locator('.journal-total');
    const sizes = ['arrival_basin', 'submerged_ruins'].map(
      (region) => sites.filter((s) => s.region === region).length,
    );
    expect(sizes[0]).toBeGreaterThanOrEqual(16);
    await expect(counts).toHaveText(sizes.map((size) => String(size) + ' records'));
    return;
  }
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
  await expect(panel).toContainText('Save imported and restored', { timeout: 60000 });
  const restored = () =>
    page.evaluate((id) => {
      const game = (window as Host).__BTK__;
      const entries = game?.discovery.recordedDiscoveries();
      return entries?.length === 1 && entries[0]?.discovery === id;
    }, sites[0]?.id);
  expect(await restored()).toBe(true);
  await page.reload();
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  await expect(panel).toContainText('Local save restored', { timeout: 60000 });
  expect(await restored()).toBe(true);
}

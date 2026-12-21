import { checkFieldNotes, listenForNotes } from '../field-notes';
import { expect, test, type Page } from '@playwright/test';
import type { GameServices, Vec3 } from '../../src/contracts';

type Host = Window & { __BTK__?: GameServices };

// The camera is read-only. The same movement keys and relative mouse input
// steer around terrain at both software and hardware frame rates.
async function travel(page: Page, x: number, z: number, depth = 0) {
  await page.evaluate(
    async ([tx, tz, depth]: Vec3) => {
      const g = (window as Host).__BTK__;
      if (!g) throw new Error('Missing world');
      const held = new Set<string>();
      const key = (code: string, down: boolean) => {
        if (down === held.has(code)) return;
        if (down) held.add(code);
        else held.delete(code);
        document.dispatchEvent(
          new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true }),
        );
      };
      const camera = g.render.camera;
      const start = g.clock.elapsed;
      let best = Infinity;
      let last = start;
      try {
        for (;;) {
          await new Promise(requestAnimationFrame);
          const p = camera.position;
          const d = Math.hypot(p.x - tx, p.z - tz);
          const dy = -depth - p.y;
          const error = d + (depth ? Math.abs(dy) : Math.max(0, dy));
          if (d < 0.36 && (depth ? Math.abs(dy) < 0.35 : dy < 0.12)) return;
          if (error < best - 0.1) {
            best = error;
            last = g.clock.elapsed;
          }
          if (g.clock.elapsed - last > 3.5 || g.clock.elapsed - start > 80)
            throw new Error(
              'Stopped on approach to ' +
                [tx, tz, depth].join(',') +
                ' at ' +
                p
                  .toArray()
                  .map((n) => n.toFixed(2))
                  .join(','),
            );
          const yaw = Math.atan2(p.x - tx, p.z - tz);
          if (d > 0.29)
            document.dispatchEvent(
              new MouseEvent('mousemove', {
                movementX: Math.round((camera.rotation.y - yaw) / 0.002),
                movementY: Math.round(camera.rotation.x / 0.002),
              }),
            );
          key('KeyW', d >= 0.32);
          key('ShiftLeft', d > 2 || dy < -2);
          key('Space', depth ? dy > 0.18 : dy > 0.02);
          key('KeyC', depth > 0 && dy < -0.18);
        }
      } finally {
        for (const code of held) key(code, false);
      }
    },
    [x, z, depth] as const,
  );
}
async function aimAt(page: Page, point: Vec3) {
  await page.evaluate(async ([x, y, z]) => {
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
    const camera = (window as Host).__BTK__?.render.camera;
    if (!camera) throw new Error('Missing camera');
    const { position: p, rotation: r } = camera;
    document.dispatchEvent(
      new MouseEvent('mousemove', {
        movementX: Math.round((r.y - Math.atan2(p.x - x, p.z - z)) / 0.002),
        movementY: Math.round((r.x - Math.atan2(y - p.y, Math.hypot(x - p.x, z - p.z))) / 0.002),
      }),
    );
  }, point);
}
test('new game to the first staged change on foot and in water', async ({ page }) => {
  test.setTimeout(1200000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 640, height: 360 });
  // Keep the real title and opening. Read camera and focus through the
  // diagnostic view, without setting the player position or progress.
  await listenForNotes(page);
  await page.goto('/?debug&title');
  await page.getByRole('button', { name: 'New game', exact: true }).click();
  const opening = page.getByRole('dialog', { name: 'Opening' });
  for (let i = 0; i < 3; i++) await opening.getByRole('button', { name: 'Next' }).click();
  await opening.getByRole('button', { name: 'Explore' }).click();
  await expect(page.locator('.route-goal')).toBeVisible();
  await page.waitForFunction(() => !!(window as Host).__BTK__);
  await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('Not ready');
    game.render.setQuality('low');
    let changes = 0;
    game.bus.on('revelation:staged', () => {
      document.body.dataset['stages'] = String(++changes);
    });
    const moments = new Set<string>();
    game.bus.on('story:moment-experienced', ({ discovery }) => {
      if (game.content.discovery(discovery)?.storyMoment) moments.add(discovery);
      document.body.dataset['moments'] = String(moments.size);
    });
    game.bus.on('interaction:focus-changed', ({ target }) => {
      document.body.dataset['target'] = target ?? '';
    });
  });
  const lock = async () => {
    if (!(await page.evaluate(() => !!document.pointerLockElement)))
      await page.locator('#game-canvas').click();
    await page.waitForFunction(() => !!document.pointerLockElement);
  };
  await lock();
  await page.setViewportSize({ width: 320, height: 180 });
  const go = (x: number, z: number, d = 0) => travel(page, x, z, d);
  const gear = page.locator('.survey-gear');
  let maxDraws = 0;
  let maxTriangles = 0;
  const observe = async (id: string) => {
    const site = await page.evaluate((id) => {
      const d = (window as Host).__BTK__?.content.bundle.discoveries.find((d) => d.id === id);
      if (!d?.location) throw new Error('Missing site');
      return {
        point: d.location.position,
        trigger: d.trigger,
        title: d.title,
        heading: d.storyMoment?.heading,
      };
    }, id);
    const [x, y, z] = site.point;
    if (site.trigger !== 'proximity') {
      await aimAt(page, [x, y + 0.9, z]);
      await expect(page.locator('body')).toHaveAttribute('data-target', id, { timeout: 12000 });
    }
    const k = site.trigger === 'listen' ? 'f' : site.trigger === 'scan' ? 'q' : 'e';
    if (site.trigger !== 'proximity') await page.keyboard.down(k);
    try {
      await page.waitForFunction(
        (id) =>
          (window as Host).__BTK__?.discovery.recordedDiscoveries().some((r) => r.discovery === id),
        id,
        { timeout: 15000 },
      );
    } finally {
      if (site.trigger !== 'proximity') await page.keyboard.up(k);
    }
    if (!site.heading) throw new Error('Expected an authored moment');
    const reader = page.locator('.story-reader');
    await expect(reader).toBeVisible();
    await expect(reader.locator('h2')).toHaveText(site.heading);
    await expect(reader.locator('.story-caption')).not.toBeEmpty();
    await checkFieldNotes(page, id);
    const stats = await page.evaluate(() => (window as Host).__BTK__?.render.stats());
    if (!stats) throw new Error('Missing render stats');
    maxDraws = Math.max(maxDraws, stats.drawCalls);
    maxTriangles = Math.max(maxTriangles, stats.triangles);
    return site.title;
  };
  const connect = async (a: string, b: string) => {
    await page.setViewportSize({ width: 800, height: 500 });
    await page.keyboard.press('j');
    const journal = page.getByRole('dialog', { name: 'Journal' });
    for (const name of [a, b]) await journal.getByRole('checkbox', { name }).check();
    await journal.getByRole('button', { name: 'Connect observations' }).click();
    await expect(journal.getByRole('status')).toHaveText('New insight recorded.');
    await page.keyboard.press('j');
    await expect(journal).toBeHidden();
    await lock();
    await page.setViewportSize({ width: 320, height: 180 });
  };
  const use = async (target: string, point: Vec3) => {
    await aimAt(page, point);
    await expect(page.locator('body')).toHaveAttribute('data-target', target, { timeout: 10000 });
    await page.keyboard.press('e');
    await page.evaluate(async () => {
      for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
    });
  };
  await go(24, 86.2);
  await observe('basin_silent_craft');
  await go(16, 80);
  await go(64, 78);
  await go(64, 71);
  await observe('basin_compact_horizon');
  await go(64, 78);
  await go(16, 80);
  await go(8, 50.25);
  const first = await observe('basin_split_blade_arches');
  await go(-8, 30.25);
  await observe('basin_dry_channels');
  await go(0, 14.25);
  await observe('basin_subterranean_hum');
  await expect(gear).toContainText('RX');
  await go(20, 6.25);
  await observe('basin_hollow_sounding');
  await go(-20, 12);
  await observe('basin_radial_tide_pools');
  await go(-46, -11.75);
  await go(-46, -11.75, 8.4);
  await observe('basin_sunken_rib_arch');
  await go(-46, -11.75);
  await go(-68, -41.75);
  await go(-68, -41.75, 18.4);
  await observe('basin_seabed_resonator');
  await expect(gear).toContainText('Air ×2');
  await go(-68, -41);
  await go(-22, -49.75);
  const second = await observe('basin_coastal_glyphs');
  await connect(first, second);
  await go(-26, -54);
  for (const i of [2, 3, 3])
    await use('basin_control_' + String(i), [-26 + (i - 2) * 1.1, 1.58, -56]);
  await page.waitForFunction(
    () => (window as Host).__BTK__?.render.scene.getObjectByName('field-crossing')?.visible,
  );
  await go(-23.5, -54);
  await go(-23.5, -57.4);
  await go(-26.8, -57.4);
  await go(-26.8, -60.45);
  await go(-46, -60);
  await go(-46, -130);
  const height = await page.evaluate(() => (window as Host).__BTK__?.render.camera.position.y);
  expect(height).toBeGreaterThan(2.9);
  console.log('Reached region two on foot');
  await go(-46, -168);
  await go(0, -168);
  await go(0, -173.75, 9.1);
  const third = await observe('ruins_submerged_ribs');
  await go(0, -174);
  await go(18, -181.75);
  await go(18, -181.75, 10.1);
  await observe('ruins_acoustic_flutes');
  await go(18, -181.75);
  await go(-16, -189.75);
  await go(-16, -189.75, 12.1);
  await observe('ruins_submerged_alloy_seam');
  await go(-16, -190);
  await go(14, -215.75);
  await go(14, -215.75, 21.1);
  await observe('ruins_liquid_wave_glyphs');
  await go(14, -215.75);
  await go(0, -221.75);
  await go(0, -221.75, 23.1);
  await observe('ruins_deep_signal_clarity');
  await expect(gear).toContainText('Lamp');
  await expect(page.locator('body')).toHaveAttribute('data-moments', '15');
  console.log('15 distinct moments displayed on low', { maxDraws, maxTriangles });
  expect(maxDraws).toBeLessThan(300);
  expect(maxTriangles).toBeLessThan(750_000);
  // Follow the low edge of the ridge, then turn into the sheltered water.
  await go(0, -219, 21.5);
  await go(-14, -219, 21.5);
  await go(-15.9, -224, 24.35);
  await use('ruins_sluice_valve_outer', [-17.54, -24.45, -225.62]);
  await use('ruins_sluice_valve_inner', [-17.54, -24.45, -222.38]);
  await expect(page.locator('.story-reader[data-kind="sequence"]')).toBeVisible();
  await expect(page.locator('body')).toHaveAttribute('data-stages', '1');
  await page.waitForFunction(() => {
    const flow = (window as Host).__BTK__?.render.scene.getObjectByName('return-flow');
    return flow?.visible && 'count' in flow && flow.count === 18;
  });
  await page.evaluate(() => {
    (window as Host).__BTK__?.bus.on('save:completed', ({ reason }) => {
      if (reason === 'checkpoint') document.body.dataset['saved'] = 'true';
    });
  });
  await connect(first, third);
  const last = await page.evaluate(
    () => (window as Host).__BTK__?.content.bundle.story?.[0]?.goals.at(-1)?.id,
  );
  if (!last) throw new Error('Final goal missing');
  await expect(page.locator('.route-goal')).toHaveAttribute('data-goal', last);
  await page.setViewportSize({ width: 800, height: 500 });
  await expect(page.locator('body')).toHaveAttribute('data-saved', 'true', { timeout: 15000 });
  await page.reload();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page.locator('.route-goal')).toHaveAttribute('data-goal', last, { timeout: 30000 });
  await expect(page.locator('.story-reader[data-kind="sequence"]')).toBeHidden();
  await page.waitForFunction(() =>
    ['field-crossing', 'return-flow'].every(
      (n) => (window as Host).__BTK__?.render.scene.getObjectByName(n)?.visible,
    ),
  );
  for (const module of ['RX', 'Air ×2', 'Lamp']) await expect(gear).toContainText(module);
  expect(errors).toEqual([]);
});

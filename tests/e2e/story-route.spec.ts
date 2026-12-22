import { expect, test, type Page } from '@playwright/test';
import type { GameServices, Vec3 } from '../../src/contracts';

type Host = Window & { __BTK__?: GameServices };

async function enter(page: Page) {
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  await page.locator('#game-canvas').click();
  await page.waitForFunction(() => !!document.pointerLockElement);
}

// Skip travel between sites as in journey.spec. Never write journal or puzzle state.
async function approach(page: Page, position: Vec3) {
  await page.evaluate((position) => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('No game');
    const [x, y, z] = position;
    game.bus.emit('debug:teleport-requested', {
      position: [x, Math.max(y, game.world.heightAt(x, z) ?? y), z],
    });
  }, position);
  await page.waitForFunction(([x, , z]) => {
    const p = (window as Host).__BTK__?.render.camera.position;
    if (!p) return false;
    return Math.hypot(p.x - x, p.z - z) < 0.15;
  }, position);
}

async function aim(page: Page, point: Vec3) {
  await page.evaluate(async ([x, y, z]) => {
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
    const camera = (window as Host).__BTK__?.render.camera;
    if (!camera) throw new Error('No camera');
    const { position: p, rotation: r } = camera;
    document.dispatchEvent(
      new MouseEvent('mousemove', {
        movementX: Math.round((r.y - Math.atan2(p.x - x, p.z - z)) / 0.002),
        movementY: Math.round((r.x - Math.atan2(y - p.y, Math.hypot(x - p.x, z - p.z))) / 0.002),
      }),
    );
  }, point);
}

test('field investigation advances through play and resumes at the next question', async ({
  page,
}) => {
  test.setTimeout(480000);
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  const steps = await page.evaluate(
    () => (window as Host).__BTK__?.content.bundle.story?.[0]?.goals.map((g) => g.id) ?? [],
  );
  const step = (n: number) => {
    const id = steps[n - 1];
    if (!id) throw new Error('Missing goal');
    return id;
  };
  const goal = page.locator('.route-goal');
  await expect(goal).toHaveAttribute('data-goal', step(1));
  const pause = page.locator('.pause-open');
  const box = await pause.boundingBox();
  const panel = await goal.boundingBox();
  if (!box || !panel) throw new Error('Missing controls');
  expect(panel.y + panel.height <= box.y || panel.x >= box.x + box.width).toBe(true);
  await enter(page);
  await approach(page, [24, 8, 86.25]);
  await aim(page, [24, 8.9, 84]);
  await expect(page.locator('.interaction-prompt')).toContainText('scan');
  await page.keyboard.down('q');
  await expect(goal).toHaveAttribute('data-goal', step(2), { timeout: 15000 });
  await page.keyboard.up('q');
  const reader = page.locator('.story-reader');
  await expect(reader).toHaveAttribute('data-kind', 'read');
  await expect(reader.locator('p')).not.toBeEmpty();
  await expect(page.locator('.save-controls')).toContainText('Saved on this device');
  await page.reload();
  await expect(goal).toHaveAttribute('data-goal', step(2), { timeout: 30000 });
  await expect(reader).toBeHidden();
  await expect(page.locator('.survey-gear')).toBeHidden();
  await enter(page);
  await aim(page, [24, 8.9, 84]);
  await page.keyboard.down('q');
  await expect(reader).toHaveAttribute('data-replay', 'true', { timeout: 15000 });
  await page.keyboard.up('q');
  async function observe(id: string) {
    const site = await page.evaluate((id) => {
      const entry = (window as Host).__BTK__?.content.bundle.discoveries.find((d) => d.id === id);
      if (!entry?.location) throw new Error('Missing field site');
      return {
        point: entry.location.position,
        trigger: entry.trigger,
        kind: entry.storyMoment?.kind,
      };
    }, id);
    const [x, y, z] = site.point;
    await approach(page, [
      x,
      y + (y < -4 ? 1.25 : 0),
      z + (site.trigger === 'proximity' ? 0 : 2.25),
    ]);
    const key = site.trigger === 'listen' ? 'f' : site.trigger === 'scan' ? 'q' : 'e';
    if (site.trigger !== 'proximity') {
      await aim(page, [x, y + 0.9, z]);
      await expect(page.locator('.interaction-prompt')).toContainText(site.trigger, {
        timeout: 12000,
      });
      await page.keyboard.down(key);
    }
    try {
      await page.waitForFunction(
        (id) =>
          (window as Host).__BTK__?.discovery.recordedDiscoveries().some((r) => r.discovery === id),
        id,
        { timeout: 15000 },
      );
    } finally {
      if (site.trigger !== 'proximity') await page.keyboard.up(key);
    }
    await expect(reader).toHaveAttribute(
      'data-kind',
      site.kind ?? (key === 'f' ? 'listen' : site.trigger === 'read' ? 'read' : 'witness'),
    );
  }
  for (const id of [
    'basin_compact_horizon',
    'basin_split_blade_arches',
    'basin_dry_channels',
    'basin_subterranean_hum',
    'basin_hollow_sounding',
    'basin_radial_tide_pools',
    'basin_chime_shell_echo',
    'basin_uncorroded_alloy',
    'basin_coastal_glyphs',
  ])
    await observe(id);
  await expect(goal).toHaveAttribute('data-goal', step(4));
  await expect(page.locator('.survey-gear')).toContainText('RX');
  await page.keyboard.down('f');
  await expect(page.locator('.field-bearing')).toBeVisible();
  await page.keyboard.up('f');
  async function connect(ids: string[]) {
    const titles = await page.evaluate(
      (ids) =>
        ids.map((id) => {
          const title = (window as Host).__BTK__?.content.bundle.discoveries.find(
            (d) => d.id === id,
          )?.title;
          if (!title) throw new Error('Missing journal entry');
          return title;
        }),
      ids,
    );
    await page.keyboard.press('j');
    const journal = page.getByRole('dialog', { name: 'Journal' });
    for (const name of titles) await journal.getByRole('checkbox', { name }).check();
    await journal.getByRole('button', { name: 'Connect observations' }).click();
    await expect(journal.getByRole('status')).toHaveText('New insight recorded.');
    await page.keyboard.press('j');
    await expect(journal).toBeHidden();
    if (!(await page.evaluate(() => !!document.pointerLockElement))) await enter(page);
  }
  await connect(['basin_split_blade_arches', 'basin_coastal_glyphs']);
  await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    game?.bus.on('interaction:focus-changed', ({ target }) => {
      document.body.dataset['control'] = target ?? '';
    });
    let n = 0;
    game?.bus.on('puzzle:state-changed', () => {
      document.body.dataset['actions'] = String(++n);
    });
  });
  await approach(page, [-26, 1.125, -54]);
  async function use(target: string, point: Vec3, count: number) {
    await aim(page, point);
    await expect(page.locator('body')).toHaveAttribute('data-control', target);
    await page.keyboard.press('e');
    await expect(page.locator('body')).toHaveAttribute('data-actions', String(count));
  }
  for (const [i, index] of [2, 3, 3].entries()) {
    await use('basin_control_' + String(index), [-26 + (index - 2) * 1.1, 1.58, -56], i + 1);
  }
  await page.waitForFunction(
    () => (window as Host).__BTK__?.render.scene.getObjectByName('field-crossing')?.visible,
  );
  const question = await goal.locator('span').textContent();
  await observe('basin_sunken_rib_arch');
  await expect(goal.locator('span')).not.toHaveText(question ?? '');
  await expect(goal).toHaveAttribute('data-goal', step(4));
  await expect(goal.locator('.route-progress')).toHaveText('1 / 2');
  await observe('basin_seabed_resonator');
  await expect(goal).toHaveAttribute('data-goal', step(7));
  await expect(page.locator('.survey-gear')).toContainText('Air ×2');
  // Walk across the region boundary on the actual new deck.
  await approach(page, [-46, 1.42, -125]);
  await aim(page, [-46, 2, -130]);
  await page.keyboard.down('w');
  try {
    await page.waitForFunction(
      () => {
        const game = (window as Host).__BTK__;
        const p = game?.render.camera.position;
        return (
          p && p.y > 2.9 && p.z < -129 && game.world.regionAt([p.x, p.y, p.z]) === 'submerged_ruins'
        );
      },
      undefined,
      { timeout: 20000 },
    );
  } finally {
    await page.keyboard.up('w');
  }
  for (const id of [
    'ruins_submerged_ribs',
    'ruins_acoustic_flutes',
    'ruins_submerged_alloy_seam',
    'ruins_liquid_wave_glyphs',
    'ruins_deep_signal_clarity',
  ])
    await observe(id);
  await expect(goal).toHaveAttribute('data-goal', step(10));
  await expect(page.locator('.survey-gear')).toContainText('Lamp');
  await approach(page, [-15.9, -25.5, -224]);
  await use('ruins_sluice_valve_outer', [-17.54, -24.45, -225.62], 4);
  await use('ruins_sluice_valve_inner', [-17.54, -24.45, -222.38], 5);
  await page.waitForFunction(() => {
    const flow = (window as Host).__BTK__?.render.scene.getObjectByName('return-flow');
    return flow?.visible && 'count' in flow && flow.count === 18;
  });
  await expect(goal).toHaveAttribute('data-goal', step(11));
  await page.evaluate((last) => {
    (window as Host).__BTK__?.bus.on('save:completed', ({ reason }) => {
      if (
        reason === 'checkpoint' &&
        document.querySelector('[data-goal]')?.getAttribute('data-goal') === last
      )
        document.body.dataset['journalSaved'] = 'true';
    });
  }, step(12));
  await connect(['basin_split_blade_arches', 'ruins_submerged_ribs']);
  await expect(page.locator('body')).toHaveAttribute('data-journal-saved', 'true', {
    timeout: 15000,
  });
  await expect(goal).toHaveAttribute('data-goal', step(12));
  await page.reload();
  await expect(goal).toHaveAttribute('data-goal', step(12), { timeout: 30000 });
  await page.waitForFunction(() =>
    ['return-flow', 'field-crossing'].every(
      (name) => (window as Host).__BTK__?.render.scene.getObjectByName(name)?.visible,
    ),
  );
});

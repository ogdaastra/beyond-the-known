import type { DiscoveryId } from '../../src/contracts';
import { expect, test } from './play';
import { drawLess, enter, record, use, type Host } from './field';

const known = () =>
  (window as Host).__BTK__?.discovery.recordedDiscoveries().map((r) => r.discovery);

// The first region has so many that one test would take longer than a slow machine is given.
for (const [region, part, parts] of [
  ['arrival_basin', 1, 2],
  ['arrival_basin', 2, 2],
  ['submerged_ruins', 1, 1],
] as const)
  test(
    `every find with a place of its own can be recorded and kept in ${region} (${String(part)}/${String(parts)})`,
    { tag: '@long' },
    async ({ page }) => {
      await page.setViewportSize({ width: 480, height: 270 });
      await enter(page);
      await drawLess(page);
      const all = await page.evaluate(
        (region) =>
          (window as Host).__BTK__?.content.bundle.discoveries
            .filter((d) => d.region === region && d.location && !d.deprecated)
            // Animals move about, and the story route works the controls.
            .filter((d) => d.type !== 'organism' && d.trigger !== 'interact')
            .map((d) => d.id) ?? [],
        region,
      );
      expect(all.length).toBeGreaterThan(7);
      const half = Math.ceil(all.length / parts);
      const finds = all.slice(half * (part - 1), half * part);
      // Some of them only mean something to an explorer who has met the same thing elsewhere.
      await page.evaluate((finds) => {
        const { content, discovery } = (window as Host).__BTK__ ?? {};
        for (const { id, prerequisites } of content?.bundle.discoveries ?? [])
          if (finds.includes(id))
            for (const earlier of prerequisites)
              if (!finds.includes(earlier)) discovery?.record(earlier as DiscoveryId);
      }, finds);
      for (const id of finds) await test.step(id, () => record(page, id));
      await expect(page.locator('.save-controls')).toContainText('Saved on this device');
      await page.evaluate(() => (window as Host).__BTK__?.persistence.list());
      await page.reload();
      await expect(page.locator('.save-controls')).toContainText('Local save restored');
      expect(await page.evaluate(known)).toEqual(expect.arrayContaining(finds));
    },
  );

test('an earlier save replaces later progress when it is brought back', async ({ page }) => {
  await page.setViewportSize({ width: 480, height: 270 });
  await enter(page);
  await drawLess(page);
  await record(page, 'basin_silent_craft');
  const panel = page.locator('.save-controls');
  await expect(panel).toContainText('Saved on this device');
  const early = await page.evaluate(async () => {
    const store = (window as Host).__BTK__?.persistence;
    const slot = (await store?.list())?.[0]?.slot;
    if (!store || !slot) throw new Error('Missing checkpoint');
    return store.exportSlot(slot);
  });
  await record(page, 'basin_compact_horizon');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Saves', exact: true }).click();
  page.once('dialog', (dialog) => void dialog.accept());
  await panel.locator('input').setInputFiles({
    name: 'checkpoint.json',
    mimeType: 'application/json',
    buffer: Buffer.from(early),
  });
  await expect(panel).toContainText('Save imported and restored');
  expect(await page.evaluate(known)).toEqual(['basin_silent_craft']);
  await page.reload();
  await expect(panel).toContainText('Local save restored');
  expect(await page.evaluate(known)).toEqual(['basin_silent_craft']);
});

test('the controls keep their setting, and the last of them is kept as solved', async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await enter(page);
  const mark = () =>
    page.evaluate(
      () =>
        (window as Host).__BTK__?.render.scene.getObjectByName('basin_control_2')?.position.y ?? 0,
    );
  const initial = await mark();
  await use(page, 'basin_control_2');
  // It slides up to the next mark, and is only where it belongs once it rests there.
  await expect.poll(mark).toBeCloseTo(initial + 0.19);
  const changed = await mark();
  await expect(page.locator('.save-controls')).toContainText('Saved on this device');
  await page.reload();
  await expect(page.locator('.save-controls')).toContainText('Local save restored');
  expect(await mark()).toBeCloseTo(changed);
  await page.locator('#game-canvas').click();
  await page.waitForFunction(() => !!document.pointerLockElement);
  await use(page, 'basin_control_3');
  await use(page, 'basin_control_3');
  await expect.poll(() => page.evaluate(known)).toEqual(['basin_sealed_aperture']);
  await expect(page.locator('.save-controls')).toContainText('Saved on this device');
  await page.evaluate(() => (window as Host).__BTK__?.persistence.list());
  await page.reload();
  await expect(page.locator('.save-controls')).toContainText('Local save restored');
  expect(await page.evaluate(known)).toEqual(['basin_sealed_aperture']);
  await page.keyboard.down('f');
  await expect(page.locator('.field-bearing')).toBeVisible();
  await page.keyboard.up('f');
  await expect(page.locator('.field-bearing')).toBeHidden();
});

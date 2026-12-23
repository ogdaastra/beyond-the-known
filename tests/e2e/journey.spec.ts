import { expect, test } from './play';
import { drawLess, enter, record, use, type Host } from './field';

const known = () =>
  (window as Host).__BTK__?.discovery.recordedDiscoveries().map((r) => r.discovery);

for (const region of ['arrival_basin', 'submerged_ruins'])
  test(`every find with a place of its own can be recorded and kept in ${region}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 480, height: 270 });
    await enter(page);
    await drawLess(page);
    const finds = await page.evaluate(
      (region) =>
        (window as Host).__BTK__?.content.bundle.discoveries
          .filter((d) => d.region === region && d.location && !d.deprecated)
          // Animals move about, and the story route works the controls.
          .filter((d) => d.type !== 'organism' && d.trigger !== 'interact')
          .map((d) => d.id) ?? [],
      region,
    );
    expect(finds.length).toBeGreaterThan(7);
    for (const id of finds) await test.step(id, () => record(page, id));
    await expect(page.locator('.save-controls')).toContainText('Saved on this device');
    await page.evaluate(() => (window as Host).__BTK__?.persistence.list());
    await page.reload();
    await expect(page.locator('.save-controls')).toContainText('Local save restored');
    expect(await page.evaluate(known)).toEqual(expect.arrayContaining(finds));
  });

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
  await panel.locator('summary').click();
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
      () => (window as Host).__BTK__?.render.scene.getObjectByName('basin_control_2')?.position.y,
    );
  const initial = await mark();
  await use(page, 'basin_control_2');
  await expect.poll(mark).not.toBe(initial);
  const changed = await mark();
  await expect(page.locator('.save-controls')).toContainText('Saved on this device');
  await page.reload();
  await expect(page.locator('.save-controls')).toContainText('Local save restored');
  expect(await mark()).toBe(changed);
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

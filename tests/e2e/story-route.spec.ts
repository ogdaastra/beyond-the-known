import { expect, test } from './play';
import { drawLess, enter, record, use, type Host } from './field';

// Skips the walks between places, as journey.spec does. Never writes to the journal or a puzzle.
test('the investigation can be followed from the landing to the city', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await enter(page);
  await drawLess(page);
  const steps = await page.evaluate(
    () => (window as Host).__BTK__?.content.bundle.story?.[0]?.goals.map((g) => g.id) ?? [],
  );
  const goal = page.locator('.route-goal');
  const reached = (id: string) => expect(goal).toHaveAttribute('data-goal', id);
  const connect = async (...ids: string[]) => {
    const titles = await page.evaluate(
      (ids) =>
        ids.map(
          (id) =>
            (window as Host).__BTK__?.content.bundle.discoveries.find((d) => d.id === id)?.title ??
            id,
        ),
      ids,
    );
    await page.keyboard.press('j');
    const journal = page.getByRole('dialog', { name: 'Journal' });
    for (const name of titles) await journal.getByRole('checkbox', { name }).check();
    await journal.getByRole('button', { name: 'Connect observations' }).click();
    await expect(journal.getByRole('status')).toHaveText('New insight recorded.');
    await page.keyboard.press('j');
    await expect(journal).toBeHidden();
    if (await page.evaluate(() => !document.pointerLockElement)) {
      await page.locator('#game-canvas').click();
      await page.waitForFunction(() => !!document.pointerLockElement);
    }
  };
  await reached('goal_01_survey_craft');
  await record(page, 'basin_silent_craft');
  await reached('goal_02_terrace_hum');
  await expect(page.locator('.story-reader')).toHaveAttribute('data-kind', 'read');
  await expect(page.locator('.save-controls')).toContainText('Saved on this device');
  await page.reload();
  await reached('goal_02_terrace_hum');
  await page.locator('#game-canvas').click();
  await page.waitForFunction(() => !!document.pointerLockElement);

  for (const id of [
    'basin_compact_horizon',
    'basin_subterranean_hum',
    'basin_split_blade_arches',
    'basin_dry_channels',
    'basin_hollow_sounding',
    'basin_radial_tide_pools',
    'basin_coastal_glyphs',
  ])
    await test.step(id, () => record(page, id));
  await reached('goal_05_shallow_dive');
  const question = await goal.locator('span').textContent();
  await record(page, 'basin_sunken_rib_arch');
  await expect(goal.locator('span')).not.toHaveText(question ?? '');
  await expect(goal.locator('.route-progress')).toHaveText('1 / 2');
  await record(page, 'basin_seabed_resonator');
  await reached('goal_coastal_crossing');
  for (const n of [2, 3, 3]) await use(page, `basin_control_${String(n)}`);
  await reached('goal_06_crossing_north');
  for (const id of [
    'ruins_submerged_ribs',
    'ruins_acoustic_flutes',
    'ruins_submerged_alloy_seam',
    'ruins_deep_signal_clarity',
    'ruins_liquid_wave_glyphs',
  ])
    await test.step(id, () => record(page, id));
  await reached('goal_deep_controls');
  await expect(page.locator('.survey-gear')).toContainText('Lamp');
  for (const side of ['outer', 'inner']) await use(page, `ruins_sluice_valve_${side}`);
  await reached('goal_08_sluice_and_revelation');
  await connect('basin_split_blade_arches', 'ruins_submerged_ribs');
  await reached('goal_09_revisit_basin');
  await page.evaluate(() => (window as Host).__BTK__?.persistence.list());
  await page.reload();
  await reached('goal_09_revisit_basin');
  expect(steps.indexOf('goal_09_revisit_basin')).toBe(11);
  await page.waitForFunction(
    () => (window as Host).__BTK__?.render.scene.getObjectByName('return-flow')?.visible,
  );
});

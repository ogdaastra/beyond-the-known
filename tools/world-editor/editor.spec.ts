import layout from '../../public/streamed/world.json' with { type: 'json' };
import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { z } from 'zod';

const survey = z.object({
  version: z.literal(2),
  region: z.string(),
  pointsOfInterest: z.array(z.string()),
  paths: z.array(z.object({ id: z.string(), stops: z.array(z.string()) })),
  placements: z.array(z.object({ id: z.string() })),
});
test('edit and download paths and points in both surveys', async ({ page }) => {
  page.on('dialog', (dialog) => {
    void dialog.accept();
  });
  await page.goto('/tools/world-editor/');
  await expect(page.locator('#source')).toContainText(String(layout.tiles.length) + ' tiles');
  async function download() {
    const event = page.waitForEvent('download');
    await page.locator('#survey').click();
    return survey.parse(JSON.parse(await readFile(await (await event).path(), 'utf8')));
  }
  for (const region of ['arrival_basin', 'submerged_ruins']) {
    await page.locator('#example').selectOption(region);
    const data = await download();
    expect(data.region).toBe(region);
    expect(data.paths[0]?.stops).toEqual(data.placements.map((p) => p.id));
    expect(data.pointsOfInterest.length).toBeGreaterThanOrEqual(3);
  }
  await expect(page.locator('#status')).toHaveText('Exported 1 path and 3 points of interest.');
  await page.locator('#markers .row').nth(1).locator('button').first().click();
  await expect(page.locator('#coords')).toContainText('X -32 m');
  await page.locator('#new-path').click();
  await page.locator('#path-id').fill('survey_loop');
  // Start on the western shelf, even when a new tile extends the map.
  const canvas = page.locator('canvas');
  const size = await canvas.boundingBox();
  if (!size) throw new Error('Missing survey canvas');
  const fraction = (value: number, tiles: number[]) => {
    const start = Math.min(...tiles);
    return (value / 128 - start) / (1 + Math.max(...tiles) - start);
  };
  await canvas.click({
    position: {
      x:
        size.width *
        fraction(
          -84,
          layout.tiles.map((t) => t.x),
        ),
      y:
        size.height *
        fraction(
          -152,
          layout.tiles.map((t) => t.z),
        ),
    },
  });
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await page.locator('#trace').click();
  await page.locator('#marker-id').fill('new_interest');
  await page.locator('#poi').check();
  await page.locator('#markers button:last-child').last().click();
  await expect(page.locator('#status')).toContainText('Undo this stop');
  const data = await download();
  expect(data.paths[1]?.id).toBe('survey_loop');
  expect(data.paths[1]?.stops).toHaveLength(2);
  expect(data.paths[1]?.stops[1]).toBe('new_interest');
  expect(data.pointsOfInterest).toContain('new_interest');
  await page.locator('#undo').click();
  await page.locator('#survey').click();
  await expect(page.locator('#status')).toContainText('two stops');
  await page.locator('#append').click();
  await page.locator('#delete-path').click();
  expect((await download()).paths).toHaveLength(1);
});

test('download both full field surveys with shared junctions intact', async ({ page }) => {
  page.on('dialog', (dialog) => {
    void dialog.accept();
  });
  await page.goto('/tools/world-editor/');
  for (const [region, file] of [
    ['arrival_basin', 'basin'],
    ['submerged_ruins', 'north'],
  ] as const) {
    await page.locator('#example').selectOption('field-' + region);
    const event = page.waitForEvent('download');
    await page.locator('#survey').click();
    const data: unknown = JSON.parse(await readFile(await (await event).path(), 'utf8'));
    const reference: unknown = JSON.parse(
      await readFile(
        new URL('../../docs/design/world/surveys/' + file + '.json', import.meta.url),
        'utf8',
      ),
    );
    expect(data).toEqual(reference);
    expect(survey.parse(data).paths.length).toBeGreaterThan(1);
  }
});

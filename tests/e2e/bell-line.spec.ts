import { expect, test, type Page } from './play';
import type { Vec3 } from '../../src/contracts';
import type { BellLines } from '../../src/expedition/bell-lines';
import { drawLess, enter, face, feed, outfit, type Host as Plain } from './field';

type Host = Plain & { __BTK__?: { bellLines?: BellLines } };

const bells = (page: Page) =>
  page.evaluate(() =>
    ((window as Host).__BTK__?.bellLines?.lines ?? []).map(({ reel }) => reel.bells.length),
  );

test('a bell line pays out behind a swimmer, is saved, and can be reeled in', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await enter(page);
  await drawLess(page);
  await outfit(page, {
    worn: { body: 'itm_trench_suit' },
    pack: [{ item: 'itm_bell_line', count: 1 }],
  });
  const start: Vec3 = [-541, -74, -88];
  await face(page, start, [-541, -74, -60]);
  await page.keyboard.press('v');
  const kit = page.getByRole('dialog', { name: 'Jotter' });
  await kit.getByRole('button', { name: /^Bell line/ }).click();
  await kit.getByRole('button', { name: 'Use', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect.poll(() => bells(page)).toEqual([1]);

  for (let i = 1; i <= 4; i++) {
    await face(page, [-541, -74, -88 + 4 * i], [-541, -74, -30]);
    await page.waitForTimeout(250);
  }
  await expect.poll(async () => (await bells(page))[0]).toBeGreaterThan(2);
  const [laid = 0] = await bells(page);

  // What hangs in the sea is part of the save.
  const again = await page.evaluate(() => {
    const provider = (window as Host).__BTK__?.bellLines?.saveProvider();
    if (!provider) throw new Error('No lines');
    const kept = provider.parse(JSON.parse(JSON.stringify(provider.capture())));
    provider.reset?.();
    provider.restore(kept);
    return kept.lines[0]?.[1];
  });
  expect(await bells(page)).toEqual([laid]);
  if (!again) throw new Error('No second bell');
  await face(page, [again[0] + 1.2, again[1] + 0.2, again[2]], [again[0], again[1], again[2]]);
  await expect(page.locator('.interaction-prompt')).toContainText('Reel the line in');
  await page.keyboard.press('e');
  await expect.poll(() => bells(page)).toEqual([]);
  await expect(feed(page)).toContainText('Bell line');
});

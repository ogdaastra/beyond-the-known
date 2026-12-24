import { expect, test } from './play';
import { drawLess, enter, face, look, outfit, record, type Host } from './field';
import { bars } from '../../src/sounding-works';
import { stand } from '../../src/world/sounding/works-plan';
import type { Vec3 } from '../../src/contracts';

// Skips the way down, as the other story tests do. Everything else is done as a player does it.
const gear = { body: 'itm_fathom_suit', head: 'itm_rebreather', belt: 'itm_evening_lamp' };

/** Things that hang over a hole or fill a room, and a place to see them from. */
const seenFrom: Readonly<Record<string, Vec3>> = {
  sounding_shed_skin: [-130.6, -550.6, -624.4],
};

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await enter(page);
  await drawLess(page);
  await outfit(page, { worn: gear });
});

test('everything in the rooms under the trench can be found', async ({ page }) => {
  const finds = await page.evaluate(
    () =>
      (window as Host).__BTK__?.content.bundle.discoveries
        .filter((find) => /^(sounding_|expanse_long_line)/.test(find.id) && find.location)
        .filter(({ trigger }) => trigger !== 'interact')
        .map(({ id }) => id) ?? [],
  );
  expect(finds.length).toBeGreaterThan(11);
  for (const id of finds) await test.step(id, () => record(page, id, seenFrom[id]));
});

test('what hangs on the shelf answers when it is struck in order', async ({ page }) => {
  await page.evaluate(() => {
    const { dataset } = document.body;
    const bus = (window as Host).__BTK__?.bus;
    bus?.on('puzzle:state-changed', ({ puzzle, state }) => {
      dataset['puzzle'] = `${puzzle} ${state}`;
    });
    bus?.on('interaction:focus-changed', ({ target }) => {
      dataset['focus'] = target ?? '';
    });
    bus?.on('interaction:performed', ({ target }) => {
      dataset['used'] = target;
    });
  });
  const body = page.locator('body');
  const [x, y, z] = stand.at;
  const front: Vec3 = [x + 2 * Math.sin(stand.turn), y + 0.2, z + 2 * Math.cos(stand.turn)];
  await face(page, front, [x, y + 9, z]);
  for (const [i, { at }] of bars.entries()) {
    const target = `puz_sounding_answer_${String(i + 1)}`;
    await look(page, at);
    await expect(body).toHaveAttribute('data-focus', target);
    await page.keyboard.press('e');
    await expect(body).toHaveAttribute('data-used', target);
  }
  await expect(body).toHaveAttribute('data-puzzle', 'puz_sounding_answer solved');
  await page.waitForFunction(() =>
    (window as Host).__BTK__?.discovery
      .recordedDiscoveries()
      .some(({ discovery }) => discovery === 'sounding_answer_bars'),
  );
});

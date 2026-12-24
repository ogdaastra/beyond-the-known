import { expect, test } from './play';
import type { DiscoveryId, FindingAdded, GameServices } from '../../src/contracts';

type Host = Window & { __BTK__?: GameServices; news?: FindingAdded[] };
const ready = () => Boolean((window as Host).__BTK__);

test('finds open questions and answer them by themselves, and stay after a reload', async ({
  page,
}) => {
  await page.goto('/?debug');
  await page.waitForFunction(ready);
  await page.keyboard.press('j');
  const journal = page.getByRole('dialog', { name: 'Journal' });
  await expect(journal).toContainText('Nothing recorded yet');
  await page.keyboard.press('j');
  // The deepest first, and the shallowest last.
  const news = await page.evaluate(() => {
    const host = window as Host;
    const game = host.__BTK__;
    if (!game) throw new Error('No game');
    const told: FindingAdded[] = [];
    game.bus.on('findings:added', (added) => told.push(added));
    for (const id of [
      'ruins_liquid_wave_glyphs',
      'ruins_deep_signal_clarity',
      'ruins_submerged_ribs',
      'basin_seabed_resonator',
      'basin_sunken_rib_arch',
    ])
      if (!game.discovery.record(id as DiscoveryId)) throw new Error(`${id} was refused`);
    game.bus.emit('save:requested', { reason: 'checkpoint' });
    return told.map(({ entry, id }) => `${entry} ${id}`);
  });
  expect(news).toContain('thread thr_the_works');
  expect(news).toContain('thread thr_the_beat');
  expect(news).toContain('realisation ins_rev1_downward_instrument');
  await expect(page.locator('.save-controls')).toContainText('Saved on this device.');
  await page.reload();
  await page.waitForFunction(ready);
  await expect(page.locator('.save-controls')).toContainText('Local save restored');
  const state = await page.evaluate(() => {
    const { findings } = (window as Host).__BTK__ ?? {};
    return {
      found: findings?.entries().length,
      works: findings?.threads().find(({ id }) => id === 'thr_the_works')?.state,
      beat: findings?.threads().find(({ id }) => id === 'thr_the_beat')?.state,
    };
  });
  expect(state).toEqual({ found: 5, works: 'answered', beat: 'open' });
});

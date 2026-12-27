import { expect, test } from './play';
import { enter, menu, save, type Host } from './field';

test('the jotter keeps the trips made, and nobody is taken home from out there', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await enter(page);
  await save(page);
  // A save from when each trip still had an aim.
  await page.evaluate(async () => {
    const store = (window as Host).__BTK__?.persistence;
    const slot = 'main_slot_1' as Parameters<NonNullable<typeof store>['load']>[0];
    if (!store) throw new Error('No store');
    const envelope = JSON.parse(await store.exportSlot(slot)) as { sections: object };
    const log = [
      { number: 2, aim: 'hull', seconds: 1500, metres: 900, farthest: 310, deepest: 22, built: 1 },
      { number: 1, aim: 'hand', seconds: 600, metres: 400, farthest: 120, gathered: 9 },
    ];
    Object.assign(envelope.sections, {
      outing: { version: 1, data: { trip: { number: 3, aim: 'hand' }, log } },
    });
    await store.importSave(JSON.stringify(envelope));
    await store.load(slot);
  });
  await page.keyboard.press('v');
  const kit = menu(page);
  await kit.getByRole('tab', { name: 'Findings' }).click();
  await kit.locator('[data-key="kind-trips"]').click();
  await kit.locator('[data-key="trip-2"]').click();
  await expect(kit.locator('.kit-detail')).toContainText('22 m down at the deepest.');

  await kit.locator('[data-key="kind-homes"]').click();
  const go = kit.locator('[data-key="home-go"]');
  await expect(go).toHaveAttribute('aria-disabled', 'true');
  await expect(kit.locator('.kit-blocked')).toContainText('You can only set off from');
});

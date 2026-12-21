import { expect, test } from '@playwright/test';
import type { Scene } from 'three';
import type { DiscoveryId, GameServices, SaveSlotId } from '../../src/contracts';

type Host = Window & { __BTK__?: GameServices & { render: { view: { scene: Scene } } } };
test('the upgraded tools draw only their own modules and revert on an older save', async ({
  page,
}) => {
  test.slow();
  await page.setViewportSize({ width: 480, height: 270 });
  await page.goto('/?debug');
  await page.waitForFunction(() =>
    Boolean((window as Host).__BTK__?.render.view.scene.getObjectByName('held-scanner')),
  );
  const draw = () =>
    page.evaluate(async () => {
      const g = (window as Host).__BTK__;
      if (!g) throw new Error('No game');
      const drawn = new Set<string>();
      const release: (() => void)[] = [];
      g.render.view.scene.traverse((mesh) => {
        if (!['reserve-cell', 'lamp-housing', 'receiver-winding'].includes(mesh.name)) return;
        const original = mesh.onAfterRender.bind(mesh);
        mesh.onAfterRender = (...args) => {
          original(...args);
          if (args[3].hasAttribute('position')) drawn.add(mesh.name);
        };
        release.push(() => {
          mesh.onAfterRender = original;
        });
      });
      try {
        for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
        return Array.from(drawn).sort();
      } finally {
        for (const off of release) off();
      }
    });
  const record = (site: string) =>
    page.evaluate((id) => (window as Host).__BTK__?.discovery.record(id as DiscoveryId), site);
  await page.evaluate(() =>
    (window as Host).__BTK__?.persistence.save('main_slot_2' as SaveSlotId, 'manual'),
  );
  expect(await draw()).toEqual([]);
  const upgrades = await page.evaluate(
    () => (window as Host).__BTK__?.content.bundle.story?.[0]?.equipmentGrants ?? [],
  );
  const earn = async (kind: string) => {
    const grant = upgrades.find((g) => g.capability === kind);
    if (!grant) throw new Error('Missing equipment');
    await record(grant.discovery);
    await expect(page.locator('.hud-notifications')).toContainText(grant.notification);
  };
  await earn('dive_light');
  await expect.poll(draw, { timeout: 15000 }).toEqual(['lamp-housing']);
  await earn('dive_depth');
  await earn('signal_range');
  await expect.poll(draw).toEqual(['lamp-housing', 'reserve-cell']);
  await page.keyboard.down('f');
  await expect.poll(draw).toEqual(['receiver-winding']);
  await page.keyboard.up('f');
  await page.evaluate(() =>
    (window as Host).__BTK__?.persistence.load('main_slot_2' as SaveSlotId),
  );
  await expect.poll(draw).toEqual([]);
  await expect(page.locator('.survey-gear')).toBeHidden();
});

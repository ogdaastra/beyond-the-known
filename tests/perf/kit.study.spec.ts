import { expect, test } from '@playwright/test';
import type { ThreeRenderService } from '../../src/rendering';

type Host = Window & { __BTK__?: { render: ThreeRenderService } };

test('the default kit draws each hand and the suit once with their own cameras', async ({
  page,
}) => {
  await page.setViewportSize({ width: 800, height: 450 });
  await page.goto('/?debug');
  await page.waitForFunction(
    () => {
      const render = (window as Host).__BTK__?.render;
      return (
        render?.view.scene.getObjectByName('first-person-hands') &&
        render.scene.getObjectByName('suit') &&
        render.scene.getObjectByName('coast-cloud') &&
        render.scene.getObjectsByProperty('name', 'basin-outcrops').length === 4
      );
    },
    undefined,
    { timeout: 30_000 },
  );
  // Observe actual submissions. A visible node with an empty GLB placeholder
  // or a body in the foreground pass must not satisfy the check.
  const draws = () =>
    page.evaluate(() => {
      const service = (window as Host).__BTK__?.render;
      if (!service) throw new Error('Missing renderer');
      const { scene, camera, view } = service;
      const calls: string[] = [];
      const restore: (() => void)[] = [];
      for (const root of [scene, view.scene]) {
        root.traverse((part) => {
          if (
            ![
              'open-glove',
              'grip',
              'held-scanner',
              'held-receiver',
              'suit',
              'leg',
              'view-scale-reference',
            ].includes(part.name)
          )
            return;
          const previous = part.onAfterRender;
          part.onAfterRender = function (...args) {
            previous.apply(this, args);
            const [, , eye, geometry] = args;
            if (!geometry.attributes['position']?.count) return;
            const pass = eye === camera ? 'world' : eye === view.camera ? 'view' : 'unknown';
            calls.push(pass + '/' + part.name);
          };
          restore.push(() => {
            part.onAfterRender = previous;
          });
        });
      }
      try {
        service.render();
        return calls.sort();
      } finally {
        for (const reset of restore) reset();
      }
    });
  const hands = ['view/grip', 'view/held-scanner', 'view/open-glove'];
  await expect.poll(draws, { timeout: 15_000 }).toEqual(hands);
  await page.keyboard.press('F3');
  const image = process.env['KIT_IMAGE'];
  if (image) await page.screenshot({ path: image, type: 'jpeg', quality: 88 });
  await page.locator('#game-canvas').click();
  await page.waitForFunction(() => document.pointerLockElement !== null);
  await page.evaluate(async () => {
    for (let i = 0; i < 3; i++)
      await new Promise<number>((resolve) => requestAnimationFrame(resolve));
    document.dispatchEvent(new MouseEvent('mousemove', { movementY: 770 }));
  });
  await expect
    .poll(draws, { timeout: 15_000 })
    .toEqual([...hands, 'world/leg', 'world/leg', 'world/suit']);
});

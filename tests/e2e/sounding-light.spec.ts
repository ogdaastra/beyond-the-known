import { drawLess, enter } from './field';
import { expect, test, type Page } from './play';
import type { GameServices, Vec3 } from '../../src/contracts';

type Host = Window & {
  __BTK__?: GameServices & { readonly survival?: { step: () => void } };
};

/** Every mesh of the light that is on show now, by the level that it belongs to. */
const shown = (page: Page) =>
  page.evaluate(() => {
    const found: Record<string, string[]> = {};
    const { scene } = (window as Host).__BTK__?.render ?? {};
    for (const group of scene?.children ?? [])
      if (/^sounding-(fall|wood|kilns|still)$/.test(group.name) && group.visible)
        found[group.name] = group.children.map(({ name }) => name);
    return found;
  });

const stands: readonly (readonly [string, Vec3, string])[] = [
  ['sounding-fall', [60, -405, -520], 'sounding-spar'],
  ['sounding-wood', [-190, -532, -600], 'sounding-seeds'],
  ['sounding-kilns', [-430, -640, -560], 'sounding-embers'],
  ['sounding-still', [-190, -735, -575], 'sounding-ooze'],
];

test('every level has its own light, and only while somebody is there', async ({ page }) => {
  const broken: string[] = [];
  page.on('console', (message) => {
    if (/WebGLProgram|Shader Error/i.test(message.text())) broken.push(message.text());
  });
  await page.setViewportSize({ width: 480, height: 270 });
  await enter(page);
  await drawLess(page);
  await page.evaluate(() => {
    // Nobody can breathe for long down there, and this is not about that.
    const survival = (window as Host).__BTK__?.survival;
    if (survival) survival.step = () => undefined;
  });
  expect(await shown(page)).toEqual({});
  for (const [level, stand, own] of stands) {
    await page.evaluate((position) => {
      (window as Host).__BTK__?.bus.emit('debug:teleport-requested', { position });
    }, stand);
    await expect.poll(async () => Object.keys(await shown(page))).toEqual([level]);
    const meshes = (await shown(page))[level] ?? [];
    expect(meshes).toContain(own);
    // A level may add 40 draws, and the plants and animals want most of those.
    expect(meshes.length, level).toBeLessThan(20);
  }
  expect(broken).toEqual([]);
});

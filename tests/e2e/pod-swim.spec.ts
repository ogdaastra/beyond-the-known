import { expect, test, type Page } from '@playwright/test';
import type { InstancedMesh } from 'three';
import { enter, prompt, type Host } from './field';

const positions = (page: Page) =>
  page.evaluate(() => {
    const scene = (window as Host).__BTK__?.render.scene;
    const body = scene?.getObjectByName('mantle-close') as InstancedMesh | undefined;
    if (!body?.parent?.visible || !body.parent.parent?.visible || body.count !== 3)
      throw new Error('Lost the group');
    const matrix = body.matrixWorld.clone();
    return Array.from({ length: body.count }, (_, i) => {
      body.getMatrixAt(i, matrix);
      return body.position
        .clone()
        .setFromMatrixPosition(matrix)
        .applyMatrix4(body.matrixWorld)
        .toArray();
    });
  });

test('swim in from the channel, scan a moving animal, see the group settle, and reload', async ({
  page,
}) => {
  test.setTimeout(360000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (line) => {
    if (line.type() === 'error' && line.text().includes('Shader Error')) errors.push(line.text());
  });
  await page.setViewportSize({ width: 480, height: 270 });
  await enter(page);
  const id = await page.evaluate(() => {
    const g = (window as Host).__BTK__;
    const id = g?.content.bundle.creatures.find(
      (c) => c.id === 'ruins_phase_drifter',
    )?.scanDiscovery;
    if (!g || !id) throw new Error('No scan defined');
    g.render.setQuality('low');
    // Skip the land journey. No equipment, discoveries or progress granted.
    g.bus.emit('debug:teleport-requested', { position: [0, -16.5, -194] });
    return id;
  });
  await page.waitForFunction((id) => {
    const render = (window as Host).__BTK__?.render;
    return render && render.camera.position.z < -193 && render.scene.getObjectByName(id)?.visible;
  }, id);
  await page.evaluate(() => {
    const r = (window as Host).__BTK__?.render.camera.rotation;
    if (!r) throw new Error('Missing camera');
    document.dispatchEvent(
      new MouseEvent('mousemove', {
        movementX: Math.round(r.y / 0.002),
        movementY: Math.round(r.x / 0.002),
      }),
    );
  });
  await page.keyboard.down('w');
  try {
    await page.waitForFunction(
      () => ((window as Host).__BTK__?.render.camera.position.z ?? 0) < -200,
    );
  } finally {
    await page.keyboard.up('w');
  }
  // The first visible shell must stay in focus through an ordinary scan hold.
  await page.evaluate((id) => {
    const g = (window as Host).__BTK__;
    if (!g) throw new Error('Missing game');
    const { camera, scene } = g.render;
    const { position: p, rotation: r } = camera;
    const target = scene.getObjectByName(id)?.position;
    if (!target) throw new Error('Missing swimmer');
    const x = target.x - p.x,
      y = target.y - p.y,
      z = target.z - p.z;
    document.dispatchEvent(
      new MouseEvent('mousemove', {
        movementX: Math.round((r.y - Math.atan2(-x, -z)) / 0.002),
        movementY: Math.round((r.x - Math.atan2(y, Math.hypot(x, z))) / 0.002),
      }),
    );
    g.bus.on('scanner:scan-completed', ({ discovery }) => {
      if (discovery === id) document.body.dataset['scanned'] = String(g.clock.elapsed);
    });
    g.bus.on('save:completed', ({ reason }) => {
      if (reason === 'checkpoint' && document.body.dataset['scanned'])
        document.body.dataset['kept'] = 'yes';
    });
  }, id);
  await expect(prompt(page)).toContainText('scan', { timeout: 15000 });
  await page.keyboard.down('q');
  try {
    await page.waitForFunction(() => document.body.dataset['scanned']);
  } finally {
    await page.keyboard.up('q');
  }
  const afterScan = (seconds: number) =>
    page.waitForFunction((seconds) => {
      const now = (window as Host).__BTK__?.clock.elapsed ?? 0;
      return now - Number(document.body.dataset['scanned']) >= seconds;
    }, seconds);
  await afterScan(1);
  const resting = await positions(page);
  const moved = async () =>
    (await positions(page)).map(([x, y, z], i) => {
      const at = resting[i];
      if (!at) throw new Error('Missing member');
      return Math.hypot(x - at[0], y - at[1], z - at[2]);
    });
  await afterScan(2.25);
  expect(Math.max(...(await moved()))).toBeLessThan(0.01);
  await afterScan(6);
  expect(Math.min(...(await moved()))).toBeGreaterThan(0.4);
  await expect(page.locator('body')).toHaveAttribute('data-kept', 'yes');
  await page.reload();
  await page.waitForFunction((id) => {
    const g = (window as Host).__BTK__;
    return (
      g?.render.scene.getObjectByName(id)?.visible &&
      g.discovery.recordedDiscoveries().filter((record) => record.discovery === id).length === 1
    );
  }, id);
  expect(errors).toEqual([]);
});

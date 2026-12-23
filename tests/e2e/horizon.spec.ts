import { expect, test } from './play';
import type { BufferGeometry } from 'three';
import type { GameServices } from '../../src/contracts';
type Host = Window & { __BTK__?: GameServices };

// Reads the picture, so it needs one.
test.use({ picture: true });

test('both profiles clear the upper rim and leave a third of the horizon open', async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/?debug');
  await page.waitForFunction(() => {
    const world = (window as Host).__BTK__?.world;
    return world && [-1, 1].every((x) => [-1, 1].every((z) => world.heightAt(x, z) !== null));
  });
  await page.waitForFunction(() =>
    Boolean((window as Host).__BTK__?.render.scene.getObjectByName('summit-rock-0')),
  );
  const profiles = await page.evaluate(async () => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('No game');
    game.clock.setPaused(true);
    const {
      world,
      render: { scene, camera },
    } = game;
    const rock = scene.getObjectByName('summit-rock-0');
    if (!rock) throw new Error('Missing peak');
    const drawn = rock.onAfterRender.bind(rock);
    await new Promise<void>((resolve) => {
      rock.onAfterRender = (...args) => {
        drawn(...args);
        rock.onAfterRender = drawn;
        resolve();
      };
    });
    const floor = (x: number, z: number) => {
      const y = world.heightAt(x, z);
      if (y === null) throw new Error('Missing survey');
      return y;
    };
    const eye = camera.position.clone().set(16, floor(16, -80) + 1.55, -80);
    const results = [];
    const spawn = camera.matrixWorld.clone();
    let width = 0,
      height = 0;
    for (const obj of scene.children.filter((o) => o.name.startsWith('basin-horizon-'))) {
      const points = (obj as typeof obj & { geometry: BufferGeometry }).geometry.getAttribute(
        'position',
      );
      const vertex = eye.clone(),
        peak = eye.clone();
      obj.updateMatrixWorld();
      let closest = 180;
      for (let i = 0; i < points.count; i++) {
        vertex.fromBufferAttribute(points, i).applyMatrix4(obj.matrixWorld);
        if (vertex.y > peak.y) peak.copy(vertex);
        closest = Math.min(
          closest,
          (Math.abs(Math.atan2(vertex.x - eye.x, eye.z - vertex.z)) * 180) / Math.PI,
        );
      }
      // Trace from both outlooks to the actual highest vertex, stopping at
      // the edge of the basin. The two meshes live beyond the tile ring.
      let clearance = Infinity;
      for (const origin of [eye, eye.clone().set(64, floor(64, 64) + 1.55, 64)]) {
        const steps = Math.ceil(origin.distanceTo(peak) * 4);
        for (let i = 0; i < steps; i++) {
          vertex.lerpVectors(origin, peak, i / steps);
          if (Math.max(Math.abs(vertex.x), Math.abs(vertex.z)) >= 128) break;
          clearance = Math.min(clearance, vertex.y - floor(vertex.x, vertex.z));
        }
      }
      const before = scene.onBeforeRender.bind(scene),
        after = scene.onAfterRender.bind(scene);
      const read = (atSpawn = false) =>
        new Promise<Uint8Array>((resolve) => {
          scene.onBeforeRender = () => {
            if (atSpawn) {
              camera.position.setFromMatrixPosition(spawn);
              camera.quaternion.setFromRotationMatrix(spawn);
            } else {
              camera.position.copy(eye);
              camera.lookAt(peak);
            }
            camera.updateMatrixWorld();
          };
          scene.onAfterRender = (renderer) => {
            const gl = renderer.getContext();
            const w = gl.drawingBufferWidth,
              h = gl.drawingBufferHeight;
            width = w;
            height = h;
            const pixels = new Uint8Array(w * h * 4);
            gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
            resolve(pixels);
          };
        });
      try {
        const visible = await read();
        obj.visible = false;
        const hidden = await read();
        let pixels = 0;
        for (let i = 0; i < hidden.length; i += 4)
          if (Math.abs((visible[i] ?? 0) - (hidden[i] ?? 0)) > 8) pixels++;
        // From spawn each profile must have daylight between high tips.
        // Count distinct spans on the same scanline above the near ridge.
        let spans = 0;
        const west = obj.name === 'basin-horizon-fins';
        const sky = await read(true);
        obj.visible = true;
        const framed = await read(true);
        for (let y = Math.floor(height * (west ? 0.65 : 0.78)); y < Math.floor(height); y++) {
          let count = 0,
            run = 0;
          for (let x = west ? 0 : Math.floor(width * 0.7); x < (west ? width * 0.3 : width); x++) {
            const i = 4 * (y * width + x);
            run = Math.abs((framed[i] ?? 0) - (sky[i] ?? 0)) > 8 ? run + 1 : 0;
            if (run === 3) count++;
          }
          spans = Math.max(spans, count);
        }
        results.push({ clearance, closest, pixels, spans });
      } finally {
        obj.visible = true;
        scene.onBeforeRender = before;
        scene.onAfterRender = after;
      }
    }
    return results;
  });
  expect(profiles).toHaveLength(2);
  expect(Math.min(...profiles.map((p) => p.spans))).toBeGreaterThanOrEqual(2);
  for (const { clearance, closest, pixels } of profiles) {
    expect(clearance).toBeGreaterThan(0.1);
    expect(closest).toBeGreaterThan(60);
    expect(pixels).toBeGreaterThan(100);
  }
});

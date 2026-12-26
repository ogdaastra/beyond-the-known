import { Scene, Vector3, Vector4, type Points } from 'three';
import { expect, it } from 'vitest';
import { createSeaDrift, thickness } from './sea-drift';
import { createSeaLight } from './sea-light';

function setup() {
  const scene = new Scene();
  const light = createSeaLight();
  const drift = createSeaDrift(scene, light);
  const points = scene.getObjectByName('sea-drift') as Points;
  return { scene, light, drift, points };
}

it('fills the water round a diver and nothing above it', () => {
  const { scene, light, drift, points } = setup();
  drift.setQuality('low');
  const few = points.geometry.drawRange.count;
  drift.setQuality('high');
  expect(points.geometry.drawRange.count).toBeGreaterThan(few);
  drift.update(new Vector3(), 0.1, 1080, 0.4, false);
  expect(points.visible).toBe(false);
  light.uniforms.seaEyeDepth.value = 4;
  drift.update(new Vector3(), 0.1, 1080, 0.4, false);
  expect(points.visible).toBe(true);
  drift.dispose();
  expect(scene.getObjectByName('sea-drift')).toBeUndefined();
  light.dispose();
});

it('is roused by a diver who moves, and settles again', () => {
  const { light, drift } = setup();
  light.uniforms.seaEyeDepth.value = 4;
  const eye = new Vector3();
  const swim = (speed: number, seconds: number) => {
    for (let t = 0; t < seconds; t += 0.05) {
      eye.x += speed * 0.05;
      drift.update(eye, 0.05, 1080, 0.4, false);
    }
    return drift.uniforms.stir.value;
  };
  expect(swim(0, 1)).toBe(0);
  const roused = swim(4, 2);
  expect(roused).toBeGreaterThan(0.8);
  expect(swim(0, 6)).toBeLessThan(0.1);
  light.dispose();
});

it('shows the beam of whichever lamp is lit', () => {
  const { light, drift } = setup();
  drift.setLamp({
    position: [1, -8, 2],
    direction: [0, 0, -1],
    metres: 34,
    angle: 0.5,
    power: 1.2,
  });
  const { seaLampAt, seaLampAlong, seaLampPower } = light.uniforms;
  expect(seaLampAt.value.toArray()).toEqual([1, -8, 2, 34]);
  expect(seaLampAlong.value.toArray()).toEqual([0, 0, -1, Math.cos(0.5)]);
  expect(seaLampPower.value).toBe(1.2);
  drift.setLamp(null);
  expect(seaLampPower.value).toBe(0);
  light.dispose();
});

it('keeps out of the nearest dry rooms, however they are turned', () => {
  const { light, drift } = setup();
  const room = (x: number, turn: number) => ({ at: [x, -10, 0], half: [2, 1.4, 5], turn }) as const;
  drift.setRooms([room(400, 0), room(9, 0), room(0, Math.PI / 2)], new Vector3(0, -10, 0));
  const { rooms, roomCount } = drift.uniforms;
  expect(roomCount.value).toBe(2);
  const inside = (i: number, x: number, y: number, z: number) => {
    const p = new Vector4(x, y, z, 1).applyMatrix4(rooms.value[i] as never);
    return Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) < 1;
  };
  // The nearest comes first. It is turned, so its long side runs along X.
  expect(inside(0, 4.5, -10, 0)).toBe(true);
  expect(inside(0, 0, -10, 4.5)).toBe(false);
  expect(inside(0, 0, -8, 0)).toBe(false);
  expect(inside(1, 9, -10, 4.5)).toBe(true);
  drift.setRooms([], new Vector3());
  expect(roomCount.value).toBe(0);
  light.dispose();
});

it('hangs in uneven banks that go on past the sides of the cube', () => {
  const { light, drift, points } = setup();
  const place = points.geometry.getAttribute('position');
  // Counted in rooms of 4 m. Spread evenly, all 216 of them would hold about 42.
  const rooms = new Array<number>(216).fill(0);
  for (let i = 0; i < place.count; i++) {
    const [x, y, z] = [place.getX(i), place.getY(i), place.getZ(i)].map((v) => Math.floor(v / 4));
    const room = (x ?? 0) * 36 + (y ?? 0) * 6 + (z ?? 0);
    rooms[room] = (rooms[room] ?? 0) + 1;
  }
  rooms.sort((a, b) => a - b);
  expect(rooms[21]).toBeLessThan(25);
  expect(rooms[194]).toBeGreaterThan(65);
  expect(rooms[0]).toBeGreaterThan(0);
  expect(thickness(0, 7, 11)).toBeCloseTo(thickness(24, 7, 11));
  expect(thickness(5, 0, 11)).toBeCloseTo(thickness(5, 24, 11));
  expect(thickness(5, 7, 0)).toBeCloseTo(thickness(5, 7, 24));
  drift.dispose();
  light.dispose();
});

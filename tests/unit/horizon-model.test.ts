import type { BufferGeometry, Object3D } from 'three';
import { Quaternion, Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  ZONES,
  horizonParts,
  releaseHorizon,
  type Moving,
} from '../../src/expedition/horizon-model';
import { STAGES, fixtures } from '../../src/expedition/horizon-plan';
import { HorizonPaint, HorizonView, type HorizonFrame } from '../../src/expedition/horizon-view';

/** Triangles that she may be made of, outside and altogether. */
const [OUTSIDE, ALTOGETHER] = [160_000, 350_000];
/** How near to the place of a fixture there has to be some of it, in metres. */
const REACH = 0.2;

const triangles = (geometry: BufferGeometry) =>
  (geometry.index?.count ?? geometry.getAttribute('position').count) / 3;
const sum = (pieces: readonly BufferGeometry[]) =>
  pieces.reduce((all, piece) => all + triangles(piece), 0);
const sound = (geometry: BufferGeometry) =>
  Object.values(geometry.attributes).every(({ array }) =>
    array.every((value) => Number.isFinite(value)),
  );
/** Triangles of what is part of every ship, without the modules that somebody may bolt on. */
const standard = ({ geometry, parts }: Moving) => {
  const bones = geometry.getAttribute('skinIndex');
  let count = 0;
  for (let i = 0; i < bones.count; i += 3)
    if (!parts[bones.getX(i)]?.name.startsWith('itm_')) count++;
  return count;
};

/** Every corner of what is there, in her own frame. What moves is taken where it rests. */
function* corners(): Generator<readonly [number, number, number]> {
  const parts = horizonParts();
  const loose = [parts.shell, parts.works, parts.faces];
  const moving: Moving[] = [parts.rig];
  for (const zone of ZONES) {
    const room = parts.room(zone);
    loose.push(room.works, room.home);
    moving.push(room.moving);
  }
  for (const geometry of loose) {
    if (!geometry.hasAttribute('position')) continue;
    const at = geometry.getAttribute('position');
    for (let i = 0; i < at.count; i++) yield [at.getX(i), at.getY(i), at.getZ(i)];
  }
  for (const { geometry, parts: limbs } of moving) {
    const at = geometry.getAttribute('position');
    const bones = geometry.getAttribute('skinIndex');
    for (let i = 0; i < at.count; i++) {
      const [x, y, z] = limbs[bones.getX(i)]?.at ?? [0, 0, 0];
      yield [at.getX(i) + x, at.getY(i) + y, at.getZ(i) + z];
    }
  }
}

/** Something to draw the screens on, which takes every stroke and shows none. */
const paper: unknown = new Proxy(
  {},
  {
    get: (_all, name) =>
      name === 'measureText' ? () => ({ width: 10 }) : () => ({ addColorStop: () => undefined }),
    set: () => true,
  },
);
beforeAll(() => {
  vi.stubGlobal('document', {
    createElement: () => ({ width: 0, height: 0, getContext: () => paper }),
  });
});
afterAll(() => {
  releaseHorizon();
  vi.unstubAllGlobals();
});

// All of her is made here, which takes some seconds on a busy machine.
describe('the Horizon to look at', { timeout: 30_000 }, () => {
  it('brings something with every stage, and nothing of it is broken', () => {
    const parts = horizonParts();
    for (const name of STAGES) {
      const pieces = parts.stage(name).filter((piece) => piece.hasAttribute('position'));
      expect(sum(pieces), name).toBeGreaterThan(1000);
      for (const piece of pieces) expect(sound(piece), name).toBe(true);
    }
    for (const piece of [parts.whole, parts.frame, parts.glass, parts.wetted])
      expect(sound(piece)).toBe(true);
  });

  it('is not made of more than can be drawn', () => {
    const parts = horizonParts();
    const outside = sum([parts.shell, parts.works, parts.glass, parts.lamps, parts.rig.geometry]);
    const inside = ZONES.flatMap((zone) => {
      const { works, home, moving } = parts.room(zone);
      return [works, home, moving.geometry].filter((piece) => piece.hasAttribute('position'));
    });
    expect(outside).toBeLessThan(OUTSIDE);
    expect(
      outside + sum(inside) - triangles(parts.rig.geometry) + standard(parts.rig),
    ).toBeLessThan(ALTOGETHER);
  });

  it('has something at every place where a hand can be put to use', () => {
    const far = new Map(fixtures.map(({ name }) => [name, Infinity]));
    for (const corner of corners())
      for (const { name, at, half } of fixtures) {
        let square = 0;
        for (let i = 0; i < 3; i++)
          square += Math.max(0, Math.abs((corner[i] ?? 0) - (at[i] ?? 0)) - (half[i] ?? 0)) ** 2;
        if (square < (far.get(name) ?? 0)) far.set(name, square);
      }
    for (const [name, square] of far) expect(Math.sqrt(square), name).toBeLessThan(REACH);
  });

  it('runs, dives, stops and goes away again without anything left in the world', () => {
    const world = new Set<Object3D>();
    const paint = new HorizonPaint();
    const view = new HorizonView(
      {
        add: (object: Object3D) => void world.add(object),
        remove: (object: Object3D) => void world.delete(object),
      },
      paint,
    );
    const frame: HorizonFrame = {
      power: { drive: true, pumps: true, house: true, bay: true },
      stopped: 0,
      flat: false,
      lights: true,
      screws: [2, 2],
      thrust: [0.5, -0.5],
      rudder: 0.4,
      planes: -0.3,
      throttle: 0.8,
      load: 0.7,
      quiet: false,
      tanks: 0.4,
      venting: 1,
      blowing: 0,
      speed: 7,
      depth: 0,
      under: 3,
      anchor: { chain: 8, lead: new Vector3(0.5, -7, -1) },
      doors: {
        saloon: 1,
        passage: 0.5,
        bay: 0.05,
        engines: 0,
        workshop: 1,
        stores: 0,
        quarters: 1,
        laboratory: 0,
      },
      hatch: 1,
      pool: 0.5,
      clamps: 0.5,
      driven: 'deck',
      arm: { busy: 0.5, along: 0.1, up: 0.3 },
      inside: false,
      leaks: [1, 0, 0, 0, 0, 0.5],
      bilge: 0.2,
      harm: 0.4,
      alarm: true,
      plumb: new Vector3(0.1, -1, 0.05),
      daylight: 0.4,
      far: 20,
      still: false,
      readings: null,
    };
    for (let stages = 0; stages <= STAGES.length; stages++) {
      view.build(stages, stages < STAGES.length ? 0.5 : 0);
      for (let i = 0; i < 8; i++) {
        view.pose(new Vector3(0, stages - 5, -i), new Quaternion());
        view.update(1 / 30, { ...frame, inside: i > 5, far: i > 5 ? 0 : 20 });
      }
    }
    view.update(0, { ...frame, stopped: 1, still: true, driven: null, anchor: null });
    view.root.updateMatrixWorld(true);
    view.root.traverse((one) => {
      expect(one.matrixWorld.elements.every(Number.isFinite), one.name).toBe(true);
    });
    expect(world.size).toBeGreaterThan(0);
    view.dispose();
    paint.dispose();
    expect(world.size).toBe(0);
  });
});

import {
  InstancedMesh,
  Matrix4,
  PerspectiveCamera,
  Vector3,
  type Material,
  type Object3D,
} from 'three';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ColliderDesc, GameServices, Vec3 } from '../contracts';
import { kinds } from './kinds';
import { fewer, type Drawn, type Fewer } from '../core/fewer';
import * as later from '../core/fewer-later';
import { frameBegan } from '../core/rest';
import { Scenery, type Built } from './scenery';

// Growth takes as long as it is given. With the clock stopped, all of it comes up at once.
beforeEach(() => {
  vi.spyOn(performance, 'now').mockReturnValue(0);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** Wet ground far enough below the sea for its boulders, with nothing built on it yet. */
function mount(preset: 'low' | 'medium' | 'high') {
  const solids = new Map<number, ColliderDesc>();
  const drawn: Object3D[] = [];
  const built: Built[] = [];
  let next = 0;
  const camera = new PerspectiveCamera(70, 1, 0.1, 1000);
  camera.position.set(0, -12, -140);
  const heightAt = (x: number, z: number) => -14 + Math.sin(x / 5) * 0.4 + Math.cos(z / 6) * 0.4;
  const services = {
    render: {
      camera,
      quality: { preset },
      add: (mesh: Object3D) => drawn.push(mesh),
      remove: () => undefined,
    },
    bus: { on: () => () => undefined },
    content: { bundle: { creatures: [] } },
    clock: { paused: false },
    world: {
      spawnPoint: () => [0, -14, -140],
      heightAt,
      // Only where these tests go. Planting the rest of the world would take most of their time.
      groundAt: (x: number, z: number) =>
        Math.abs(x) > 80 || z < -220 || z > -40
          ? null
          : { y: heightAt(x, z), up: 0.99, toward: [0, 0], kind: 'rock', damp: 0.5, open: 1 },
    },
    physics: {
      // The ground is there to stand on, and nothing is over it.
      raycast: (_from: Vec3, [, along]: Vec3, _far: number, groups: readonly string[]) =>
        along < 0 && groups.includes('terrain') ? { distance: 1 } : null,
      addCollider: (desc: ColliderDesc) => {
        solids.set(next, desc);
        return { id: next++ };
      },
      removeCollider: ({ id }: { id: number }) => solids.delete(id),
    },
  } as unknown as GameServices;
  const scenery = new Scenery({ open: [], built: () => built, still: () => true });
  scenery.init(services);
  return { scenery, solids, drawn, built, camera };
}

/** Where anything large enough to be solid is drawn now. */
function standing(drawn: readonly Object3D[]): string[] {
  const at: string[] = [];
  const matrix = new Matrix4();
  for (const mesh of drawn) {
    if (!(mesh instanceof InstancedMesh)) continue;
    if (
      !kinds.some(
        ({ name, shell }) => shell && mesh.name.replace(/-far$/, '') === `scenery-${name}`,
      )
    )
      continue;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      at.push(`${matrix.elements[12].toFixed(1)},${matrix.elements[14].toFixed(1)}`);
    }
  }
  return at;
}

const place = ({ position: [x, , z] }: ColliderDesc) =>
  `${Math.fround(x).toFixed(1)},${Math.fround(z).toFixed(1)}`;

it.each(['low', 'medium', 'high'] as const)(
  'never leaves a stone solid but unseen on %s',
  (preset) => {
    const { scenery, solids, drawn, camera } = mount(preset);
    let met = 0;
    for (let x = -60; x <= 60; x += 20)
      for (let z = -200; z <= -60; z += 20) {
        camera.position.set(x, -12, z);
        // Nothing behind the back is drawn, so look all the way round.
        const seen = new Set<string>();
        for (const heading of [0, 1, 2, 3]) {
          camera.rotation.y = (heading * Math.PI) / 2;
          scenery.update(0);
          for (const spot of standing(drawn)) seen.add(spot);
        }
        const near = [...solids.values()].filter(
          ({ position }) => Math.hypot(position[0] - x, position[2] - z) < 11,
        );
        met += near.length;
        expect(near.map(place).filter((spot) => !seen.has(spot))).toEqual([]);
      }
    expect(met).toBeGreaterThan(50);
    scenery.dispose();
    expect(solids.size).toBe(0);
  },
  30_000,
);

it('takes the solid part of a stone away with it when a room stands there, and brings it back', () => {
  const { scenery, solids, drawn, built, camera } = mount('high');
  scenery.update(0);
  const before = [...solids.values()].map(place);
  const stone = [...solids.values()].sort(
    (a, b) =>
      Math.hypot(a.position[0] - camera.position.x, a.position[2] - camera.position.z) -
      Math.hypot(b.position[0] - camera.position.x, b.position[2] - camera.position.z),
  )[0];
  if (!stone) throw new Error('No stone');
  built.push({ position: stone.position, size: 3 });
  scenery.update(0);
  expect([...solids.values()].map(place)).not.toContain(place(stone));
  expect(standing(drawn)).not.toContain(place(stone));
  built.pop();
  scenery.update(0);
  expect([...solids.values()].map(place)).toEqual(expect.arrayContaining(before));
  scenery.dispose();
});

it('makes the stones at hand solid at once, and those further off a few at a time', () => {
  const { scenery, solids, camera } = mount('high');
  for (let i = 0; i < 5; i++) scenery.update(0);
  const [x, z] = [camera.position.x, camera.position.z];
  const far = (one: ColliderDesc) => Math.hypot(one.position[0] - x, one.position[2] - z);
  const all = [...solids.values()];
  // Away and back again, on a computer where each look at the clock is a millisecond later.
  camera.position.set(x, -12, z + 400);
  scenery.update(0);
  expect(solids.size).toBe(0);
  let now = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => now++);
  camera.position.set(x, -12, z);
  scenery.update(0);
  const first = [...solids.values()];
  expect(first.length).toBeLessThan(all.length);
  expect(first.filter((one) => far(one) < 15)).toHaveLength(
    all.filter((one) => far(one) < 15).length,
  );
  for (let i = 0; i < all.length; i++) scenery.update(0);
  expect(solids.size).toBe(all.length);
  scenery.dispose();
});

it('lets no leaf of the kelp reach into a room that somebody lives in', () => {
  const { scenery, drawn, built, camera } = mount('high');
  const matrix = new Matrix4();
  const spot = new Vector3();
  const stems = () => {
    const at: Matrix4[] = [];
    for (const mesh of drawn) {
      if (!(mesh instanceof InstancedMesh) || !/^scenery-kelp(-far)?$/.test(mesh.name)) continue;
      for (let i = 0; i < mesh.count; i++) at.push((mesh.getMatrixAt(i, matrix), matrix.clone()));
    }
    return at;
  };
  const form = kinds
    .find(({ name }) => name === 'kelp')
    ?.form(false)
    .getAttribute('position');
  if (!form) throw new Error('No kelp');
  /** Leaves in a room four metres wide, at any height that it can stand at. */
  const within = ([x, , z]: Vec3) => {
    let count = 0;
    for (const stem of stems())
      for (let i = 0; i < form.count; i++) {
        spot.fromBufferAttribute(form, i).applyMatrix4(stem);
        const low = spot.y - stem.elements[13] < 6;
        if (low && Math.max(Math.abs(spot.x - x), Math.abs(spot.z - z)) < 2) count++;
      }
    return count;
  };
  scenery.update(0);
  const near = stems().sort(
    (a, b) =>
      Math.hypot(a.elements[12] - camera.position.x, a.elements[14] - camera.position.z) -
      Math.hypot(b.elements[12] - camera.position.x, b.elements[14] - camera.position.z),
  )[0];
  if (!near) throw new Error('No kelp here');
  const at: Vec3 = [near.elements[12], -14, near.elements[14]];
  expect(within(at)).toBeGreaterThan(0);
  built.push({ position: at, size: 2, lived: true });
  scenery.update(0);
  expect(stems().length).toBeGreaterThan(0);
  expect(within(at)).toBe(0);
  scenery.dispose();
});

it('plants what is far off between two frames, and in the frame only if there was no time for that', () => {
  let moment: (() => void) | undefined;
  const cancel = vi.fn();
  vi.stubGlobal('setTimeout', (work: () => void) => {
    moment = work;
    return 7;
  });
  vi.stubGlobal('clearTimeout', cancel);
  // Every frame of the last while took 22 ms.
  const now = performance.now();
  for (let i = 12; i >= 0; i--) frameBegan(now - 22 * i);
  /** The time after a frame, with so much left of it. */
  const rest = (left: number) => {
    const work = moment;
    let time = now + 20.5 - left;
    // Each look at the clock is a little later than the last one.
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => (time += 0.05));
    work?.();
    clock.mockRestore();
  };
  const { scenery } = mount('low');
  const planted = () => scenery.plots.filter(({ grown }) => grown).length;
  /** One frame, and how many squares were planted in it. */
  const frame = () => {
    const before = planted();
    scenery.update(0);
    return planted() - before;
  };
  // What is close by never waits.
  while (!moment) expect(frame()).toBeGreaterThan(0);
  expect(frame()).toBeGreaterThan(0);
  const before = planted();
  rest(0.5);
  expect(planted()).toBe(before);
  // Shapes to bump into may come first.
  for (let i = 0; i < 50 && planted() === before; i++) rest(8);
  expect(planted()).toBeGreaterThan(before);
  expect(frame()).toBe(0);
  // A large square may take more than one frame.
  let more = 0;
  for (let i = 0; i < 50 && !more; i++) more = frame();
  expect(more).toBeGreaterThan(0);
  scenery.dispose();
  expect(cancel).toHaveBeenCalledWith(7);
});

it('draws what is nearest first, so that it hides the rest before that is painted', () => {
  const { scenery, drawn, camera } = mount('high');
  scenery.update(0);
  let compared = 0;
  const matrix = new Matrix4();
  for (const mesh of drawn) {
    if (!(mesh instanceof InstancedMesh) || !/^scenery-/.test(mesh.name)) continue;
    if (mesh.name.endsWith('-far') || ((mesh as InstancedMesh).material as Material).transparent)
      continue;
    let last = 0;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      const { elements: e } = matrix;
      const far = Math.hypot(e[12] - camera.position.x, e[14] - camera.position.z);
      expect(far).toBeGreaterThanOrEqual(last - 1e-3);
      last = far;
      compared++;
    }
  }
  expect(compared).toBeGreaterThan(50);
  scenery.dispose();
});

it('grows on something that was built, with what lives about it, and lets go of it again', () => {
  const { scenery, drawn, camera } = mount('high');
  const at: Vec3 = [camera.position.x, -12, camera.position.z - 6];
  expect(scenery.neighbours(at)).toBeNull();
  // It is in no hurry to draw what changes this slowly.
  const settle = () => {
    for (let i = 0; i < 100; i++) scenery.update(0);
  };
  settle();
  const about = scenery.neighbours(at);
  const [name, count = 0] = [...(about ?? [])].sort((a, b) => b[1] - a[1])[0] ?? [];
  if (!name) throw new Error('Nothing grows there');
  expect(count).toBeGreaterThan(0);
  const lodger = scenery.lodger(name);
  expect(lodger?.weight).toBeGreaterThan(0);
  expect(scenery.lodger('nothing of the kind')).toBeNull();

  // How many of them there are at that very height, which none on the ground is.
  const rows = new Float32Array(
    [0, 1, 2].flatMap((i) => [...new Matrix4().makeTranslation(at[0] + i, -11.5, at[2]).elements]),
  );
  const onIt = () => {
    const matrix = new Matrix4();
    return drawn.flatMap((mesh) => {
      if (!(mesh instanceof InstancedMesh) || !mesh.name.startsWith(`scenery-${name}`)) return [];
      return [...Array(mesh.count).keys()].filter((i) => {
        mesh.getMatrixAt(i, matrix);
        return matrix.elements[13] === -11.5;
      });
    }).length;
  };
  scenery.graft('1:1', new Map([[name, rows]]), at);
  settle();
  expect(onIt()).toBe(3);
  expect(scenery.about(new Vector3(...at), 2).length).toBeGreaterThan(0);
  // It does not count as one of its own neighbours.
  expect(scenery.neighbours(at)).toEqual(about);
  scenery.graft('1:1', null, at);
  settle();
  expect(onIt()).toBe(0);
  scenery.dispose();
});

it('draws every plant once, from fewer triangles where nobody can tell', async () => {
  const asked: ((found: readonly Fewer[]) => void)[] = [];
  const shapes: (readonly [Drawn, readonly number[]])[] = [];
  vi.spyOn(later, 'fewerLater').mockImplementation((shape, errors) => {
    shapes.push([shape, errors]);
    return new Promise((done) => asked.push(done));
  });
  const { scenery, drawn, camera } = mount('high');
  const all = () => {
    const at: string[] = [];
    let triangles = 0;
    const matrix = new Matrix4();
    for (const mesh of drawn) {
      if (!(mesh instanceof InstancedMesh) || !mesh.visible) continue;
      const { geometry, name } = mesh as InstancedMesh;
      triangles += (mesh.count * (geometry.index?.count ?? 0)) / 3;
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix);
        at.push(`${name} ${matrix.elements.map((n) => n.toFixed(3)).join(' ')}`);
      }
    }
    return { at: at.sort(), triangles };
  };
  // Until everything within sight has grown.
  const settle = () => {
    for (let i = 0; i < 200; i++) scenery.update(0);
  };
  settle();
  const before = all();
  expect(asked.length).toBeGreaterThan(4);
  asked.forEach((done, i) => {
    const [shape, errors] = shapes[i] ?? [];
    done(shape && errors ? fewer(shape, errors) : []);
  });
  await Promise.resolve();
  settle();
  const after = all();
  const known = new Set(before.at);
  for (const one of after.at) expect(known.has(one)).toBe(true);
  const still = new Set(after.at);
  expect(still.size).toBe(after.at.length);
  // Fewer lie in one run, so fewer have to be drawn with it that are out of view.
  for (const one of before.at) {
    if (still.has(one)) continue;
    const [x = 0, , z = 0] = one.split(' ').slice(-4).map(Number);
    expect(Math.abs(x - camera.position.x)).toBeGreaterThan(0.7 * (camera.position.z - z));
  }
  expect(after.triangles).toBeLessThan(before.triangles * 0.85);
  scenery.dispose();
});

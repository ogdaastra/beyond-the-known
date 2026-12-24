import { Mesh, type Object3D } from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { SeaGlow, SeaPulse, Vec3 } from '../../src/contracts';
import { pastEmbers } from '../../src/rendering/deep-rooms';
import {
  chimneys,
  cracks,
  domes,
  levels,
  mountSoundingScene,
  rise,
  round,
  sandfalls,
  within,
  well,
} from '../../src/world/sounding';
import { lightOf, stands, tipOf } from '../../src/world/sounding/spars';

const { hypot, max, min } = Math;
/** Metres from a point to the nearest part of a line. */
function off([x, y, z]: Vec3, line: readonly Vec3[]): number {
  let least = Infinity;
  line.forEach(([bx, by, bz], i) => {
    const [ax, ay, az] = line[i - 1] ?? [bx, by, bz];
    const [dx, dy, dz] = [bx - ax, by - ay, bz - az];
    const t = max(
      0,
      min(1, ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz || 1)),
    );
    least = min(least, hypot(x - ax - t * dx, y - ay - t * dy, z - az - t * dz));
  });
  return least;
}
const spars = stands.flatMap(({ spars }) => spars);
const points = spars.flatMap((spar) => {
  const [x, y, z] = spar;
  const tip = tipOf(spar);
  return [0.15, 0.4, 0.7, 1].map((t): Vec3 => [
    x + (tip[0] - x) * t,
    y + (tip[1] - y) * t,
    z + (tip[2] - z) * t,
  ]);
});

function mount() {
  const shown = new Map<string, Object3D>();
  let sent: readonly SeaGlow[] = [];
  let pulse: SeaPulse | undefined;
  const removeCollider = vi.fn();
  const scene = mountSoundingScene({
    render: {
      add: (object: Object3D) => shown.set(object.name, object),
      remove: (object: Object3D) => shown.delete(object.name),
      setSeaGlows: (glows: readonly SeaGlow[], next: SeaPulse) => {
        sent = glows;
        pulse = next;
      },
    },
    physics: { addCollider: () => ({ id: 1 }), removeCollider },
    world: { heightAt: (_x: number, _z: number, below = 0) => (below < -500 ? -660 : -424) },
  } as unknown as Parameters<typeof mountSoundingScene>[0]);
  const meshes = (name: string) => {
    const found: Mesh[] = [];
    shown.get(name)?.traverse((object) => {
      if (object instanceof Mesh) found.push(object as Mesh);
    });
    return found;
  };
  return {
    scene,
    shown,
    meshes,
    removeCollider,
    visible: () => [...shown.values()].filter((each) => each.visible).map(({ name }) => name),
    at: (eye: Vec3, seconds = 3, still = false) => {
      scene.update(0.1, seconds, still, eye);
      return { glows: sent, part: pulse?.part ?? -1 };
    },
  };
}
const brightest = (glows: readonly SeaGlow[]) =>
  max(0, ...glows.map(({ colour }) => max(...colour)));

describe('crystal under the trench', () => {
  it('stands clear of everything that goes by it', () => {
    for (const point of points) {
      // The great one is as wide as a house.
      expect(off(point, round)).toBeGreaterThan(9);
      for (const { at, r } of domes)
        if (Math.abs(point[1] - at[1]) < 14)
          expect(hypot(point[0] - at[0], point[2] - at[2])).toBeGreaterThan(r);
      for (const { at, r } of sandfalls)
        expect(hypot(point[0] - at[0], point[2] - at[2])).toBeGreaterThan(r + 1);
      expect(within(point)).toBe(true);
      expect(point[1]).toBeGreaterThan(levels[0].foot);
    }
  });

  it('shines from among its own shafts', () => {
    for (const stand of stands) {
      const [x, y, z] = lightOf(stand);
      const near = stand.spars.map((spar) =>
        off([x, y, z], [[spar[0], spar[1], spar[2]], tipOf(spar)]),
      );
      expect(min(...near)).toBeLessThan(3);
    }
  });
});

describe('the light of the rooms', () => {
  it('knows which ways lead past the embers', () => {
    expect(pastEmbers(well.x, 620)).toBe(1);
    for (const pipe of rise) for (const [x] of pipe) expect(pastEmbers(x, 620)).toBe(1);
    for (const [x, z, r] of levels[2].halls) {
      expect(z).toBeLessThan(0);
      expect(pastEmbers(x + r, 620)).toBeLessThan(0.01);
    }
  });

  it('shows one level at a time, and little of it', () => {
    const { at, visible, meshes } = mount();
    const stands: readonly (readonly [Vec3, string])[] = [
      [[40, -400, -520], 'sounding-fall'],
      [[-150, -505, -600], 'sounding-wood'],
      [[-430, -630, -560], 'sounding-kilns'],
      [[-120, -720, -560], 'sounding-still'],
    ];
    for (const [eye, name] of stands) {
      at(eye);
      expect(visible().filter((each) => each !== 'sounding-warm')).toEqual([name]);
      expect(meshes(name).length).toBeGreaterThan(0);
      expect(meshes(name).length).toBeLessThan(30);
    }
    at([0, -5, 0]);
    expect(visible()).toEqual([]);
    // The hole in the trench shows what is under it, and the straight one nothing of the fires.
    at([66, -300, -474]);
    expect(visible()).toContain('sounding-fall');
    at([well.x, -620, well.z]);
    expect(visible()).toEqual(['sounding-still']);
  });

  it('brings the lights of a level up on the way in and lets go of them outside', () => {
    const { at } = mount();
    const power = (y: number) => {
      for (let i = 0; i < 40; i++) at([-430, y, -560]);
      return brightest(at([-430, y, -560]).glows);
    };
    const [edge, inside, middle] = [power(-562.5), power(-570), power(-620)] as [
      number,
      number,
      number,
    ];
    expect(edge).toBeLessThan(0.1 * middle);
    expect(inside).toBeGreaterThan(edge);
    expect(inside).toBeLessThan(middle);
    expect(at([0, -5, 0]).glows).toHaveLength(0);
  });

  it('puts a light in every chimney and only where a crack is deep', () => {
    const { at } = mount();
    let glows: readonly SeaGlow[] = [];
    for (let i = 0; i < 40; i++) ({ glows } = at([-430, -620, -560]));
    for (const [x, z] of chimneys)
      expect(glows.some((glow) => hypot(glow.at[0] - x, glow.at[2] - z) < 0.1)).toBe(true);
    for (const { at: point } of glows.slice(chimneys.length)) {
      const least = min(
        ...cracks.map((crack) =>
          off(
            [point[0], 0, point[2]],
            crack.map(([x, z]): Vec3 => [x, 0, z]),
          ),
        ),
      );
      expect(least).toBeLessThan(0.01);
    }
  });

  it('keeps time with everything else, and holds still for whoever asks for that', () => {
    const { at } = mount();
    expect(at([-150, -505, -600], 6).part).toBe(0.5);
    const first = at([-150, -505, -600], 6, true).part;
    expect(at([-150, -505, -600], 9, true).part).toBe(first);
  });

  it('takes everything away with it', () => {
    const { scene, shown, at, removeCollider } = mount();
    at([40, -400, -520]);
    scene.dispose();
    expect(shown.size).toBe(0);
    expect(removeCollider).toHaveBeenCalled();
  });
});

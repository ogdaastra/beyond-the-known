import {
  CircleGeometry,
  DoubleSide,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from 'three';
import type { Vec3 } from '../../contracts';
import { plantGeometry } from '../../rendering/materials/coastal';
import type { CityServices, Mason } from '../city/mason';
import { BEAT } from '../city/pools';
import { old, pick } from './stone';

/** A round pool with a rim of its own: its middle, how wide it is, and how deep the water goes. */
export type Pool = readonly [x: number, y: number, z: number, r: number];

/** From 0 when the water is lowest to 1 when it brims. It rises faster than it falls. */
export function swell(seconds: number): number {
  const t = (seconds % BEAT) / BEAT;
  return t < 0.38
    ? 0.5 - 0.5 * Math.cos((t / 0.38) * Math.PI)
    : 0.5 + 0.5 * Math.cos(((t - 0.38) / 0.62) * Math.PI);
}

/** Rims of fitted stones, a bowl inside, and a narrow dark shaft in the floor of each. */
export function rims(m: Mason, pools: readonly Pool[]) {
  for (const [x, y, z, r] of pools) {
    const n = Math.max(9, Math.round(r * 9));
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * Math.PI * 2;
      const chance = pick(i, x, z);
      if (chance < 0.07) continue;
      m.block(
        [x + (r + 0.16) * Math.cos(a), y + 0.02 + 0.05 * chance, z + (r + 0.16) * Math.sin(a)],
        [0.2, 0.26, (r * Math.PI) / n - 0.012],
        chance > 0.75 ? old.salt : chance > 0.4 ? old.pale : old.mid,
        { turn: -a, bevel: 0.07 },
      );
    }
    // The floor slopes in to a hole no wider than an arm.
    const ring = (radius: number, level: number): Vec3[] =>
      Array.from({ length: 16 }, (_, i) => {
        const a = (i / 16) * Math.PI * 2;
        return [x + radius * Math.cos(a), y + level, z + radius * Math.sin(a)];
      });
    const outer = ring(r, 0.02);
    const inner = ring(0.24, -0.42);
    m.within([x, z], () => {
      for (let i = 0; i < 16; i++) {
        const k = (i + 1) % 16;
        const quad = [outer[i], inner[i], inner[k], outer[k]].filter((p) => p !== undefined);
        m.face(quad, 0x3b4a4e, [1, 0.5, 0.5, 1]);
      }
    });
    m.post([x, y - 0.5, z], 0.25, 0.25, 0.09, 0x06090c, 10);
  }
}

/** Water that comes up through the floor of each pool and goes back the same way. */
export function water({ render }: Pick<CityServices, 'render'>, pools: readonly Pool[]) {
  const disc = new CircleGeometry(1, 28).rotateX(-Math.PI / 2);
  const material = new MeshStandardMaterial({
    color: 0x2f7f86,
    roughness: 0.06,
    metalness: 0,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  });
  const mesh = new InstancedMesh(disc, material, pools.length);
  mesh.name = 'basin-pools';
  mesh.frustumCulled = false;
  const at = new Matrix4();
  const size = new Vector3();
  const paint = (seconds: number) => {
    pools.forEach(([x, y, z, r], i) => {
      const full = swell(seconds - i * 0.12);
      // The bowl is narrower lower down.
      const wide = 0.28 + (r - 0.28) * (0.25 + 0.75 * full);
      at.makeScale(wide, 1, wide).setPosition(x, y - 0.3 + 0.36 * full, z);
      mesh.setMatrixAt(i, at);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
  paint(0);
  render.add(mesh, 'world');
  void size;
  return {
    paint,
    dispose() {
      render.remove(mesh);
      mesh.dispose();
      disc.dispose();
      material.dispose();
    },
  };
}

/** Glassy three-vaned stalks that open and close with the beat, whatever the water is doing. */
export function fronds(
  { render }: Pick<CityServices, 'render'>,
  places: readonly (readonly [x: number, y: number, z: number, high: number])[],
) {
  const material = new MeshStandardMaterial({
    vertexColors: true,
    side: DoubleSide,
    roughness: 0.4,
    color: 0xc9f2dd,
    emissive: 0x16322a,
    transparent: true,
    opacity: 0.86,
  });
  const mesh = new InstancedMesh(plantGeometry('cup', false), material, places.length);
  mesh.name = 'basin-fronds';
  const at = new Matrix4();
  const turn = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const foot = new Vector3();
  const size = new Vector3();
  const paint = (seconds: number) => {
    places.forEach(([x, y, z, high], i) => {
      const open = 0.36 + 0.74 * swell(seconds - 0.3 * pick(i, x, 1));
      turn.setFromAxisAngle(up, i * 2.4);
      at.compose(foot.set(x, y, z), turn, size.set(high * open, high * (1.12 - 0.2 * open), high * open));
      mesh.setMatrixAt(i, at);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
  paint(4.5);
  mesh.computeBoundingSphere();
  render.add(mesh, 'world');
  return {
    paint,
    dispose() {
      render.remove(mesh);
      mesh.geometry.dispose();
      mesh.dispose();
      material.dispose();
    },
  };
}

/** A round plate, seen from above. Kept apart from the stone so that it can shine. */
export function plate(
  { render }: Pick<CityServices, 'render'>,
  [x, y, z]: Vec3,
  r: number,
  rise: number,
) {
  const disc = new CircleGeometry(r, 48).rotateX(-Math.PI / 2);
  const place = disc.getAttribute('position');
  for (let i = 0; i < place.count; i++) {
    const far = Math.hypot(place.getX(i), place.getZ(i)) / r;
    place.setY(i, rise * far * far);
  }
  disc.computeVertexNormals();
  const material = new MeshStandardMaterial({ color: 0xc99a6c, roughness: 0.3, metalness: 0.55 });
  const mesh = new Mesh(disc, material);
  mesh.name = 'basin-dish';
  mesh.position.set(x, y, z);
  render.add(mesh, 'world');
  return () => {
    render.remove(mesh);
    disc.dispose();
    material.dispose();
  };
}

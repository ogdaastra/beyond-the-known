import { expect, it } from 'vitest';
import { FIXED_TIMESTEP_SECONDS, type ColliderDesc } from '../contracts';
import { createRapierPhysics } from './rapier-physics';

// Synthetic D-020 tiles. Both colliders consume identical samples. Keep the
// reference triangles independent of the world implementation.
const cells = 64,
  side = cells + 1,
  pitch = 2,
  size = cells * pitch;
type Shape = 'trimesh' | 'heightfield';
function sample(x: number, z: number) {
  // Inclined in both axes, with non-coplanar quads to expose diagonal flips.
  return x * 0.1875 + z * 0.125 + 0.25 * Math.sin(1.1 * x) * Math.cos(1.6 * z);
}

function tile(kind: Shape, originX: number, originZ = 0): ColliderDesc {
  const heights = new Float32Array(side * side);
  const vertices = new Float32Array(side * side * 3);
  const indices = new Uint32Array(6 * cells * cells);
  for (let row = 0; row < side; row++) {
    for (let col = 0; col < side; col++) {
      const x = col * pitch,
        z = row * pitch;
      const height = sample(originX + x, originZ + z);
      heights[col * side + row] = height;
      const i = row * side + col;
      vertices.set([x, height, z], i * 3);
      if (row < cells && col < cells)
        indices.set([i, i + side, i + 1, i + 1, i + side, i + side + 1], (row * cells + col) * 6);
    }
  }
  return kind === 'trimesh'
    ? {
        shape: { kind, vertices, indices },
        group: 'terrain',
        position: [originX, 0, originZ],
      }
    : {
        shape: { kind, rows: cells, cols: cells, heights, scale: [size, 1, size] },
        group: 'terrain',
        position: [originX + size / 2, 0, originZ + size / 2],
      };
}

function ground(x: number, z: number) {
  const west = Math.floor(x / pitch) * pitch,
    north = Math.floor(z / pitch) * pitch;
  const u = (x - west) / pitch,
    v = (z - north) / pitch;
  const sw = sample(west, north + pitch),
    ne = sample(west + pitch, north);
  return u + v <= 1
    ? sample(west, north) * (1 - u - v) + ne * u + sw * v
    : sample(west + pitch, north + pitch) * (u + v - 1) + ne * (1 - v) + sw * (1 - u);
}

type Axis = 'X' | 'Z';
async function probe(kind: Shape, axis: Axis) {
  function orient(along: number, across: number) {
    return axis === 'X' ? ([along, across] as const) : ([across, along] as const);
  }
  const physics = await createRapierPhysics();
  try {
    physics.addCollider(tile(kind, ...orient(-size, 0)));
    physics.addCollider(tile(kind, 0));
    let misses = 0,
      maxError = 0,
      rays = 0;
    // Include both sides of each diagonal, exactly on it, and the shared edge.
    for (const z of [0.5, 13.25, 60.75, 117.5, 127.75]) {
      for (let col = -cells; col < cells; col++) {
        for (const offset of [0.125, pitch - (z % pitch), 1.875]) {
          const x = pitch * col + offset;
          ray(x, z);
        }
      }
      for (const x of [-0.001, 0, 0.001]) ray(x, z);
    }
    function ray(along: number, across: number) {
      const [x, z] = orient(along, across);
      rays++;
      const hit = physics.raycast([x, 64, z], [0, -1, 0], 128, ['terrain']);
      if (!hit) misses++;
      else maxError = Math.max(maxError, Math.abs(hit.point[1] - ground(x, z)));
    }
    const [x0, z0] = orient(-3, 60.75);
    const [dx, dz] = orient(0.05, 0);
    const body = physics.createCharacter({
      position: [x0, ground(x0, z0) + 0.3, z0],
      height: 1.8,
      radius: 0.35,
      stepHeight: 0.32,
      maxSlope: Math.PI / 4,
    });
    const track = [];
    for (let frame = 0; frame < 120; frame++) {
      body.move([dx, -0.035, dz]);
      physics.step(FIXED_TIMESTEP_SECONDS);
      track.push({ feet: [...body.position] as const, grounded: body.grounded });
    }
    body.dispose();
    return { rays, misses, maxError, track };
  } finally {
    physics.dispose();
  }
}

it.each(['X', 'Z'] as const)(
  'compares full-pitch contours and capsule travel across %s = 0',
  async (axis) => {
    const mesh = await probe('trimesh', axis),
      field = await probe('heightfield', axis);
    let drift = 0,
      contacts = 0;
    for (const [index, a] of mesh.track.entries()) {
      const b = field.track[index];
      if (!b) throw new Error('Missing fixed step');
      drift = Math.max(
        drift,
        Math.hypot(a.feet[0] - b.feet[0], a.feet[1] - b.feet[1], a.feet[2] - b.feet[2]),
      );
      if (a.grounded !== b.grounded) contacts++;
    }
    for (const { rays, misses, maxError, track } of [mesh, field]) {
      expect(rays).toBe(1935);
      expect(misses).toBe(0);
      expect(maxError).toBeLessThan(0.0001);
      expect(track.at(-1)?.grounded).toBe(true);
      expect(track.at(-1)?.feet[axis === 'X' ? 0 : 2]).toBeGreaterThan(1);
    }
    expect(contacts).toBe(0);
    // Compare against the controller's one-centimetre skin. A pass is a
    // regression bound, not permission to change D-020 or a claim of equality.
    expect(drift).toBeLessThan(0.01);
    if (import.meta.env['TERRAIN_BENCH'] === '1')
      console.info({ axis, meshError: mesh.maxError, fieldError: field.maxError, drift, contacts });
  },
);

it.runIf(import.meta.env['TERRAIN_BENCH'] === '1')(
  'times insertion and the first synchronized query',
  async () => {
    const physics = await createRapierPhysics();
    const mesh = tile('trimesh', 0),
      field = tile('heightfield', 0);
    const times = {
      trimesh: { add: [] as number[], query: [] as number[] },
      heightfield: { add: [] as number[], query: [] as number[] },
    };
    try {
      for (let i = -10; i < 100; i++) {
        for (const desc of i % 2 === 0 ? [mesh, field] : [field, mesh]) {
          const start = performance.now();
          const handle = physics.addCollider(desc);
          const inserted = performance.now();
          const hit = physics.raycast([0.75, 64, 60.75], [0, -1, 0], 128);
          const queried = performance.now();
          if (!hit) throw new Error('Missing first query');
          physics.removeCollider(handle);
          physics.step(FIXED_TIMESTEP_SECONDS);
          if (i >= 0) {
            const row = desc === mesh ? times.trimesh : times.heightfield;
            row.add.push(inserted - start);
            row.query.push(queried - inserted);
          }
        }
      }
      for (const [kind, samples] of Object.entries(times)) {
        for (const [stage, series] of Object.entries(samples)) {
          expect(series).toHaveLength(100);
          series.sort((a, b) => a - b);
          console.info(kind, stage, { median: series[49], p95: series[94], max: series[99] });
        }
      }
    } finally {
      physics.dispose();
    }
  },
);

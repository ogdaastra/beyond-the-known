import type { ColliderHandle, Vec3 } from '../../contracts';
import { haul } from '../../core';
import { Loose, Mason, stone, tone, type CityServices } from '../city/mason';
import { relief } from '../city/relief';
import { ease, type Dial } from '../city/stands';
import { hoop } from '../city/hoop';
import { crystal, sway } from '../crystal';
import { glowing } from '../glow';
import { gate, splinters, tablet, vault } from './plan';

const { cos, PI, sin } = Math;
const [vx, vy, vz] = vault.at;
const [gx, gy, gz] = gate.at;
/** The middle of the round door. */
const heart: Vec3 = [gx, gy + gate.r - 0.6, gz];

/** Shafts of something that is neither stone nor wood: foot, top, thickness at each, and sides. */
export const roots: readonly (readonly [foot: Vec3, top: Vec3, low: number, high: number])[] = [
  [[vx + 9.7, vy - 9, vz - 5.3], [vx + 16.5, vy + 17, vz - 9], 2.3, 1.5],
  [[vx + 14.1, vy - 7, vz + 0.7], [vx + 9, vy + 18, vz + 3], 1.7, 2.2],
  [[vx + 6.7, vy - 9, vz - 10.3], [vx + 12, vy + 15, vz - 17], 1.2, 0.8],
  [[vx - 5, vy - 4, vz + 9.5], [vx - 11, vy + 17, vz + 12], 1.5, 1.9],
  [[vx - 12.5, vy - 3, vz + 6], [vx - 17, vy + 15, vz + 4], 1.1, 1.4],
  [[vx + 7, vy - 3, vz + 10], [vx + 5.5, vy + 16, vz + 14], 0.9, 1.3],
  [[vx - 11, vy - 9, vz - 16.2], [vx - 4, vy + 8, vz - 12], 1.2, 0.6],
];
/** The bed where each of them leaves it: middle, and how steeply it climbs towards +X and +Z. */
const beds: readonly (readonly [at: Vec3, x: number, z: number])[] = [
  [[vx + 10.9, vy - 4.4, vz - 5.9], 0, 0.13],
  [[vx + 13.1, vy - 2.2, vz + 1.2], 0.16, 0.41],
  [[vx + 7.6, vy - 4.8, vz - 11.5], -0.05, 0.1],
  [[vx - 6, vy - 0.4, vz + 9.9], -0.05, 0.18],
  [[vx - 13.1, vy - 0.5, vz + 5.7], -0.17, 0.27],
  [[vx + 6.8, vy - 0.2, vz + 10.6], 0.08, 0.11],
  [[vx - 9.8, vy - 6, vz - 15.5], 0, -0.05],
];
/** Where somebody stands to hold the receiver against one. */
export const rootFoot: Vec3 = [vx + 10, vy + 1.4, vz - 2.2];

/** Rock that was still soft when it came down against them. */
function pillows(m: Mason) {
  const rock = [0x4b6066, 0x42565c, 0x546a6e];
  /** What has come down through the water since, and lies on everything that looks up. */
  const silt = [0x6f7d78, 0x67746f, 0x77847d];
  const sides = 13;
  let n = 0;
  for (const [k, [[x, y, z], east, south]] of beds.entries()) {
    const low = roots[k]?.[2] ?? 1;
    for (let i = 0; i < 9; i++) {
      const a = i * 2.1 + x + 1.1 * sin(i * 7.3 + z);
      // The first few are pressed up against the foot, and the last have run out thin.
      const far = low + 0.35 + 0.36 * i;
      const r = i < 4 ? 1.25 + 0.35 * sin(i * 5.1 + z) : 0.75 + 0.45 * sin(i * 3.7 + z);
      const tall = 0.78 - 0.05 * i;
      const [px, pz] = [x + far * cos(a), z + far * sin(a)];
      // Drawn out the way it ran, which was away from the shaft, and never quite round.
      const ring = (k: number, h: number, on = 0): Vec3[] =>
        Array.from({ length: sides }, (_, j): Vec3 => {
          const b = (j * 2 * PI) / sides;
          const own = r * k * (1 + 0.09 * sin(3 * b + i * 1.7 + x) + 0.05 * sin(5 * b + i * 2.9));
          const [u, v] = [own * 1.45 * cos(b) + on * r, own * sin(b)];
          const at = [px + u * cos(a) - v * sin(a), pz + u * sin(a) + v * cos(a)] as const;
          // It lies on the slope that it ran down.
          const bed = y + east * (at[0] - x) + south * (at[1] - z);
          return [at[0], bed - 0.15 + r * tall * (h + 0.05 * sin(2 * b + i)), at[1]];
        });
      const [bare, over] = [rock[n % 3] ?? 0x4b6066, silt[n % 3] ?? 0x6f7d78];
      n++;
      m.loft(
        [
          ...[ring(1.12, -1), ring(1.08, 0.12), ring(1, 0.42), ring(0.84, 0.7)],
          ...[ring(0.58, 0.9, -0.04), ring(0.24, 0.98, -0.06)],
        ],
        [bare, bare, bare, over, over, over],
      );
    }
  }
}

/**
 * A body with many uneven faces, as somebody would draw it: seven corners round its edge, then the
 * four of the face that looks this way, and which corner goes to which.
 */
const many: readonly (readonly [turn: number, far: number])[] = [
  ...([
    [0.15, 0.46],
    [1.0, 0.5],
    [1.85, 0.42],
    [2.75, 0.49],
    [3.6, 0.44],
    [4.5, 0.5],
    [5.45, 0.45],
  ] as const),
  ...([
    [0.7, 0.2],
    [2.2, 0.25],
    [3.9, 0.19],
    [5.3, 0.24],
  ] as const),
];
const joined = [
  [0, 0],
  [0, 1],
  [1, 2],
  [1, 3],
  [2, 4],
  [2, 5],
  [3, 5],
  [3, 6],
] as const;

/** Four slabs in a row, each with one picture cut into it. */
function slabs(m: Mason) {
  const [x, y, z] = tablet.at;
  // The floor falls away under the northern end, so they stand on a wall that was built for them.
  for (let k = 0; k < 6; k++) {
    const from = z - 6.7 - 0.09 * k - 0.05 * (k % 2);
    // Each course goes on to where the ground takes over.
    const to = z + 6.6 - 1.9 * k;
    const parts = Math.max(2, Math.round((to - from) / 2.3));
    for (let i = 0; i < parts; i++) {
      const at = (n: number) =>
        n === 0
          ? from
          : n === parts
            ? to
            : from + ((to - from) * (n + 0.18 * sin(n * 4.7 + k * 2.3) + 0.22 * (k % 2))) / parts;
      const [a, b] = [at(i), at(i + 1)];
      m.block(
        [x - 0.1, y - 1.2 - 0.86 * k, (a + b) / 2],
        [1.15 + 0.09 * k + 0.03 * sin(i * 3.1 + k), 0.425, (b - a) / 2 - 0.012],
        [0x2d4354, 0x33505e, 0x3a5665][(i * 2 + k) % 3] ?? 0x33505e,
        { bevel: 0.05 },
      );
    }
  }
  for (let i = 0; i < 4; i++)
    relief(
      m,
      [x, y, z + (i - 1.5) * 3.1],
      PI / 2,
      { wide: 2.72, high: 4.2, stone: i % 2 ? 0x3a5665 : 0x33505e },
      ({ line, ring }) => {
        const spokes = (n: number, from: number, to: number, a = 0) => {
          for (let k = 0; k < n; k++) {
            const t = a + (k * 2 * PI) / n;
            line([
              [from * cos(t), from * sin(t)],
              [to * cos(t), to * sin(t)],
            ]);
          }
        };
        // The thing in the middle is on all four.
        const rim = many.map(([a, r]) => [r * cos(a), r * sin(a)] as const);
        const [front, back] = [rim.slice(7), rim.slice(0, 7)];
        for (const edge of [back, front]) line([...edge, ...edge.slice(0, 1)]);
        for (const [n, m] of joined) {
          const [p, q] = [front[n], back[m]];
          if (p && q) line([p, q], tone.pale, 0.035);
        }
        if (i > 0) ring(0.86, tone.pale);
        if (i === 1) spokes(9, 1.02, 1.16);
        if (i > 1) ring(1, 0xcee8ed);
        if (i === 3) spokes(12, 0.78, 1.2);
      },
    );
}

/** A thin ring with pins through it, by the way in. */
export const ringStone: Vec3 = [vx + 9, vy - 5.7, vz - 19];
const pinned = (m: Mason) => {
  relief(m, ringStone, -PI / 2 - 0.3, { wide: 3.4, high: 3.8, stone: 0x33505e }, (pen) => {
    for (const r of [1.2, 1.02, 0.34, 0.2]) pen.ring(r);
    for (let i = 0; i < 8; i++) {
      const a = (i * PI) / 4 + 0.2;
      pen.line(
        [
          [0.88 * cos(a), 0.88 * sin(a)],
          [1.38 * cos(a), 1.38 * sin(a)],
        ],
        tone.pale,
        0.08,
      );
    }
  });
};

/** Three rings, one inside the other, round a door that parts in the middle. */
const radii = [5, 4.15, 3.3] as const;
/** Where each ring is turned from, and what the prompt calls it. */
export const gateStands = [
  { at: [gx - 5.4, vy, gz - 5.2], turn: PI, name: 'the outer ring' },
  { at: [gx, vy, gz - 7.4], turn: PI, name: 'the middle ring' },
  { at: [gx + 5.4, vy, gz - 5.2], turn: PI, name: 'the inner ring' },
] as const satisfies readonly (Dial & { readonly name: string })[];

export function buildVault(services: CityServices) {
  const { render, physics } = services;
  const off: (() => void)[] = [];
  const m = new Mason();
  m.mark('expanse_fused_pillow_basalt');
  pillows(m);
  m.mark('expanse_accretion_sequence_table');
  slabs(m);
  m.mark('expanse_shell_curvature_glyphs');
  pinned(m);
  m.mark(null);
  // The frame goes far into the rock all round, in stones cut like slices.
  const stones = 24;
  for (let i = 0; i < stones; i++)
    hoop(
      m,
      (a, out, side) => [
        heart[0] + (8.4 + out) * cos(a),
        heart[1] + (8.4 + out) * sin(a),
        gz + side - 0.05 * (i % 2),
      ],
      {
        ...{ from: ((i + 0.02) * 2 * PI) / stones, to: ((i + 0.98) * 2 * PI) / stones, parts: 1 },
        ...{ thick: 3.1, wide: 1.3, bevel: 0.05 },
        colour: () => (i % 5 ? 0x2d4354 : 0x33505e),
      },
    );
  hoop(
    m,
    (a, out, side) => [
      heart[0] + (5.6 + out) * cos(a),
      heart[1] + (5.6 + out) * sin(a),
      gz - 1.2 + side,
    ],
    {
      ...{ parts: 40, thick: 0.25, wide: 0.25 },
      colour: (i) => (i % 10 ? tone.alloy : tone.bright),
    },
  );
  m.mark('expanse_root_beat_offset');
  // Clamps, that only take hold of the crystal from outside.
  for (const [n, [[x, y, z], top, low, high]] of roots.slice(0, 5).entries())
    for (const t of [0.36, 0.62]) {
      const r = low + (high - low) * t + 0.16;
      const [u, v] = sway(t, low, n);
      const [dx, dy, dz] = [top[0] - x, top[1] - y, top[2] - z];
      // Level all round, and as slanted from side to side as the shaft is.
      hoop(
        m,
        (a, out, side) => [
          x + dx * t + u + (r + out) * cos(a) + (dx / dy) * side,
          y + dy * t + side,
          z + dz * t + v + (r + out) * sin(a) + (dz / dy) * side,
        ],
        {
          ...{ parts: 20, thick: 0.2, wide: 0.34 },
          colour: (i) => (i % 10 > 1 ? tone.alloy : tone.bright),
        },
      );
    }
  off.push(m.build('expanse-vault', services, stone(0x18242a)));

  const c = new Mason();
  c.mark('expanse_crystalline_core_roots');
  roots.forEach(([from, to, low, high], i) => {
    crystal(c, from, to, low, high, { turn: i, tip: 2.2 * high });
  });
  c.mark(null);
  // Splinters of the same, that came up through the floor of the deep, with their young round them.
  for (const [x, y, z, size, turn] of splinters)
    for (const [k, part] of [1, 0.52, 0.38, 0.27].entries()) {
      const a = turn + 1.1 + k * 1.75;
      const own = size * part;
      const out = k ? size * (0.42 + 0.09 * k) : 0;
      const [fx, fz] = [x + out * sin(a), z + out * cos(a)];
      const lean = k ? a : turn;
      // The bed is not level, so each of them begins well under it.
      const deep = 1 + 2.4 / (3.1 * own);
      crystal(
        c,
        [
          fx + own * sin(lean) * (1 - deep),
          y + own * (2.1 - 3.1 * deep),
          fz + own * cos(lean) * (1 - deep),
        ],
        [fx + own * sin(lean), y + own * 2.1, fz + own * cos(lean)],
        own * 0.34,
        0.05 * part,
        { turn: turn + k },
      );
    }
  off.push(
    c.build(
      'expanse-roots',
      services,
      glowing({ base: 0.3, swing: 0.7, body: 0x6e6644, clear: true }),
    ),
  );

  const rings = radii.map((radius, i) => {
    const part = new Loose(`expanse-gate-ring-${String(i + 1)}`, services, (s) => {
      hoop(s, (a, out, side) => [(radius + out) * cos(a), (radius + out) * sin(a), side], {
        ...{ parts: 36, thick: 0.31, wide: 0.33 },
        colour: (k) => (k % 3 ? tone.alloy : 0xa57b57),
      });
      // As many teeth as the ring is counted in, and one notch to turn by.
      for (let k = 0; k <= i + 1; k++)
        s.block(
          [
            (radius - 0.1) * cos(k * 0.16 - 0.08 * (i + 1)),
            (radius - 0.1) * sin(k * 0.16 - 0.08 * (i + 1)),
            -0.42,
          ],
          [0.26, 0.08, 0.16],
          tone.bone,
        );
    });
    part.group.position.set(heart[0], heart[1], gz - 0.9 - i * 0.12);
    render.add(part.group, 'world');
    off.push(() => {
      render.remove(part.group);
      part.dispose();
    });
    return { group: part.group, at: 0, goal: 0 };
  });
  const leaves = [-1, 1].map((side) => {
    const part = new Loose(side < 0 ? 'expanse-gate-west' : 'expanse-gate-east', services, (s) => {
      const n = 12;
      const edge: Vec3[] = Array.from({ length: n + 1 }, (_, k): Vec3 => {
        const a = -PI / 2 + (k * PI) / n;
        return [side * 5.3 * cos(a), 5.3 * sin(a), -0.35];
      });
      const back = edge.map(([x, y]): Vec3 => [x, y, 0.35]);
      s.within([0, 0], () => {
        s.outward(edge, [0, 0, 20], 0x35505c, 1);
        s.outward(back, [0, 0, -20], 0x2d4354, 0.8);
        s.outward(
          [edge[0], edge[n], back[n], back[0]].filter((p) => p !== undefined),
          [side * 3, 0, 0],
          tone.alloy,
        );
      });
      for (let k = 0; k < 4; k++)
        s.beam(
          [side * 0.4, -3.4 + k * 2.3, -0.42],
          [side * (4.2 - Math.abs(k - 1.5)), -3.4 + k * 2.3, -0.42],
          0.16,
          0.2,
          tone.bright,
        );
    });
    part.group.position.set(heart[0], heart[1], gz + 0.4);
    render.add(part.group, 'world');
    off.push(() => {
      render.remove(part.group);
      part.dispose();
    });
    return { group: part.group, side };
  });
  let block: ColliderHandle | null = null;
  const seal = (closed: boolean) => {
    if (closed === !!block) return;
    if (block) {
      physics.removeCollider(block);
      block = null;
    } else
      block = physics.addCollider({
        group: 'static',
        position: [heart[0], heart[1], gz + 0.4],
        shape: { kind: 'box', halfExtents: [5.6, 5.6, 0.35] },
      });
  };
  let open = 0,
    wide = 0;
  const pose = () => {
    const t = wide * wide * (3 - 2 * wide);
    for (const { group, side } of leaves) {
      group.position.x = heart[0] + side * 5.7 * t;
      group.visible = wide < 1;
    }
  };
  seal(true);
  off.push(() => {
    seal(false);
  });
  return {
    /** Turns each ring to its mark, and parts the door once they agree. */
    show(values: readonly number[], solved: boolean, now: boolean) {
      rings.forEach((ring, i) => {
        ring.goal = (((values[i] ?? 1) - 1) * PI) / 2 + (i * PI) / 7;
        if (!now) while (ring.goal < ring.at) ring.goal += 2 * PI;
        if (now) ring.group.rotation.z = ring.at = ring.goal;
      });
      open = Number(solved);
      if (now) {
        wide = open;
        seal(!solved);
        pose();
      }
    },
    update(dt: number, still: boolean) {
      for (const ring of rings) {
        if (haul(ring, dt, 1.3, 0.6, still)) ring.group.rotation.z = ring.at;
      }
      if (wide === open) return;
      wide = still ? open : ease(wide, open, dt / 4.5);
      if (wide > 0.6) seal(false);
      pose();
    },
    dispose() {
      for (const release of off.reverse()) release();
    },
  };
}

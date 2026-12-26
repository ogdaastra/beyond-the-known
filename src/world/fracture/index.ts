import type { ColliderHandle, Vec3 } from '../../contracts';
import { Mesh } from 'three';
import { haul, type Hauled } from '../../core';
import { carved, Loose, tone, type CityServices } from '../city/mason';
import { buildStands, ease, type Dial } from '../city/stands';
import { leaf, turned } from '../city/turned';
import { hitball, hitbox, hitshape } from '../../core/hitbox';
import { beside, block, crossing, dampers, door, rings, vanes } from './plan';
import { buildSheets } from './water';
import { buildRidge, motesAt, rust } from './works';

export {
  crossing,
  dampers,
  door,
  lip,
  niche,
  sheets,
  staves,
  tablets,
  terrace,
  vanes,
} from './plan';

const { abs, cos, PI, sin } = Math;
const SLAB: Vec3 = [2.5, 0.42, 2.72];

export const vaneStands = vanes.map((stand, i) => ({
  ...stand,
  name: i ? 'the eastern vane' : 'the western vane',
}));
export const damperStands = dampers.map((stand, i) => ({
  ...stand,
  name: `the ${['first', 'second', 'third', 'fourth'][i] ?? ''} damper`,
}));

/** The old work in the red country: what broke, what was left behind, and what still answers. */
export function mountFracture(services: CityServices) {
  const { render, physics } = services;
  const off = buildRidge(services);
  const [fx, fz] = beside(block.s, -block.gap - 0.3);
  const water = buildSheets(services);
  off.push(
    hitbox(physics, 'fracture_still_motes', motesAt, [1.8, 0.16, 1.8]),
    // The face of the block in the cleft, where the other half of it came away.
    hitbox(physics, 'fracture_unburnt_shear_planes', [fx, 54, fz], [11, 8, 0.4], -rings.cut),
    // What is read off the air, and has nothing round it.
    hitball(physics, 'fracture_beat_interference_hum', [42, 47.6, 456], 2.2),
    hitball(physics, 'fracture_zero_gradient_reading', [-105.1, 5.6, 464.6], 0.45),
  );
  const dials: readonly Dial[] = [...vanes, ...dampers];
  const stands = [
    buildStands('fracture-vane', services, dials.slice(0, 2), 5, [rust.dark, rust.mass]),
    buildStands('fracture-damper', services, dials.slice(2), 2, [rust.dark, rust.mass]),
  ] as const;
  const loose = (name: string, lay: ConstructorParameters<typeof Loose>[2]) => {
    const part = new Loose(name, services, lay, carved(0x1c1413));
    render.add(part.group, 'world');
    off.push(() => {
      render.remove(part.group);
      part.dispose();
    });
    return part.group;
  };

  // ---- The vanes: tall leaves of metal that turn on their own posts. ----
  const leaves = vanes.map(({ at: [x, y, z] }, i) => {
    const group = loose(`fracture-vane-${String(i + 1)}`, (m) => {
      const round = (wide: number, up: number) => ({ wide, deep: wide, up });
      turned(
        m,
        (u, h, v) => [u, h, v],
        [round(0.42, -0.4), round(0.4, 0.1), round(0.2, 0.35), round(0.13, 0.9), round(0.11, 6.2)],
        [rust.dark, rust.mass, tone.alloy],
        { square: 2, sides: 14 },
      );
      // Three sails that curl the same way, each like the fin on the back of a fish.
      for (let k = 0; k < 3; k++) {
        const turn = (k * 2 * PI) / 3;
        const [tall, broad] = [9, 5];
        const point = (j: number, q: number, back: number): Vec3 => {
          const [t, s] = [j / tall, q / broad];
          const reach = 0.3 + 1.75 * sin(PI * (0.1 + 0.78 * t)) ** 0.8 * (0.72 + 0.5 * t);
          const r = 0.1 + (reach - 0.1) * s;
          const a = turn + 0.62 * s * s * (0.6 + 0.5 * t);
          const thick = (back - 0.5) * (0.09 - 0.06 * s);
          // Its top is cut on the slant, down to the outside.
          const h = 1.35 + 4.75 * t - 1.15 * s * t ** 4;
          return [r * cos(a) - thick * sin(a), h, r * sin(a) + thick * cos(a)];
        };
        leaf(m, point, [tall, broad], () => tone.alloy, tone.bright);
      }
    });
    group.position.set(x, y, z + 2.7);
    // Nobody walks through the post. The leaves turn over their heads.
    const post = physics.addCollider({
      group: 'static',
      position: [x, y + 2.9, z + 2.7],
      shape: { kind: 'box', halfExtents: [0.16, 3.3, 0.16] },
    });
    off.push(() => {
      physics.removeCollider(post);
    });
    return { group, at: 0, goal: 0 };
  });

  // ---- The stones over the cleft. ----
  let solidStones: ColliderHandle[] = [];
  /** 1 once they lie in line. */
  const line = { at: 0, goal: 0 };
  /** Where each stone hangs for what the vanes say, and how it is tipped. */
  const errors: readonly [Hauled, Hauled] = [
    { at: 0, goal: 0 },
    { at: 0, goal: 0 },
  ];
  const stones = crossing.map((place, i) => {
    const group = loose(`fracture-stone-${String(i + 1)}`, (m) => {
      // Broken out of the beds of a cliff: every bed has worn back differently.
      const many = 13;
      const ring = (k: number, y: number, own: number): Vec3[] =>
        Array.from({ length: many }, (_, n) => {
          const a = ((n + 0.3 * sin(n * 5.1 + i)) * 2 * PI) / many + i;
          const wide =
            0.93 +
            0.1 * sin(a * 2 + i * 1.7) +
            0.06 * sin(a * 5 + i) +
            0.06 * sin(a * 3 + own * 2.3);
          return [SLAB[0] * 1.24 * k * wide * cos(a), y, SLAB[2] * 1.2 * k * wide * sin(a)];
        });
      m.loft(
        [
          ring(0.2, -1.95, 5),
          ring(0.46, -1.62, 5),
          ring(0.66, -1.2, 4),
          ring(0.7, -0.92, 4),
          ring(0.86, -0.84, 3),
          ring(0.92, -0.52, 3),
          ring(0.9, -0.44, 2),
          ring(1.01, -0.34, 2),
          ring(1.02, -0.1, 1),
          ring(0.97, 0, 1),
        ],
        [0x432f37, 0x52383b, 0x6b4540, 0x5a3c3d, 0x7d5148, 0x6b4540, 0x95594c, 0x9c6052, 0xa66a58],
      );
    });
    return { group, place, i };
  });
  const pose = () => {
    const out = 1 - line.at;
    for (const { group, place, i } of stones) {
      const [{ at: a }, { at: b }] = errors;
      const turn = i % 2 ? -1 : 1;
      group.position.set(
        place[0] + out * (turn * (2.6 + 0.8 * abs(b)) + 0.5 * b),
        place[1] + out * (turn * (3.4 + 1.1 * abs(a)) + 1.6 + 0.7 * a + i * 0.4),
        place[2] + out * 0.6 * b,
      );
      group.rotation.set(out * 0.12 * a, i * 0.4, out * 0.16 * b * turn);
    }
  };
  /** The stones as the scanner sees them, wherever they hang at the moment. */
  let shapes: (() => void)[] = [];
  const outline = (on: boolean) => {
    for (const drop of shapes) drop();
    shapes = [];
    if (!on) return;
    for (const { group } of stones)
      for (const part of group.children)
        if (part instanceof Mesh)
          shapes.push(hitshape(physics, 'fracture_hovering_stone_slabs', part as Mesh));
  };
  const settle = (solid: boolean) => {
    if (solid === solidStones.length > 0) return;
    for (const handle of solidStones) physics.removeCollider(handle);
    solidStones = solid
      ? stones.map(({ place: [x, y, z] }) =>
          physics.addCollider({
            group: 'static',
            position: [x, y - SLAB[1], z],
            shape: { kind: 'box', halfExtents: SLAB },
            userData: 'fracture_hovering_stone_slabs',
          }),
        )
      : [];
  };
  off.push(() => {
    settle(false);
    outline(false);
  });

  // ---- The door, and the four bars that shake in front of it. ----
  const [dx, dy, dz] = door.at;
  const halves = [-1, 1].map((s) => {
    const group = loose(s < 0 ? 'fracture-door-west' : 'fracture-door-east', (m) => {
      // The two leaves part on a slow curve, and lie in each other when they are shut.
      const part = (h: number) => 0.26 * sin((h - 0.2) * 1.25);
      const far = s * (door.half + 0.16);
      m.chain(
        Array.from({ length: 17 }, (_, i) => {
          const h = -0.2 + (5.1 * i) / 16;
          const near = part(h) + s * 0.012;
          return (
            [
              [near, -0.24],
              [near, 0.18],
              [near + s * 0.07, 0.25],
              [far, 0.2],
              [far, -0.24],
            ] as const
          ).map(([u, v]): Vec3 => [u, h, v]);
        }),
        (i) => (i % 6 < 4 ? 0x4d3840 : 0x57403f),
      );
      for (let k = 0; k < 4; k++) {
        const h = 0.8 + k * 1.05;
        turned(
          m,
          (u, y, v) => [part(h) + s * 0.24 + u, h + y, 0.24 + v],
          [
            { wide: 0.07, deep: 0.05, up: -0.36 },
            { wide: 0.12, deep: 0.09, up: -0.14 },
            { wide: 0.12, deep: 0.09, up: 0.14 },
            { wide: 0.07, deep: 0.05, up: 0.36 },
          ],
          [tone.alloy],
          { square: 3 },
        );
      }
    });
    return { group, s };
  });
  const bars = dampers.map((_, k) => {
    const group = loose(`fracture-bar-${String(k + 1)}`, (m) => {
      // A bar that swells twice, where it is held.
      m.chain(
        Array.from({ length: 23 }, (_, i) => {
          const u = (door.half + 0.2) * (i / 11 - 1);
          const r = 0.08 + 0.1 * Math.exp(-(((abs(u) - 1.1) / 0.2) ** 2));
          return Array.from({ length: 10 }, (_, j): Vec3 => {
            const a = (j * PI) / 5;
            return [u, r * cos(a), r * sin(a)];
          });
        }),
        (i) => (i % 11 > 3 && i % 11 < 7 ? tone.alloy : tone.bright),
      );
    });
    return { group, k, at: 1, goal: 1 };
  });
  let shut: ColliderHandle | null = null;
  const seal = (closed: boolean) => {
    if (closed === !!shut) return;
    if (shut) {
      physics.removeCollider(shut);
      shut = null;
    } else
      shut = physics.addCollider({
        group: 'static',
        position: [dx, dy + 2.4, dz],
        shape: { kind: 'box', halfExtents: [door.half + 0.3, 2.7, 0.3] },
        userData: 'fracture_procession_phase_echo',
      });
  };
  seal(true);
  off.push(() => {
    seal(false);
  });
  let open = 0,
    wide = 0;
  const swing = (seconds: number) => {
    const t = wide * wide * (3 - 2 * wide);
    for (const { group, s } of halves) {
      group.position.set(dx + s * (door.half + 0.15) * t, dy, dz);
      group.visible = wide < 1;
    }
    for (const { group, k, at } of bars) {
      // Two of them shake one way and two the other, and it never quite cancels.
      const shake = 0.035 * at * sin(seconds * (47 + 6 * k) + k * PI);
      group.position.set(dx, dy + 0.8 + k * 1.05 + shake, dz + 0.55 + 0.5 * (1 - at));
      group.visible = wide < 0.4;
      group.rotation.x = (1 - at) * 1.2;
    }
  };

  pose();
  outline(true);
  swing(0);
  return {
    vanes(values: readonly number[], solved: boolean, now: boolean) {
      stands[0].slide(0, values, now);
      errors[0].goal = (values[0] ?? 1) - 4;
      errors[1].goal = (values[1] ?? 1) - 5;
      leaves.forEach((leaf, i) => {
        leaf.goal = ((values[i] ?? 1) * PI) / 7;
      });
      line.goal = Number(solved);
      if (!solved) settle(false);
      if (!now) return;
      line.at = line.goal;
      for (const error of errors) error.at = error.goal;
      for (const leaf of leaves) leaf.group.rotation.y = leaf.at = leaf.goal;
      settle(solved);
      pose();
      outline(true);
    },
    dampers(values: readonly number[], solved: boolean, now: boolean) {
      stands[1].slide(
        0,
        values.map((value) => value + 1),
        now,
      );
      bars.forEach((bar, i) => {
        bar.goal = values[i] ?? 1;
        if (now) bar.at = bar.goal;
      });
      open = Number(solved);
      if (!now) return;
      wide = open;
      seal(!solved);
      swing(0);
    },
    update(dt: number, seconds: number, still: boolean, eye: Vec3, daylight = 1) {
      water.update(seconds, still, eye, daylight);
      for (const each of stands) each.update(dt, still);
      for (const leaf of leaves)
        if (haul(leaf, dt, 0.95, 0.5, still)) leaf.group.rotation.y = leaf.at;
      let moved = haul(line, dt, 0.42, 1, still);
      for (const error of errors) if (haul(error, dt, 1.6, 0.6, still)) moved = true;
      if (moved) {
        pose();
        if (line.at === 1 && line.goal === 1) settle(true);
        if ([line, ...errors].every(({ at, goal }) => at === goal)) outline(true);
      }
      const near = Math.hypot(eye[0] - dx, eye[1] - dy, eye[2] - dz) < 40;
      if (wide !== open) {
        wide = still ? open : ease(wide, open, dt / 3.6);
        if (wide > 0.55) seal(false);
        swing(seconds);
      } else if (near && wide < 1) {
        for (const bar of bars) haul(bar, dt, 1.5, 0.25, still);
        swing(still ? 0 : seconds);
      }
    },
    dispose() {
      water.dispose();
      for (const each of stands) each.dispose();
      for (const release of off.reverse()) release();
    },
  };
}
export type Fracture = ReturnType<typeof mountFracture>;

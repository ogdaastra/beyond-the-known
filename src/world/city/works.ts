import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
} from 'three';
import type { ColliderHandle, SkyService, Vec3 } from '../../contracts';
import { buildAir } from './air';
import { haul } from '../../core';
import { hitbox, hitshape } from '../../core/hitbox';
import { alcoves, PAVED } from './courts';
import { along, Loose, Mason, roll as chance, tone, type CityServices } from './mason';
import { crestSites, dome } from './observatory';
import {
  archive,
  backWay,
  channelPosts,
  crest,
  fins,
  incline,
  quay,
  quayStair,
  ROOF,
  roofFins,
  undercroft,
  VAULT,
  viaduct,
  ways,
  well,
} from './plan';
import { flights, layStair, markers, traced } from './stair';
import { BEAT } from './pools';
import { buildStands, ease, put, type Dial } from './stands';

const [wx, wz] = well.at;
/** Top of the platform in the well, at the foot and at the head of its travel. */
export const wellLift = {
  foot: [wx, quay.at[1] + 0.14, wz] as Vec3,
  head: [wx, PAVED + 0.02, wz] as Vec3,
  half: [3.7, 3.7] as const,
} as const;
export const crestLift = {
  foot: incline.foot,
  head: incline.head,
  half: [1.8, incline.half - 0.35] as const,
} as const;
/** Three stands on the north side of the well, one for each collar. */
export const collarStands: readonly Vec3[] = [-2.6, 0, 2.6].map((x) => [wx + x, PAVED, wz - 10.2]);
export const collarRadii = [6.2, 7, 7.8] as const;
/** Levers that call each car from either end, and the way each of them faces. */
export const callPosts = {
  wellHead: { at: [wx + 3.4, PAVED, wz - 5.3] as Vec3, turn: Math.PI },
  wellFoot: { at: [wx + 5.6, quay.at[1] + 0.12, wz + 3.2] as Vec3, turn: -Math.PI / 2 },
  crestFoot: { at: [incline.foot[0] - 2.6, PAVED, incline.foot[2] + 2.6] as Vec3, turn: 0 },
  crestHead: {
    at: [incline.head[0] + 2.7, incline.head[1], incline.head[2] + 2.5] as Vec3,
    turn: 0,
  },
} as const;
/** Every dial on a stand: where it is, which way its reader faces it, and how it is marked. */
export const dials: readonly Dial[] = [
  ...collarStands.map((at) => ({ at, turn: 0 })),
  ...crestSites.shutters.map((at) => ({ at, turn: 0 })),
];
const doorAt: Vec3 = [archive.vault.max[0] + 0.1, archive.floor + 2.05, archive.vault.door];

/** Floors, posts and rails of the wet hall under the court, and round the head of the well. */
function buildQuay(services: CityServices): () => void {
  const m = new Mason();
  const [qx, qy, qz] = quay.at;
  const head = traced(quayStair).spot(Infinity);
  m.floor(
    [qx - 10, qz - 10],
    [qx + 10, qz + 10],
    qy + 0.12,
    (x, z) =>
      Math.min(
        // It ends over the channel, and at the head of the stair.
        Math.max(
          along(undercroft.at, x, z)[0] - undercroft.half - 0.2,
          (x - head.at[0]) * head.way[0] + (z - head.at[2]) * head.way[1],
        ),
        traced(quayStair).beyond(x, z),
        traced(backWay).beyond(x, z),
      ),
    {
      colours: [0x5d5870, 0x676179, 0x544f66],
    },
  );
  for (const [x, z] of [
    [-7.4, 6.8],
    [7.4, 6.8],
    [7.4, -7.4],
  ] as const) {
    m.post([qx + x, qy, qz + z], 1.05, 0.95, 1.1, tone.pale, 8);
    m.post([qx + x, qy + 1.1, qz + z], 0.72, 0.62, 7.4, tone.slate, 8);
  }
  for (const { at, turn } of channelPosts()) {
    m.block([at[0], at[1] - 0.7, at[2]], [0.6, 2.3, 0.55], tone.deep, { turn, bevel: 0.12 });
    // Outside of the rock they carry nothing any more, and each has broken off where it liked.
    const broken = at[0] < 172;
    const top = broken ? 2.6 + 4 * chance(at[0], 1, at[2]) : VAULT + 0.2;
    m.block([at[0], (at[1] + top) / 2, at[2]], [0.42, (top - at[1]) / 2, 0.36], tone.slate, {
      turn,
      bevel: broken ? 0.16 : 0,
      taper: broken ? 0.1 : 0,
    });
  }
  // It stands clear of the rock, so its walls go down to the bed.
  layStair(m, traced(quayStair), { treads: [0x5d5870, 0x676179, 0x544f66], foot: 6 });
  layStair(m, traced(backWay), { treads: [0x5d5870, 0x676179, 0x544f66] });
  // A rail round the well, open to the north.
  const r = 4.35;
  const posts: Vec3[] = [];
  for (const [x, z] of [
    [-r, -r],
    [-r, 0],
    [-r, r],
    [0, r],
    [r, r],
    [r, 0],
    [r, -r],
    [2.1, -r],
    [-2.1, -r],
  ] as const) {
    m.block([wx + x, PAVED + 0.55, wz + z], [0.17, 0.62, 0.17], tone.slate, { taper: 0.2 });
    posts.push([wx + x, PAVED + 0.95, wz + z]);
  }
  const link = (i: number, j: number) => {
    const a = posts[i];
    const b = posts[j];
    if (!a || !b) return;
    for (const down of [0, 0.42])
      m.rod([a[0], a[1] - down, a[2]], [b[0], b[1] - down, b[2]], 0.06, tone.alloy, {
        loose: false,
      });
  };
  for (const [i, j] of [
    [8, 0],
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 4],
    [4, 5],
    [5, 6],
    [6, 7],
  ] as const)
    link(i, j);
  // Four stones round the collars, with one, two, three and four marks.
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const at: Vec3 = [wx + 8.7 * Math.cos(a), PAVED + 0.2, wz + 8.7 * Math.sin(a)];
    m.block(at, [0.42, 0.24, 0.62], tone.pale, { turn: -a });
    for (let k = 0; k <= i; k++) {
      const v = (k - i / 2) * 0.24;
      m.block(
        [at[0] - v * Math.sin(a), PAVED + 0.46, at[2] + v * Math.cos(a)],
        [0.2, 0.03, 0.05],
        tone.bright,
        { turn: -a, loose: true, bevel: 0 },
      );
    }
  }
  return m.build('city-quay', services);
}

/** The posts that call the cars. */
function buildPosts(services: CityServices): () => void {
  const m = new Mason();
  for (const { at, turn } of Object.values(callPosts)) {
    m.within([at[0], at[2]], () => {
      m.block(put(at, turn, 0, 0.12, 0), [0.34, 0.14, 0.34], tone.deep, { turn });
      m.block(put(at, turn, 0, 0.62, 0), [0.17, 0.5, 0.17], tone.slate, { turn, taper: 0.16 });
      m.block(put(at, turn, 0, 1.17, 0), [0.2, 0.06, 0.2], tone.alloy, { turn });
      for (const u of [-0.13, 0.13])
        m.beam(put(at, turn, u, 1.2, 0), put(at, turn, u, 1.42, 0), 0.05, 0.05, tone.bright);
      m.beam(put(at, turn, -0.17, 1.42, 0), put(at, turn, 0.17, 1.42, 0), 0.06, 0.06, tone.bright);
    });
  }
  return m.build('city-posts', services);
}

/**
 * What is written on the foot of every tower, let into the stone in metal. One long line with
 * strokes that rise from it and hang from it, and a sign at one end. Some of the metal has gone.
 */
function buildNames(services: CityServices): () => void {
  const m = new Mason();
  for (const [list, base] of [
    [fins, PAVED],
    [roofFins, ROOF + 0.12],
  ] as const)
    for (const [i, [x, z, long, deep, , yaw]] of list.entries())
      for (const s of [-1, 1]) {
        let turn = 0;
        const roll = () => chance(i + 1, s * list.length, ++turn);
        // Across and up, from the middle of the panel. It reads the same way from either side.
        const on = (u: number, v: number, out = 0): Vec3 => {
          const [p, q] = [s * u, s * (deep + 0.47 + out)];
          return [
            x + p * Math.cos(yaw) + q * Math.sin(yaw),
            base + 2.02 + v,
            z - p * Math.sin(yaw) + q * Math.cos(yaw),
          ];
        };
        const cut = { loose: true, bevel: 0.012, turn: yaw } as const;
        const half = Math.min(2.7, long * 0.52) * (0.84 + 0.16 * roll());
        const middle = (roll() - 0.5) * (long - half) * 0.5;
        // The stone is cut back and polished under it.
        const [wide, low] = [half + 0.3, -0.64];
        const edge = [...Array(13).keys()].map((k) => {
          const t = k / 12;
          // Its top sweeps down to one side, like every other head here.
          const v = 0.76 - 0.34 * (s > 0 ? t : 1 - t) ** 1.8 - 0.3 * Math.abs(2 * t - 1) ** 9;
          return [(2 * t - 1) * wide, v] as const;
        });
        const plate = [[-wide + 0.05, low] as const, ...edge, [wide - 0.05, low] as const];
        const [back, front] = [-0.1, 0.05].map((out) =>
          plate.map(([u, v]) => on(middle + u, v, out)),
        );
        m.within([x, z], () => {
          for (let k = 2; k < plate.length; k++) {
            const [a, b, c] = [front?.[0], front?.[k - 1], front?.[k]];
            if (a && b && c) m.outward([a, b, c], on(middle, 0, -1), tone.basalt, 1, true);
          }
          plate.forEach((_, k) => {
            const next = (k + 1) % plate.length;
            const quad = [front?.[k], front?.[next], back?.[next], back?.[k]].filter((p) => !!p);
            m.outward(quad, on(middle, 0, 0), tone.basalt, 0.8, true);
          });
        });
        const first = roll() < 0.5 ? -1 : 1;
        const sign = middle + first * (half - 0.36);
        const n = 5 + Math.floor(roll() * 5);
        for (let k = 0; k < n; k++) {
          if (k > 2 && roll() < 0.16) continue;
          const [a, b] = [(k * 2 * Math.PI) / n, ((k + 1) * 2 * Math.PI) / n];
          m.beam(
            on(sign + 0.34 * Math.cos(a), 0.34 * Math.sin(a), 0.05),
            on(sign + 0.34 * Math.cos(b), 0.34 * Math.sin(b), 0.05),
            0.055,
            0.055,
            tone.bright,
            { loose: true },
          );
        }
        const [from, to] = [middle - first * half, sign - first * 0.44];
        m.beam(on(from, 0, 0.05), on(to, 0, 0.05), 0.05, 0.05, tone.alloy, { loose: true });
        let u = 0.1 + 0.1 * roll();
        const run = Math.abs(to - from);
        while (u < run - 0.08) {
          const up = roll() < 0.6;
          const tall = 0.12 + 0.36 * roll() ** 1.3;
          const at = from + first * u;
          // Here and there one has fallen out, and left nothing but its place.
          if (roll() > 0.12)
            m.block(
              on(at, (up ? 1 : -1) * tall * 0.5, 0.05),
              [0.032 + 0.02 * roll(), tall / 2, 0.028],
              roll() < 0.3 ? tone.bright : tone.alloy,
              cut,
            );
          if (up && roll() < 0.22)
            m.beam(on(at, tall, 0.05), on(at + first * 0.2, tall, 0.05), 0.045, 0.045, tone.alloy, {
              loose: true,
            });
          // They stand in groups, as words do.
          u += roll() < 0.24 ? 0.42 + 0.2 * roll() : 0.15 + 0.07 * roll();
        }
      }
  return m.build('city-names', services);
}

/** Thin lights let into the stone. They brighten together, once in every beat. */
function buildInlay(services: CityServices, material: MeshBasicMaterial): () => void {
  const m = new Mason();
  const warm = 0xffd2a0;
  /** The same light as in everything else that they left on. */
  const own = 0xe4dfa0;
  const loose = { loose: true, bevel: 0 } as const;
  for (const {
    at: [x, y, z],
    turn,
  } of alcoves)
    m.block(
      [x - 0.97 * Math.cos(turn), y + 2.72, z + 0.97 * Math.sin(turn)],
      [0.04, 0.04, 0.36],
      warm,
      { ...loose, turn },
    );
  for (let x = 134; x < 177; x += 5.4)
    for (const s of [-1, 1])
      m.block(
        [x, viaduct.level(x) + 0.2, viaduct.z + s * (viaduct.half - 0.14)],
        [0.5, 0.04, 0.03],
        warm,
        loose,
      );
  const [qx, qy, qz] = quay.at;
  for (const [x, z] of [
    [-7.4, 6.8],
    [7.4, 6.8],
    [7.4, -7.4],
  ] as const)
    m.post([qx + x, qy + 1.16, qz + z], 0.86, 0.86, 0.09, warm, 8);
  for (const { at, turn } of channelPosts())
    m.block(put(at, turn, 0, 1.4 - at[1], 0.36), [0.07, 0.55, 0.05], own, { ...loose, turn });
  // A thin one lies in every tenth tread of the back passage.
  const passage = traced(backWay);
  for (const [i, { s, level }] of flights(passage).treads.entries()) {
    if (i % 10 !== 4) continue;
    const { at, way } = passage.spot(s + 0.16);
    m.block([at[0], level - 0.02, at[2]], [0.03, 0.03, 1.5], warm, {
      ...loose,
      turn: Math.atan2(-way[1], way[0]),
    });
  }
  // Every stair has a light in every other marker, on the inner side.
  for (const way of ways) {
    if (!way.stepped) continue;
    for (const { at, turn, side, pair } of markers(traced(way)))
      if (side < 0 && pair % 2 === 0)
        m.block([at[0], at[1] + 0.395, at[2]], [0.155, 0.02, 0.155], warm, { ...loose, turn });
  }
  for (const [x, y, z] of [crest.gallery.at, crest.array.at])
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const lies = [x + 6.8 * Math.cos(a), z + 6.8 * Math.sin(a)] as const;
      if (ways.some((way) => way.stepped && traced(way).beyond(...lies) < 0.4)) continue;
      m.block([x + 6.8 * Math.cos(a), y + 0.13, z + 6.8 * Math.sin(a)], [0.34, 0.015, 0.05], own, {
        ...loose,
        turn: -a,
      });
    }
  return m.build('city-inlay', services, material);
}

/** Everything in the city that moves, and the light in its stone. */
export function buildWorks(services: CityServices) {
  const { render, physics } = services;
  const off: (() => void)[] = [buildQuay(services), buildPosts(services)];
  const inlay = new MeshBasicMaterial({ vertexColors: true });
  off.push(buildInlay(services, inlay), buildNames(services));
  const show = (object: Object3D, layer: 'world' | 'effects' = 'world') => {
    render.add(object, layer);
    off.push(() => {
      render.remove(object);
    });
  };
  const loose = (name: string, lay: (m: Mason) => void) => {
    const part = new Loose(name, services, lay);
    off.push(() => {
      part.dispose();
    });
    show(part.group);
    return part.group;
  };

  // ------------------------------------------------------------------ The well and its collars
  const collars = collarRadii.map((radius, i) => {
    const group = loose(`city-collar-${String(i + 1)}`, (m) => {
      const count = 28;
      for (let k = 0; k < count; k++) {
        const a = (k / count) * Math.PI * 2;
        const notch = k === 0;
        m.block(
          [radius * Math.cos(a), notch ? 0.12 : 0.08, radius * Math.sin(a)],
          [0.31, notch ? 0.16 : 0.12, (Math.PI * radius) / count + 0.01],
          notch ? tone.bright : k % 2 ? tone.alloy : 0xa57b57,
          { turn: -a, bevel: 0.03 },
        );
      }
      for (const s of [-1, 1])
        m.block(
          [radius * Math.cos(s * 0.16), 0.24, radius * Math.sin(s * 0.16)],
          [0.2, 0.06, 0.12],
          tone.bone,
          { turn: -s * 0.16 },
        );
    });
    group.position.set(wx, PAVED, wz);
    return { group, at: 0, goal: 0 };
  });

  const stands = buildStands('city', services, dials);
  off.push(() => {
    stands.dispose();
  });

  const car = (name: string, half: readonly [number, number], lay: (m: Mason) => void) => {
    const group = loose(name, (m) => {
      m.block([0, -0.2, 0], [half[0], 0.2, half[1]], tone.slate);
      m.block([0, -0.02, 0], [half[0] - 0.35, 0.03, half[1] - 0.35], tone.paving, { bevel: 0.01 });
      for (const s of [-1, 1]) {
        m.block([s * (half[0] - 0.12), 0.02, 0], [0.12, 0.05, half[1]], tone.alloy);
        m.block([0, 0.02, s * (half[1] - 0.12)], [half[0], 0.05, 0.12], tone.alloy);
      }
      lay(m);
    });
    let floor: ColliderHandle | null = null;
    return {
      group,
      move: ([x, y, z]: Vec3) => {
        group.position.set(x, y, z);
      },
      /** Where its floor is. It holds somebody up only while it stands still. */
      rest: ([x, y, z]: Vec3, solid: boolean) => {
        if (floor) physics.removeCollider(floor);
        floor = solid
          ? physics.addCollider({
              group: 'static',
              position: [x, y - 0.2, z],
              shape: { kind: 'box', halfExtents: [half[0], 0.2, half[1]] },
            })
          : null;
      },
      dispose: () => {
        if (floor) physics.removeCollider(floor);
        floor = null;
      },
    };
  };
  const platform = car('city-well-platform', wellLift.half, (m) => {
    m.block([3.1, 0.5, 0], [0.2, 0.55, 0.3], tone.slate);
    for (const [x, z] of [
      [-1, -1],
      [-1, 1],
      [1, 1],
      [1, -1],
    ] as const)
      m.block([x * 3.3, 0.35, z * 3.3], [0.2, 0.4, 0.2], tone.pale, { taper: 0.25 });
  });
  const trolley = car('city-crest-car', crestLift.half, (m) => {
    m.block([1.3, 0.5, 0], [0.2, 0.55, 0.3], tone.slate);
    for (const s of [-1, 1]) {
      m.block(
        [0, 0.95, s * (crestLift.half[1] - 0.12)],
        [crestLift.half[0], 0.05, 0.06],
        tone.alloy,
      );
      for (const x of [-1.6, 0, 1.6])
        m.block([x, 0.5, s * (crestLift.half[1] - 0.12)], [0.07, 0.45, 0.06], tone.slate);
    }
    m.block([1.1, -0.75, 0], [0.7, 0.4, crestLift.half[1] - 0.3], tone.deep, { bevel: 0.1 });
  });
  off.push(platform.dispose, trolley.dispose);
  const weight = loose('city-well-weight', (m) => {
    m.block([0, 0, 0], [0.32, 1.7, 1.3], tone.deep, { bevel: 0.12 });
    for (const y of [-1.2, 0, 1.2]) m.block([0, y, 0], [0.36, 0.08, 1.34], tone.alloy);
  });
  const cords = loose('city-well-cords', (m) => {
    for (const s of [-1, 1]) m.rod([0, 0, s * 0.8], [0, 1, s * 0.8], 0.035, tone.alloy);
  });

  // ------------------------------------------------------------------ The dome
  const shutters = [-1, 1].map((side) => {
    const group = loose(side < 0 ? 'city-shutter-north' : 'city-shutter-south', (m) => {
      const steps = 12;
      const r = dome.radius + 0.22;
      const point = (u: number, k: number, lift = 0): Vec3 => {
        const t = (k / steps) * 1.22;
        return [u, (r + lift) * Math.sin(t), side * (r + lift) * Math.cos(t)];
      };
      const w = dome.slit + 0.32;
      m.within([0, 0], () => {
        for (let k = 0; k < steps; k++) {
          const a = [point(-w, k), point(w, k), point(w, k + 1), point(-w, k + 1)];
          m.outward(a, [0, 0, 0], k % 2 ? tone.alloy : 0xa57b57, 1);
          m.outward(
            [...a],
            [
              0,
              60 * Math.sin(((k + 0.5) / steps) * 1.22),
              side * 60 * Math.cos(((k + 0.5) / steps) * 1.22),
            ],
            0x6f5644,
            0.8,
          );
        }
      });
      m.beam(point(-w, steps, 0.05), point(w, steps, 0.05), 0.24, 0.3, tone.bright);
      for (const u of [-w, w])
        for (let k = 0; k < steps; k++)
          m.beam(point(u, k, 0.05), point(u, k + 1, 0.05), 0.14, 0.2, tone.pale);
    });
    group.position.fromArray(dome.at);
    return { group, side, at: 0, goal: 0 };
  });
  const light = new MeshBasicMaterial({
    color: 0xffe2bd,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
  });
  const shaft = new BufferGeometry();
  {
    const [x, y, z] = crestSites.tube;
    const tall = dome.at[1] + dome.radius - 0.4 - y;
    const p: number[] = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const at = (k: number, h: number, r: number) => [x + k * c * r, y + h, z + k * s * r];
      const [low, high] = [at(-1, 0.1, 0.95), at(1, tall, 1.05)];
      p.push(...low, ...at(1, 0.1, 0.95), ...high, ...low, ...high, ...at(-1, tall, 1.05));
    }
    shaft.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
  }
  const ray = new Mesh(shaft, light);
  ray.name = 'city-dome-light';
  ray.visible = false;
  show(ray, 'effects');
  off.push(() => {
    shaft.dispose();
    light.dispose();
  });

  // ------------------------------------------------------------------ The prism and the needle
  const [px, py, pz] = crestSites.prism;
  const glass = new MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.62,
    side: DoubleSide,
    depthWrite: false,
  });
  const prism = new BufferGeometry();
  {
    const p: number[] = [];
    const c: number[] = [];
    const corner = (i: number, y: number): Vec3 => [
      0.62 * Math.cos((i * Math.PI * 2) / 3),
      y,
      0.62 * Math.sin((i * Math.PI * 2) / 3),
    ];
    const hues = [0xffc9b5, 0xcfe7ff, 0xe5cdff];
    const tint = new Color();
    for (let i = 0; i < 3; i++) {
      const quad = [corner(i, 0), corner(i + 1, 0), corner(i + 1, 1.5), corner(i, 1.5)];
      for (const [k, v] of [0, 1, 2, 0, 2, 3].entries()) {
        p.push(...(quad[v] ?? [0, 0, 0]));
        tint.setHex(hues[(i + Number(k > 2)) % 3] ?? 0xffffff);
        c.push(tint.r, tint.g, tint.b);
      }
    }
    for (const y of [0, 1.5])
      for (let i = 0; i < 3; i++) {
        p.push(...corner(i, y));
        tint.setHex(0xffffff);
        c.push(tint.r, tint.g, tint.b);
      }
    prism.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
    prism.setAttribute('color', new BufferAttribute(new Float32Array(c), 3));
  }
  const crystal = new Mesh(prism, glass);
  crystal.name = 'city-prism';
  crystal.position.set(px, py + 1.55, pz);
  show(crystal);
  off.push(hitshape(physics, 'city_veiled_sky_prism', crystal));
  off.push(() => {
    prism.dispose();
    glass.dispose();
  });
  const [nx, ny, nz] = crestSites.needle;
  const needle = loose('city-needle', (m) => {
    m.beam([0, 0, 0], [0, 0.72, 0], 0.045, 0.045, tone.bright);
    m.post([0, -0.05, 0], 0.1, 0.1, 0.1, tone.alloy, 8);
  });
  needle.position.set(nx, ny + 1.12, nz);
  off.push(hitbox(physics, 'city_contingency_transmitter', [nx, ny + 1.45, nz], [0.2, 0.4, 0.2]));
  const flare = new Mesh(
    new BufferGeometry(),
    new MeshBasicMaterial({
      color: 0xffe9cc,
      vertexColors: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
    }),
  );
  {
    const [x, y, z] = crestSites.dish;
    const p: number[] = [];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI;
      const c = Math.cos(a) * 0.55;
      const s = Math.sin(a) * 0.55;
      p.push(
        x - c,
        y + 9.5,
        z - s,
        x + c,
        y + 9.5,
        z + s,
        x + c * 3,
        y + 64,
        z + s * 3,
        x - c,
        y + 9.5,
        z - s,
        x + c * 3,
        y + 64,
        z + s * 3,
        x - c * 3,
        y + 64,
        z - s * 3,
      );
    }
    flare.geometry.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
    // It thins out towards the top, where it would otherwise end in a line across the sky.
    const fade = Float32Array.from(p, (_, i) =>
      ((i - (i % 3)) / 3) % 6 < 2 || ((i - (i % 3)) / 3) % 6 === 3 ? 1 : 0,
    );
    flare.geometry.setAttribute('color', new BufferAttribute(fade, 3));
  }
  flare.name = 'city-dish-pulse';
  flare.visible = false;
  show(flare, 'effects');
  off.push(() => {
    flare.geometry.dispose();
    flare.material.dispose();
  });

  // ------------------------------------------------------------------ The inner door
  const door = loose('city-vault-door', (m) => {
    m.block([0, 0, 0], [0.24, 2.05, 1.8], tone.alloy, { bevel: 0.05 });
    const mark = (y: number, z: number, h: number, w: number) => {
      m.block([0.26, y, z], [0.03, h, w], tone.bright, { bevel: 0.01 });
    };
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const b = ((i + 1) / 18) * Math.PI * 2;
      m.beam(
        [0.27, 1.05 + 0.62 * Math.sin(a), 0.62 * Math.cos(a)],
        [0.27, 1.05 + 0.62 * Math.sin(b), 0.62 * Math.cos(b)],
        0.06,
        0.09,
        tone.bright,
      );
      if (i < 9)
        m.beam(
          [0.27, 0.1 + 0.8 * Math.sin(a), 0.8 * Math.cos(a)],
          [0.27, 0.1 + 0.8 * Math.sin(b), 0.8 * Math.cos(b)],
          0.06,
          0.07,
          tone.pale,
        );
    }
    for (let i = 0; i < 5; i++) mark(-0.35 - i * 0.3, 0, 0.04, 0.5 - i * 0.07);
  });
  let block: ColliderHandle | null = null;
  let opened = 0;
  let opening = 0;
  const seal = (closed: boolean) => {
    if (closed && !block)
      block = physics.addCollider({
        group: 'static',
        position: doorAt,
        shape: { kind: 'box', halfExtents: [0.24, 2.05, 1.8] },
        userData: 'city_archive_closure_seal',
      });
    else if (!closed && block) {
      physics.removeCollider(block);
      block = null;
    }
  };
  off.push(() => {
    seal(false);
  });
  const poseDoor = () => {
    const t = opened * opened * (3 - 2 * opened);
    door.position.set(doorAt[0] - 0.02, doorAt[1], doorAt[2] - 3.42 * t);
  };
  seal(true);
  poseDoor();

  const air = buildAir();
  show(air.group, 'effects');
  off.push(() => {
    air.dispose();
  });

  let beat = -1;
  let seen = 0;
  const night = new Color();
  return {
    /** The floors of the two cars, and drawing them where they are. */
    floors: [platform.rest, trolley.rest] as const,
    platform: (at: Vec3) => {
      platform.move(at);
      // The weight hangs on the far side and passes the platform half way.
      const y = Math.max(3.2, wellLift.head[1] + wellLift.foot[1] - at[1] - 1.5);
      weight.position.set(wx - 3.86, y, wz);
      cords.position.set(wx - 3.86, y + 1.6, wz);
      cords.scale.y = Math.max(0.01, PAVED - 0.3 - y - 1.6);
    },
    trolley: trolley.move,
    /** Turns each collar to its mark, 1 to 4. `now` leaves the movement out. */
    collars(values: readonly number[], now: boolean) {
      stands.slide(0, values, now);
      collars.forEach((collar, i) => {
        const goal = -(((values[i] ?? 1) - 1) * Math.PI) / 2 - Math.PI / 4;
        // It always goes on in the same direction.
        while (!now && collar.goal > goal + 1e-6) collar.goal -= 2 * Math.PI;
        const turns = Math.ceil((collar.at - goal) / (2 * Math.PI) - 1e-6);
        collar.goal = goal + (now ? 0 : turns * 2 * Math.PI);
        if (!now && collar.goal > collar.at + 1e-6) collar.goal -= 2 * Math.PI;
        if (now) collar.at = collar.goal;
        collar.group.rotation.y = collar.at;
      });
    },
    /** Moves both shutters to a stop, 1 to 4, and shows the light when they agree. */
    shutters(values: readonly number[], aligned: boolean, now: boolean) {
      stands.slide(collars.length, values, now);
      shutters.forEach((shutter, i) => {
        shutter.goal = [0.02, 0.26, 0.42, 0.12][(values[i] ?? 1) - 1] ?? 0;
        if (now) shutter.at = shutter.goal;
        shutter.group.rotation.x = shutter.side * shutter.at;
      });
      ray.visible = aligned;
      if (now) seen = Number(aligned);
    },
    vault(open: boolean, now: boolean) {
      opening = Number(open);
      if (now) {
        opened = opening;
        seal(!open);
        poseDoor();
      }
    },
    update(dt: number, seconds: number, still: boolean, sky?: SkyService): boolean {
      stands.update(dt, still);
      for (const collar of collars) {
        if (haul(collar, dt, 1.9, 0.55, still)) collar.group.rotation.y = collar.at;
      }
      for (const shutter of shutters) {
        if (haul(shutter, dt, 0.27, 0.45, still))
          shutter.group.rotation.x = shutter.side * shutter.at;
      }
      if (opened !== opening) {
        opened = still ? opening : ease(opened, opening, dt / 3.4);
        poseDoor();
        if (opened > 0.5) seal(false);
      }
      const daylight = sky?.daylight ?? 1;
      const t = seconds % BEAT;
      const pulse = still ? 0.3 : Math.exp(-t * 0.55) * Math.min(1, t / 0.2);
      night.setScalar((0.32 + 1.5 * (1 - daylight)) * (0.72 + 0.9 * pulse));
      inlay.color.copy(night);
      if (ray.visible) {
        seen = still ? 1 : Math.min(1, seen + dt / 2.6);
        light.opacity = seen * (0.1 + 0.05 * Math.sin(seconds * 0.7)) * (0.5 + 0.5 * daylight);
      }
      // The needle runs a little behind the ground. Where they meet, the dish speaks.
      const phase = (seconds / (BEAT * 1.0833)) * Math.PI * 2;
      needle.rotation.z = still ? 0.5 : 0.85 * Math.sin(phase);
      const since = seconds % (BEAT * 1.0833);
      const flash = still ? 0 : Math.exp(-since * 2.2) * Math.min(1, since / 0.06);
      flare.visible = flash > 0.01 && daylight < 0.8;
      flare.material.opacity = flash * 0.5 * (1 - daylight) ** 2;
      air.update(seconds, still, sky);
      const now = Math.floor(seconds / BEAT);
      const struck = now !== beat && beat >= 0;
      beat = now;
      return struck;
    },
    dispose() {
      for (const release of off.reverse()) release();
      inlay.dispose();
    },
  };
}
export type Works = ReturnType<typeof buildWorks>;

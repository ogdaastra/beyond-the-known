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
import type { ColliderHandle, SkyService, Vec2, Vec3 } from '../../contracts';
import { buildAir } from './air';
import { haul } from '../../core';
import { hitbox, hitshape } from '../../core/hitbox';
import { alcoves, PAVED } from './courts';
import { hoop } from './hoop';
import { among, laid } from './laid';
import { along, carved, Loose, Mason, roll as chance, tone, type CityServices } from './mason';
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
  viaduct,
  ways,
  well,
} from './plan';
import { pierced } from './pierced';
import { flights, layStair, markers, traced } from './stair';
import { BEAT } from './pools';
import { buildStands, ease, put, type Dial } from './stands';
import { turned } from './turned';
import { buildLining } from './lining';
import { buildLilies, channelLight, quayPosts } from './undercroft';
import { track } from './voussoirs';
import { uneven } from '../../core/uneven';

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
  // It stands clear of the rock, so its walls go down to the bed.
  layStair(m, traced(quayStair), { treads: [0x5d5870, 0x676179, 0x544f66], foot: 6 });
  layStair(m, traced(backWay), { treads: [0x5d5870, 0x676179, 0x544f66] });
  return m.build('city-quay', services);
}

/** What is cut round: the bells under the court, the wall round the well and the marks beside it. */
function buildCurves(services: CityServices): () => void {
  const m = new Mason();
  buildLilies(m);
  buildLining(m);
  // A low wall round the well, open to the north. It rises towards the far side.
  const [r, bend] = [4.36, 1];
  const line: Vec3[] = [];
  const corner = (cx: number, cz: number, from: number) => {
    for (let k = 0; k <= 4; k++) {
      const a = from + (k * Math.PI) / 8;
      line.push([wx + cx + bend * Math.cos(a), PAVED, wz + cz + bend * Math.sin(a)]);
    }
  };
  const inner = r - bend;
  line.push([wx + 2.1, PAVED, wz - r]);
  corner(inner, -inner, -Math.PI / 2);
  corner(inner, inner, 0);
  corner(-inner, inner, Math.PI / 2);
  corner(-inner, -inner, Math.PI);
  line.push([wx - 2.1, PAVED, wz - r]);
  const way = track(line, [0, 1, 0]);
  const half = way.long / 2;
  const high = (u: number) => PAVED + 0.62 + 0.66 * Math.cos((u / half) * 1.45 - 0.12) ** 1.4;
  pierced(
    m,
    (u, y, v) => {
      const {
        at: [x, , z],
        n,
      } = way.at(u + half);
      return [x - n[2] * v, y, z + n[0] * v];
    },
    {
      ...{ half, deep: 0.17, foot: PAVED - 0.05, skirt: 0.05, seed: 8, straight: 0.42 },
      top: high,
      levels: [PAVED - 0.05, PAVED + 0.42, PAVED + 1.2],
      ...{ wide: [1.3, 2.3], paints: [tone.slate, 0x5f5a74, 0x69627e] },
    },
  );
  // Four stones round the collars, with one, two, three and four marks.
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const at: Vec3 = [wx + 8.75 * Math.cos(a), PAVED, wz + 8.75 * Math.sin(a)];
    turned(
      m,
      (u, h, v) => put(at, -a, u, h, v),
      [
        { wide: 0.46, deep: 0.76, up: -0.06 },
        { wide: 0.48, deep: 0.78, up: 0.12 },
        { wide: 0.43, deep: 0.72, up: 0.34 },
        { wide: 0.36, deep: 0.64, up: 0.42 },
      ],
      [tone.pale],
    );
    for (let k = 0; k <= i; k++)
      m.block(put(at, -a, 0, 0.435, (k - i / 2) * 0.24), [0.21, 0.02, 0.045], tone.bright, {
        turn: -a,
        loose: true,
        bevel: 0.01,
      });
  }
  buildPosts(m);
  return m.build('city-curves', services, carved());
}

/** The posts that call the cars: a stem that bows a little, with a ring to pull. */
function buildPosts(m: Mason) {
  for (const { at, turn } of Object.values(callPosts)) {
    const place = (u: number, h: number, v: number) => put(at, turn, u, h, v);
    turned(
      m,
      place,
      [
        { wide: 0.34, deep: 0.34, up: -0.1 },
        { wide: 0.33, deep: 0.33, up: 0.08 },
        { wide: 0.2, deep: 0.2, up: 0.2, on: -0.02 },
        { wide: 0.13, deep: 0.13, up: 0.5, on: -0.05 },
        { wide: 0.12, deep: 0.12, up: 0.8, on: -0.05 },
        { wide: 0.16, deep: 0.15, up: 1.02, on: -0.01 },
        { wide: 0.21, deep: 0.17, up: 1.15 },
      ],
      [tone.deep, tone.slate],
    );
    turned(
      m,
      place,
      [
        { wide: 0.21, deep: 0.17, up: 1.14 },
        { wide: 0.23, deep: 0.19, up: 1.16 },
        { wide: 0.23, deep: 0.19, up: 1.2 },
        { wide: 0.19, deep: 0.15, up: 1.225 },
      ],
      [tone.alloy],
    );
    pull(m, (u, h) => place(u, h + 1.33, 0), 0.13);
  }
}

/** A ring of metal that a hand takes hold of. It stands upright, round this place. */
function pull(m: Mason, place: (u: number, h: number) => Vec3, size: number) {
  hoop(
    m,
    (a, out, side) => {
      const [x, y, z] = place((size + out) * Math.sin(a), (size + out) * Math.cos(a));
      const [ox, , oz] = place(0, 0);
      const [px, , pz] = place(1, 0);
      return [x - (pz - oz) * side, y, z + (px - ox) * side];
    },
    { parts: 20, thick: 0.026, wide: 0.032, colour: () => tone.bright },
  );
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
  for (const [x, z] of quayPosts)
    m.post([qx + x, qy + 1.16, qz + z], channelLight + 0.12, channelLight + 0.11, 0.07, warm, 18);
  for (const { at, turn } of channelPosts())
    m.block(put(at, turn, 0, 1.4 - at[1], channelLight), [0.06, 0.55, 0.05], own, {
      ...loose,
      turn,
    });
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
  const off: (() => void)[] = [buildQuay(services), buildCurves(services)];
  const inlay = new MeshBasicMaterial({ vertexColors: true });
  off.push(buildInlay(services, inlay), buildNames(services));
  const show = (object: Object3D, layer: 'world' | 'effects' = 'world') => {
    render.add(object, layer);
    off.push(() => {
      render.remove(object);
    });
  };
  const loose = (name: string, lay: (m: Mason) => void) => {
    const part = new Loose(name, services, lay, carved());
    off.push(() => {
      part.dispose();
    });
    show(part.group);
    return part.group;
  };

  // ------------------------------------------------------------------ The well and its collars
  const collars = collarRadii.map((radius, i) => {
    const group = loose(`city-collar-${String(i + 1)}`, (m) => {
      // Curved plates of metal, that are round on top. Between them lies a dark joint.
      const [plates, parts] = [9 + i, 6];
      const step = (2 * Math.PI) / plates;
      const around = (a: number, line: readonly Vec2[]) =>
        line.map(([out, h]): Vec3 => [
          (radius + out) * Math.cos(a),
          h,
          (radius + out) * Math.sin(a),
        ]);
      for (let k = 0; k < plates; k++) {
        const [from, to] = [(k + 0.5) * step + 0.014 / radius, (k + 1.5) * step - 0.014 / radius];
        m.chain(
          Array.from({ length: parts + 1 }, (_, j) =>
            around(from + ((to - from) * j) / parts, [
              [-0.3, -0.02],
              [-0.31, 0.09],
              [-0.21, 0.17],
              [0, 0.205],
              [0.21, 0.17],
              [0.31, 0.09],
              [0.3, -0.02],
            ]),
          ),
          () => (k % 3 ? tone.alloy : 0xa57b57),
        );
      }
      m.chain(
        Array.from({ length: 41 }, (_, j) =>
          around((j / 40) * 2 * Math.PI, [
            [-0.27, -0.02],
            [-0.27, 0.08],
            [0, 0.15],
            [0.27, 0.08],
            [0.27, -0.02],
          ]),
        ),
        () => 0x3b3038,
      );
      // The one mark that counts, and two of bone beside it.
      const bump = (a: number, wide: number, deep: number, up: number, colour: number) => {
        const at: Vec3 = [radius * Math.cos(a), 0, radius * Math.sin(a)];
        turned(
          m,
          (u, h, v) => put(at, -a, u, h, v),
          [
            { wide, deep, up: 0.05 },
            { wide, deep: deep * 0.95, up: up - 0.05 },
            { wide: wide * 0.82, deep: deep * 0.82, up },
          ],
          [colour],
        );
      };
      bump(0, 0.33, 0.62, 0.31, tone.bright);
      for (const s of [-1, 1]) bump(s * 0.16, 0.2, 0.12, 0.27, tone.bone);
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
      // A tray of stone with a rim of metal, and a floor that is laid in rings.
      const [a, b] = half;
      const place = (u: number, h: number, v: number): Vec3 => [u, h, v];
      const cut = { square: 9, sides: 28 };
      turned(
        m,
        place,
        [
          { wide: a * 0.86, deep: b * 0.86, up: -0.42 },
          { wide: a * 0.97, deep: b * 0.97, up: -0.3 },
          { wide: a - 0.02, deep: b - 0.02, up: -0.12 },
          { wide: a - 0.02, deep: b - 0.02, up: -0.06 },
        ],
        [tone.deep, tone.slate, tone.slate],
        cut,
      );
      const edge = (a: number, k: number): Vec2 => {
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const far = (Math.abs(c) ** 9 + Math.abs(s) ** 9) ** (-1 / 9);
        return [(half[0] - k) * c * far, (half[1] - k) * s * far];
      };
      const around = Array.from({ length: 41 }, (_, i) => ((i + 0.5) / 40) * 2 * Math.PI);
      m.chain(
        around.map((a) =>
          (
            [
              [0.22, -0.08],
              [0.2, 0.05],
              [0.05, 0.05],
              [0, 0],
              [0, -0.08],
            ] as const
          ).map(([k, h]): Vec3 => {
            const [x, z] = edge(a, k);
            return [x, h, z];
          }),
        ),
        () => tone.alloy,
      );
      const wide = Math.min(a, b) - 0.24;
      const round = 2 * Math.PI * wide;
      const spots = around.map((a) => ((a - Math.PI / 40) * wide) % (round + 1e-9));
      laid(
        m,
        (s, up, out) => {
          // From the rim to the middle, and the corners get rounder on the way.
          const t = up / wide;
          const turn = -s / wide;
          const [x, z] = edge(turn, 0.24);
          const k = 1 - t;
          const [c, d] = [Math.cos(turn), Math.sin(turn)];
          const mild = t * t * (3 - 2 * t);
          return [
            k * (x * (1 - mild) + c * (half[0] - 0.24) * mild),
            0.005 + out,
            k * (z * (1 - mild) + d * (half[1] - 0.24) * mild),
          ];
        },
        {
          ...{ from: 0, to: round, ring: true, seed: a, joint: 0.01, edge: 0.012, proud: 0.006 },
          ...{ deep: 0.03, wear: 0, bends: (p, q) => among(spots, p, q) },
          rows: [
            { low: 0, high: wide * 0.27, wide: [1.2, 2] },
            { low: wide * 0.27, high: wide * 0.55, wide: [1.8, 2.8] },
            { low: wide * 0.55, high: wide * 0.8, wide: [3, 4.4] },
            { low: wide * 0.8, high: wide * 0.985, wide: [6, 9] },
          ],
          colour: (_, chance) => [tone.paving, 0x7b7488, 0x6b647c][Math.floor(chance * 2.99)] ?? 0,
        },
      );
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
  /** What carries the lever of a car, and the ring on it. */
  const lever = (m: Mason, x: number) => {
    const place = (u: number, h: number, v: number): Vec3 => [x + u, h, v];
    turned(
      m,
      place,
      [
        { wide: 0.26, deep: 0.36, up: -0.02 },
        { wide: 0.25, deep: 0.35, up: 0.08 },
        { wide: 0.15, deep: 0.24, up: 0.3, aside: 0.03 },
        { wide: 0.12, deep: 0.19, up: 0.62, aside: 0.04 },
        { wide: 0.16, deep: 0.24, up: 0.9, aside: 0.01 },
        { wide: 0.18, deep: 0.27, up: 0.98 },
      ],
      [tone.deep, tone.slate],
    );
    turned(
      m,
      place,
      [
        { wide: 0.19, deep: 0.28, up: 0.97 },
        { wide: 0.2, deep: 0.29, up: 1.02 },
        { wide: 0.16, deep: 0.25, up: 1.05 },
      ],
      [tone.alloy],
    );
    pull(m, (u, h) => [x, h + 1.16, u], 0.13);
  };
  const platform = car('city-well-platform', wellLift.half, (m) => {
    lever(m, 3.1);
    // Four low blades lean out of its corners.
    for (const [x, z] of [
      [-1, -1],
      [-1, 1],
      [1, 1],
      [1, -1],
    ] as const) {
      const turn = Math.atan2(x, z);
      turned(
        m,
        (u, h, v) => put([x * 3.12, 0, z * 3.12], turn, u, h, v),
        [
          { wide: 0.3, deep: 0.22, up: -0.02 },
          { wide: 0.29, deep: 0.2, up: 0.1 },
          { wide: 0.25, deep: 0.13, up: 0.4, on: 0.05 },
          { wide: 0.2, deep: 0.09, up: 0.78, on: 0.16, tilt: [x * z * 0.09, 0] },
        ],
        [tone.deep, tone.slate, tone.slate, tone.pale],
      );
    }
  });
  const trolley = car('city-crest-car', crestLift.half, (m) => {
    lever(m, 1.3);
    // Its sides are like those of a boat: low where one steps in, and high towards the rock.
    const [a, b] = crestLift.half;
    const many = 12;
    for (const s of [-1, 1]) {
      const at = (i: number) => {
        const t = i / many;
        return {
          x: a * 0.94 * (2 * t - 1),
          h: 0.34 + 0.72 * t ** 1.5,
          z: s * (b - 0.1 + 0.05 * t),
        };
      };
      const run = Array.from({ length: many + 1 }, (_, i) => at(i));
      m.chain(
        run.map(({ x, h, z }): Vec3[] => [
          [x, -0.04, s * (b - 0.2)],
          [x, h, z - s * 0.05],
          [x, h, z + s * 0.05],
          [x, -0.04, s * (b - 0.04)],
        ]),
        (part) => (part % 4 < 2 ? tone.slate : 0x5f5a74),
      );
      m.chain(
        run.map(({ x, h, z }): Vec3[] => [
          [x, h - 0.02, z - s * 0.08],
          [x, h + 0.04, z - s * 0.075],
          [x, h + 0.065, z],
          [x, h + 0.04, z + s * 0.075],
          [x, h - 0.02, z + s * 0.08],
        ]),
        () => tone.alloy,
      );
    }
    // The shoe that grips the rack.
    turned(
      m,
      (u, h, v) => [1.1 + u, h, v],
      [
        { wide: 0.4, deep: b - 0.62, up: -1.12, aside: 0.12 },
        { wide: 0.6, deep: b - 0.42, up: -0.95, aside: 0.08 },
        { wide: 0.7, deep: b - 0.3, up: -0.62 },
        { wide: 0.7, deep: b - 0.24, up: -0.34 },
      ],
      [tone.deep],
      { square: 4 },
    );
  });
  off.push(platform.dispose, trolley.dispose);
  const weight = loose('city-well-weight', (m) => {
    // One great stone like the blade of an axe, that hangs with its edge down in a yoke of metal.
    const place = (u: number, h: number, v: number): Vec3 => [u, h, v];
    const cut = { square: 6, sides: 24 };
    turned(
      m,
      place,
      [
        { wide: 0.06, deep: 0.62, up: -1.74, on: 0.1 },
        { wide: 0.11, deep: 1.06, up: -1.56, on: 0.05 },
        { wide: 0.17, deep: 1.3, up: -1.22 },
        { wide: 0.23, deep: 1.26, up: -0.8 },
        { wide: 0.28, deep: 1.02, up: -0.1, on: -0.03 },
        { wide: 0.26, deep: 0.9, up: 0.6, on: -0.03 },
        { wide: 0.22, deep: 0.92, up: 1.35 },
      ],
      [tone.pale, 0x69627e, tone.slate, 0x5f5a74, tone.slate, 0x5f5a74],
      cut,
    );
    for (const [up, tall, wide, deep] of [
      [1.33, 0.3, 0.24, 0.97],
      [0.2, 0.07, 0.28, 0.97],
    ] as const)
      turned(
        m,
        place,
        [
          { wide: wide - 0.01, deep, up: up - tall / 2 },
          { wide: wide + 0.01, deep: deep + 0.02, up: up - tall / 4 },
          { wide: wide + 0.01, deep: deep + 0.02, up: up + tall / 4 },
          { wide: wide - 0.03, deep: deep - 0.03, up: up + tall / 2 },
        ],
        [tone.alloy],
        cut,
      );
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
    // Three plates that lie over each other, each cut on a curve.
    m.block([-0.04, 0, 0], [0.2, 2.05, 1.8], 0xa57b57, { bevel: 0.05 });
    for (const [k, [low, high]] of (
      [
        [-2.05, -0.62],
        [-0.72, 0.72],
        [0.6, 2.05],
      ] as const
    ).entries()) {
      const run = Array.from({ length: 13 }, (_, i) => -1.8 + (3.6 * i) / 12);
      const bow = (z: number) => 0.16 * Math.cos((z / 1.8) * 1.4) + 0.05 * z;
      const out = 0.24 - 0.022 * (k === 1 ? 0 : 1);
      m.chain(
        run.map((z): Vec3[] => {
          const [a, b] = [k ? low + bow(z) - 0.1 : low, k < 2 ? high + bow(z) : high];
          return [
            [0.1, a, z],
            [out - 0.03, a, z],
            [out, a + 0.03, z],
            [out, b - 0.03, z],
            [out - 0.03, b, z],
            [0.1, b, z],
          ];
        }),
        () => (k === 1 ? 0xa57b57 : tone.alloy),
      );
    }
    const mark = (y: number, z: number, h: number, w: number) => {
      m.block([0.26, y, z], [0.03, h, w], tone.bright, { bevel: 0.01 });
    };
    const arc = (y: number, size: number, thick: number, to: number, colour: number) => {
      hoop(
        m,
        (a, out, side) => [0.27 + side, y + (size + out) * Math.sin(a), (size + out) * Math.cos(a)],
        { to, parts: to > 4 ? 36 : 18, thick, wide: 0.04, colour: () => colour },
      );
    };
    arc(1.05, 0.62, 0.045, 2 * Math.PI, tone.bright);
    arc(0.1, 0.8, 0.035, Math.PI, tone.pale);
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
        light.opacity = seen * (0.1 + 0.05 * uneven(seconds * 0.7)) * (0.5 + 0.5 * daylight);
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

import { DoubleSide, MeshBasicMaterial } from 'three';
import type { AirSample, Vec2, Vec3 } from '../../contracts';
import { hoop } from '../city/hoop';
import { carved, Mason, roll, tone, type CityServices } from '../city/mason';
import { limb, turned } from '../city/turned';
import { glowing } from '../glow';
import { pylons, type Bell, type Pylon } from './plan';

const { atan2, ceil, cos, floor, hypot, max, min, PI, sin } = Math;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Metal and stone that have been down here since before the sea was this deep. */
const cold = { mass: 0x2d4354, dark: 0x22333f, face: 0x3a5665, worn: 0x57757c } as const;
/** Inside a bell the lamp is close, and the stone is dry and pale. */
const dry = [0x6c8790, 0x76929a, 0x627c86] as const;
/** How far the wall of a bell stands off its pylon, and how wide the ring to stand on is. */
const WIDE = 6.2,
  RING = 2.7;
/** The ring is this far out of the water. */
const DRY = 0.34;
/** Ribs on a shaft, and how far they wind round it in a metre: a quarter turn in eighty. */
const RIBS = 8,
  LOBE = (2 * PI) / RIBS,
  WIND = PI / 160;

export const radiusAt = ({ r, head, foot }: Pylon, y: number) =>
  r * (1 + 0.62 * min(1, max(0, (head - y) / (head - foot))) ** 1.4);

/**
 * One rib and the hollow beside it: how far round from the middle of the rib, as a part of the way
 * to the next, how much of the radius, and how far out of it. A rib leans over to one side.
 */
const rib: readonly (readonly [round: number, share: number, more: number])[] = [
  [-0.27, 0.915, 0],
  [-0.07, 1, 0.66],
  [0.13, 1, 1.04],
  [0.28, 0.915, 0],
  [0.42, 0.9, 0],
  [0.58, 0.9, 0],
];
const POINTS = rib.length * RIBS;
/** How far the ribs have wound round at this level. Beside a bell they are always at the same place. */
const wound = (p: Pylon, y: number) => p.turn + WIND * (y - (p.bells[0]?.y ?? p.head));
/** Corner `i` of the shaft at this level, and so far off its skin. */
const corner = (p: Pylon, i: number, y: number, off = 0): Vec3 => {
  const [round, share, more] = rib[i % rib.length] ?? [0, 1, 0];
  const a = wound(p, y) + (floor(i / rib.length) + round) * LOBE;
  const far = radiusAt(p, y) * share + more + off;
  return [p.x + far * cos(a), y, p.z + far * sin(a)];
};
/** How far the skin of the shaft is from its middle, looking this way. */
function skin(p: Pylon, a: number, y: number) {
  const turn = ((((a - wound(p, y)) / LOBE) % 1) + 1) % 1;
  const at = turn > 0.73 ? turn - 1 : turn;
  const next = rib.findIndex(([round]) => round > at);
  const [u, v] = [rib.at(next < 0 ? -1 : next - 1), next < 0 ? rib[0] : rib[next]];
  const r = radiusAt(p, y);
  if (!u || !v) return r;
  const [near, far] = [r * u[1] + u[2], r * v[1] + v[2]];
  const [b, c] = [(at - u[0]) * LOBE, ((next < 0 ? 1 : 0) + v[0] - at) * LOBE];
  return (near * far * sin(b + c)) / (near * sin(b) + far * sin(c));
}

/** The lines that tie one pylon to the next, by their numbers, and the level at either end. */
const stays: readonly (readonly [from: string, to: string, a: number, b: number])[] = [
  ['brink', 'middle', -96, -118],
  ['middle', 'inner', -104, -96],
  ['inner', 'middle', -176, -196],
  ['inner', 'tall', -74, -88],
  ['tall', 'inner', -160, -178],
  ['tall', 'far', -58, -92],
  ['far', 'tall', -188, -206],
  ['middle', 'corner', -148, -112],
  ['far', 'north', -96, -78],
  ['west', 'edge', -120, -104],
];

/** Dressed courses between the ribs, and the ribs, which are cut to lie across their joints. */
function shaft(m: Mason, p: Pylon) {
  const fixed = [p.bed - 14, ...p.bells.flatMap(({ y }) => [y - 0.5, y + 6.1]), p.head];
  fixed.sort((a, b) => a - b);
  const levels = fixed.slice(1).flatMap((to, i) => {
    const from = fixed[i] ?? to;
    const many = max(1, Math.round((to - from) / 3.6));
    return Array.from({ length: many }, (_, k) => mix(from, to, k / many));
  });
  levels.push(p.head);
  const inBell = (y: number) => p.bells.some((bell) => y > bell.y - 0.5 && y < bell.y + 6.1);
  for (let j = 1; j < levels.length; j++) {
    const [low = 0, high = 0] = [levels[j - 1], levels[j]];
    const inside = inBell((low + high) / 2);
    for (let i = 0; i < POINTS; i++) {
      const part = i % rib.length;
      // A rib has a joint at every other level, and the stone in the hollow at the ones between.
      const own = part < 3 ? 0 : 1;
      const stone = floor((j + own) / 2);
      const chance = roll(floor((i + 2) / rib.length) * 2 + own, stone, p.x);
      const paints = own ? [cold.face, 0x33505e, cold.mass] : [cold.mass, cold.dark, 0x283b49];
      const paint = (inside ? dry : paints)[floor(chance * 3)] ?? cold.mass;
      const begins = (j + own) % 2 === 0;
      const [below, above] = begins ? [0.62, 1] : [1, 1.06];
      m.face(
        [corner(p, i, low), corner(p, i, high), corner(p, i + 1, high), corner(p, i + 1, low)],
        paint,
        [below, above, above, below],
      );
    }
  }
}

/** The metal that pulls. It hangs down between the ribs, where it is drawn the furthest. */
function collar(m: Mason, p: Pylon, y: number, bolts: boolean) {
  const close = p.bells.some((bell) => y > bell.y - 2 && y < bell.y + 7);
  const drop = [0.58, 0.5, 0.5, 0.58, 0.86, 0.86].map((h) => (close ? 0.45 : h));
  const at = (i: number, up: number, off: number): Vec3 => corner(p, i, y + up, off);
  const low = (i: number) => -(drop[i % rib.length] ?? 0.5);
  const middle: Vec3 = [p.x, y, p.z];
  for (let i = 0; i < POINTS; i++) {
    const k = i + 1;
    const paint = floor((i + 2) / rib.length) % 3 ? tone.alloy : 0xa57b57;
    const [a, b] = [0.3 - 0.06, 0.3];
    m.outward(
      [at(i, low(i), 0.17), at(k, low(k), 0.17), at(k, a, 0.2), at(i, a, 0.2)],
      middle,
      paint,
      1,
    );
    m.outward(
      [at(i, a, 0.2), at(k, a, 0.2), at(k, b, -0.05), at(i, b, -0.05)],
      middle,
      tone.bright,
      1,
    );
    m.outward(
      [
        at(i, low(i) - 0.04, -0.05),
        at(k, low(k) - 0.04, -0.05),
        at(k, low(k), 0.17),
        at(i, low(i), 0.17),
      ],
      [p.x, y + 40, p.z],
      paint,
      0.6,
    );
  }
  if (!bolts) return;
  for (let k = 0; k < RIBS; k++)
    for (const s of [-1, 1]) {
      // Long bolts, one to each side of a hollow.
      const a = (h: number) => wound(p, y + h) + (k + 0.5 + s * 0.13) * LOBE;
      const point = (h: number): Vec3 => {
        const far = skin(p, a(h), y + h) + 0.24;
        return [p.x + far * cos(a(h)), y + h, p.z + far * sin(a(h))];
      };
      m.rod(point(-1.9), point(0.62), 0.06, tone.bright, { sides: 6 });
      m.rod(point(0.36), point(0.52), 0.15, tone.alloy, { sides: 6 });
      m.rod(point(-1.62), point(-1.46), 0.15, tone.alloy, { sides: 6 });
    }
}

/** The wall of the shaft goes on above the head and winds up round it, once, like the lip of a shell. */
function crown(m: Mason, p: Pylon) {
  const { x, z, head } = p;
  const top = (i: number) => 0.9 + 5 * (i / POINTS) ** 1.5;
  const parts = 3;
  const outer = (i: number, t: number): Vec3 => {
    const up = top(i) * t;
    // It opens a little on the way.
    return corner(p, i, head + up, 0.09 * up * t);
  };
  const inner = (i: number, t: number): Vec3 => {
    const a = outer(i, t);
    const far = hypot(a[0] - x, a[2] - z);
    const thick = mix(p.r * 0.86, far, 0.12) - 0.75 + 0.05 * top(i) * t;
    return [
      x + ((a[0] - x) * thick) / far,
      a[1] - (t === 1 ? 0.35 : 0),
      z + ((a[2] - z) * thick) / far,
    ];
  };
  m.within([x, z], () => {
    const middle: Vec3 = [x, head, z];
    for (let i = 0; i < POINTS; i++) {
      const paint = i % rib.length < 3 ? cold.mass : cold.face;
      for (let j = 0; j < parts; j++) {
        const [a, b] = [j / parts, (j + 1) / parts];
        const own = j % 2 ? paint : i % rib.length < 3 ? cold.dark : 0x33505e;
        m.outward([outer(i, a), outer(i + 1, a), outer(i + 1, b), outer(i, b)], middle, own, 0.95);
        const back = [inner(i, a), inner(i + 1, a), inner(i + 1, b), inner(i, b)];
        const [q] = back;
        if (q) m.outward(back, [4 * q[0] - 3 * x, q[1], 4 * q[2] - 3 * z], cold.face, 0.86);
      }
      m.outward(
        [outer(i, 1), outer(i + 1, 1), inner(i + 1, 1), inner(i, 1)],
        [x, head - 40, z],
        cold.worn,
        1.05,
      );
    }
    // Where it has gone once round it ends in one straight cut.
    for (const [i, way] of [
      [0, -1],
      [POINTS, 1],
    ] as const) {
      const near = corner(p, way > 0 ? POINTS - 3 : 3, head + 1);
      for (let j = 0; j < parts; j++) {
        const [a, b] = [j / parts, (j + 1) / parts];
        m.outward([outer(i, a), outer(i, b), inner(i, b), inner(i, a)], near, cold.worn, 0.9);
      }
    }
    // Its floor is a shallow dish with metal in the middle.
    const ring = (share: number, up: number): Vec3[] =>
      Array.from({ length: 24 }, (_, i) => {
        const a = (i * PI) / 12;
        return [x + p.r * share * cos(a), head + up, z + p.r * share * sin(a)];
      });
    const dish = [ring(0.92, 0.3), ring(0.62, 0.24), ring(0.5, 0.05), ring(0.2, -0.05)];
    const under: Vec3 = [x, head - 30, z];
    for (let j = 1; j < dish.length; j++)
      for (let i = 0; i < 24; i++) {
        const [a, b, k] = [dish[j - 1], dish[j], (i + 1) % 24];
        const quad = [a?.[i], a?.[k], b?.[k], b?.[i]].filter((at) => at !== undefined);
        m.outward(quad, under, j === 1 ? cold.face : j === 2 ? tone.bright : tone.alloy);
      }
    m.outward(dish.at(-1) ?? [], under, tone.alloy);
  });
}

function pylon(m: Mason, lights: Mason, p: Pylon) {
  const { id, x, z, head, foot } = p;
  if (id === 'brink') m.mark('expanse_abyssal_pylon_heads');
  m.within([x, z], () => {
    shaft(m, p);
  });
  crown(m, p);
  // A light runs up in every other hollow, and leans the way that the ribs do.
  for (let k = 0; k < RIBS; k += 2)
    for (let y = ceil(p.bed / 9) * 9; y < head - 4; y += 9) {
      if (p.bells.some((bell) => y > bell.y - 5 && y < bell.y + 9)) continue;
      const ring = (h: number, wide: number) =>
        (
          [
            [-wide, 0.12],
            [wide, 0.12],
            [wide, -0.2],
            [-wide, -0.2],
          ] as const
        ).map(([side, off]): Vec3 => {
          const a = wound(p, y + h) + (k + 0.5) * LOBE;
          const far = radiusAt(p, y + h) * 0.9 + off;
          return [x + far * cos(a) - side * sin(a), y + h, z + far * sin(a) + side * cos(a)];
        });
      lights.loft([ring(-2.7, 0.05), ring(-0.6, 0.2), ring(2.7, 0.07)], [0xb6c78e], {
        loose: true,
      });
    }
  m.within([x, z], () => {
    for (let y = foot + 21; y < head - 6; y += 21) {
      if (y < p.bed - 4) continue;
      // These are the ones that hold the most.
      if (id === 'middle') m.mark(y < -150 ? 'expanse_tension_anchor_collars' : null);
      collar(m, p, y, id === 'middle');
    }
    if (id === 'middle') m.mark(null);
    collar(m, p, head - 1.5, false);
  });
  m.mark(null);
}

/** Chalky tubes laid in fans on the stone. All of them stop at one level, short of the metal. */
function weavers(m: Mason) {
  const p = pylons.find(({ id }) => id === 'middle');
  if (!p) return;
  const line = -136.1;
  for (let fan = 0; fan < 6; fan++) {
    const a = p.turn + 0.62 + fan * 0.17;
    const long = 2.5 + 0.7 * sin(fan * 2.3);
    for (let i = 0; i < 9; i++) {
      const open = (i - 4) * 0.021;
      const at = (t: number, out: number): Vec3 => {
        const b = a + open * t;
        const y = line - long * (1 - t);
        const far = skin(p, b, y) + out;
        return [p.x + far * cos(b), y, p.z + far * sin(b)];
      };
      m.rod(at(0.1 + 0.05 * (i % 3), 0.02), at(0.6, 0.06), 0.045, 0xb9b6a2, { sides: 5 });
      m.rod(at(0.6, 0.06), at(1, 0.16), 0.05, 0xd8d3bd, { sides: 5 });
      m.rod(at(1, 0.16), at(1, 0.27), 0.085, 0xe6d6a8, { sides: 5 });
    }
  }
}

/** Panes of the bells, thin enough to see the dark through. */
export const glass = () =>
  new MeshBasicMaterial({
    color: 0x8fc8cc,
    transparent: true,
    opacity: 0.13,
    depthWrite: false,
    side: DoubleSide,
  });

/** The dome from its lip to where it meets the shaft: a level, and how far it stands off there. */
const dome: readonly Vec2[] = [
  [-1.9, 1.05],
  [-1.2, 1.01],
  [0.45, 1],
  [2, 0.985],
  [3.2, 0.93],
  [4.2, 0.79],
  [5, 0.57],
  [5.6, 0.32],
  [6.3, 0],
];

const off = (level: number) => {
  const next = max(
    1,
    dome.findIndex(([h]) => h >= level),
  );
  const [a, b] = [dome[next - 1] ?? [0, 1], dome[next] ?? [0, 1]];
  return mix(a[1], b[1], (level - a[0]) / (b[0] - a[0]));
};

/**
 * Eight arms leave the shaft where its ribs are, go out over the ring and come down to the water.
 * Between them hangs a thin wall of stone with a window in it, higher towards one side.
 */
function bell(m: Mason, panes: Mason, lights: Mason, p: Pylon, { y }: Bell) {
  const { x, z } = p;
  const r = radiusAt(p, y);
  const way = wound(p, y);
  /** On the dome: this way, at this level, and so far out of its face. */
  const on = (round: number, level: number, out = 0): Vec3 => {
    const share = off(level);
    // It winds on the way that the ribs do, and faster.
    const a = round - 0.62 * LOBE * share;
    const far = mix(skin(p, a, y + level) - 0.1, r + WIDE, share) + out;
    return [x + far * cos(a), y + level, z + far * sin(a)];
  };
  const within: Vec3 = [x, y - 2, z];
  const wall = 0.24;
  /** Three narrow openings to a bay, side by side, like gills. Each is longer than the one before. */
  const edges = [0, 0.18, 0.3, 0.42, 0.54, 0.66, 0.78, 1] as const;
  const levels = [-1.9, -0.7, 0.4, 1.6, 2.7, 3.5, 4.2, 4.9, 5.6, 6.3] as const;
  const [LOW, HIGH] = [2, [4, 5, 6]] as const;
  for (let bay = 0; bay < RIBS; bay++) {
    // Behind the bench and across from it there are none.
    const open = bay % 4 !== 2;
    /** A corner of the wall: column, row, and how far off the edge of an opening it lies. */
    const at = (i: number, j: number, out: number, aside = 0, over = 0): Vec3 => {
      const slot = floor((i - 1) / 2);
      const side = i % 2 ? 1 : -1;
      const ends = open && i > 0 && i < 7 && (j === LOW || j === HIGH[slot]);
      const round = (edges[i] ?? 1) + (ends ? 0.032 * side : 0) + aside;
      return on(way + (bay + round) * LOBE, (levels[j] ?? 0) + over, out);
    };
    const gone = (i: number, j: number) =>
      open && i % 2 === 1 && j >= LOW && j < (HIGH[(i - 1) / 2] ?? 0);
    const outwards = (i: number, j: number): Vec3 => {
      const a = way + (bay + (edges[i] ?? 1) + 0.06) * LOBE;
      return [x + 90 * cos(a), y + (levels[j] ?? 0) + 60, z + 90 * sin(a)];
    };
    for (let i = 0; i < edges.length - 1; i++)
      for (let j = 0; j < levels.length - 1; j++) {
        const quad = (out: number) => [
          at(i, j, out),
          at(i + 1, j, out),
          at(i + 1, j + 1, out),
          at(i, j + 1, out),
        ];
        if (gone(i, j)) {
          panes.within([x, z], () => {
            panes.outward(quad(-wall / 2), within, 0xffffff);
          });
          continue;
        }
        const pick = floor(3 * roll(bay, floor((i + 1) / 3), y));
        const paint = [cold.face, cold.mass, 0x33505e][pick] ?? cold.mass;
        m.outward(quad(0), within, paint, 0.88 + 0.02 * j);
        // The same again for whoever is inside.
        m.outward(quad(-wall), outwards(i, j), dry[pick] ?? cold.worn, 0.94);
      }
    if (!open) continue;
    for (const [slot, high] of HIGH.entries()) {
      const i = 2 * slot + 1;
      // Metal lines each of them, and lies round its edge on both faces of the wall.
      const rows = Array.from({ length: high - LOW + 1 }, (_, k) => LOW + k);
      const over = (j: number) => (j === LOW ? -0.08 : j === high ? 0.08 : 0);
      const edge = [
        ...rows.map(
          (j) => (out: number, by: number) =>
            at(i, j, out, (over(j) ? 0 : -0.018) * by, over(j) * by),
        ),
        ...[...rows]
          .reverse()
          .map(
            (j) => (out: number, by: number) =>
              at(i + 1, j, out, (over(j) ? 0 : 0.018) * by, over(j) * by),
          ),
      ];
      edge.forEach((a, n) => {
        const b = edge[(n + 1) % edge.length] ?? a;
        // Away from the middle of the opening, beside this part of its edge.
        const beside = rows.length - 1;
        const row =
          LOW + (n < beside ? n : n === beside ? beside - 1 : n > 2 * beside ? 0 : 2 * beside - n);
        const heart = [at(i, row, -wall / 2), at(i + 1, row + 1, -wall / 2)];
        const [p0, q0] = [a(-wall / 2, 0), b(-wall / 2, 0)];
        const behind = [0, 1, 2].map(
          (k) => 1.5 * ((p0[k] ?? 0) + (q0[k] ?? 0)) - (heart[0]?.[k] ?? 0) - (heart[1]?.[k] ?? 0),
        ) as unknown as Vec3;
        const [front, back] = [0.07, -wall - 0.07];
        m.outward([a(front, 0), b(front, 0), b(back, 0), a(back, 0)], behind, tone.alloy, 1, true);
        m.outward([a(front, 0), b(front, 0), b(0.02, 1), a(0.02, 1)], within, tone.bright, 1, true);
        m.outward(
          [a(back, 0), b(back, 0), b(-wall - 0.02, 1), a(-wall - 0.02, 1)],
          outwards(i, LOW),
          tone.bright,
          1,
          true,
        );
      });
    }
  }
  for (let k = 0; k < RIBS; k++) {
    // The arm: broad where it leaves the shaft, and broad again at the lip, where it ends blunt.
    const levels = [6.2, 5.6, 5, 4.2, 3.2, 2, 0.4, -1.2, -1.9];
    const points = levels.map((level) => on(way + (k + 0.06) * LOBE, level, 0.06));
    const a = way + k * LOBE;
    limb(
      m,
      points,
      (t) => [mix(0.62, 0.3, sin(PI * min(1, t * 1.15))) + 0.05, mix(0.5, 0.3, t)],
      [cos(a), 0.3, sin(a)],
      (i) => (i % 3 === 0 ? cold.dark : cold.mass),
    );
    // A bracket from the rib below carries the ring to stand on.
    const c = way + (k + 0.05) * LOBE;
    limb(
      m,
      [
        [r + 0.5, -4.6],
        [r + 1.15, -3.2],
        [r + 1.75, -2],
        [r + RING - 0.35, -0.62],
      ].map(([far = 0, up = 0]): Vec3 => [x + far * cos(c), y + up, z + far * sin(c)]),
      (t) => [mix(0.5, 0.24, t), mix(0.6, 0.26, t)],
      [cos(c), -1, sin(c)],
      (i) => (i ? cold.mass : cold.dark),
    );
  }
  // The lip, and the kerb of the ring.
  hoop(m, (a, out, side) => on(way + a, -1.9 + side, out - 0.1), {
    ...{ parts: 48, thick: 0.24, wide: 0.13, bevel: 0.3 },
    colour: (i) => (i % 6 ? tone.alloy : tone.bright),
  });
  hoop(
    m,
    (a, out, side) => [
      x + (r + RING + out) * cos(a),
      y - 0.24 + side,
      z + (r + RING + out) * sin(a),
    ],
    { ...{ parts: 40, thick: 0.1, wide: 0.27, bevel: 0.3 }, colour: () => tone.alloy },
  );
  // Two rounds of paving, cut like slices, with the joints of one off those of the other.
  const rounds = [r * 0.88, r + 1.3, r + RING - 0.08] as const;
  m.within([x, z], () => {
    // They lie in mortar.
    for (let i = 0; i < 40; i++) {
      const [a, b] = [(i * PI) / 20, ((i + 1) * PI) / 20];
      const on = (far: number, a: number): Vec3 => [x + far * cos(a), y - 0.07, z + far * sin(a)];
      m.outward(
        [on(rounds[0], a), on(rounds[2], a), on(rounds[2], b), on(rounds[0], b)],
        [x, y - 9, z],
        0x333e47,
        0.8,
        true,
      );
    }
  });
  for (const [n, many] of [13, 21].entries()) {
    const [near = 0, far = 0] = [rounds[n], rounds[n + 1]];
    let from = way + 0.13 * n;
    const lengths = Array.from({ length: many }, (_, i) => 0.7 + 0.6 * roll(i, n, y));
    const all = lengths.reduce((sum, own) => sum + own, 0);
    for (const [i, own] of lengths.entries()) {
      const to = from + (own / all) * 2 * PI;
      const ring = (level: number, by: number): Vec3[] => {
        const arc = (radius: number, back: boolean) =>
          Array.from({ length: 4 }, (_, k): Vec3 => {
            const t = (back ? 3 - k : k) / 3;
            const a = mix(from + by / radius, to - by / radius, t);
            return [x + radius * cos(a), y + level, z + radius * sin(a)];
          });
        const round = arc(far - by, false);
        // It is closed from the middle of its long side, for its short one bends inwards.
        return [...round.slice(2), ...arc(near + by, true), ...round.slice(0, 2)];
      };
      m.loft(
        [ring(-0.45, 0.004), ring(-0.03, 0.008), ring(-0.012 * roll(i, y, n), 0.035)],
        [dry[floor(3 * roll(n, i, y))] ?? cold.worn],
        { foot: 0.5 },
      );
      from = to;
    }
  }
  // A row of small lights, high up on the shaft.
  for (let i = 0; i < 24; i++) {
    const a = way + ((i + 0.5) * 2 * PI) / 24;
    const far = skin(p, a, y + 4.7) + 0.05;
    lights.block([x + far * cos(a), y + 4.7, z + far * sin(a)], [0.07, 0.17, 0.09], 0xdadc8d, {
      ...{ turn: -a, loose: true, bevel: 0.03 },
    });
  }
  // One bench in the hollow of the shaft, dished for whoever sat on it.
  const b = way + 2.5 * LOBE;
  turned(
    m,
    (u, h, v) => [
      x + (r + 0.5 + v) * cos(b) - u * sin(b),
      y + h,
      z + (r + 0.5 + v) * sin(b) + u * cos(b),
    ],
    [
      { wide: 0.72, deep: 0.3, up: -0.02 },
      { wide: 0.62, deep: 0.24, up: 0.14 },
      { wide: 0.66, deep: 0.27, up: 0.3 },
      { wide: 0.86, deep: 0.37, up: 0.42 },
      { wide: 0.86, deep: 0.37, up: 0.49 },
      { wide: 0.76, deep: 0.28, up: 0.5 },
      { wide: 0.5, deep: 0.18, up: 0.46 },
    ],
    [cold.worn, cold.worn, cold.worn, tone.pale, tone.pale, tone.bone],
    { square: 4, sides: 20 },
  );
}

/** Where every bell is: the middle of it, and how far the air goes. */
const domes = pylons.flatMap((p) =>
  p.bells.map(({ id, y }) => ({ id, x: p.x, y, z: p.z, wide: radiusAt(p, y) + WIDE - 0.2 })),
);
/** A level spot on the ring of a bell, `turn` round from the bench. */
export function standIn(id: string, turn: number, out = 1.4): Vec3 {
  for (const p of pylons)
    for (const { id: name, y } of p.bells)
      if (name === id) {
        const a = p.turn + turn;
        const far = radiusAt(p, y) + out;
        return [p.x + far * cos(a), y, p.z + far * sin(a)];
      }
  throw new Error(`No bell ${id}`);
}
const samples = new Map(
  domes.map(({ id, y }) => [id, { level: y - DRY, stale: false } satisfies AirSample]),
);
export function bellAir([x, y, z]: Vec3): AirSample | null {
  for (const dome of domes) {
    const up = y - dome.y;
    if (up < -1.7 || up > 6) continue;
    const off = hypot(x - dome.x, z - dome.z);
    // The roof comes in towards the pylon.
    if (off < dome.wide * min(1, 1.42 - up * 0.17)) return samples.get(dome.id) ?? null;
  }
  return null;
}

export function buildPylons(services: CityServices): (() => void)[] {
  const [m, panes, lights] = [new Mason(), new Mason(), new Mason()];
  for (const p of pylons) {
    pylon(m, lights, p);
    for (const each of p.bells) {
      const find = each.id === 'brink_watch' ? 'expanse_steward_diving_alcove' : null;
      for (const part of [m, panes, lights]) part.mark(find);
      bell(m, panes, lights, p, each);
      for (const part of [m, panes, lights]) part.mark(null);
    }
  }
  m.mark('expanse_silt_weaver_rims');
  weavers(m);
  m.mark(null);
  const named = new Map(pylons.map((p) => [p.id, p]));
  for (const [from, to, high, low] of stays) {
    const [a, b] = [named.get(from), named.get(to)];
    if (!a || !b) continue;
    const away = atan2(b.z - a.z, b.x - a.x);
    for (const s of [-1, 1]) {
      const end = (p: Pylon, y: number, dir: number): Vec3 => [
        // Well inside, for it has hollows.
        p.x + (radiusAt(p, y) - 1.6) * dir * cos(away) - s * 2.6 * sin(away),
        y,
        p.z + (radiusAt(p, y) - 1.6) * dir * sin(away) + s * 2.6 * cos(away),
      ];
      const [start, stop] = [end(a, high, 1), end(b, low, -1)];
      const long = hypot(stop[0] - start[0], stop[2] - start[2]);
      // Forged broad at both ends, and hanging a little under its own weight.
      const parts = [0, 2.6, 4.6, 6.5, ...[0.2, 0.35, 0.5, 0.65, 0.8].map((t) => t * long)];
      const stations = [...parts, ...[6.5, 4.6, 2.6, 0].map((left) => long - left)].map(
        (far) => far / long,
      );
      limb(
        m,
        stations.map((t): Vec3 => [
          mix(start[0], stop[0], t),
          mix(start[1], stop[1], t) - 4 * t * (1 - t) * 0.022 * long,
          mix(start[2], stop[2], t),
        ]),
        (t) => {
          const near = min(t, 1 - t) * long;
          const more = max(0, min(1, (4 - near) / 1.6));
          return [0.34 + 0.2 * more, 0.34 + 0.42 * more];
        },
        [0, 1, 0],
        (i) => (i < 1 || i > 10 ? tone.alloy : cold.dark),
        { loose: true },
      );
    }
  }
  const panel = glass();
  return [
    m.build('expanse-pylons', services, carved(0x101a20)),
    panes.build('expanse-bell-panes', services, panel),
    lights.build('expanse-pylon-lights', services, glowing()),
  ];
}

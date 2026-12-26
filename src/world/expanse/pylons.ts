import { DoubleSide, MeshBasicMaterial } from 'three';
import type { AirSample, Vec3 } from '../../contracts';
import { hoop } from '../city/hoop';
import { Mason, stone, tone, type CityServices } from '../city/mason';
import { glowing } from '../glow';
import { pylons, type Bell, type Pylon } from './plan';

const { cos, hypot, max, min, PI, sin } = Math;

/** Metal and stone that have been down here since before the sea was this deep. */
const cold = { mass: 0x2d4354, dark: 0x22333f, face: 0x3a5665, worn: 0x57757c } as const;
/** How far the wall of a bell stands off its pylon, and how wide the ring to stand on is. */
const WIDE = 6.2,
  RING = 2.7;
/** The ring is this far out of the water. */
const DRY = 0.34;
const SIDES = 16;

export const radiusAt = ({ r, head, foot }: Pylon, y: number) =>
  r * (1 + 0.62 * min(1, max(0, (head - y) / (head - foot))) ** 1.4);
const around = ([x, y, z]: Vec3, r: number, n: number, turn = 0): Vec3[] =>
  Array.from({ length: n }, (_, i) => {
    const a = turn + (i * 2 * PI) / n;
    return [x + r * cos(a), y, z + r * sin(a)];
  });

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

function pylon(m: Mason, lights: Mason, p: Pylon) {
  const { id, x, z, head, foot, turn } = p;
  const step = 21;
  const levels: number[] = [];
  for (let y = foot; y < head - 6; y += step) levels.push(y);
  levels.push(head);
  if (id === 'brink') m.mark('expanse_abyssal_pylon_heads');
  // The shaft narrows as it goes up, and is dressed in long courses.
  m.loft(
    levels.map((y) => around([x, y, z], radiusAt(p, y), 8, turn)),
    levels.map((_, i) => (i % 2 ? cold.mass : cold.face)),
  );
  for (let k = 0; k < 4; k++) {
    const a = turn + PI / 8 + (k * PI) / 2;
    const out = (y: number, more: number): Vec3 => [
      x + (radiusAt(p, y) + more) * cos(a),
      y,
      z + (radiusAt(p, y) + more) * sin(a),
    ];
    // A rib on every other side, that ends in a prong above the head.
    for (let i = 1; i < levels.length; i++) {
      const [low = foot, high = head] = [levels[i - 1], levels[i]];
      m.beam(out(low, 0.35), out(high, 0.35), 1.5, 1.2, i % 2 ? cold.dark : cold.mass);
    }
    m.beam(out(head - 1, 0.3), out(head + 5.4 - k * 0.9, -0.4), 1.1, 0.9, cold.dark);
    // A light runs up between the ribs.
    const b = a + PI / 4;
    for (let y = Math.ceil((foot + 40) / 9) * 9; y < head - 3; y += 9)
      lights.block(
        [x + (radiusAt(p, y) * 0.93 + 0.1) * cos(b), y, z + (radiusAt(p, y) * 0.93 + 0.1) * sin(b)],
        [0.09, 2.6, 0.2],
        0xb6c78e,
        { turn: -b, loose: true, bevel: 0 },
      );
  }
  // A collar at each course. The metal pulls, and the stone is held between.
  for (const [i, y] of levels.entries()) {
    if (i === 0 || y === head) continue;
    // These are the ones that hold the most.
    if (id === 'middle') m.mark(y < -150 ? 'expanse_tension_anchor_collars' : null);
    const r = radiusAt(p, y);
    // The shaft has flat sides, and the metal is poured full against them.
    const [near, far] = [r * 0.915, r + 0.8];
    hoop(
      m,
      (a, out, side) => [
        x + ((near + far) / 2 + out) * cos(a + turn),
        y + side,
        z + ((near + far) / 2 + out) * sin(a + turn),
      ],
      {
        ...{ parts: 16, thick: (far - near) / 2, wide: 0.72, bevel: 0.12 },
        colour: (k) => (Math.floor(k / 2) % 2 ? tone.alloy : 0xa57b57),
      },
    );
    // Each rib is held in a shoe of its own.
    for (let k = 0; k < 4; k++) {
      const a = turn + PI / 8 + (k * PI) / 2;
      m.block(
        [x + (r + 0.72) * cos(a), y, z + (r + 0.72) * sin(a)],
        [0.72, 1.15, 1.08],
        k % 2 ? tone.alloy : 0xa57b57,
        { turn: -a, bevel: 0.14 },
      );
    }
  }
  if (id === 'middle') m.mark(null);
  m.block([x, head + 0.6, z], [p.r * 0.72, 0.9, p.r * 0.72], tone.alloy, { turn, bevel: 0.3 });
  m.mark(null);
}

/** Chalky tubes laid in fans on the stone. All of them stop at one level, short of the metal. */
function weavers(m: Mason) {
  const p = pylons.find(({ id }) => id === 'middle');
  if (!p) return;
  const line = -136.1;
  // The stone has eight flat sides, and these lie on it.
  const side = PI / 4;
  const face = (a: number, y: number) => {
    const off = (((a - p.turn) % side) + side) % side;
    return (radiusAt(p, y) * cos(side / 2)) / cos(off - side / 2);
  };
  for (let fan = 0; fan < 6; fan++) {
    const a = p.turn + 0.62 + fan * 0.17;
    const long = 2.5 + 0.7 * sin(fan * 2.3);
    for (let i = 0; i < 9; i++) {
      const open = (i - 4) * 0.021;
      const at = (t: number, out: number): Vec3 => {
        const b = a + open * t;
        const y = line - long * (1 - t);
        return [p.x + (face(b, y) + out) * cos(b), y, p.z + (face(b, y) + out) * sin(b)];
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

function bell(m: Mason, panes: Mason, lights: Mason, p: Pylon, { y }: Bell) {
  const { x, z, turn } = p;
  const r = radiusAt(p, y);
  const wide = r + WIDE;
  const at = (level: number): Vec3 => [x, y + level, z];
  const middle = at(1.4);
  const rings = [
    around(at(-1.7), wide - 0.25, SIDES, turn),
    around(at(0.7), wide, SIDES, turn),
    around(at(2.7), wide - 0.35, SIDES, turn),
    around(at(4.7), wide * 0.72, SIDES, turn),
    around(at(6.1), r + 0.35, SIDES, turn),
  ];
  m.within([x, z], () => {
    for (let j = 1; j < rings.length; j++)
      for (let i = 0; i < SIDES; i++) {
        const k = (i + 1) % SIDES;
        const quad = [rings[j - 1]?.[i], rings[j - 1]?.[k], rings[j]?.[k], rings[j]?.[i]].filter(
          (c) => c !== undefined,
        );
        if (j === 2 && i % 4 !== 0) continue;
        const colour = j === 4 ? tone.alloy : i % 2 ? cold.mass : cold.face;
        m.outward([...quad], middle, colour, 0.9);
        // The same again for whoever is inside.
        const within = quad.map((c): Vec3 => [
          x + (c[0] - x) * 0.965,
          c[1] - 0.12,
          z + (c[2] - z) * 0.965,
        ]);
        const [a, b, c, d] = within;
        if (a && b && c && d)
          m.outward(
            within,
            [2 * a[0] - x, 2 * a[1] - y + 1, 2 * a[2] - z],
            j === 4 ? tone.alloy : cold.worn,
            0.85,
          );
      }
  });
  panes.within([x, z], () => {
    for (let i = 0; i < SIDES; i++) {
      if (i % 4 === 0) continue;
      const k = (i + 1) % SIDES;
      const quad = [rings[1]?.[i], rings[1]?.[k], rings[2]?.[k], rings[2]?.[i]].filter(
        (c) => c !== undefined,
      );
      panes.outward(quad, middle, 0xffffff);
    }
  });
  for (let i = 0; i < SIDES; i++) {
    // Straps over the seams of the roof, a hoop round the middle of it, and a stud where they meet.
    const [eave, bend, crown] = [rings[2]?.[i], rings[3]?.[i], rings[4]?.[i]];
    const beside = rings[3]?.[(i + 1) % SIDES];
    if (eave && bend && crown && beside) {
      m.beam(eave, bend, 0.13, 0.12, tone.alloy, { loose: true });
      m.beam(bend, crown, 0.13, 0.12, tone.bright, { loose: true });
      m.beam(bend, beside, 0.2, 0.16, tone.alloy, { loose: true });
      const over = rings[2]?.[(i + 1) % SIDES];
      if (over) m.beam(eave, over, 0.24, 0.18, tone.alloy, { loose: true });
      m.block(bend, [0.17, 0.17, 0.17], tone.bright, {
        turn: -(turn + (i * 2 * PI) / SIDES),
        loose: true,
      });
    }
    const [low, high] = [rings[1]?.[i], rings[2]?.[i]];
    if (low && high) m.beam(low, high, 0.26, 0.26, tone.alloy, { loose: true });
    const [foot, next] = [rings[0]?.[i], rings[0]?.[(i + 1) % SIDES]];
    if (foot && next) m.beam(foot, next, 0.4, 0.5, tone.alloy, { loose: true });
    // The ring to stand on, and a light under the lip of it.
    const a = turn + ((i + 0.5) * 2 * PI) / SIDES;
    const [near, far] = [r * 0.9, r + RING];
    hoop(
      m,
      (b, out, side) => [
        x + ((near + far) / 2 + out) * cos(b),
        y - 0.2 + side,
        z + ((near + far) / 2 + out) * sin(b),
      ],
      {
        ...{ from: a - PI / SIDES + 0.002, to: a + PI / SIDES - 0.002, parts: 2 },
        ...{ thick: (far - near) / 2, wide: 0.2, bevel: 0.04 },
        colour: () => (i % 3 ? cold.face : cold.worn),
      },
    );
    lights.block(
      [x + (r + 0.5) * cos(a), y + 5.05, z + (r + 0.5) * sin(a)],
      [0.1, 0.09, (PI * (r + 0.5)) / SIDES],
      0xdadc8d,
      { turn: -a, loose: true, bevel: 0 },
    );
  }
  // Arms carry the ring and the wall.
  for (let i = 0; i < 8; i++) {
    const a = turn + (i * PI) / 4 + PI / 16;
    m.beam(
      [x + (r + 0.2) * cos(a), y - 3.4, z + (r + 0.2) * sin(a)],
      [x + (wide - 0.4) * cos(a), y - 1.5, z + (wide - 0.4) * sin(a)],
      0.34,
      0.5,
      cold.dark,
      { loose: true },
    );
  }
  // One bench against the shaft, and a rack beside it.
  const b = turn + PI * 0.62;
  m.block(
    [x + (r + 0.55) * cos(b), y + 0.24, z + (r + 0.55) * sin(b)],
    [0.3, 0.24, 0.9],
    tone.pale,
    { turn: -b },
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
    const away = Math.atan2(b.z - a.z, b.x - a.x);
    for (const s of [-1, 1]) {
      const end = (p: Pylon, y: number, dir: number): Vec3 => [
        // Well inside, for its sides are flat.
        p.x + (radiusAt(p, y) - 1.6) * dir * cos(away) - s * 2.6 * sin(away),
        y,
        p.z + (radiusAt(p, y) - 1.6) * dir * sin(away) + s * 2.6 * cos(away),
      ];
      const [start, stop] = [end(a, high, 1), end(b, low, -1)];
      m.rod(start, stop, 0.42, cold.dark, { sides: 5 });
      for (const t of [0.05, 0.95])
        m.block(
          [
            start[0] + (stop[0] - start[0]) * t,
            start[1] + (stop[1] - start[1]) * t,
            start[2] + (stop[2] - start[2]) * t,
          ],
          [1.1, 0.7, 0.7],
          tone.alloy,
          { turn: -away, loose: true },
        );
    }
  }
  const panel = glass();
  return [
    m.build('expanse-pylons', services, stone(0x101a20)),
    panes.build('expanse-bell-panes', services, panel),
    lights.build('expanse-pylon-lights', services, glowing()),
  ];
}

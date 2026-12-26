import type { BufferGeometry } from 'three';
import {
  Carver,
  blend,
  curve,
  dice,
  dim,
  lerp,
  lumps,
  shade,
  smooth,
  tipped,
  TAU,
  TURN,
  type Paint,
  type Placing,
  type Shade,
  type Spot,
  type Triple,
} from './carve';
import type { DepositModel } from './deposit-models';
import { bare, sprinkle, valve, whelk } from './early-finds';
import { rosette } from './material-models';
import { landModels } from './wayside-land';

/**
 * What one comes past on the open bed of the sea, far from everything that was built. Nothing here
 * is taken. All of it stands in metres, with the bed at 0.
 */
const { cos, sin, sqrt, PI, max, min } = Math;

/** Wood that has been under water for longer than it ever stood. */
const [bog, sodden, bleached, fuzz] = [
  shade(0x17130f, 0.05),
  shade(0x4a3a2c, 0.06),
  shade(0x86755c, 0.05),
  shade(0x5f7a5a, 0.12),
];
const timber =
  (wide: number): Paint =>
  ({ u, v, up }) => {
    // The grain winds with the trunk, and lies open where the bark has gone.
    const grain = sin((v + u * 2.4) * TAU * 7) * 0.5 + 0.5;
    const bare = blend(sodden, bleached, 0.55 * grain + 0.3 * lumps(u * 26, v * 5, wide));
    const old = blend(bog, bare, 0.35 + 0.65 * smooth(grain + lumps(u * 9, v * 3, 4), 0.2, 0.8));
    return blend(old, fuzz, 0.62 * smooth(up + lumps(u * 14, v * 4, 9), 0.35, 1));
  };

/** A trunk that winds round nothing, from its foot at 0 to `long` metres along +Y. */
function winding(long: number, turns: number, [wide, thin]: readonly [number, number], out = 0.34) {
  const steps = Math.round(long * 11);
  const line = Array.from({ length: steps + 1 }, (_, i): Triple => {
    const t = i / steps;
    const r = out * sin(PI * min(1, 0.12 + t * 0.86)) ** 0.6;
    return [cos(t * turns * TAU) * r, t * long, sin(t * turns * TAU) * r];
  });
  return {
    line,
    half: (t: number) => lerp(wide, thin, t) + wide * 0.75 * (1 - t) ** 11,
  };
}

/** Roots that let go of the ground, all round the foot of a trunk. Each splits once on its way. */
function roots(c: Carver, reach: number, seed: number, down: number): void {
  const roll = dice(seed);
  for (let i = 0; i < 9; i++) {
    const a = i * TURN + roll(-0.25, 0.25);
    const [long, thick] = [reach * roll(0.5, 1.15), roll(0.07, 0.16)];
    let turn = roll(-0.4, 0.4);
    const line: Triple[] = [[cos(a) * 0.06, 0.26, sin(a) * 0.06]];
    let [x, z] = [cos(a) * 0.14, sin(a) * 0.14];
    for (let k = 1; k <= 5; k++) {
      const t = k / 5;
      // It went where the ground was soft, and that was never straight on.
      turn += roll(-0.55, 0.55);
      x += (cos(a + turn) * long) / 5;
      z += (sin(a + turn) * long) / 5;
      line.push([x, 0.14 * (1 - t) - down * t ** 1.4 * roll(0.8, 1.15), z]);
    }
    c.tube(timber(i), curve(line, 20), (t) => thick * (1 - t) ** 0.7 + 0.012, 7);
    const fork = line[3] ?? [0, 0, 0];
    const b = a + turn + (i % 2 ? 0.9 : -0.9);
    c.tube(
      timber(i + 5),
      curve([fork, [fork[0] + cos(b) * long * 0.2, fork[1] - down * 0.12, fork[2] + sin(b) * long * 0.2], [fork[0] + cos(b + 0.4) * long * 0.42, fork[1] - down * 0.5, fork[2] + sin(b + 0.4) * long * 0.42]], 10), // prettier-ignore
      (t) => thick * 0.55 * (1 - t) ** 0.8 + 0.008,
      6,
    );
  }
}

/** One that came down whole. It lies along +X, with its roots in the water at one end. */
function fallenTrunk(): BufferGeometry {
  const c = new Carver();
  const roll = dice(211);
  c.group({ at: [-3.7, 0.62, 0], turn: [0, 0, -PI / 2 - 0.055] }, () => {
    const { line, half } = winding(8.2, 2.7, [0.27, 0.09]);
    c.tube(timber(1), line, half, 14, { lobes: 5, depth: 0.05, twist: 5 });
    c.group({ turn: [0, 0.4, 0] }, () => {
      roots(c, 1.35, 5, 0.5);
    });
    // What is left of the leaves is a stub at every half turn.
    for (let i = 0; i < 7; i++) {
      const at = line[Math.round(line.length * (0.3 + 0.095 * i))] ?? [0, 0, 0];
      const a = i * PI + roll(-0.4, 0.4);
      const long = roll(0.2, 0.62);
      c.tube(
        timber(i + 3),
        curve([at, [at[0] + cos(a) * long * 0.6, at[1] + 0.12, at[2] + sin(a) * long * 0.6], [at[0] + cos(a) * long, at[1] + 0.34, at[2] + sin(a) * long]], 7), // prettier-ignore
        (t) => 0.06 * (1 - 0.55 * t),
        7,
      );
    }
  });
  for (const [x, z, s] of [
    [-1.6, 0.42, 1],
    [0.7, 0.36, 0.8],
    [2.3, 0.3, 0.7],
  ] as const)
    // prettier-ignore
    c.group({ at: [x, 0.02, z], scale: s }, () => {
      rosette(c, [shade(0x4c2d3f, 0.3), shade(0xc9748a, 0.42)], 9, Math.round(x * 10), {
        far: 0.3,
        high: 0.26,
        wide: 0.13,
      });
    });
  return c.build(0.3, 0.4);
}

/** One that is still standing, on roots that the water has washed the soil out from under. */
function standingStump(): BufferGeometry {
  const c = new Carver();
  c.group({ at: [0, 0.62, 0], turn: [0.07, 0, 0.1] }, () => {
    const { line, half } = winding(2.9, 0.95, [0.33, 0.24], 0.26);
    c.tube(timber(2), line, half, 16, { lobes: 5, depth: 0.06, twist: 2 });
    roots(c, 1.5, 9, 0.78);
    // It broke in the wind: one side tore away in long splinters, and the other gave at once.
    const [x, y, z] = line[line.length - 1] ?? [0, 0, 0];
    const roll = dice(31);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU;
      const tall = 0.12 + 0.6 * max(0, cos(a - 0.6)) * roll(0.6, 1.1);
      const at = (r: number, up: number): Triple => [x + cos(a) * r, y + up, z + sin(a) * r];
      c.tube(
        timber(i),
        curve([at(0.13, -0.35), at(0.15, 0), at(0.17, tall * 0.6), at(0.2, tall)], 9),
        (t) => 0.105 * (1 - t) ** 0.55 + 0.003,
        6,
        { square: 4 },
      );
    }
  });
  // The rest of it lies where it fell.
  c.group({ at: [1.5, 0.17, 0.9], turn: [0.06, 0.55, -PI / 2 + 0.03] }, () => {
    const { line, half } = winding(3.4, 1.2, [0.2, 0.08], 0.2);
    c.tube(timber(4), line, half, 12, { lobes: 5, depth: 0.05, twist: 2 });
  });
  for (const [a, r, s] of [
    [0.6, 0.75, 1],
    [2.9, 0.6, 0.8],
    [4.6, 0.9, 0.9],
  ] as const)
    // prettier-ignore
    c.group({ at: [cos(a) * r, 0, sin(a) * r], scale: s }, () => {
      rosette(c, [shade(0x4c2d3f, 0.3), shade(0xc9748a, 0.42)], 8, Math.round(a * 10), {
        far: 0.3,
        high: 0.26,
        wide: 0.13,
      });
    });
  return c.build(0.35, 0.4);
}

/** Ground that hot water built, out of what it carried, and that went cold when the water stopped. */
const [soot, rust, ochre, crust] = [
  shade(0x181617, 0.03),
  shade(0x5a3222, 0.03),
  shade(0xa8763a, 0.04),
  shade(0xa9a894, 0.06),
];
const flueSkin =
  (seed: number) =>
  ({ u, v, up, rise, y }: Spot): Shade => {
    const run = lumps(v * 11 + seed, y * 1.3, seed * 3);
    const body = blend(soot, rust, 0.5 + 0.9 * run + 0.25 * rise);
    const stained = blend(body, ochre, 0.75 * smooth(run + 0.35 * (1 - u), 0.18, 0.46));
    return blend(stained, crust, 0.6 * smooth(up + run, 0.5, 1.05));
  };
/** A pipe that stands on its origin. It is hollow, as far down as anybody can see. */
function flue(c: Carver, tall: number, half: number, seed: number, placing: Placing): void {
  c.turned(
    ({ u, ...spot }) =>
      // Black inside, from the soot of the last of it.
      u < 0.24
        ? blend(shade(0x050506), soot, smooth(u, 0.1, 0.24))
        : flueSkin(seed)({ ...spot, u: (u - 0.24) / 0.76 }),
    [
      [tall - max(0.5, tall * 0.4), half * 0.12],
      [tall - 0.3, half * 0.36],
      [tall - 0.04, half * 0.44],
      [tall + 0.03, half * 0.62],
      [tall - 0.06, half * 0.78],
      [tall * 0.82, half * 0.74],
      [tall * 0.6, half * 0.95],
      [tall * 0.4, half * 0.9],
      [tall * 0.2, half * 1.2],
      [tall * 0.06, half * 1.5],
      [-0.25, half * 2],
    ],
    26,
    { steps: 40, lobes: 5, depth: 0.05, uneven: 0.42, twist: 0.9, ...placing },
  );
}
function flues(
  stand: readonly (readonly [x: number, z: number, tall: number, half: number])[],
  fallen: readonly (readonly [x: number, z: number, turn: number, long: number, half: number])[],
  wide: number,
  seed: number,
): BufferGeometry {
  const c = new Carver();
  const roll = dice(seed);
  c.bed(
    ({ rise, u }) =>
      blend(blend(soot, rust, 0.5 + 0.8 * rise), shade(0x4a4640), smooth(u, 0.45, 1)),
    wide,
    0.42,
    seed,
    { rough: 0.16, rings: 13, sides: 52, sink: 0.45 },
  );
  for (const [i, [x, z, tall, half]] of stand.entries())
    flue(c, tall, half, seed + i, {
      at: [x, 0.1, z],
      turn: tipped(roll(0, TAU), roll(0.02, 0.11), roll(0, TAU)),
    });
  for (const [i, [x, z, turn, long, half]] of fallen.entries())
    c.turned(
      ({ u, ...spot }) =>
        // The broken end shows every coat that the water laid down inside.
        u < 0.2
          ? blend(blend(ochre, soot, 0.5 + 0.5 * sin(u * 150)), shade(0x050506), smooth(u, 0.05, 0))
          : flueSkin(seed + 20 + i)({ ...spot, u }),
      [
        [long - 0.4, half * 0.2],
        [long - 0.02, half * 0.4],
        [long, half * 0.7],
        [long - 0.05, half],
        [long * 0.5, half * 1.12],
        [0.05, half],
        [0, half * 0.5],
        [0.1, 0.01],
      ],
      22,
      {
        ...{ steps: 34, lobes: 5, depth: 0.05, uneven: 0.36 },
        at: [x, half * 0.72 + 0.05, z],
        turn: [0, turn, PI / 2 - 0.05],
      },
    );
  sprinkle(c, [bare(0x201c1c, 0x5b4636, 0x8a7a5c), flueSkin(3)], 34, seed, {
    size: 0.17,
    from: 0.5,
    to: wide * 1.05,
    rise: (r) => 0.3 * (1 - r / wide),
  });
  return c.build(0.4, 0.3);
}

/** A wall of beds came down, and the largest piece did not go all the way. */
const bedding =
  (seed: number): Paint =>
  ({ x, y, z, up }) => {
    const wave = 0.12 * lumps(x * 0.7, seed, z * 0.7);
    const line = lumps(seed, (y + wave) * 9, 2) + 0.6 * lumps(seed, (y + wave) * 27, 5);
    const stone = blend(shade(0x2f3b44), shade(0x6b7f86), 0.5 + 0.9 * line);
    const warm = blend(stone, shade(0x8a7466), 0.5 * smooth(line, 0.2, 0.5));
    return blend(warm, shade(0x93a184), 0.55 * smooth(up + lumps(x * 2, y, z * 2), 0.55, 1.2));
  };
function rubble(c: Carver, count: number, seed: number, wide: number, clear: number): void {
  const roll = dice(seed);
  for (let i = 0; i < count; i++) {
    const [a, r] = [i * TURN, wide * sqrt((i + 1) / count)];
    // Nothing lies in the way under the slab.
    const [x, z] = [cos(a) * r, sin(a) * r * 0.75];
    if (Math.abs(z) < 1.5 && Math.abs(x) < clear) continue;
    const s = roll(0.12, 0.42);
    c.rock(bedding(seed + i), {
      at: [x, s * 0.2, z],
      size: [s * 1.3, s * 0.7, s],
      turn: [roll(-0.3, 0.3), roll(0, TAU), roll(-0.3, 0.3)],
      seed: seed * 17 + i,
      detail: 2,
    });
  }
}
/** Some beds that stayed together: each of them a little shorter than the one under it. */
function beds(
  c: Carver,
  [long, deep]: readonly [number, number],
  thick: readonly number[],
  seed: number,
  placing: Placing,
): void {
  // prettier-ignore
  const roll = dice(seed);
  c.group(placing, () => {
    let y = 0;
    for (const [i, each] of thick.entries()) {
      const less = 1 - 0.09 * i * roll(0.6, 1.4);
      c.slab(bedding(seed + i), [long * less, each, deep * less], seed * 3 + i, {
        ...{ corners: 9, bevel: 0.2 },
        at: [roll(-0.16, 0.16), y, roll(-0.14, 0.14)],
      });
      y += each * 0.94;
    }
  });
}
function leaningSlab(): BufferGeometry {
  const c = new Carver();
  c.rock(bedding(1), { at: [2.2, 0.55, 0.1], size: [1.15, 1.4, 1.6], seed: 41, cuts: 11, lump: 0.1, detail: 4 }); // prettier-ignore
  beds(c, [8.6, 5.4], [0.34, 0.2, 0.3], 43, { at: [-0.4, 0.72, 0], turn: [0.05, 0.12, 0.3] });
  beds(c, [3.6, 3], [0.24, 0.17], 47, { at: [-2, 1.12, 0.35], turn: [0.03, 0.7, 0.34] });
  beds(c, [2.9, 2.2], [0.3, 0.22], 53, { at: [4.2, -0.08, 1.6], turn: [0.14, 0.5, -0.18] });
  rubble(c, 26, 3, 5.1, 3.4);
  return c.build(0.35, 0.36);
}
function proppedSlabs(): BufferGeometry {
  const c = new Carver();
  // Two halves of one bed, that broke over a hump and came to rest against each other.
  beds(c, [5.2, 4.3], [0.36, 0.22, 0.24], 61, { at: [-1.75, 0.72, 0], turn: [0.04, 0.06, 0.62] });
  beds(c, [4.9, 3.8], [0.36, 0.22, 0.24], 67, {
    at: [1.75, 0.56, 0.35],
    turn: [-0.05, -0.1, -0.57],
  });
  c.rock(bedding(6), { at: [-3.4, 0.2, 1.5], size: [0.95, 0.72, 0.8], seed: 71, cuts: 11, lump: 0.1, detail: 4 }); // prettier-ignore
  c.rock(bedding(7), { at: [3.5, 0.15, -1.3], size: [0.8, 0.6, 0.95], seed: 73, cuts: 11, lump: 0.1, detail: 3 }); // prettier-ignore
  rubble(c, 24, 5, 4.6, 2.6);
  return c.build(0.35, 0.36);
}

const [horn, amber, thin] = [shade(0x4a2a16, 0.3), shade(0xb87832, 0.42), shade(0xf0c27a, 0.48)];
/** An egg case with a flange that winds round it, so that it can be screwed into the sand. */
function screwed(c: Carver, tall: number, empty: boolean, placing: Placing): void {
  const half = tall * 0.3;
  const wide = (t: number) => half * sin(PI * min(1, 0.1 + 0.86 * t)) ** 0.7;
  c.group(placing, () => {
    c.turned(
      ({ u, v }) => {
        const vein = 0.5 + 0.5 * sin((v * 3 + u * 5) * TAU);
        const skin = blend(horn, amber, 0.35 + 0.5 * vein * u);
        // Whoever is still in there shows as something darker.
        return empty ? blend(skin, thin, 0.6) : blend(skin, horn, 0.55 * smooth(lumps(v * 4, u * 3, tall * 9), 0, 0.3)); // prettier-ignore
      },
      empty
        ? // The lid has gone, and it is hollow.
          [[0.2, 0.3], [0.5, 0.62], [0.8, 0.74], [0.86, 0.86], [0.7, 0.98], [0.45, 1], [0.2, 0.7], [0, 0.2]].map(([y = 0, r = 0]) => [y * tall, r * half] as const) // prettier-ignore
        : Array.from({ length: 9 }, (_, i) => [tall * (1 - i / 8), i ? wide(1 - i / 8) : 0.004] as const), // prettier-ignore
      16,
      { steps: 18, uneven: 0.1 },
    );
    const steps = 46;
    c.leaf(
      ({ v }) => blend(horn, amber, 0.5 + 0.5 * v),
      Array.from({ length: steps + 1 }, (_, i): Triple => {
        const t = lerp(0.04, empty ? 0.8 : 0.94, i / steps);
        const r = (empty ? max(half * 0.5, wide(t) * 0.98) : wide(t)) + half * 0.16;
        return [cos(t * 2.6 * TAU) * r, t * tall, sin(t * 2.6 * TAU) * r];
      }),
      {
        side: [0.3, 1, 0.3],
        width: (t) => half * 0.62 * sin(PI * min(1, 0.06 + 0.9 * t)) ** 0.5,
        cup: 0.3,
        across: 3,
      },
    );
  });
}
function clutch(ring: boolean): BufferGeometry {
  const c = new Carver();
  const roll = dice(ring ? 83 : 79);
  const count = ring ? 13 : 15;
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    // Laid one after another, by something that kept moving.
    const [x, z] = ring
      ? [cos(t * 5.2) * (0.62 + 0.4 * t), sin(t * 5.2) * (0.62 + 0.4 * t)]
      : [lerp(-2, 2, t) + roll(-0.06, 0.06), 0.34 * sin(t * 4.4) + roll(-0.07, 0.07)];
    const empty = roll() < 0.3;
    const lies = i === (ring ? 9 : 4);
    screwed(c, roll(0.36, 0.5), empty, {
      at: [x, lies ? 0.13 : roll(-0.12, -0.04), z],
      turn: lies ? [1.45, 0.6, 0] : tipped(roll(0, TAU), roll(0.02, 0.24), roll(0, TAU)),
    });
  }
  if (ring) c.rock(bare(0x3d4a50, 0x7b8a86, 0x9ea58c), { at: [0, 0.05, 0], size: [0.42, 0.34, 0.36], seed: 7, detail: 3 }); // prettier-ignore
  return c.build(0.1, 0.35);
}

type Tints = readonly [Shade, Shade, Shade];
const shells: readonly Tints[] = [
  [shade(0x8c5a4e, 0.2), shade(0xd0a594, 0.28), shade(0xe8d6cc, 0.36)],
  [shade(0x7d6a54, 0.2), shade(0xc2b196, 0.26), shade(0xe2d8c4, 0.36)],
  [shade(0x584a55, 0.22), shade(0xa28e92, 0.28), shade(0xd6ccd4, 0.36)],
];
const tintsOf = (i: number): Tints => shells[i % shells.length] ?? [horn, amber, thin];
/** Heaps that are kept apart: open shells, sea snails, round stones, spines, and what is left over. */
function sorted(order: readonly number[], seed: number): BufferGeometry {
  const c = new Carver();
  const roll = dice(seed);
  const heap = (kind: number, count: number, wide: number) => {
    for (let i = 0; i < count; i++) {
      const [a, r] = [i * TURN + seed, wide * sqrt(i / count)];
      // The largest are at the bottom.
      const y = 0.32 * (1 - r / wide) * (count > 12 ? 1 : 0.6);
      const [x, z, s] = [cos(a) * r, sin(a) * r, lerp(0.85, 1.2, r / wide) * roll(0.85, 1.15)];
      if (kind === 0)
        valve(c, 0.2 * s, tintsOf(i), i % 3 ? 9 : 5, {
          at: [x - 0.08 * cos(a), y, z],
          turn: [roll(-0.5, 0.5), roll(0, TAU), roll(-0.5, 0.5)],
        });
      else if (kind === 1)
        whelk(c, 0.17 * s, tintsOf(i + 1), {
          at: [x, y + 0.05, z],
          turn: [roll(1.1, 1.7), roll(0, TAU), roll(-2, 2)],
        });
      else if (kind === 2)
        c.rock(({ up, rise }) => blend(shade(0x3b4650), shade(0x9aa8a8), 0.35 + 0.4 * up + rise), {
          at: [x, y + 0.03, z],
          size: [0.1 * s, 0.075 * s, 0.09 * s],
          turn: [0, roll(0, TAU), 0],
          ...{ seed: i, cuts: 0, detail: 2 },
        });
      else {
        const [turn, long] = [roll(-0.35, 0.35) + 0.4, 0.42 * s];
        const [dx, dz] = [cos(turn) * long, sin(turn) * long];
        c.tube(
          ({ u }) => blend(shade(0x3c2440, 0.3), shade(0xc79cb4, 0.36), smooth(u + 0.1 * sin(u * 40), 0, 0.8)), // prettier-ignore
          [[x * 0.6 - dx, 0.04 + y, z * 0.7 - dz], [x * 0.6, 0.07 + y, z * 0.7], [x * 0.6 + dx, 0.05 + y, z * 0.7 + dz]], // prettier-ignore
          (t) => 0.024 * (1 - 0.9 * t),
          7,
        );
      }
    }
  };
  for (const [i, kind] of order.entries()) {
    const [a, r] = [(i / order.length) * TAU + roll(-0.25, 0.25), roll(0.95, 1.4)];
    c.group({ at: [cos(a) * r, 0.02, sin(a) * r], turn: [0, a, 0] }, () => {
      if (kind < 4) heap(kind, [12, 7, 22, 17][kind] ?? 12, [0.4, 0.34, 0.32, 0.3][kind] ?? 0.3);
      else {
        // A strip of crate, which goes with none of the others.
        c.leaf(({ v, u }) => dim(shade(0xd8632f, 0.12), 0.8 + 0.2 * sin(u * 30) * v), curve([[-0.24, 0.03, 0], [-0.05, 0.08, 0.05], [0.12, 0.05, -0.02], [0.27, 0.13, 0.03]], 10), { side: [0, 0.1, 1], width: (t) => 0.13 - 0.05 * t, ripple: [2, 0.12] }); // prettier-ignore
      }
    });
  }
  return c.build(0.06, 0.25);
}

const still = { aim: 0.6, glow: 0 } as const;
export const waysideModels: Readonly<Record<string, DepositModel>> = {
  way_timber: {
    ...{ geometry: fallenTrunk, looks: [fallenTrunk, standingStump] },
    ...{ material: 'stone', chips: 0x86755c, ...still },
  },
  way_flues: {
    geometry: () => tallFlues(),
    looks: [
      () => tallFlues(),
      () =>
        flues(
          [
            [0.4, 0.2, 2.5, 0.34],
            [-0.7, 0.7, 1.7, 0.3],
            [1.5, -0.7, 1.3, 0.27],
            [-1.6, -0.5, 1.9, 0.28],
            [0.3, -1.4, 0.8, 0.26],
            [2.1, 0.9, 0.65, 0.24],
          ],
          [
            [1.1, 2.2, 0.35, 1.7, 0.27],
            [3.1, 2.9, 0.62, 1.2, 0.22],
          ],
          2.9,
          97,
        ),
    ],
    ...{ material: 'stone', chips: 0x5a3222, ...still },
  },
  way_slabs: {
    ...{ geometry: leaningSlab, looks: [leaningSlab, proppedSlabs] },
    ...{ material: 'stone', chips: 0x6b7f86, ...still },
  },
  way_eggs: {
    geometry: () => clutch(false),
    looks: [() => clutch(false), () => clutch(true)],
    ...{ material: 'plant', chips: 0xb87832, ...still },
  },
  way_sorted: {
    geometry: () => sorted([0, 2, 1, 3, 4], 101),
    looks: [() => sorted([0, 2, 1, 3, 4], 101), () => sorted([2, 0, 3, 1, 2], 103)],
    ...{ material: 'grain', chips: 0xc2b196, ...still },
  },
  ...landModels,
};
function tallFlues(): BufferGeometry {
  return flues(
    [
      [0, 0, 4.4, 0.42],
      [0.95, 0.5, 3.1, 0.36],
      [-0.9, 0.6, 2.3, 0.33],
      [0.35, -1.05, 1.5, 0.3],
      [-1.3, -0.8, 0.9, 0.3],
    ],
    [[1.2, 2.1, -0.4, 2.3, 0.33]],
    2.3,
    89,
  );
}

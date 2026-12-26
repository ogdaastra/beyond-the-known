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
  type Triple,
} from './carve';
import type { DepositModel } from './deposit-models';
import { bare, block, sprinkle } from './early-finds';
import { pieces, rosette } from './material-models';

const { abs, cos, sin, sqrt, PI } = Math;

/** Crystals that grew in moving water, every one of them bent the way that it goes. +Z is that way. */
function leaningSpar(gone: number): BufferGeometry {
  const c = new Carver();
  const roll = dice(63);
  const stone = bare(0x303841, 0x7d8e9b, 0x808788);
  c.rock(stone, { at: [0, -0.02, -0.04], size: [0.58, 0.17, 0.46], seed: 4, detail: 4 });
  const ice: Paint = ({ u }) =>
    blend(blend(shade(0x55788c, 0.7), shade(0xa6cede, 0.95), smooth(u, 0, 0.5)), shade(0xf4fdff, 1), smooth(u, 0.45, 1)); // prettier-ignore
  const spars = [
    [0, -0.08, 0.13, 1.25, 0.62],
    [0.2, 0.02, 0.1, 0.92, 0.7],
    [-0.21, 0, 0.105, 1.02, 0.74],
    [0.09, 0.2, 0.08, 0.66, 0.86],
    [-0.11, 0.22, 0.07, 0.52, 0.92],
    [0.33, -0.12, 0.07, 0.6, 0.66],
    [-0.35, -0.13, 0.065, 0.56, 0.72],
    [0.02, -0.26, 0.05, 0.5, 0.6],
    [0.2, -0.24, 0.04, 0.36, 0.7],
  ] as const;
  for (const [i, [x, z, half, tall, lean]] of spars.entries()) {
    // The tall ones come away first, and leave their stumps.
    const snapped = i < gone * 2;
    c.crystal(ice, {
      at: [x, 0.07, z],
      turn: [lean, 0, 0.05 * sin(i * 2)],
      half,
      tall: snapped ? 0.16 : tall,
      seed: i + 3,
      snapped,
      flat: 0.8,
      point: 1.15,
    });
  }
  for (let i = 0; i < 18 + gone * 6; i++) {
    const [a, far] = [i * TURN, 0.2 + 0.08 * sqrt(i)];
    c.crystal(ice, {
      at: [cos(a) * far, 0.03, sin(a) * far * 0.85],
      turn: [roll(0.6, 1.1), 0, roll(-0.4, 0.4)],
      half: roll(0.014, 0.028),
      tall: roll(0.08, 0.2),
      seed: 30 + i,
    });
  }
  return c.build(0.18);
}

/** Grains that something sticky has caught as they ran past, and built up into a comb of arches. */
function sandLace(): BufferGeometry {
  const c = new Carver();
  const sand: Paint = ({ x, y, z, up }) =>
    blend(shade(0xa98a58), shade(0xfff3d2, 0.1), 0.45 + 0.35 * up + lumps(x * 26, y * 26, z * 26));
  c.bed(({ rise, u }) => blend(shade(0x96794c), shade(0xe2cb98), 0.5 + rise - 0.2 * u), 0.66, 0.09, 7, { rough: 0.04, rings: 11, sides: 40 }); // prettier-ignore
  const fans = [
    [0, 0, 0.58, 0],
    [0.24, 0.14, 0.42, 0.7],
    [-0.27, 0.1, 0.46, -0.6],
    [0.06, -0.25, 0.36, 1.4],
    [-0.12, 0.31, 0.28, 0.2],
  ] as const;
  for (const [i, [x, z, r, a]] of fans.entries()) {
    c.group({ at: [x, 0.02, z], turn: [0.16 * cos(i * 2.2), a, 0] }, () => {
      // Every arch is thicker at its foot, and lumpy where the grains lie thick.
      for (let k = 0; k < 5; k++) {
        const each = r * (1 - 0.19 * k);
        c.tube(
          sand,
          Array.from({ length: 27 }, (_, n): Triple => {
            const t = lerp(-0.08, 1.08, n / 26) * PI;
            const wave = 0.03 * r * sin(t * 5 + k * 1.4 + i);
            return [cos(t) * (each + wave), sin(t) * (each + wave), 0.02 * sin(t * 3 + k)];
          }),
          (t) => (0.013 + 0.0035 * k) * (1.5 - sin(t * PI) * 0.6) * (1 + 0.5 * lumps(t * 19, k, i)),
          7,
        );
      }
      // Ribs from the foot to the rim, and a bead of sand wherever two of them cross.
      for (let k = 0; k < 9; k++) {
        const t = (0.1 + (0.8 * k) / 8) * PI;
        const [dx, dy] = [cos(t) * r, sin(t) * r];
        c.tube(sand, curve([[dx * 0.12, -0.02, 0], [dx * 0.5 + 0.02 * sin(k), dy * 0.5, 0.012], [dx, dy, 0]], 8), (s) => 0.012 - 0.005 * s, 6); // prettier-ignore
        for (let n = 0; n < 4; n++) {
          const out = 1 - 0.19 * n;
          c.rock(sand, { at: [dx * out, dy * out, 0], size: 0.021 + 0.002 * n, seed: k + n * 9, cuts: 0, rough: 0.05, detail: 1 }); // prettier-ignore
        }
      }
    });
  }
  return c.build(0.16);
}

/** The heaviest grains, dropped first and all in one place, in ridges as sharp as a dune. */
function winnowedGarnet(): BufferGeometry {
  const c = new Carver();
  const roll = dice(67);
  const [sand, black, wine, red] = [shade(0xcbb283), shade(0x35070f, 0.2), shade(0x7e1a2e, 0.3), shade(0xe4485f, 0.4)]; // prettier-ignore
  // Sharp crests that bend round, steep on the side that the water runs to.
  const ridge = (x: number, z: number) => {
    const at = (z + 0.25 * x * x + 0.05 * sin(x * 5)) * 4;
    const part = at - Math.floor(at);
    return part < 0.72 ? (part / 0.72) ** 1.4 : ((1 - part) / 0.28) ** 1.2;
  };
  c.bed(
    ({ x, z, u, rise }) => {
      const crest = ridge(x, z);
      const heavy = blend(blend(black, wine, 0.2 + 0.9 * crest), red, smooth(crest + 0.7 * rise, 0.75, 1.3)); // prettier-ignore
      return blend(heavy, sand, smooth(u + 0.5 * lumps(x * 4, 2, z * 4) - 0.15 * crest, 0.62, 0.8));
    },
    1.02,
    0.07,
    3,
    { rough: 0.016, rings: 34, sides: 64, over: (x, z, u) => 0.13 * ridge(x, z) * (1 - smooth(u, 0.5, 0.88)) }, // prettier-ignore
  );
  for (let i = 0; i < 60; i++) {
    const [a, far] = [i * TURN, 0.095 * sqrt(i)];
    const [x, z, s] = [cos(a) * far, sin(a) * far, roll(0.012, 0.034)];
    c.rock(i % 4 ? shade(0xb0243f, 0.9) : shade(0xff8f80, 1), {
      at: [x, 0.07 * (1 - far) + 0.13 * ridge(x, z) * (1 - smooth(far, 0.5, 0.88)) + s * 0.4, z],
      size: s,
      turn: [a, a * 2, 0],
      seed: i,
      cuts: 9,
      edge: 40,
      rough: 0,
      lump: 0,
      detail: 2,
    });
  }
  return c.build(0.08);
}

/** Floats that came off the ropes overhead, holding on to the floor by what is left of them. */
function bladderSkin(): BufferGeometry {
  const c = new Carver();
  const floats = [
    [0, 0, 0.92, 0.25],
    [0.24, 0.1, 0.6, 0.18],
    [-0.22, 0.14, 0.7, 0.2],
    [0.04, -0.24, 0.44, 0.15],
  ] as const;
  const [vein, skin, bright] = [shade(0x4d7058, 0.38), shade(0x8cb89e, 0.44), shade(0xeffff6, 0.5)]; // prettier-ignore
  for (const [i, [x, z, tall, r]] of floats.entries()) {
    c.tube(
      ({ u }) => blend(shade(0x3d4a36, 0.25), shade(0x9fb588, 0.4), u),
      curve([[x * 0.25, -0.02, z * 0.25], [x * 0.9 + 0.03, tall * 0.35, z * 0.7], [x * 0.75, tall * 0.7, z * 0.9], [x, tall, z]], 14), // prettier-ignore
      (t) => 0.026 - 0.014 * t + 0.012 * smooth(t, 0.92, 1),
      7,
    );
    // Seams from pole to pole, as on a lantern, with the skin swelling out between them.
    c.turned(
      ({ u, rise, v }) => {
        const side = blend(bright, skin, smooth(u, 0.1, 0.75));
        const web = smooth(abs(lumps(u * 9 + i, v * 20, i)), 0.05, 0.015);
        return blend(side, vein, Math.max(0.85 * smooth(-rise, 0.55, 0.95), 0.4 * web));
      },
      [[1.24, 0.01], [1.23, 0.1], [1.14, 0.36], [0.82, 0.74], [0.3, 0.95], [-0.25, 0.86], [-0.75, 0.5], [-1.08, 0.2], [-1.25, 0.07]].map(([h = 0, w = 0]) => [h * r, w * r] as const), // prettier-ignore
      42,
      { steps: 22, lobes: 6, depth: 0.055, uneven: 0.08, at: [x, tall + r * 1.1, z], turn: [0, i, 0.1] }, // prettier-ignore
    );
  }
  // One has burst, and lies open.
  c.group({ at: [0.38, 0.03, -0.2], turn: tipped(-0.5, 0.35) }, () => {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      const [x, z] = [cos(a), sin(a)];
      c.leaf(
        ({ u, v }) => blend(blend(skin, bright, u), vein, 0.6 * smooth(abs(v), 0.7, 1)),
        curve([[0, 0, 0], [x * 0.1, 0.05, z * 0.1], [x * 0.2, 0.05 + 0.03 * sin(i * 3), z * 0.2], [x * 0.27, 0.01, z * 0.27]], 9), // prettier-ignore
        { side: [-z, 0, x], width: (t) => 0.17 * sin(PI * (0.08 + 0.9 * t)) + 0.004, cup: 0.4, ripple: [2, 0.35], phase: i * 2, across: 6 }, // prettier-ignore
      );
    }
  });
  rosette(c, [shade(0x2c3a2b, 0.28), shade(0x7d9a68, 0.4)], 13, 3, { far: 0.3, high: 0.12, wide: 0.06 }); // prettier-ignore
  return c.build(0.18);
}

/** A limb of the wood overhead, come down after a long time. Ropes laid round ropes, all the way in. */
function hangwood(gone: number): BufferGeometry {
  const c = new Carver();
  const roll = dice(71);
  const lengths = 3 - gone;
  const [dark, bark, dry] = [shade(0x2c2219), shade(0x5c4830), shade(0xb0935f, 0.08)];
  const from = -0.88;
  const to = from + 0.587 * lengths;
  const strand = (n: number, x: number, out: number): Triple => {
    const a = (n * TAU) / 7 + x * 2.6;
    const heart = 0.2 + 0.03 * sin(x * 4);
    return [x, heart + cos(a) * out, sin(a) * out + 0.03 * sin(x * 3)];
  };
  const wood: Paint = ({ x, u, v, rise, up }) => {
    // Fibres run along each rope and turn with it.
    const fibre = 0.5 + 0.5 * sin(v * TAU * 9 + x * 16);
    const end = smooth(Math.min(u, 1 - u), 0.03, 0);
    return blend(blend(dark, bark, 0.25 + 0.5 * fibre + 0.2 * rise), dry, 0.3 * smooth(up, 0.2, 1) + 0.5 * end); // prettier-ignore
  };
  const run = (n: number, out: number, half: number) =>
    c.tube(
      wood,
      Array.from({ length: lengths * 11 + 1 }, (_, i) =>
        strand(n, lerp(from, to, i / (lengths * 11)), out),
      ),
      (t) => half * (1 + 0.24 * lumps(t * lengths * 5, n, 0)),
      10,
    );
  run(0, 0, 0.13);
  for (let n = 0; n < 7; n++) run(n, 0.148, 0.062);
  for (let n = 0; n < 3; n++) run(n * 2.3 + 0.5, 0.2, 0.022);
  // What was sawn off leaves its dust, and the hollow that it lay in.
  if (gone)
    c.bed(({ rise }) => blend(shade(0x7a6140), shade(0xd8bb82), 0.5 + rise), 0.46, 0.05, 2, {
      at: [to + 0.36, 0, 0.02],
      rough: 0.03,
    });
  // The ends have come unlaid. The one that is still whole keeps its tuft.
  for (const side of lengths === 3 ? [-1, 1] : [-1])
    for (let i = 0; i < 26; i++) {
      const [a, r] = [i * TURN, 0.036 * sqrt(i)];
      const [y, z] = [0.2 + sin(a) * r, cos(a) * r];
      const [long, fan] = [roll(0.12, 0.36), roll(0.5, 1.5)];
      const x = side * 0.86;
      c.tube(
        ({ u }) => blend(shade(0x5a4630), shade(0xd6b982, 0.2), u),
        curve([[x, y, z], [x + side * long * 0.5, y + sin(a) * r * fan * 0.5, z + cos(a) * r * fan * 0.5], [x + side * long, y + sin(a) * r * fan * 1.6 - 0.3 * long * long, z + cos(a) * r * fan * 1.6]], 7), // prettier-ignore
        (t) => 0.011 * (1 - t) + 0.0015,
        4,
      );
    }
  // Something green got on with living on it.
  for (let i = 0; i < 12 * lengths; i++) {
    const [x, s] = [-0.84 + 0.047 * i, roll(0.03, 0.065)];
    c.rock(({ up, rise }) => blend(shade(0x2f5644, 0.1), shade(0xa8d8a0, 0.14), 0.4 + 0.5 * up + rise), { at: [x, 0.37 + 0.02 * sin(x * 4), 0.09 * sin(i * 1.7)], size: [s * 1.3, s * 0.5, s * 1.1], seed: i, cuts: 0, lump: 0.2, rough: 0.08, detail: 2 }); // prettier-ignore
  }
  return c.build(0.22);
}

/** Threads of glass, drawn out of the melt by the force of it and blown up here to snag on a stone. */
function kilnHair(): BufferGeometry {
  const c = new Carver();
  const roll = dice(73);
  const stone = bare(0x211a19, 0x65503f, 0x5c4a40, 0.3);
  c.rock(stone, { at: [0, 0, 0], size: [0.48, 0.21, 0.35], seed: 6, detail: 4 });
  c.rock(stone, { at: [0.34, 0, 0.2], size: [0.24, 0.16, 0.2], seed: 7 });
  for (let i = 0; i < 95; i++) {
    const [a, tall] = [i * TURN, roll(0.32, 1)];
    const far = 0.24 * sqrt(roll());
    // All of it was blown one way, and combed again by the water since.
    const way = a * 0.42;
    const [x, z] = [sin(way), cos(way)];
    const [out, sag] = [tall * roll(0.45, 1), roll(0.1, 0.5)];
    const [fx, fz] = [cos(a) * far, sin(a) * far];
    c.tube(
      ({ u }) => blend(shade(i % 3 ? 0xa8682a : 0x7c461e, 0.6), shade(i % 5 ? 0xffe6ae : 0xffffff, 0.9), u), // prettier-ignore
      curve([[fx, 0.1, fz], [fx + x * out * 0.2, tall * 0.55, fz + z * out * 0.2], [fx + x * out * 0.6, tall * 0.95, fz + z * out * 0.6], [fx + x * out, tall * (1 - 0.4 * sag), fz + z * out]], 11), // prettier-ignore
      (t) => 0.0042 * (1 - t) + 0.0012,
      3,
    );
  }
  // A drop at the end of a thread is where it stopped.
  for (let i = 0; i < 14; i++) {
    const [a, s] = [i * TURN, roll(0.014, 0.034)];
    c.turned(
      ({ u }) => blend(shade(0xffedbd, 0.95), shade(0xd98a30, 0.9), smooth(u, 0, 0.8)),
      [
        [3.4 * s, 0.001],
        [1.5 * s, 0.4 * s],
        [0.2 * s, s],
        [-0.7 * s, 0.75 * s],
        [-s, 0.001],
      ],
      10,
      { steps: 9, at: [cos(a) * 0.34, 0.14 + 0.03 * i, sin(a) * 0.3], turn: tipped(a, 0.7) },
    );
  }
  return c.build(0.04);
}

/** Cubes on black rock, each face with a film on it that is another colour from every side. */
function peacockOre(gone: number): BufferGeometry {
  const c = new Carver();
  c.rock(bare(0x100e15, 0x4a4054, 0x3c3846, 0.3), { at: [0, 0.03, 0], size: [0.6, 0.27, 0.49], seed: 8, detail: 4 }); // prettier-ignore
  const film = [0x1f8f9c, 0x7a48c0, 0xc04a90, 0xcc9634, 0x2f6cc8, 0x35a874].map((t) => shade(t, 0.6)); // prettier-ignore
  const tint = (n: number) => film[((n % 6) + 6) % 6] ?? shade(0x1f8f9c, 0.6);
  const cubes = [
    [0, 0.42, 0, 0.36],
    [0.29, 0.31, 0.12, 0.27],
    [-0.28, 0.33, 0.06, 0.29],
    [0.08, 0.3, 0.31, 0.24],
    [-0.1, 0.28, -0.3, 0.25],
    [0.42, 0.17, -0.12, 0.19],
    [-0.44, 0.17, -0.1, 0.2],
    [-0.24, 0.16, 0.34, 0.17],
    [0.28, 0.15, -0.33, 0.18],
  ] as const;
  for (const [i, [x, y, z, size]] of cubes.entries()) {
    const turn: Triple = [0.35 * sin(i * 2), i * 1.1, 0.3 * cos(i)];
    if (i < gone * 3) {
      block(c, ({ up }) => blend(shade(0x1b1722, 0.3), shade(0xa494b8, 0.6), smooth(up, 0.4, 1)), [size * 0.84, 0.06, size * 0.8], i, { at: [x, y * 0.6, z], turn: [turn[0] * 0.4, turn[1], turn[2] * 0.4], skew: 0.03 }); // prettier-ignore
      continue;
    }
    // Each face goes from one colour of the film into the next, and is stepped where it stopped growing.
    const face =
      (step: number): Paint =>
      ({ x: px, y: py, z: pz }) => {
        const drift =
          2.4 * lumps((px / size) * 1.2 + i, (py / size) * 1.2, (pz / size) * 1.2) + step;
        const n = Math.floor(drift);
        const hue = blend(tint(i + n), tint(i + n + 1), smooth(drift - n, 0.15, 0.85));
        return blend(hue, shade(0xf4fffc, 0.75), 0.12 + 0.24 * step);
      };
    c.group({ at: [x, y, z], turn }, () => {
      const cube = (wide: number, high: number, deep: number, [x, y, z]: Triple, step: number) => {
        block(c, face(step), [wide, high, deep], i * 5 + step * 3, {
          at: [x * size, y * size - high / 2, z * size],
          skew: 0.006,
          chips: step ? 0 : 1,
          bevel: 0.035,
        });
      };
      cube(size, size, size, [0, 0, 0], 0);
      // None of the steps sits in the middle, and some run off over the edge.
      const [p, q] = [0.16 * sin(i * 3 + 1), 0.15 * cos(i * 5)];
      cube(size * 0.66, size * 1.05, size * 0.74, [p, 0, q], 0.3);
      cube(size * 1.05, size * 0.7, size * 0.6, [0, q, p], 0.3);
      cube(size * 0.34, size * 1.1, size * 0.42, [p * 1.6, 0, q * 1.7], 0.6);
      cube(size * 0.72, size * 0.5, size * 1.05, [q, p, 0], 0.45);
    });
  }
  return c.build(0.12);
}

/** Salt that comes out at the edge of the heavy water, plate on plate, until it has petals. */
function brineRose(): BufferGeometry {
  const c = new Carver();
  const roll = dice(79);
  c.bed(({ rise, u }) => blend(shade(0x9c8a84), shade(0xf6e4dc, 0.1), 0.6 + rise - 0.3 * u), 0.78, 0.07, 8, { rough: 0.035, rings: 11, sides: 42 }); // prettier-ignore
  const petal: Paint = ({ u, x, y }) =>
    blend(blend(shade(0xc0727a, 0.55), shade(0xf0b4ac, 0.7), smooth(u, 0, 0.6)), shade(0xfffaf5, 0.85), smooth(u + 0.5 * lumps(x * 30, y * 30, 1), 0.55, 1)); // prettier-ignore
  const rose = (x: number, z: number, size: number, from: number) => {
    for (let ring = 0; ring < 4; ring++)
      for (let i = 0; i < 8 - ring; i++) {
        const a = from + ring * 0.5 + (i * TAU) / (8 - ring) + roll(-0.1, 0.1);
        const far = size * (0.27 - 0.075 * ring);
        // Each plate leans out from the middle, the outer ones furthest. It is thin, and sharp round its rim.
        const [wide, high] = [size * roll(0.5, 0.62) * (1 - 0.1 * ring), size * roll(0.58, 0.72)];
        const planes = Array.from({ length: 9 }, (_, k) => {
          const round = (k / 9) * TAU + roll(-0.16, 0.16);
          return { n: [cos(round), sin(round), 0] as Triple, d: roll(0.44, 0.52) };
        });
        planes.push({ n: [0, 0, 1], d: 0.045 }, { n: [0, 0, -1], d: 0.045 });
        c.hewn(planes, 0.022, petal, {
          at: [x + sin(a) * far, size * (0.24 + 0.075 * ring), z + cos(a) * far],
          turn: tipped(PI / 2 - a, 1 - 0.3 * ring + roll(-0.1, 0.1), a),
          scale: [wide, high, size * 0.7],
        });
      }
    c.rock(shade(0xffd0c0, 0.95), { at: [x, size * 0.46, z], size: [size * 0.09, size * 0.14, size * 0.09], seed: 2, cuts: 0, rough: 0, detail: 2 }); // prettier-ignore
  };
  rose(0, 0, 0.62, 0);
  rose(0.44, 0.2, 0.34, 1);
  rose(-0.36, 0.32, 0.28, 2);
  rose(-0.28, -0.4, 0.32, 0.4);
  for (let i = 0; i < 20; i++) {
    const [a, far, s] = [i * TURN, 0.38 + 0.017 * i, roll(0.03, 0.07)];
    block(c, shade(0xf8e6df, 0.8), [s, s, s], i, { at: [cos(a) * far, 0.03, sin(a) * far], turn: [roll(-0.4, 0.4), a, roll(-0.4, 0.4)], skew: 0.02, chips: 0 }); // prettier-ignore
  }
  return c.build(0.05);
}

/** One drop on another, for longer than there has been anybody to count, in a bowl that they wore. */
function slowPearl(): BufferGeometry {
  const c = new Carver();
  const [stone, pale, white] = [shade(0x4a5162, 0.1), shade(0xa9b4c9, 0.34), shade(0xf2f6ff, 0.6)];
  // Terraces, one inside the next, each with its own thin wall and a floor a little lower.
  c.turned(
    ({ u, rise, up }) => blend(blend(pale, stone, smooth(u, 0.5, 0.95)), white, 0.7 * smooth(up, 0.5, 1) * smooth(1 - u, 0.35, 0.7) + 0.15 * rise), // prettier-ignore
    [[0.14, 0.004], [0.14, 0.1], [0.145, 0.16], [0.185, 0.175], [0.19, 0.195], [0.165, 0.21], [0.16, 0.25], [0.2, 0.27], [0.212, 0.29], [0.185, 0.31], [0.18, 0.35], [0.225, 0.372], [0.235, 0.4], [0.2, 0.44], [0.1, 0.5], [0.02, 0.6], [-0.06, 0.68]], // prettier-ignore
    60,
    { steps: 50, uneven: 0.16 },
  );
  // Still water stands in the lowest.
  c.turned(
    shade(0xc8dcf4, 1),
    [
      [0.158, 0.001],
      [0.158, 0.1],
      [0.158, 0.172],
    ],
    30,
  );
  const pearls = [
    [0, 0.32, 0, 0.2],
    [0.225, 0.25, 0.11, 0.085],
    [-0.19, 0.25, 0.17, 0.075],
    [0.02, 0.25, -0.26, 0.08],
    [-0.27, 0.23, -0.08, 0.045],
  ] as const;
  for (const [i, [x, y, z, r]] of pearls.entries())
    c.rock(({ up, y: h }) => blend(blend(shade(0xa4b0d4, 0.62), white, 0.4 + 0.6 * up), shade(0xffe4ee, 0.7), 0.3 * (0.5 + 0.5 * sin((h / r) * 9))), { at: [x, y, z], size: r, seed: i, cuts: 0, lump: 0.02, rough: 0, detail: 3 }); // prettier-ignore
  // The rock over it answers with a horn of its own, broken off long ago.
  const horn = (at: Triple, turn: Triple, tall: number, half: number) =>
    c.turned(
      ({ u, rise }) => dim(blend(pale, stone, u), 1 + 0.2 * rise),
      [[1, 0.01], [0.97, 0.14], [0.7, 0.34], [0.4, 0.62], [0.12, 0.9], [-0.25, 1.15]].map(([h = 0, w = 0]) => [h * tall, w * half] as const), // prettier-ignore
      22,
      { steps: 18, uneven: 0.35, at, turn },
    );
  horn([0.52, 0, -0.22], [0.2, 0, -0.45], 0.4, 0.13);
  horn([-0.52, 0, -0.16], [0, 0, 0.5], 0.28, 0.09);
  horn([0.4, 0, 0.4], [0.35, 0, -0.3], 0.16, 0.07);
  sprinkle(c, [stone, pale], 10, 3, { size: 0.045, from: 0.55, to: 0.72 });
  return c.build(0.04);
}

/** What the rooms under the trench give, from the lip of the hole down. */
export const soundingMaterials: Readonly<Record<string, DepositModel>> = {
  leaning_spar: {
    geometry: () => leaningSpar(0),
    looks: pieces(3, leaningSpar),
    material: 'crystal',
    chips: 0xd8f2ff,
    aim: 0.42,
    light: 0.24,
    // The middle of the hole that all of it leans to.
    faces: [66, -474],
  },
  sand_lace: { geometry: sandLace, material: 'grain', chips: 0xf2dca8, aim: 0.3, light: 0.14 },
  winnowed_garnet: {
    geometry: winnowedGarnet,
    material: 'grain',
    chips: 0xd8405a,
    aim: 0.14,
    light: 0.34,
  },
  bladder_skin: {
    geometry: bladderSkin,
    material: 'plant',
    chips: 0xcfeedd,
    aim: 0.74,
    sway: 0.09,
    light: 0.16,
  },
  hangwood: {
    geometry: () => hangwood(0),
    looks: pieces(3, hangwood),
    material: 'plant',
    chips: 0xb89a66,
    aim: 0.24,
    light: 0.12,
  },
  kiln_hair: {
    geometry: kilnHair,
    material: 'crystal',
    chips: 0xffe0a0,
    aim: 0.42,
    sway: 0.05,
    light: 0.3,
  },
  peacock_ore: {
    geometry: () => peacockOre(0),
    looks: pieces(3, peacockOre),
    material: 'stone',
    chips: 0x9ae8e0,
    aim: 0.4,
    light: 0.32,
  },
  brine_rose: { geometry: brineRose, material: 'crystal', chips: 0xffd8cc, aim: 0.3, light: 0.3 },
  slow_pearl: { geometry: slowPearl, material: 'crystal', chips: 0xeaf0ff, aim: 0.32, light: 0.5 },
};

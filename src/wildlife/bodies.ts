import type { BufferGeometry } from 'three';
import type { Vec3 } from '../contracts';
import { bump, dye, Flesh, flowing, soft, type Ring } from './flesh';

const ring = (z: number, half: number, low: number, high: number, square = 2): Ring => ({
  z,
  half,
  low,
  high,
  square,
});

/** One of a shoal: a hollow spindle with three long vanes set evenly round it, 43 cm in all. */
export function glint(): BufferGeometry {
  const flesh = new Flesh().loft(
    [
      ring(0.19, 0.014, -0.014, 0.014),
      ring(0.165, 0.03, -0.03, 0.03),
      ring(0.08, 0.042, -0.042, 0.042),
      ring(-0.02, 0.033, -0.033, 0.033),
      ring(-0.12, 0.014, -0.014, 0.014),
      ring(-0.21, 0.003, -0.003, 0.003),
    ],
    9,
    (_x, _y, z, around) => {
      const flank = dye(0xc9d2ae, 0x3d6b67, soft(around, -0.35, 0.45));
      return [dye(flank, 0x14201f, soft(z, 0.06, 0.15)), z > 0 && around < 0.5 ? 0.35 : 0.1];
    },
  );
  for (const turn of [90, 210, 330]) {
    const a = (turn * Math.PI) / 180;
    const at = (r: number, z: number) => [Math.cos(a) * r, Math.sin(a) * r, z] as const;
    flesh.fin({
      root: [at(0.03, 0.12), at(0.012, -0.13)],
      tip: [at(0.112, -0.035), at(0.082, -0.24)],
      thick: 0.012,
      steps: 3,
      tint: turn === 90 ? 0x2c5a60 : 0x4d8a83,
      edge: 0xf2b565,
      glow: 0.55,
    });
  }
  return flesh.build();
}

/** Comes to lights: a soft spindle in a collar, trailing four long ribbons. 1.2 m over all. */
export function wick(): BufferGeometry {
  const flesh = new Flesh().loft(
    flowing(
      [
        ring(0.355, 0.012, -0.012, 0.014),
        ring(0.34, 0.045, -0.04, 0.045),
        ring(0.31, 0.085, -0.075, 0.08),
        ring(0.24, 0.125, -0.11, 0.12),
        ring(0.14, 0.13, -0.115, 0.13),
        ring(0.02, 0.1, -0.09, 0.105),
        ring(-0.12, 0.066, -0.06, 0.07),
        ring(-0.26, 0.036, -0.034, 0.038),
        ring(-0.36, 0.014, -0.014, 0.014),
      ],
      0.06,
    ),
    16,
    (_x, _y, z, around) => {
      // The front of it is a clear dome with the lamp behind. That fades into the flesh round it.
      const dome = soft(z, 0.255, 0.325);
      const line = bump(around, 0, 0.4) * soft(z, 0.24, 0.12);
      return [
        dye(dye(0x9a7f9d, 0x4c3a5c, soft(around, -0.25, 0.7)), 0xf2e2c0, dome),
        dome + 0.5 * line,
      ];
    },
  );
  // The collar: eight soft lappets that open and close as it hangs in the water.
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    const out = (r: number, z: number, turn = 0) =>
      [Math.cos(a + turn) * r, Math.sin(a + turn) * r * 0.92, z] as const;
    flesh.fin({
      root: [out(0.11, 0.17, -0.2), out(0.11, 0.17, 0.2)],
      tip: [out(0.225, 0.06, -0.09), out(0.225, 0.06, 0.09)],
      thick: 0.018,
      steps: 2,
      tint: 0x7b5f86,
      edge: 0xd7b6c4,
      glow: 0.5,
      beat: i * 0.4,
    });
  }
  for (const [x, y] of [
    [0.03, 0.02],
    [-0.03, 0.02],
    [0.018, -0.03],
    [-0.018, -0.03],
  ] as const)
    flesh.fin({
      root: [
        [x, y + 0.016, -0.26],
        [x, y - 0.016, -0.26],
      ],
      tip: [
        [x * 3.4, y * 3 + 0.006, -0.86],
        [x * 3.4, y * 3 - 0.006, -0.86],
      ],
      thick: 0.012,
      steps: 6,
      bow: y > 0 ? 0.07 : -0.05,
      tint: 0xa58bb0,
      edge: 0xe6c9d6,
      glow: 0.7,
    });
  // Two forward eyes, set wide.
  return flesh.eye([0.106, 0.045, 0.235], 0.026, 0x5d4869, 0xd9a868, 0.25, { round: 12 }).build();
}

/** Hunts shoals: 2.7 m of blade, with a long fine jaw. */
export function lancer(): BufferGeometry {
  return new Flesh()
    .loft(
      flowing(
        [
          ring(1.42, 0.006, -0.01, 0.01),
          ring(1.1, 0.026, -0.03, 0.03),
          ring(0.82, 0.075, -0.085, 0.08),
          ring(0.55, 0.135, -0.15, 0.17),
          ring(0.2, 0.16, -0.19, 0.225),
          ring(-0.25, 0.14, -0.165, 0.2),
          ring(-0.7, 0.085, -0.1, 0.12),
          ring(-1.02, 0.04, -0.045, 0.05),
          ring(-1.16, 0.026, -0.05, 0.05),
        ],
        0.16,
      ),
      18,
      (_x, _y, z, around) => {
        // Dark above and pale below, with the line that it feels the water with between them.
        const back = dye(0x31444f, 0x18242e, soft(around, 0.25, 0.75));
        const line = bump(around, 0.02, 0.2) * soft(z, 0.85, 0.55);
        const belly = dye(back, 0xa6b4ac, soft(-around, 0.18, 0.6));
        return [dye(belly, 0x7fa3a4, line), 0.8 * line];
      },
    )
    .fin({
      root: [
        [0, 0.03, -1.1],
        [0, -0.03, -1.16],
      ],
      tip: [
        [0, 0.44, -1.52],
        [0, 0.38, -1.56],
      ],
      thick: 0.03,
      steps: 3,
      tint: 0x24343d,
      glow: 0.35,
    })
    .fin({
      root: [
        [0, 0.03, -1.1],
        [0, -0.03, -1.16],
      ],
      tip: [
        [0, -0.36, -1.44],
        [0, -0.3, -1.48],
      ],
      thick: 0.03,
      steps: 3,
      tint: 0x24343d,
      glow: 0.35,
    })
    .fin({
      root: [
        [0, 0.2, 0.12],
        [0, 0.18, -0.28],
      ],
      tip: [
        [0, 0.47, -0.36],
        [0, 0.4, -0.42],
      ],
      thick: 0.035,
      tint: 0x1d2b34,
    })
    .pair({
      root: [
        [0.12, -0.06, 0.42],
        [0.12, -0.06, 0.14],
      ],
      tip: [
        [0.56, -0.2, -0.06],
        [0.5, -0.19, -0.16],
      ],
      thick: 0.035,
      bow: 0.04,
      tint: 0x2a3b45,
      beat: 0,
    })
    .eye([0.088, 0.03, 0.735], 0.022, 0x2a3a44, 0xc9b26a)
    .build();
}

/** Keeps a patch of the bed to itself: a broad, crusted shield 2.6 m long, with a folding crest. */
export function warden(): BufferGeometry {
  const flesh = new Flesh()
    .loft(
      flowing(
        [
          ring(1.17, 0.12, -0.13, -0.04, 2.4),
          ring(1.12, 0.36, -0.2, 0.02, 2.6),
          ring(1.0, 0.62, -0.28, 0.14, 2.8),
          ring(0.72, 0.86, -0.34, 0.3, 2.6),
          ring(0.32, 1.0, -0.36, 0.44, 2.4),
          ring(-0.12, 0.92, -0.34, 0.46, 2.4),
          ring(-0.55, 0.62, -0.28, 0.34, 2.2),
          ring(-0.95, 0.34, -0.2, 0.22),
          ring(-1.35, 0.16, -0.11, 0.13),
          ring(-1.62, 0.07, -0.05, 0.06),
        ],
        0.17,
      ),
      24,
      (x, _y, z, around) => {
        // Growth rings follow the edge of the shield, as they do on any shell.
        const out = Math.hypot(x / 1.0, (z - 0.1) / 1.25);
        const rib = 0.5 + 0.5 * Math.sin(out * 34 + 0.7 * Math.sin(Math.atan2(x, z) * 5));
        const shell = dye(0x54392d, 0x8a5a3c, rib * soft(out, 0.15, 0.6));
        return [dye(shell, 0xb79a7a, soft(-around, 0.2, 0.55))];
      },
    )
    .fin({
      root: [
        [0.05, 0, -1.5],
        [0.05, 0, -1.66],
      ],
      tip: [
        [0.55, 0.02, -2.02],
        [0.46, 0.02, -2.12],
      ],
      thick: 0.06,
      tint: 0x5d4033,
      beat: 2.4,
    })
    .fin({
      root: [
        [-0.05, 0, -1.5],
        [-0.05, 0, -1.66],
      ],
      tip: [
        [-0.55, 0.02, -2.02],
        [-0.46, 0.02, -2.12],
      ],
      thick: 0.06,
      tint: 0x5d4033,
      beat: 2.4,
    });
  // Paddles down each side, beating one after another.
  for (let i = 0; i < 4; i++) {
    const z = 0.62 - i * 0.4;
    const x = [0.84, 0.93, 0.82, 0.55][i] ?? 0.8;
    flesh.pair({
      root: [
        [x, -0.16, z + 0.2],
        [x, -0.16, z - 0.16],
      ],
      tip: [
        [x + 0.52, -0.3, z - 0.06],
        [x + 0.46, -0.3, z - 0.3],
      ],
      thick: 0.07,
      tint: 0x7c563f,
      edge: 0xc08a58,
      beat: i * 0.75,
    });
  }
  // Two blunt hammers under the front of the shield. This is what it knocks with.
  for (const side of [-1, 1])
    flesh
      .knob([side * 0.4, -0.2, 1.14], [0.18, 0.17, 0.25], 0x8a6a4c, 0xd3b083, 0, 14, 0.05)
      .gaze([side * 0.55, 0.12, 0.97], [side, 0.35, 1.1], 0.062, 0x5a4032, 0xd98e32, { glow: 0.3 });
  // Shell crust, larger along the ridge.
  for (let i = 0; i < 26; i++) {
    const turn = i * 2.39996;
    const r = Math.sqrt((i + 0.5) / 26);
    const x = Math.cos(turn) * r * 0.8;
    const z = 0.18 + Math.sin(turn) * r * 0.78;
    const size = 0.055 + 0.075 * (1 - r) + 0.03 * Math.sin(i * 5.1);
    const y = 0.4 - 0.36 * (x / 0.95) ** 2 - 0.2 * ((z - 0.1) / 0.95) ** 2;
    flesh.knob(
      ...[[x, y, z] as const, [size * 1.3, size * 0.8, size * 1.2] as const],
      ...[0x59443a, i % 3 ? 0x94836a : 0x6f7f68, 0, 9, 0.16],
    );
  }
  // The crest: long spines with a glowing web. Beats over 10 mark them as folding.
  for (let i = 0; i < 9; i++) {
    const lean = (i - 4) / 4;
    flesh.fin({
      root: [
        [lean * 0.5, 0.36 - 0.12 * lean * lean, 0.5 - Math.abs(lean) * 0.18],
        [lean * 0.5, 0.34 - 0.12 * lean * lean, 0.3 - Math.abs(lean) * 0.18],
      ],
      tip: [
        [lean * 1.5, 1.62 - 0.55 * lean * lean, 0.34 - Math.abs(lean) * 0.1],
        [lean * 1.36, 1.4 - 0.5 * lean * lean, -0.06 - Math.abs(lean) * 0.1],
      ],
      thick: 0.09,
      steps: 4,
      tint: 0xa84f2a,
      edge: 0xffb45e,
      glow: 1.6,
      beat: 10 + i,
    });
  }
  return flesh.build();
}

/** A rooted fan: a stalk with fifteen fine arms, 70 cm across when it is out. */
export function fan(): BufferGeometry {
  const flesh = new Flesh();
  // Lofts run along z, so build the stalk out of upright fins, which hold their shape as it bends.
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI;
    const x = Math.cos(a) * 0.035;
    const z = Math.sin(a) * 0.035;
    flesh.fin({
      root: [
        [x * 1.5, -0.12, z * 1.5 + 0.004],
        [-x * 1.5, -0.12, -z * 1.5 - 0.004],
      ],
      tip: [
        [x, 0.36, z + 0.004],
        [-x, 0.36, -z - 0.004],
      ],
      thick: 0.05,
      steps: 2,
      tint: 0x9c7a84,
      edge: 0xc0a0a4,
    });
  }
  for (let i = 0; i < 15; i++) {
    const inner = i % 3 === 0;
    const a = (i / 15) * Math.PI * 2;
    const long = (inner ? 0.2 : 0.34) + 0.04 * Math.sin(i * 2.6);
    const at = (r: number, y: number, turn: number) =>
      [Math.cos(a + turn) * r, y, Math.sin(a + turn) * r] as const;
    flesh.fin({
      root: [at(0.045, 0.32, -0.36), at(0.045, 0.32, 0.36)],
      tip: [at(long, inner ? 0.74 : 0.52, -0.045), at(long, inner ? 0.74 : 0.52, 0.045)],
      thick: 0.022,
      steps: 5,
      bow: inner ? 0.05 : 0.16,
      tint: 0xc78ba6,
      edge: 0xffe9d6,
      glow: 1.5,
      beat: a,
    });
  }
  return flesh.build();
}

export const LENGTH = 36;

/** Its trunk. The nose is at z = 0 and the rest of it lies behind that. */
const trunk: readonly Ring[] = flowing(
  [
    ring(0, 0.35, -0.5, 0.05),
    ring(-0.5, 1.05, -0.95, 0.42),
    ring(-1.4, 1.65, -1.4, 0.82),
    ring(-2.8, 2.15, -1.85, 1.22),
    ring(-4.6, 2.45, -2.2, 1.55),
    ring(-6.6, 2.6, -2.35, 1.8),
    ring(-8.8, 2.62, -2.38, 1.98),
    ring(-11, 2.55, -2.3, 2.05),
    ring(-13.2, 2.42, -2.15, 2.0),
    ring(-15.4, 2.22, -1.95, 1.86),
    ring(-17.6, 1.96, -1.68, 1.68),
    ring(-19.8, 1.66, -1.38, 1.46),
    ring(-22, 1.34, -1.1, 1.22),
    ring(-24.2, 1.04, -0.84, 0.98),
    ring(-26.4, 0.78, -0.62, 0.76),
    ring(-28.6, 0.57, -0.45, 0.57),
    ring(-30.6, 0.41, -0.32, 0.42),
    ring(-32.4, 0.29, -0.22, 0.3),
    ring(-34, 0.18, -0.14, 0.18),
  ],
  0.42,
);
/** How wide it is that far back, and how far up and down it goes from its middle. */
export const girth = (z: number): [half: number, high: number, low: number] => {
  for (let i = 1; i < trunk.length; i++) {
    const a = trunk[i - 1];
    const b = trunk[i];
    if (!a || !b || z < b.z) continue;
    const t = (a.z - z) / (a.z - b.z);
    return [
      a.half + (b.half - a.half) * t,
      a.high + (b.high - a.high) * t,
      a.low + (b.low - a.low) * t,
    ];
  }
  return [0.2, 0.2, -0.2];
};
/** Its five pairs of flippers: where each begins, how far out it goes, and how late its beat is. */
export const flippers = [3.6, 3.9, 3.5, 2.8, 2.0].map((long, i) => {
  const z = -5.2 - i * 3.9;
  return { z, long, half: girth(z)[0], beat: i * 0.85 };
});
/** Where a point of its back is that lies `lean` of the way out to its side. */
const over = (lean: number, z: number): [number, number, number] => {
  const [half, high] = girth(z);
  return [lean * half, high * Math.sqrt(Math.max(0, 1 - lean * lean)), z];
};

/** The holes along its back that it lets air out of, in two rows, and how wide each is. */
const holes = Array.from({ length: 12 }, (_, i) => {
  const side = i % 2 ? 1 : -1;
  return {
    lean: side * (0.4 + 0.05 * Math.sin(i * 2.7)),
    z: -3.5 - 2.05 * Math.floor(i / 2) - (i % 2) * 0.8 - 0.25 * Math.sin(i * 4.1),
    wide: 0.12 + 0.05 * Math.abs(Math.sin(i * 1.9)),
  };
});
/** Metres that the rim of one stands up. */
const RIM = 0.17;
/** The middle of each of their mouths, on its body at rest. */
export const vents: readonly Vec3[] = holes.map(({ lean, z }) => {
  const [x, y] = over(lean, z);
  return [x + 0.4 * lean * RIM, y + RIM, z];
});

/** The largest animal in these waters. Its nose is at z = 0 and its body lies behind it. */
export function colossus(): BufferGeometry {
  const flesh = new Flesh().loft(trunk, 48, (_x, y, z, around) => {
    if (around < -0.3) {
      // Pleats run back from the chin.
      const pleat = z > -15 && Math.round((Math.asin(Math.max(-1, around)) * 24) / 6.283) % 2 === 0;
      return [pleat ? 0x87938a : 0xb9bfae];
    }
    if (around < 0.2) return [0x5a6d6c];
    // A crust of old growth along the back, broken up like a reef.
    const crust = Math.sin(z * 1.9) + Math.sin(z * 0.7 + y * 3) + Math.sin(around * 11 + z);
    return [crust > 0.9 ? 0x7c8468 : crust > 0.1 ? 0x46565a : 0x2f3e45];
  });
  // Growth on the back. When it lies at the surface, this is all there is to see.
  for (let i = 0; i < 64; i++) {
    const z = -2.4 - 21 * ((i * 0.618034) % 1);
    const [half, high] = girth(z);
    const lean = Math.sin(i * 7.13) * 0.62;
    const x = lean * half;
    const y = high * Math.sqrt(Math.max(0, 1 - lean * lean)) - 0.05;
    const size = 0.16 + 0.34 * Math.abs(Math.sin(i * 3.7)) ** 3;
    // None of it over a hole.
    if (vents.some((at) => Math.hypot(at[0] - x, at[2] - z) < 0.3 + 1.7 * size)) continue;
    const crown = [0x7f8b70, 0x9a9a83, 0x5e7467, 0x8c7a62][i % 4] ?? 0x7f8b70;
    // A low mound in lobes, thinnest at its edge, with knuckles all over it.
    flesh.patch(
      6,
      20,
      (u, v) => {
        const turn = v * Math.PI * 2;
        const wide =
          1 +
          0.17 * Math.sin(2 * turn + i) +
          0.1 * Math.sin(3 * turn - i) +
          0.07 * Math.sin(7 * turn + i * 2);
        const far = Math.cos(u * Math.PI * 0.5) * wide;
        const [dx, dz] = [Math.cos(turn) * far * 1.4 * size, Math.sin(turn) * far * 1.7 * size];
        const knuckle = 1 + 0.14 * Math.sin(dx * 13 + i) * Math.sin(dz * 11 + i * 3);
        return [
          x + dx,
          y +
            (0.72 * Math.sin(u * Math.PI * 0.5) * knuckle - 0.12) * size -
            0.42 * lean * dx -
            0.12 * dx * dx,
          z + dz,
        ];
      },
      (u) => [dye(0x34413f, crown, u * 2.2)],
      { closed: true },
    );
  }
  // Rims like limpets, worn pale round the mouth.
  holes.forEach(({ lean, wide }, i) => {
    const [x, y, z] = vents[i] ?? [0, 0, 0];
    // How far out from the mouth, and how far up or down, on the way from its foot over the rim and in.
    const profile = [
      ...[
        [2.9, -1.45],
        [2.35, -0.95],
        [1.85, -0.5],
        [1.5, -0.12],
        [1.25, 0.03],
      ],
      ...[
        [1, 0],
        [0.82, -0.2],
        [0.66, -0.7],
        [0, -0.95],
      ],
    ] as const;
    flesh.patch(
      profile.length - 1,
      24,
      (u, v) => {
        const [out, up] = profile[Math.round(u * (profile.length - 1))] ?? [0, 0];
        const turn = v * Math.PI * 2;
        const far =
          out * wide * (1 + 0.09 * Math.sin(turn * 3 + i) + 0.05 * Math.sin(turn * 7 + i));
        const [dx, dz] = [Math.cos(turn) * far, Math.sin(turn) * far * 1.15];
        // It stands square to the skin, which falls away to the side.
        return [x + dx + 0.4 * lean * up * RIM, y + up * RIM - 0.45 * lean * dx, z + dz];
      },
      (u) => [u < 0.3 ? 0x4c5a55 : u < 0.45 ? 0x8d9080 : u < 0.7 ? 0xb9b6a0 : 0x0f1716],
      { closed: true },
    );
  });
  // Five pairs of flippers, each a beat behind the one in front.
  for (const { z, long, half, beat } of flippers)
    flesh.pair({
      root: [
        [half * 0.8, -0.7, z + 1.5],
        [half * 0.8, -0.7, z - 1.5],
      ],
      tip: [
        [half + long, -1.15, z - 2.9],
        [half + long - 0.5, -1.15, z - 3.5],
      ],
      thick: 0.56,
      steps: 7,
      bow: 0.5,
      tint: 0x41535a,
      edge: 0x8fa099,
      beat,
    });
  // The tail opens into two broad, level blades.
  flesh.pair({
    root: [
      [0.08, 0, -32.6],
      [0.08, 0, -34.4],
    ],
    tip: [
      [3.1, 0.1, -35.6],
      [2.5, 0.1, -36],
    ],
    thick: 0.26,
    steps: 5,
    tint: 0x3a4b53,
    edge: 0x8fa099,
  });
  // Small eyes, low on the head.
  for (const side of [-1, 1])
    flesh
      .knob([side * 1.62, -0.42, -1.75], [0.2, 0.2, 0.26], 0x24302f, 0x3a4744)
      .knob([side * 1.74, -0.4, -1.72], [0.1, 0.11, 0.12], 0x050708, 0x1a2224);
  return flesh.build();
}

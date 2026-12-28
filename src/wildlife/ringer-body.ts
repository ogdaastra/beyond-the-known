import type { BufferGeometry } from 'three';
import { thin } from './deep-bodies';
import { bump, dye, Flesh, flowing, soft, type Ring } from './flesh';
import type { Look } from './herd';
import type { Frame } from './skin';

type Triple = readonly [number, number, number];
const { cos, exp, max, min, PI, sin } = Math;
const TURN = PI * 2;
const ring = (z: number, half: number, low: number, high: number, square = 2.2): Ring => ({
  ...{ z, half, low, high, square },
});

/** In `limb.y`: the frill round its foot, its head, what stands on its head, and each of its shells. */
const FRILL = 1;
const HEAD = 20;
const STALK = 21;
const SHELL = 30;
/** Metres that it carries its shells over the rock, and lets them down when it shuts. */
export const LIFT = 0.045;

/** Three shells, from the last to the first: where each stands, half its width and length, and its height. */
const shells = [
  { at: [-0.012, -0.128], wide: 0.128, long: 0.112, tall: 0.118, lean: -0.03, own: 1.7 },
  { at: [0.01, 0], wide: 0.158, long: 0.132, tall: 0.172, lean: -0.022, own: 0 },
  { at: [-0.01, 0.122], wide: 0.132, long: 0.11, tall: 0.132, lean: -0.034, own: 4.1 },
] as const;

const SKIN = 0x2b3a4c;
const CITRON = 0xdadc8d;

/**
 * `live` is where it is in its stride, its light, and how far down it is. The shells ride on the
 * foot like boats, one after another, and only the soft parts of it bend.
 */
const glide: Frame = {
  head: 'attribute vec3 live, move;',
  normal: 'skinLight = live.y;',
  position: /* glsl */ `
    float skinDown = live.z, skinPush = move.z;
    float skinAlong = position.z;
    if (limb.y > ${(SHELL - 0.5).toFixed(1)}) {
      float skinWhich = limb.y - ${SHELL.toFixed(1)};
      skinAlong = 0.125 * (skinWhich - 1.0);
      float skinRide = live.x + skinWhich * 1.1;
      vec3 skinFrom = vec3(transformed.x, transformed.y, transformed.z - skinAlong);
      // A little to the side and a little forward, and all of it still once they are down.
      float skinRoll = (0.045 * skinPush * sin(skinRide * 0.5) + 0.012 * sin(skinTime * 0.9 + skinWhich * 2.0)) * (1.0 - skinDown);
      float skinTip = 0.06 * skinPush * sin(skinRide) * (1.0 - skinDown);
      float skinYaw = 1.6 * move.x * skinAlong;
      transformed.x = skinFrom.x + skinFrom.y * skinRoll + skinFrom.z * skinYaw;
      transformed.y = skinFrom.y - skinFrom.x * skinRoll - skinFrom.z * skinTip
        + 0.005 * skinPush * sin(skinRide + 1.2) - ${LIFT.toFixed(3)} * skinDown;
      transformed.z = skinAlong + skinFrom.z + skinFrom.y * skinTip - skinFrom.x * skinYaw;
    } else if (limb.y > ${(HEAD - 0.5).toFixed(1)}) {
      // It sweeps the rock from side to side with its mouth, and looks up to go anywhere.
      float skinGraze = 1.0 - 0.75 * skinPush;
      transformed.x += limb.x * skinGraze * 0.034 * sin(skinTime * 1.1 + live.x * 0.2);
      transformed.y -= limb.x * skinGraze * (0.006 + 0.006 * sin(skinTime * 2.2));
      if (limb.y > ${(STALK - 0.5).toFixed(1)}) {
        transformed.x += limb.x * 0.006 * sin(skinTime * 0.8 + sign(position.x) * 1.4);
        transformed.y = mix(transformed.y, 0.05, 0.85 * skinDown);
      }
      transformed.x *= 1.0 - 0.3 * skinDown;
      transformed.y *= 1.0 - 0.7 * skinDown;
      transformed.z -= 0.135 * skinDown * (0.35 + 0.65 * limb.x);
    } else {
      float skinEdge = limb.x;
      // Waves run forward along the edge of its foot, and that is what carries it.
      float skinWave = sin(position.z * 42.0 - live.x * 2.0 + 0.8 * sign(position.x));
      transformed.y += skinEdge * (0.006 * (0.25 + skinPush) * skinWave + 0.002 * sin(skinTime * 1.6 + position.z * 20.0));
      transformed.xz *= 1.0 - (0.2 + 0.06 * skinEdge) * skinDown + 0.03 * skinEdge * skinPush * skinWave;
      transformed.y *= 1.0 - 0.8 * skinDown;
    }
    transformed.x += move.x * 0.9 * skinAlong * skinAlong;
  `,
};

function ringer(): BufferGeometry {
  // One broad foot, highest under the shells.
  const flesh = new Flesh().loft(
    flowing(
      [
        ring(0.235, 0.046, 0.006, 0.046),
        ring(0.2, 0.072, 0.002, 0.054),
        ring(0.11, 0.096, 0, 0.066),
        ring(0, 0.112, 0, 0.078),
        ring(-0.12, 0.092, 0, 0.066),
        ring(-0.21, 0.056, 0, 0.044),
        ring(-0.268, 0.024, 0, 0.02),
        ring(-0.29, 0.004, 0.002, 0.008),
      ],
      0.032,
    ),
    18,
    (x, _y, z, around) => {
      const pale = soft(sin(x * 90 + 2 * sin(z * 40)) * sin(z * 74 + x * 30), 0.45, 0.8);
      const skin = dye(SKIN, 0x4d6472, soft(around, -0.3, 0.6));
      return [dye(skin, 0x9aa98c, 0.5 * pale * soft(around, -0.2, 0.3)), 0];
    },
  );
  // The frill. It is the edge of this that is lit when it rings.
  flesh.patch(
    5,
    48,
    (u, v) => {
      const a = v * TURN;
      const ruffle = 0.55 * sin(a * 11) + 0.45 * sin(a * 7 + 1.3);
      const out = 1 + u * (0.34 + 0.05 * ruffle);
      // Narrow at its tail, and open in front, where its head is.
      const back = 1 - 0.32 * soft(-sin(a), 0.35, 1);
      const front = 1 - 0.1 * soft(sin(a), 0.7, 1);
      return [
        cos(a) * 0.118 * out * back,
        0.05 * (1 - u) ** 1.3 + 0.006 + 0.009 * u * (1 + ruffle),
        sin(a) * 0.205 * (1 + 0.62 * (out - 1)) * front - 0.012,
      ];
    },
    (u, v) => {
      const vein = (0.5 + 0.5 * cos(v * TURN * 28)) ** 3;
      const skin = dye(0x3c5160, 0x7f9484, soft(u, 0.1, 0.85));
      return [
        dye(dye(skin, 0x25333f, 0.5 * vein * (1 - u)), CITRON, soft(u, 0.72, 0.98)),
        0.25 * vein * u + 1.1 * soft(u, 0.7, 1),
      ];
    },
    { closed: true, limb: (u) => [u, FRILL] },
  );

  // A blunt head with a wide lip that it rasps with.
  const nape = 0.18;
  flesh.grows(0.02);
  flesh.loft(
    flowing(
      [
        ring(0.318, 0.022, 0.012, 0.024),
        ring(0.311, 0.042, 0.005, 0.034),
        ring(0.29, 0.05, 0.003, 0.05),
        ring(0.26, 0.043, 0.006, 0.062),
        ring(0.22, 0.042, 0.01, 0.066),
        ring(nape, 0.05, 0.01, 0.066),
      ],
      0.013,
    ),
    16,
    (_x, y, z, around) => {
      const lip = soft(z, 0.294, 0.309);
      const crease = bump(z + 0.3 * y, 0.258, 0.006) + bump(z + 0.3 * y, 0.234, 0.006);
      const skin = dye(0x3d5262, 0x5d7682, soft(around, -0.2, 0.7));
      return [dye(dye(skin, SKIN, 0.6 * crease), 0xb39a94, lip), 0];
    },
    (z) => [soft(z, nape, 0.3), HEAD],
  );
  flesh.grows(0.008);
  for (const side of [-1, 1]) {
    const eye: Triple = [side * 0.04, 0.108, 0.302];
    flesh.tube(
      Array.from({ length: 8 }, (_, n): Triple => {
        const t = n / 7;
        return [
          side * (0.024 + 0.016 * t ** 1.4),
          0.048 + (eye[1] - 0.05) * t,
          0.262 + (eye[2] - 0.264) * sin(t * PI * 0.5),
        ];
      }),
      (t) => 0.0105 * (1 - 0.42 * t) + 0.004 * exp(-t / 0.12),
      ...[9, STALK],
      (t) => [dye(0x4c6370, 0x8c9c8e, t)],
    );
    flesh.gaze(eye, [side * 0.8, 0.12, 0.75], 0.0108, 0x5d7682, CITRON, {
      ...{ glow: 0.15, round: 12, limb: [1, STALK] as const },
    });
  }

  flesh.grows(0);
  for (const [which, { at, wide, long, tall, lean, own }] of shells.entries()) {
    // From the hole at its top down the outside, round the lip, and up again underneath.
    const profile = [
      ...[
        [0.05, 0.965],
        [0.085, 1],
        [0.13, 0.985],
      ],
      ...Array.from({ length: 14 }, (_, n): readonly [number, number] => {
        const t = 0.19 + (0.81 * (n + 1)) / 14;
        return [t, 1 - 0.99 * t ** 1.55 + 0.035 * sin(t * PI)];
      }),
      ...[
        [1.012, -0.035],
        [0.975, -0.075],
        [0.9, -0.03],
        [0.7, 0.18],
      ],
    ] as const;
    const OUTSIDE = 17;
    // Good years and bad ones, so that no two of them are as wide.
    const grown = (r: number, a: number) =>
      sin(r * 40 + 1.5 * sin(r * 9 + own) + 0.5 * sin(a * 3 + own));
    const part = (u: number) => Math.round(u * (profile.length - 1));
    flesh.patch(
      profile.length - 1,
      38,
      (u, v) => {
        const n = part(u);
        const [r = 0, h = 0] = profile[n] ?? [];
        const a = v * TURN;
        const rib = cos(a * 13 + own) + 0.5 * cos(a * 21 - own);
        // Each year that it grew stands a little proud of the one before.
        const year = n < OUTSIDE ? 0.013 * grown(r, a) * soft(r, 0.15, 0.4) : 0;
        const uneven = 1 + 0.045 * sin(a * 2 + own) + 0.03 * sin(a * 3 - own * 2);
        const out = r * (uneven + 0.017 * rib * r + year);
        const y = 0.052 + tall * (h + 0.4 * year) + 0.0035 * rib * r * r;
        return [
          at[0] + cos(a) * wide * out,
          y,
          // Its top lies towards the back.
          at[1] + sin(a) * long * out + lean * max(0, h),
        ];
      },
      (u, v) => {
        const n = part(u);
        const [r = 0] = profile[n] ?? [];
        const a = v * TURN;
        if (n === 0) return [0x10161c];
        if (n > OUTSIDE + 1)
          return [n < OUTSIDE + 3 ? CITRON : 0x2a3540, n < OUTSIDE + 3 ? 1.5 : 0.5];
        const year = 0.5 + 0.5 * grown(r + 0.02, a);
        const band = soft(sin(r * 13 + own * 2 + 0.35 * sin(a * 2)), 0.1, 0.9);
        const rib = 0.5 + 0.5 * cos(a * 13 + own);
        const slate = dye(dye(0x49545d, 0x74828a, year), 0x8d7a69, 0.55 * band);
        const worn = 1 - soft(r, 0.12, 0.42 + 0.1 * sin(a * 5 + own));
        const salt = max(worn, 0.4 * rib * year * soft(r, 0.3, 0.7), 0.75 * soft(r, 0.94, 1));
        // Light comes through where it is thin: at its edge, and between one year and the next.
        const through = max(0.9 * soft(r, 0.93, 1), 0.3 * (1 - year) ** 2 * soft(r, 0.15, 0.4));
        return [dye(slate, 0xc9ccb9, min(1, salt)), through];
      },
      { closed: true, limb: () => [0, SHELL + which] },
    );
  }
  return flesh.build();
}

export const ringerLook: Look = {
  name: 'land-ringer',
  body: ringer,
  material: thin,
  hide: { name: 'ringer', frame: glide, marks: 30, depth: 0.3, glow: CITRON },
};

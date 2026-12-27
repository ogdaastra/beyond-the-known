import type { BufferGeometry } from 'three';
import { thin } from './deep-bodies';
import { bump, dye, Flesh, flowing, soft, type Ring } from './flesh';
import type { Look } from './herd';
import type { Frame } from './skin';

type Triple = readonly [number, number, number];
const { cos, max, min, PI, pow, sin } = Math;
const TURN = PI * 2;

/** What a point belongs to. */
const RIGHT = 1;
const LEFT = 2;
const SAC = 3;
const FOOT = 4;
const EYE = 5;
const LURE = 6;

/** Where a fin leaves the flank, and how far it reaches from there. */
export const ROOT = { x: 0.165, y: 0.07, z: 0.02 } as const;
export const SPAN = 0.62;
/** Sitting up bends it twice: up at the hips, and down again at the neck, so that it looks ahead. */
const HIPS = { from: -0.2, over: 0.2 } as const;
const NECK = { from: 0.02, over: 0.2, back: 0.82 } as const;

const ring = (z: number, half: number, low: number, high: number, square = 2.3): Ring => ({
  ...{ z, half, low, high, square },
});

/** Both edges of a fin, `u` of the way out. It is cut like the wing of something much larger. */
const edges = (u: number) => ({
  lead: 0.17 - 0.03 * u - 0.27 * pow(u, 1.9),
  trail: -0.19 + 0.1 * sin(PI * min(1, u * 1.1)) - 0.0 * u + 0.03 * u,
  half: 0.017 * (1 - 0.8 * u) + 0.002,
});

/** The ray between its eyes, from its root to the pearl. */
const stalk = Array.from({ length: 9 }, (_, i): Triple => {
  const t = i / 8;
  return [0, 0.155 + 0.115 * sin(t * 1.35), 0.2 + 0.085 * (1 - cos(t * 1.6)) + 0.012 * t];
});
/** The middle of that, and of the light on its left fin. The other is opposite. */
const LIGHTS: { readonly lure: Triple; readonly tip: Triple } = {
  lure: stalk[8] ?? [0, 0, 0],
  tip: [ROOT.x + SPAN * 0.975, ROOT.y, ROOT.z - 0.128],
};
/** The middle of the sac under its chin. */
const SAG: Triple = [0, 0.05, 0.225];

const SILT = 0x786b56;
const DUST = 0x978a70;
const DARK = 0x2f2a24;

/**
 * As long as a forearm, flat and wide-mouthed, and by day no more than a lump in the silt. Its throat
 * has a sac in it, and its fins are far too large for something that never swims.
 */
function mimic(): BufferGeometry {
  const rings = flowing(
    [
      ring(0.365, 0.05, 0.045, 0.075, 2),
      ring(0.345, 0.14, 0.03, 0.1),
      ring(0.29, 0.205, 0.014, 0.135),
      ring(0.18, 0.235, 0.004, 0.172),
      ring(0.05, 0.215, 0.002, 0.185),
      ring(-0.1, 0.155, 0.006, 0.158, 2.1),
      ring(-0.28, 0.092, 0.014, 0.112, 2),
      ring(-0.46, 0.047, 0.024, 0.076, 2),
      ring(-0.6, 0.018, 0.032, 0.056, 2),
      ring(-0.64, 0.004, 0.038, 0.046, 2),
    ],
    0.024,
  );
  const patch = (x: number, z: number) =>
    0.5 + 0.28 * sin(x * 17 + z * 9 + 1.3 * sin(z * 13)) + 0.22 * sin(z * 24 - x * 11);
  const flesh = new Flesh().loft(rings, 34, (x, y, z, around) => {
    const back = dye(SILT, DUST, soft(patch(x, z), 0.35, 0.85) * soft(z, -0.62, -0.4));
    const saddle = bump(z, 0.02, 0.06) + bump(z, -0.24, 0.05);
    const top = dye(back, DARK, 0.3 * saddle * soft(around, 0, 0.7));
    const belly = dye(top, 0xc4b59a, soft(-around, 0.05, 0.75) * soft(z, -0.6, -0.35));
    // A wide mouth that turns down at both ends.
    const lip = bump(y, 0.082 - 0.9 * x * x, 0.0055) * soft(z, 0.17, 0.24);
    const under = bump(y, 0.069 - 0.9 * x * x, 0.008) * soft(z, 0.17, 0.24);
    return [dye(dye(belly, 0xb9a888, 0.5 * under), 0x14100d, 0.95 * lip), 0];
  });
  flesh.grows(0.05);
  for (const side of [-1, 1]) {
    const limb = side < 0 ? RIGHT : LEFT;
    flesh.blade(
      18,
      (u) => {
        const { lead, trail, half } = edges(u);
        const x = side * (ROOT.x - 0.05 + (SPAN + 0.05) * u);
        return [[x, ROOT.y, ROOT.z + lead], [x, ROOT.y, ROOT.z + trail], half];
      },
      (u, chord) => {
        // Rays run out to the edge, and the edge itself is almost black.
        const ray = 0.5 + 0.5 * cos(chord * TURN * 7);
        const base = dye(SILT, DUST, soft(patch(u, chord * 0.4), 0.35, 0.9));
        const out = dye(base, DARK, 0.75 * soft(u, 0.25, 0.85) + 0.4 * soft(chord, 0.75, 1));
        return [dye(out, 0xb6a583, 0.3 * ray ** 5 * (1 - 0.6 * u)), 0];
      },
      (u) => [u, limb],
      20,
    );
    flesh.grows(0);
    // The light at the end of it, let into the edge.
    ball(
      flesh,
      [side * LIGHTS.tip[0], LIGHTS.tip[1], LIGHTS.tip[2]],
      [0.022, 0.0085, 0.03],
      () => [0xd9d2c0, 1],
      [1, limb],
      10,
    );
    // It props itself up on the pair of fins under its chin, and stands on them as on two hands.
    const foot = Array.from({ length: 8 }, (_, i): Triple => {
      const t = i / 7;
      return [side * (0.085 + 0.1 * t), 0.045 - 0.031 * t, 0.09 + 0.1 * t];
    });
    flesh.tube(
      foot,
      (t) => 0.03 - 0.032 * t * (1 - t) - 0.012 * t,
      10,
      FOOT,
      (t) => [dye(0x9a8b70, 0x5d5141, t), 0],
    );
    flesh.patch(
      4,
      24,
      (u, v) => {
        const a = (v - 0.5) * 2.5 + 0.55;
        const far = 0.085 * u * (0.8 + 0.2 * cos(v * TURN * 5) ** 2 + 0.06 * sin(v * 9));
        return [
          side * (0.182 + far * sin(a)),
          0.016 - 0.013 * u + 0.004 * u * cos(v * TURN * 5),
          0.185 + far * cos(a),
        ];
      },
      (u, v) => [dye(dye(0x5d5141, DARK, soft(u, 0.4, 1)), DUST, 0.5 * cos(v * PI * 5) ** 8), 0],
      { limb: () => [1, FOOT] },
    );
    flesh.gaze([side * 0.098, 0.163, 0.2], [side * 0.62, 0.62, 0.48], 0.024, 0x7d7058, 0xc99a3c, {
      round: 16,
      limb: [0, EYE],
    });
  }
  // The sac under its chin, thin enough to see the veins in it.
  flesh.grows(0);
  ball(
    flesh,
    SAG,
    [0.168, 0.115, 0.125],
    (u, v) => {
      const vein = pow(0.5 + 0.5 * cos(v * TURN * 9 + 2.6 * sin(u * 9) + sin(v * 40)), 12);
      const skin = dye(0xa98a5c, 0xc8ab78, soft(sin(u * 5 + 3 * cos(v * TURN)), -0.4, 0.8));
      return [dye(dye(skin, SILT, 0.7 * soft(-cos(u * PI), 0.8, -0.6)), 0x5e3428, 0.6 * vein), 0];
    },
    [0, SAC],
    36,
  );
  // Tatters of skin round its jaw and down its flanks, so that no edge of it is ever clean.
  flesh.grows(0.012);
  for (let i = 0; i < 13; i++) {
    const t = i / 12;
    const a = 0.16 + 1.62 * t + 0.07 * sin(i * 5);
    const x = 0.216 * sin(a) + 0.006;
    const z = 0.15 + 0.2 * cos(a);
    const long = 0.022 + 0.022 * sin(i * 3.7) ** 2;
    const y = 0.05 + 0.022 * sin(i * 2.1);
    const half = 0.013 + 0.006 * sin(i * 1.7);
    const [out, on] = [sin(a), cos(a)];
    const tip = (w: number): Triple => [
      x + long * out + w * on + 0.008 * sin(i * 4.3),
      y - 0.55 * long,
      z + long * on - w * out,
    ];
    flesh.pair({
      root: [
        [x + half * on, y, z - half * out],
        [x - half * on, y, z + half * out],
      ],
      tip: [tip(0.35 * half), tip(-0.35 * half)],
      thick: 0.005,
      steps: 4,
      tint: SILT,
      edge: dye(SILT, DUST, 0.6),
    });
  }
  // A low fin down its back, and the fan at the end of it.
  flesh.grows(0.02);
  flesh.patch(
    14,
    2,
    (u, v) => {
      const z = -0.04 - 0.46 * u;
      const root = 0.166 - 0.2 * u + 0.09 * u * u;
      const high = 0.045 * sin(PI * min(1, 0.12 + u * 0.95)) * (1 + 0.16 * cos(u * 14 * PI));
      return [0, root + high * v, z - 0.03 * v];
    },
    (_, v) => [dye(SILT, DARK, 0.7 * v), 0],
  );
  flesh.patch(
    12,
    4,
    (u, v) => {
      const a = (u - 0.5) * 1.5;
      const far = 0.13 * (1 + 0.06 * cos(u * 12 * PI)) * (1 - 0.18 * (2 * u - 1) ** 2);
      return [0, 0.045 + 0.011 * (2 * u - 1) * (1 - v) + far * v * sin(a), -0.6 - far * v * cos(a)];
    },
    (_, v) => [dye(dye(SILT, DARK, 0.75 * soft(v, 0.3, 0.75)), DUST, 0.6 * soft(v, 0.86, 1)), 0],
  );
  // One long ray between its eyes, with a pearl on it.
  flesh.grows(0.01);
  flesh.tube(
    stalk,
    (t) => 0.0072 - 0.004 * t,
    7,
    LURE,
    (t) => [dye(SILT, DARK, t), 0],
  );
  flesh.grows(0);
  ball(flesh, LIGHTS.lure, [0.0165, 0.0165, 0.0165], () => [0xe9e6da, 1], [1, LURE], 12);
  return flesh.build();
}

/** A ball, flattened or not. */
function ball(
  flesh: Flesh,
  [x, y, z]: Triple,
  [wide, high, long]: Triple,
  skin: (u: number, v: number) => readonly [number, number],
  limb: readonly [number, number],
  round: number,
): void {
  flesh.patch(
    max(6, round / 2),
    round,
    (u, v) => {
      const out = sin(u * PI);
      return [
        x - wide * out * cos(v * TURN),
        y + high * cos(u * PI),
        z + long * out * sin(v * TURN),
      ];
    },
    skin,
    { closed: true, limb: () => limb },
  );
}

const f = (n: number) => n.toFixed(3);
/**
 * `live` is where its fins are in a stroke, how hard it trembles, and how far they are open. `move` is
 * how far its eyes are shut, how far it sits up, in radians, and how hard it beats. `show` is the light
 * at its fin tips, the light between its eyes, and how full its throat is.
 */
const seated: Frame = {
  head: /* glsl */ `
    attribute vec3 live, move, show;
    varying vec3 skinShow;
    // Where the middle of it runs at z, how steeply, and what that does to a point beside it.
    vec3 skinSpine(float z, float up) {
      float s = max(0.0, z - ${f(HIPS.from)}), t = max(0.0, z - ${f(NECK.from)});
      float r = max(1e-3, up) / ${f(HIPS.over)}, k = max(1e-3, up * ${f(NECK.back)}) / ${f(NECK.over)};
      float on = min(s, ${f(HIPS.over)}), a = r * on, rest = min(s, ${f(NECK.from - HIPS.from)}) - on;
      vec2 at = vec2(1.0 - cos(a), sin(a)) / r + rest * vec2(sin(a), cos(a));
      on = min(t, ${f(NECK.over)});
      float b = a - k * on;
      at += vec2(cos(b) - cos(a), sin(a) - sin(b)) / k + (t - on) * vec2(sin(b), cos(b));
      return vec3(at.x, ${f(HIPS.from)} + at.y, b);
    }
    vec3 skinTilt(vec3 v, float a) {
      return vec3(v.x, v.y * cos(a) + v.z * sin(a), v.z * cos(a) - v.y * sin(a));
    }
    vec3 skinSat(vec3 p, float z, inout vec3 n, float up) {
      if (z <= ${f(HIPS.from)}) return p;
      vec3 at = skinSpine(z, up);
      n = skinTilt(n, at.z);
      return vec3(0.0, at.xy) + skinTilt(vec3(p.xy, p.z - z), at.z);
    }
  `,
  normal: /* glsl */ `
    skinShow = show;
    vec3 skinMoved = position;
    float skinSide = position.x < 0.0 ? -1.0 : 1.0;
    float skinUp = move.y, skinRaised = clamp(skinUp / 0.4, 0.0, 1.0);
    float skinBuzz = live.y * sin(skinTime * 71.0 + position.z * 9.0);
    if (limb.y > ${f(RIGHT - 0.5)} && limb.y < ${f(LEFT + 0.5)}) {
      float open = live.z, u = limb.x;
      vec3 p = vec3(skinSide * position.x - ${f(ROOT.x)}, position.y - ${f(ROOT.y)}, position.z - ${f(ROOT.z)});
      // Shut, they are drawn in, laid back along its flanks and spread on the ground like a skirt.
      p.x *= mix(0.66, 1.0, open);
      float lift = mix(-0.3, 0.26, open) + open * move.z * 0.34 * sin(live.x - 1.5 * u) * (0.35 + 0.65 * u);
      float bow = lift * (0.6 + 0.4 * u);
      vec3 q = vec3(p.x * cos(bow) - p.y * sin(bow), p.x * sin(bow) + p.y * cos(bow), p.z);
      // The trailing edge comes after the rest of it.
      q.y -= open * move.z * 0.07 * u * cos(live.x - 1.5 * u) * p.z / 0.15;
      float back = (1.0 - open) * 1.12, c = cos(back), d = sin(back);
      q = vec3(q.x * c + q.z * d * 0.55, q.y, q.z * c - q.x * d);
      vec3 n = vec3(skinSide * objectNormal.x, objectNormal.y, objectNormal.z);
      n = vec3(n.x * cos(bow) - n.y * sin(bow), n.x * sin(bow) + n.y * cos(bow), n.z);
      n = vec3(n.x * c + n.z * d, n.y, n.z * c - n.x * d);
      objectNormal = vec3(skinSide * n.x, n.y, n.z);
      // The shoulder goes where the back goes, and the fin stays nearly level on it.
      vec3 at = skinSpine(${f(ROOT.z)}, skinUp);
      float level = at.z * mix(0.85, 0.3, open);
      objectNormal = skinTilt(objectNormal, level);
      q = skinTilt(vec3(q.x, q.y + 0.004 * skinBuzz * u, q.z), level);
      vec3 shoulder = vec3(0.0, at.xy) + skinTilt(vec3(${f(ROOT.x)}, ${f(ROOT.y)}, 0.0), at.z);
      skinMoved = shoulder + q;
      skinMoved.y = max(skinMoved.y, 0.006 + 0.012 * (1.0 - abs(p.z) / 0.2) * (1.0 - u));
      skinMoved.x *= skinSide;
    } else if (limb.y > ${f(SAC - 0.5)} && limb.y < ${f(SAC + 0.5)}) {
      // Empty, there is nothing to see of it. Full, it is as wide as its mouth.
      vec3 middle = vec3(${SAG.map(f).join(', ')});
      float full = show.z, size = 0.42 + 0.58 * full + 0.016 * skinBuzz * full;
      skinMoved = middle + vec3(0.0, -0.062, 0.035) * full + (position - middle) * size;
      skinMoved = skinSat(skinMoved, ${f(SAG[2])}, objectNormal, skinUp);
      skinMoved.y = max(skinMoved.y, 0.004);
    } else {
      float chest = exp(-pow((position.z - 0.12) / 0.16, 2.0)) * step(limb.y, 0.5);
      skinMoved.y *= 1.0 + chest * (0.03 * sin(skinTime * 0.9) + 0.14 * show.z);
      skinMoved.x *= 1.0 + chest * 0.07 * show.z;
      skinMoved += objectNormal * 0.0016 * skinBuzz * chest;
      if (limb.y > ${f(EYE - 0.5)} && limb.y < ${f(EYE + 0.5)})
        skinMoved -= vec3(skinSide * 0.62, 0.62, 0.48) * (0.021 * move.x - 0.009 * skinRaised);
      if (limb.y > ${f(LURE - 0.5)}) {
        // It lies in a groove of its back until it is wanted.
        float t = limb.x;
        skinMoved.z += 0.02 * skinRaised * sin(skinTime * 1.7) * t;
        skinMoved.y = mix(0.176 - 0.008 * t, skinMoved.y, skinRaised);
      }
      vec3 stands = skinMoved;
      skinMoved = skinSat(skinMoved, position.z, objectNormal, skinUp);
      // Its feet stay where they are.
      if (limb.y > ${f(FOOT - 0.5)} && limb.y < ${f(FOOT + 0.5)})
        skinMoved = mix(skinMoved, stands + vec3(skinSide * 0.02, 0.0, 0.035) * skinRaised, smoothstep(0.0, 0.95, limb.x));
      // The tail lies on the ground, and its end goes from side to side.
      float tail = clamp((-0.25 - position.z) / 0.5, 0.0, 1.0);
      skinMoved.x += tail * tail * (0.05 * sin(skinTime * 0.8) * skinRaised + 0.012 * skinBuzz);
    }
  `,
  position: 'transformed = skinMoved;',
  shared: 'varying vec3 skinShow;',
  tone: /* glsl */ `
    // Silt that has come down on it, thicker on whatever faces up and lies still.
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.325, 0.25),
      0.42 * smoothstep(0.35, 0.75, skinMark) * smoothstep(0.5, 0.0, skinShow.z));
  `,
  shine: /* glsl */ `
    float skinTip = step(0.4, abs(skinPoint.x));
    // One colour at each end, as on whatever it saw go by.
    vec3 skinEnd = skinPoint.x < 0.0 ? vec3(0.09, 0.85, 0.5) : vec3(1.0, 0.27, 0.09);
    gl_FragColor.rgb += skinGlowing * (skinTip * skinShow.x * 1.15 * skinEnd
      + (1.0 - skinTip) * skinShow.y * vec3(0.8, 0.93, 1.0) * 3.0);
    skinShine = 0.0;
  `,
};

export const mimicLook: Look = {
  name: 'sea-mimic',
  body: mimic,
  material: thin,
  hide: { name: 'mimic', frame: seated, marks: 21, depth: 0.5, glow: 0xdfeaff },
};

import type { BufferGeometry } from 'three';
import { thin } from './deep-bodies';
import { bump, dye, Flesh, flowing, soft, type Ring } from './flesh';
import type { Look } from './herd';
import type { Frame } from './skin';

type Triple = readonly [number, number, number];
const { cos, max, min, PI, sin, sqrt } = Math;
const TURN = PI * 2;

/** Metres from its nose to its middle, and from its nose to the end of its tail. */
export const NOSE = 1.9;
export const LONG = 7.4;
/** How far round it is curled when it lies down, in radians from its nose to its tail. */
export const CURL = 3.4;
/** Where its eyes are, from its middle. */
export const EYES = { out: 0.42, up: 0.07, on: 1.42 } as const;

/** Marks on a point that say what it belongs to. */
const LEFT = 1;
const RIGHT = 2;
const EYE = 3;

const ring = (z: number, half: number, low: number, high: number, square = 2): Ring => ({
  ...{ z, half, low, high, square },
});

/** Where the fins leave the flank, and how wide they are, `t` of the way along them. */
const HEM = { from: 0.8, to: NOSE - LONG + 0.5 } as const;
const hem = (t: number) => {
  const z = HEM.from + (HEM.to - HEM.from) * t;
  const thick = max(0, 1 - ((z - 0.3) / (z > 0.3 ? 2 : 5.6)) ** 2);
  return {
    z,
    x: 0.03 + 0.42 * sqrt(thick) * (z > 0.3 ? 1 : 1 - 0.35 * soft(-z, 0, 4)),
    wide: 0.98 * sin(PI * min(1, 0.005 + 0.99 * t ** 0.62)) ** 0.7 * (1 - 0.35 * t),
  };
};

/**
 * Seven metres of something soft and nearly black: a blunt head, a long tail, and one fin down each
 * side of all of it. It swims with those alone and never has to bend for it, so it goes backwards as
 * well as it goes forwards.
 */
function heeler(): BufferGeometry {
  const rings = flowing(
    [
      ring(NOSE, 0.12, -0.14, -0.04),
      ring(NOSE - 0.04, 0.33, -0.2, 0.02),
      ring(NOSE - 0.17, 0.5, -0.25, 0.09, 2.2),
      ring(NOSE - 0.48, 0.61, -0.31, 0.21, 2.2),
      ring(NOSE - 0.95, 0.58, -0.36, 0.33, 2.1),
      ring(0.3, 0.49, -0.4, 0.42),
      ring(-0.7, 0.42, -0.38, 0.42),
      ring(-1.9, 0.31, -0.29, 0.33),
      ring(-3.2, 0.19, -0.18, 0.22),
      ring(-4.4, 0.09, -0.09, 0.11),
      ring(-5.2, 0.035, -0.04, 0.045),
      ring(NOSE - LONG, 0.008, -0.012, 0.012),
    ],
    0.13,
  );
  const flesh = new Flesh().loft(rings, 26, (x, y, z, around) => {
    const back = dye(0x39332f, 0x15140f, soft(around, -0.25, 0.75));
    // Paler underneath, and along the lip.
    const belly = dye(back, 0x6f6459, 0.75 * soft(-around, 0.3, 0.95));
    const lip = bump(y + 0.1 + 0.25 * x * x, 0, 0.018) * soft(z, NOSE - 0.75, NOSE - 0.3);
    // One row of pits along each flank, that feels whatever moves the water.
    const pits = 0.5 + 0.5 * cos(z * 34);
    const line = bump(around, 0.24, 0.05) * pits ** 6 * soft(z, -4.4, -3) * soft(-z, -1.2, -0.7);
    return [dye(dye(belly, 0x8d7f70, 0.6 * line), 0x070605, 0.9 * lip), 0];
  });
  // Lids first, and the eye well inside of them, so that it can be drawn in and they close over it.
  const { out, up, on } = EYES;
  for (const side of [-1, 1]) {
    const at: Triple = [side * out, up, on];
    const way: Triple = [side * 0.56, 0.24, 0.79];
    flesh.grows(0.1);
    ball(flesh, at, way, 0.005, [0.1, 0.125, 0.17], (u) => [dye(0x201c18, 0x2b2621, u), 0], [0, 0]);
    flesh.grows(0);
    ball(
      flesh,
      ...([at, way, 0.05, [0.072, 0.078, 0.092]] as const),
      // All pupil, with a mirror at the back of it.
      (u) => [
        dye(0x030405, 0x4b4a3c, bump(u, 0.27, 0.05)),
        soft(-u, -0.27, -0.2) + 0.1 * soft(-u, -0.36, -0.27),
      ],
      [0, EYE],
    );
  }
  flesh.grows(0.12);
  const rows = 84;
  for (const side of [-1, 1]) {
    // From its root on the flank out to a thin pale edge. It hangs down only in the water.
    const across = 7;
    flesh.patch(
      rows,
      across,
      (t, v) => {
        const u = side < 0 ? v : 1 - v;
        const { x, z, wide } = hem(t);
        return [side * (x * 0.8 + wide * u), -0.06, z - 0.22 * wide * u * u];
      },
      (t, v) => {
        const u = side < 0 ? v : 1 - v;
        const ray = 0.5 + 0.5 * cos(t * 460);
        const skin = dye(0x211d1a, 0x4a4139, 0.6 * u * ray + 0.2 * u);
        return [dye(skin, 0xa39787, 0.8 * soft(u, 0.86, 1)), 0];
      },
      // Where its root is comes after the point, because that is what it turns about.
      {
        limb: (t, v) => [
          max(1e-3, side < 0 ? v : 1 - v),
          (side > 0 ? RIGHT : LEFT) + min(0.9, hem(t).x * 0.8),
        ],
      },
    );
  }
  return flesh.build();
}

/** Part of an eye, set out from the head along the way that it looks. */
function ball(
  flesh: Flesh,
  [x, y, z]: Triple,
  way: Triple,
  set: number,
  [deep, high, wide]: Triple,
  skin: (u: number) => readonly [tint: number, glow: number],
  limb: readonly [number, number],
): void {
  const long = Math.hypot(...way);
  const [ox, oy, oz] = [way[0] / long, way[1] / long, way[2] / long];
  const flat = Math.hypot(ox, oz);
  const [fx, fz] = [-oz / flat, ox / flat];
  const [ux, uy, uz] = [-fz * oy, fz * ox - fx * oz, fx * oy];
  flesh.patch(
    12,
    20,
    (u, v) => {
      const [turn, off] = [-v * TURN, u * PI];
      const o = set + deep * cos(off);
      const h = high * sin(off) * sin(turn);
      const f = wide * sin(off) * cos(turn);
      return [x + ox * o + ux * h + fx * f, y + oy * o + uy * h, z + oz * o + uz * h + fz * f];
    },
    (u) => skin(u),
    { closed: true, limb: () => limb },
  );
}

/**
 * `live` is where the wave in its fins is, its eyes, and how far it has lain down. Above 0 the eyes
 * give back so much light, and below that they are so far shut. `move` bends all of it, evenly from
 * its nose to its tail, and says how hard the fins work.
 */
const hemmed: Frame = {
  fogScale: 0.85,
  head: /* glsl */ `
    attribute vec3 live, move;
    vec3 skinFore, skinSide, skinTop, skinMid;
    // Laid along an arc, so that nothing gets longer when it curls up.
    void skinCurl(float z, vec2 bend) {
      float a = -bend.x * z / ${LONG.toFixed(2)};
      float k = bend.x / ${LONG.toFixed(2)};
      float up = -bend.y * z / ${LONG.toFixed(2)};
      skinFore = normalize(vec3(-sin(a), -up, cos(a)));
      skinSide = normalize(vec3(skinFore.z, 0.0, -skinFore.x));
      skinTop = cross(skinFore, skinSide);
      skinMid = abs(k) < 1e-3 ? vec3(0.0, 0.0, z) : vec3((1.0 - cos(a)) / k, 0.0, -sin(a) / k);
      skinMid.y = 0.5 * bend.y * z * z / ${LONG.toFixed(2)};
    }
    vec3 skinLaid(vec3 v) { return skinSide * v.x + skinTop * v.y + skinFore * v.z; }
  `,
  normal: /* glsl */ `
    skinLight = max(0.0, live.y);
    vec3 skinMoved = position;
    float skinTail = max(0.0, ${NOSE.toFixed(2)} - position.z);
    if (limb.y > 0.5 && limb.y < 2.95) {
      float side = limb.y < 1.95 ? -1.0 : 1.0, root = fract(limb.y);
      // Between two waves and three from end to end. Which way they run is the way that it goes.
      float at = live.x - 2.5 * skinTail, u = limb.x;
      // Nothing of it moves at the root.
      float amp = (0.07 + 0.24 * move.z) * pow(u, 1.25) * smoothstep(0.7, 2.2, skinTail) * (1.0 - 0.93 * live.z);
      float lift = amp * sin(at + 0.5 * u), along = 2.5 * amp * cos(at + 0.5 * u);
      // Out and down in the water, and flat on the ground.
      float hang = mix(0.62 + 0.1 * sin(at), 0.07, live.z) * (0.35 + 0.65 * u);
      float wide = abs(position.x) - root;
      vec2 way = vec2(cos(hang), -sin(hang)), off = vec2(sin(hang), cos(hang));
      vec2 to = vec2(root, position.y - 0.11 * live.z) + way * wide + off * lift;
      skinMoved.xy = vec2(side * to.x, to.y);
      objectNormal = normalize(vec3(side * off.x, off.y, -along));
    } else if (limb.y > 2.95) {
      // Drawn back into the head, and the lids are all that is left to see.
      float shut = clamp(-live.y, 0.0, 1.0);
      vec3 way = normalize(vec3(sign(position.x) * 0.56, 0.24, 0.79));
      skinMoved -= way * 0.13 * shut;
    } else {
      // Its flanks go out and in as it breathes, far more slowly than ours.
      float chest = exp(-pow((position.z - 0.5) / 1.1, 2.0));
      skinMoved.xy *= 1.0 + (0.022 + 0.03 * live.z) * chest * sin(skinTime * 0.62);
      skinMoved.y *= 1.0 - 0.14 * live.z;
    }
    vec2 skinBend = move.xy;
    skinCurl(skinMoved.z, skinBend);
    objectNormal = skinLaid(objectNormal);
    skinMoved = skinMid + skinLaid(vec3(skinMoved.xy, 0.0));
    // The end of its tail trails after it.
    skinMoved.x += 0.012 * (1.0 - live.z) * skinTail * skinTail * 0.25 * sin(live.x * 0.5 - skinTail * 0.7);
  `,
  position: 'transformed = skinMoved;',
};

export const heelerLook: Look = {
  name: 'sea-heeler',
  body: heeler,
  material: thin,
  hide: { name: 'heeler', frame: hemmed, marks: 4.5, depth: 0.42, glow: 0xffe2a6 },
};

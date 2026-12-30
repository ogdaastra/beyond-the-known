import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import type { Vec3 } from '../contracts';
import { thin } from './deep-bodies';
import { dye, soft } from './flesh';
import type { Look } from './herd';
import type { Frame } from './skin';

const { abs, cos, hypot, PI, sin, sqrt } = Math;
/** Half its height, and half its width where it is thickest, in metres. The blunt end is down. */
export const TALL = 0.185;
export const WIDE = 0.145;
const THICK = 0.0065;
/** Into how many pieces it breaks, and how many of them stay whole at the bottom, like a bowl. */
const PIECES = 26;
const BOWL = 0.36;
/** From this second of the hatching on, the bowl comes apart as well. */
export const ALL_OFF = 20;

const half = (y: number) => sqrt(Math.max(0, 1 - (y / TALL) ** 2)) * WIDE * (1 - (0.17 * y) / TALL);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Where the pieces have their middles: spread evenly over it, and then pushed about a little. */
const middles: readonly Vec3[] = Array.from({ length: PIECES }, (_, i) => {
  const y = TALL * 0.97 * (1 - (2 * (i + 0.5)) / PIECES);
  const a = i * 2.39996 + 0.5 * sin(i * 12.9);
  const h = y + 0.02 * sin(i * 7.3);
  return [half(h) * cos(a), h, half(h) * sin(a)] as const;
});

interface Corner {
  readonly at: Vec3;
  /** True where the way from here to the next corner is broken shell. */
  cut: boolean;
}

/** What is left of a triangle on the side of a plane that is nearer to `a` than to `b`. */
function clip(shape: readonly Corner[], a: Vec3, b: Vec3): Corner[] {
  const n = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
  const d = 0.5 * (hypot(...b) ** 2 - hypot(...a) ** 2);
  const off = ({ at }: Corner) => at[0] * n[0] + at[1] * n[1] + at[2] * n[2] - d;
  const left: Corner[] = [];
  shape.forEach((one, i) => {
    const next = shape[(i + 1) % shape.length] ?? one;
    const [p, q] = [off(one), off(next)];
    const between = (): Vec3 => {
      const t = p / (p - q);
      return [0, 1, 2].map((k) => mix(one.at[k] ?? 0, next.at[k] ?? 0, t)) as unknown as Vec3;
    };
    if (p <= 0) left.push({ at: one.at, cut: one.cut });
    if (p <= 0 && q > 0) left.push({ at: between(), cut: true });
    if (p > 0 && q <= 0) left.push({ at: between(), cut: one.cut });
  });
  return left;
}

/**
 * An egg that is already in pieces, which nobody can see until it opens. Each point knows the middle of
 * its piece and when that piece comes off, in seconds since the first one did.
 */
export function broodEgg(): BufferGeometry {
  const points: number[] = [];
  const normals: number[] = [];
  const shards: number[] = [];
  const tints: number[] = [];
  const limbs: number[] = [];
  const [sides, rows] = [36, 24];
  const on = (row: number, side: number): Vec3 => {
    const y = -TALL * cos((PI * row) / rows);
    const a = (2 * PI * (side % sides)) / sides;
    return [half(y) * cos(a), y, half(y) * sin(a)];
  };
  const out = ([x, y, z]: Vec3): Vec3 => {
    const own = half(y);
    const slope = (half(y - 1e-4) - half(y + 1e-4)) / 2e-4;
    const flat = hypot(x, z);
    if (flat < 1e-5 || own < 1e-4) return [0, Math.sign(y), 0];
    const long = hypot(1, slope);
    return [x / flat / long, slope / long, z / flat / long];
  };
  const tint = new Color();
  const add = (at: Vec3, n: Vec3, piece: number, side: number) => {
    const [x, y, z] = middles[piece] ?? at;
    points.push(...at);
    normals.push(...n);
    // Those round its top go first, one by one, and the lowest ones only once it has been left.
    const high = (y + TALL) / (2 * TALL);
    const when =
      high < BOWL ? ALL_OFF + 0.6 * high : (1 - high) * 5.6 + 0.5 * abs(sin(piece * 5.1));
    shards.push(x, y, z, when);
    const up = at[1] / TALL;
    tint.set(
      side ? 0xf6e9d6 : dye(0xeedfc6, 0x6a5a7c, soft(up + 0.12 * sin(at[0] * 40), -0.35, 0.75)),
    );
    tints.push(tint.r, tint.g, tint.b);
    limbs.push(0, side);
  };
  const inner = (at: Vec3, n: Vec3): Vec3 => [
    at[0] - n[0] * THICK,
    at[1] - n[1] * THICK,
    at[2] - n[2] * THICK,
  ];
  const cell = (a: Vec3, b: Vec3, c: Vec3) => {
    middles.forEach((own, piece) => {
      let shape: Corner[] = [a, b, c].map((at) => ({ at, cut: false }));
      for (let k = 0; k < PIECES && shape.length; k++) {
        const other = middles[k];
        if (other && k !== piece) shape = clip(shape, own, other);
      }
      const [first] = shape;
      if (!first || shape.length < 3) return;
      for (let k = 1; k + 1 < shape.length; k++) {
        const three = [first, shape[k] ?? first, shape[k + 1] ?? first];
        for (const { at } of three) add(at, out(at), piece, 0);
        for (const { at } of [...three].reverse()) {
          const n = out(at);
          add(inner(at, n), [-n[0], -n[1], -n[2]], piece, 1);
        }
      }
      shape.forEach((one, k) => {
        const next = shape[(k + 1) % shape.length] ?? one;
        if (!one.cut || hypot(...[0, 1, 2].map((i) => (one.at[i] ?? 0) - (next.at[i] ?? 0))) < 1e-6)
          return;
        const [p, q] = [inner(one.at, out(one.at)), inner(next.at, out(next.at))];
        const m = middles[piece] ?? own;
        const away = [one.at[0] - m[0], one.at[1] - m[1], one.at[2] - m[2]] as const;
        const long = hypot(...away) || 1;
        const n: Vec3 = [away[0] / long, away[1] / long, away[2] / long];
        for (const at of [one.at, p, next.at, next.at, p, q]) add(at, n, piece, 2);
      });
    });
  };
  for (let row = 0; row < rows; row++)
    for (let side = 0; side < sides; side++) {
      const [a, b, c, d] = [
        on(row, side),
        on(row + 1, side),
        on(row + 1, side + 1),
        on(row, side + 1),
      ];
      if (row < rows - 1) cell(a, b, c);
      if (row > 0) cell(a, c, d);
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('shard', new Float32BufferAttribute(shards, 4));
  geometry.setAttribute('color', new Float32BufferAttribute(tints, 3));
  geometry.setAttribute('limb', new Float32BufferAttribute(limbs, 2));
  geometry.setAttribute('glow', new Float32BufferAttribute(new Float32Array(points.length / 3), 1));
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * `hatch` is how far the one inside has come from 0 to 1, how far the cracks have run from 0 to 1, and
 * the seconds since the first piece came off, or less than 0. `lit` is how much light goes through it,
 * how strongly its heart beats at this moment, and how far below it the floor is. `live.z` is a number
 * that is its own.
 */
const shell: Frame = {
  fogScale: 0.75,
  head: /* glsl */ `
    attribute vec3 live, move, hatch, lit;
    attribute vec4 shard;
    varying vec3 eggIn, eggCam, eggHatch, eggLit;
    varying vec3 eggOwn;
    mat3 eggTurn(vec3 a, float r) {
      float c = cos(r), s = sin(r), t = 1.0 - c;
      return mat3(t * a.x * a.x + c, t * a.x * a.y + s * a.z, t * a.x * a.z - s * a.y,
        t * a.x * a.y - s * a.z, t * a.y * a.y + c, t * a.y * a.z + s * a.x,
        t * a.x * a.z + s * a.y, t * a.y * a.z - s * a.x, t * a.z * a.z + c);
    }
  `,
  normal: /* glsl */ `
    eggIn = position;
    eggHatch = hatch;
    eggLit = lit;
    eggOwn = vec3(live.z, limb.y, skinTime);
    eggCam = (inverse(modelMatrix * instanceMatrix) * vec4(cameraPosition, 1.0)).xyz;
    vec3 eggAway = normalize(vec3(shard.x, 0.25 * abs(shard.y) + 0.01, shard.z));
    vec3 eggAxis = normalize(vec3(-eggAway.z, 0.35, eggAway.x));
    float eggDice = fract(sin(dot(shard.xyz, vec3(311.0, 127.0, 731.0))) * 437.5);
    // Each of them is pushed up from inside, tips over, falls, and lies where it lands.
    float eggSince = hatch.z - shard.w;
    float eggLand = 0.3 + sqrt(max(0.0, lit.z + shard.y) / 4.0);
    float eggFor = clamp(eggSince, 0.0, eggLand);
    mat3 eggBy = eggTurn(eggAxis, eggFor * (2.2 + 3.0 * eggDice) - 0.22 * smoothstep(-0.7, 0.0, eggSince));
    objectNormal = eggBy * objectNormal;
  `,
  position: /* glsl */ `
    skinSelf = vec2(0.0);
    // Before that they overlap by a hair, so that no light gets in between them.
    transformed = shard.xyz + eggBy * (position - shard.xyz) * (1.0 + step(hatch.y, 0.0) * (limb.y < 0.5 ? 0.014 : -0.1))
      + eggAway * (0.012 * smoothstep(-0.7, 0.0, eggSince) + (0.26 + 0.2 * eggDice) * eggFor);
    transformed.y += 0.6 * eggFor - 4.0 * eggFor * eggFor * step(0.0, eggSince);
    transformed.y = max(transformed.y, min(-lit.z + 0.006 + 0.01 * eggDice, position.y));
  `,
  shared: /* glsl */ `
    varying vec3 eggIn, eggCam, eggHatch, eggLit;
    varying vec3 eggOwn;
    float eggHeld;
    const vec3 eggParts[${PIECES}] = vec3[${PIECES}](${middles.map((m) => `vec3(${m.map((n) => n.toFixed(4)).join(', ')})`).join(', ')});
    // How far the look goes past a point in it.
    float eggPast(vec3 way, vec3 c) {
      vec3 to = c - eggIn;
      return length(to - way * max(0.0, dot(to, way)));
    }
  `,
  tone: /* glsl */ `
    eggHeld = 0.0;
    if (eggOwn.y < 0.5) {
      // Speckles, thickest round the blunt end, on a shell with fine wrinkles that run round it.
      float eggSpots = 0.0;
      for (int i = 0; i < 3; i++) {
        float eggGrain = 26.0 + 30.0 * float(i);
        vec3 eggAt = eggIn * eggGrain + 11.0 * float(i) + eggOwn.x * 40.0;
        eggAt += 0.35 * sin(eggAt.yzx * 2.1);
        vec3 eggCell = floor(eggAt);
        float eggPick = skinHash(eggCell);
        vec3 eggOff = fract(eggAt) - 0.35 - 0.3 * fract(eggPick * vec3(17.0, 43.0, 71.0));
        float eggBig = 0.12 + 0.26 * fract(eggPick * 91.0);
        eggSpots = max(eggSpots, step(0.52, eggPick) * smoothstep(eggBig, eggBig * 0.75, length(eggOff)));
      }
      diffuseColor.rgb *= 0.93 + 0.1 * sin(eggIn.y * 260.0 + 3.0 * skinMark);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.4, 0.2), 0.75 * eggSpots);
      if (eggHatch.y > 0.0) {
        // Cracks run from the spot that it knocks against, along the edges of the pieces.
        vec3 eggAt = eggIn + 0.0035 * sin(eggIn.yzx * 190.0);
        float eggOne = 9.0;
        vec3 eggMid = vec3(0.0);
        vec3 eggOff = eggIn + 0.0016 * sin(eggIn.yzx * 310.0) + 0.0022 * sin(eggIn.zxy * 130.0 + 2.0);
        for (int i = 0; i < ${PIECES}; i++) {
          vec3 eggTo = eggOff - eggParts[i];
          float d = dot(eggTo, eggTo);
          if (d < eggOne) { eggOne = d; eggMid = eggParts[i]; }
        }
        float eggGap = 9.0;
        for (int i = 0; i < ${PIECES}; i++) {
          vec3 eggTo = eggOff - eggParts[i];
          vec3 eggBetween = eggParts[i] - eggMid;
          float eggLong = length(eggBetween);
          if (eggLong > 0.001) eggGap = min(eggGap, (dot(eggTo, eggTo) - eggOne) / (2.0 * eggLong));
        }
        float eggFar = distance(eggAt, vec3(0.05, 0.13, 0.08)) + 0.05 * sin(eggIn.x * 70.0 + eggIn.y * 50.0);
        float eggRun = smoothstep(0.0, 0.06, eggHatch.y * 0.42 - eggFar);
        eggHeld = eggRun * smoothstep(0.0019, 0.0006, eggGap / (0.4 + 0.8 * eggHatch.y));
        diffuseColor.rgb *= 1.0 - 0.9 * eggHeld;
      }
    } else if (eggOwn.y < 1.5) {
      diffuseColor.rgb *= vec3(1.0, 0.95, 0.9) * (0.92 + 0.16 * skinFine);
    }
  `,
  shine: /* glsl */ `
    skinShine = 0.0;
    vec3 eggWay = normalize(eggIn - eggCam);
    vec3 skinView = normalize(vViewPosition);
    vec3 skinCast = gl_FragColor.rgb / max(diffuseColor.rgb, 0.03);
    gl_FragColor.rgb = 1.1 * mix(gl_FragColor.rgb, diffuseColor.rgb * dot(skinCast, vec3(0.15, 0.6, 0.25)), 0.5);
    if (eggOwn.y < 0.5) {
      gl_FragColor.rgb += 0.1 * pow(max(0.0, dot(normal, normalize(skinView + vec3(-0.3, 0.8, 0.4)))), 40.0);
      float eggRipe = eggHatch.x;
      float eggNow = eggOwn.z + eggOwn.x * 40.0;
      // Whoever is in there lies curled up with its nose to its tail, and turns over now and then.
      float eggSpin = 0.7 * sin(eggNow * 0.23) + 0.35 * sin(eggNow * 0.61) + 1.2 * smoothstep(0.92, 1.0, sin(eggNow * 0.19));
      float eggKick = 0.012 * eggRipe * smoothstep(0.86, 1.0, sin(eggNow * 0.71)) * sin(eggNow * 21.0);
      vec3 eggAcross = vec3(cos(eggSpin), 0.0, sin(eggSpin));
      float eggGrown = mix(0.2, 1.0, eggRipe);
      vec3 eggCore = vec3(eggKick, -0.02 + 0.01 * sin(eggNow * 0.5), 0.0);
      float eggBody = 0.0;
      for (int i = 0; i < 17; i++) {
        float t = pow(float(i) / 16.0, 0.8);
        float a = 1.9 - 4.7 * t;
        float eggRound = mix(0.062, 0.088, t * 0.4) * (1.0 - 0.15 * t);
        vec3 eggAt = eggCore + (eggAcross * cos(a) * eggRound + vec3(0.0, sin(a) * eggRound * 1.12, 0.0)) * eggGrown;
        float eggThick = mix(0.05, 0.014, smoothstep(0.0, 1.0, t)) + 0.012 * exp(-pow((t - 0.42) / 0.14, 2.0));
        eggBody = max(eggBody, smoothstep(1.25, 0.8, eggPast(eggWay, eggAt) / (eggThick * eggGrown)));
      }
      vec3 eggEye = eggCore + (eggAcross * -0.036 + vec3(0.0, 0.066, 0.0)) * eggGrown;
      float eggDark = 0.72 * eggBody + 0.28 * smoothstep(1.2, 0.8, eggPast(eggWay, eggEye) / (0.013 * mix(1.5, 1.0, eggRipe)));
      eggDark *= smoothstep(0.02, 0.16, eggRipe);
      float eggThrough = pow(max(0.0, dot(normal, skinView)), 0.6);
      float eggVeins = smoothstep(0.045, 0.0, abs(skinNoise(eggIn * 34.0 + 5.0) - 0.5)) * smoothstep(0.05, 0.3, eggRipe);
      vec3 eggWarm = mix(vec3(1.0, 0.3, 0.07), vec3(1.0, 0.6, 0.24), eggThrough);
      float eggLight = eggLit.x * eggThrough * (1.0 - 0.9 * eggDark) * (1.0 - 0.35 * eggVeins);
      // Its heart shows even without a lamp, low down in it.
      float eggHeart = eggLit.y * exp(-pow(eggPast(eggWay, eggCore + vec3(0.0, 0.01, 0.0)) / 0.075, 2.0));
      gl_FragColor.rgb += eggWarm * (0.85 * eggLight + 0.5 * eggHeart * (0.35 + 0.65 * eggRipe));
      gl_FragColor.rgb += vec3(1.0, 0.55, 0.25) * eggHeld * (0.25 + 0.75 * eggLit.y) * 0.8;
    }
  `,
};

export const broodEggLook: Look = {
  name: 'sea-brood-egg',
  body: broodEgg,
  material: () => {
    const material = thin();
    material.roughness = 0.42;
    return material;
  },
  hide: { name: 'brood-egg', frame: shell, marks: 30, depth: 0.1, glow: 0xffa468 },
};

import { Color, DoubleSide, Vector3, type BufferGeometry, type IUniform } from 'three';
import { dye, Flesh, soft } from './flesh';
import type { Look } from './herd';
import { FIRST, GAP, girth, LAMPS, LAMP_UP, SPACING, SPINE } from './searcher';
import { follow, hide, type Frame } from './skin';

const { cos, PI, sin } = Math;
const TURN = 2 * PI;

/** How wide and how high its trunk is where it is thickest, from the middle out. */
const [WIDE, HIGH] = [2.02, 2.3];
/** Metres from its neck to the end of its tail. */
const LONG = (SPINE - 1) * SPACING;
/** Where its eyes are, seen from its neck, and how large. */
const EYE = [1.26, 1.32, 0.55] as const;
const ROUND = 0.66;
/** Ribs that hold the skin of its mouth out. */
const RIBS = 11;

/** What a point belongs to, as the second number of its `limb`. */
const FIN = 1;
const OUTSIDE = 10;
const INSIDE = 11;
const TOOTH = 12;
const STALK = 13;
const BALL = 14;

function searcher(): BufferGeometry {
  const flesh = new Flesh();
  const black = 0x14151b;
  // A trunk like an eel's, that goes on and on.
  const trunk = 84;
  flesh.patch(
    trunk,
    30,
    (u, v) => {
      const back = 1.5 + (LONG - 1.2) * u ** 1.12;
      const a = v * TURN;
      const thick = girth(back);
      const square = 1 + 0.05 * cos(4 * a);
      return [cos(a) * WIDE * thick * square, sin(a) * HIGH * thick * square, -back];
    },
    (_, v) => [dye(0x26242d, black, soft(Math.abs(v - 0.75), 0, 0.3))],
    { closed: true },
  );
  // A ribbon along its back and another below, each one long wave.
  for (const side of [1, -1])
    flesh.patch(
      150,
      5,
      (u, v) => {
        const back = 6.5 + (LONG - 6.6) * u;
        const root = HIGH * girth(back) * 0.92;
        const tall = (0.35 + 2.1 * soft(u, 0, 0.16)) * (1 - 0.78 * soft(u, 0.45, 1));
        return [0, side * (root + tall * v), -back - 0.5 * v];
      },
      (_, v) => [dye(black, 0x2a2430, v)],
      { limb: (_, v) => [v, FIN * side] },
    );
  // Its mouth, outside and inside. Where each point really is, is up to the graphics card.
  for (const [kind, from, steps] of [
    [OUTSIDE, 0, 26],
    [INSIDE, -1, 44],
  ] as const)
    flesh.patch(
      steps,
      88,
      (u, v) => {
        const t = from + (1 - from) * u;
        // Its root goes the way of its neck, and its lips the way that it looks.
        return [cos(v * TURN), sin(v * TURN), t < 0 ? 7 * t - 1.6 : -1.6 * (1 - t) ** 3];
      },
      (u, v) => {
        const t = from + (1 - from) * u;
        if (kind === OUTSIDE) return [dye(0x1b1a22, 0x35272f, t)];
        return [dye(0x3a1512, 0x1c0f14, soft(t, -0.2, 1) + 0.12 * cos(v * TURN * RIBS))];
      },
      { closed: true, limb: (u) => [from + (1 - from) * u, kind] },
    );
  // Glassy needles, no two of them the same length. Each stands on the rim.
  const teeth = RIBS * 4;
  for (let i = 0; i < teeth; i++) {
    const big = i % 4 === 0 ? 1 : i % 2 ? 0.42 : 0.66;
    const long = (0.62 + 1.25 * big) * (1 + 0.22 * sin(i * 12.9));
    const at = ((i + 0.22 * sin(i * 7.7)) / teeth) * TURN;
    const thick = 0.045 + 0.055 * big;
    flesh.patch(
      6,
      5,
      (u, v) => {
        const wide = thick * (1 - u) ** 0.75;
        const a = at + (cos(v * TURN) * wide) / 4.6;
        const r = 1 + (sin(v * TURN) * wide) / 4.6;
        return [cos(a) * r, sin(a) * r, long];
      },
      (u) => [dye(0x5f5a55, 0xd5dccf, soft(u, 0, 0.5))],
      { closed: true, limb: (u) => [u, TOOTH] },
    );
  }
  // The stalk on its brow that holds out what it holds out.
  flesh.patch(
    54,
    7,
    (u, v) => {
      const wide = 0.15 * (1 - u) ** 0.6 + 0.035;
      return [cos(v * TURN) * wide, sin(v * TURN) * wide, 0];
    },
    (u) => [dye(black, 0x2c2a30, u)],
    { closed: true, limb: (u) => [u, STALK] },
  );
  for (const side of [-1, 1])
    flesh.patch(
      16,
      24,
      (u, v) => {
        const [a, b] = [u * PI, v * TURN];
        return [
          side * EYE[0] + ROUND * sin(a) * cos(b),
          EYE[1] + ROUND * cos(a),
          EYE[2] + ROUND * sin(a) * sin(b),
        ];
      },
      () => [0x0d0d11],
      { closed: true, limb: () => [side, BALL] },
    );
  return flesh.build();
}

const frame: Frame = {
  // Its own lamps shine through more water than the look of it does.
  fogScale: 0.62,
  head: /* glsl */ `
    ${follow(SPACING, SPINE).head}
    uniform vec3 seekNose, seekLure;
    uniform float seekGape, seekFull, seekBeat;
    varying float seekKind, seekAlong;
    varying vec2 seekRound;
    /** The skin of its mouth, u from its throat to the rim, and a the way round. */
    vec3 seekMouth(float u, float a) {
      float c = cos(a), s = sin(a), t = max(u, 0.0);
      // Shut it is a long wedge, and the lower half is the deeper one.
      float lower = max(0.0, -s);
      // Its lips run from one corner under its eye round the front of its snout to the other.
      float snout = (pow(s * s + 0.04, 0.375) - 0.3) / 0.715;
      vec3 shut = vec3(c * mix(1.42, 1.5 + 0.12 * snout, t) * (1.0 + 0.16 * sin(3.14159 * t)),
        s * mix(1.3, 0.1, pow(t, 1.7)) - 0.42 * sin(3.14159 * t) * lower - 0.25 * t,
        mix(-1.6, 0.9 + 3.9 * snout, pow(t, 0.85)));
      // Open it is an umbrella, with a rib along every ${(360 / RIBS).toFixed(0)} degrees and the skin slack in between.
      float flare = pow(t, 0.72);
      float wide = mix(1.42, 5.3 - 1.3 * s, flare);
      wide *= 1.0 + 0.055 * t * cos(a * ${RIBS.toFixed(1)}) + 0.02 * t * sin(seekBeat * 3.0 + a * 5.0);
      vec3 open = vec3(c * wide * 0.94, s * wide - 0.35 * t, mix(-1.6, 4.5, t) - 1.5 * t * t * lower + 0.25 * t * cos(a * ${RIBS.toFixed(1)}));
      vec3 at = mix(shut, open, seekGape);
      // Blown out round somebody, and tight behind them.
      float blown = seekFull * pow(max(0.0, sin(3.14159 * min(1.0, t))), 0.7);
      at.xy += vec2(c * 2.5, s * 2.3 - 0.3) * blown * (1.0 + 0.05 * cos(a * ${RIBS.toFixed(1)}));
      // It cannot quite shut on that much, and its teeth stand across the gap.
      at.y += 0.42 * seekFull * (1.0 - seekGape) * s * pow(t, 6.0);
      return at;
    }
    vec3 seekOut;
  `,
  normal: /* glsl */ `
    ${follow(SPACING, SPINE).place}
    // Its head may look another way than its neck goes.
    skinFore = normalize(mix(skinFore, seekNose, smoothstep(-6.5, -0.6, position.z)));
    skinSide = normalize(vec3(skinFore.z, 0.0, -skinFore.x));
    skinTop = cross(skinFore, skinSide);
    seekKind = limb.y;
    seekAlong = limb.x;
    seekOut = position;
    if (limb.y == 0.0) {
      seekOut.xy *= 1.0 + 0.02 * sin(seekBeat - position.z * 0.3);
    } else if (abs(limb.y) < 2.0) {
      float seekWave = position.z * 0.95 + seekBeat * 2.2;
      seekOut.x += limb.x * (0.42 * sin(seekWave) + 0.16 * sin(seekWave * 2.3 + 1.0));
      seekOut.y -= limb.y * limb.x * 0.25 * (1.0 + sin(seekWave * 0.5));
      objectNormal = normalize(vec3(1.0, 0.0, -0.4 * limb.x * cos(seekWave)));
    } else if (limb.y < 12.5) {
      float seekU = limb.y > 11.5 ? 0.985 : limb.x;
      float seekTurn = atan(position.y, position.x);
      seekRound = position.xy;
      float seekR = length(position.xy);
      if (seekU < 0.0) {
        // Its throat goes on down its neck.
        seekOut = vec3(position.xy * vec2(1.42, 1.3) * (1.0 + 0.32 * seekU) * (1.0 - 0.06 * cos(seekTurn * ${RIBS.toFixed(1)})), position.z);
        objectNormal = vec3(-position.xy, 0.0);
      } else {
        vec3 seekA = seekMouth(seekU, seekTurn);
        vec3 seekB = seekMouth(min(1.0, seekU + 0.02), seekTurn) - seekMouth(max(0.0, seekU - 0.02), seekTurn);
        vec3 seekC = seekMouth(seekU, seekTurn + 0.02) - seekMouth(seekU, seekTurn - 0.02);
        objectNormal = normalize(cross(seekC, seekB) + 1e-6);
        seekOut = seekA;
        if (limb.y > 11.5) {
          // Laid over its lips while they are shut, and turned in once they are open.
          vec2 seekRim = vec2(cos(seekTurn), sin(seekTurn));
          vec3 seekLean = normalize(mix(vec3(0.1 * seekRim.x, -sign(seekRim.y) * (0.45 + 0.55 * abs(seekRim.y)), 0.24 * abs(seekRim.y)), vec3(-seekRim * 0.8, 0.85), seekGape));
          float seekFar = limb.x * position.z * mix((0.34 + 0.5 * sqrt(abs(seekRim.y))) * (1.0 - 0.5 * step(seekRim.y, 0.0) * smoothstep(0.55, 0.9, abs(seekRim.x))), 1.0, seekGape);
          seekOut += seekLean * seekFar + vec3(-seekRim, -0.9) * 0.16 * seekFar * seekFar * (0.3 + 0.7 * seekGape);
          seekOut += vec3(seekRim * (seekR - 1.0) * 4.6, 0.0);
          objectNormal = normalize(vec3(seekRim * (seekR - 1.0) * 40.0 + vec2(-seekRim.y, seekRim.x), 0.3));
        } else if (limb.y > 10.5) {
          objectNormal = -objectNormal;
          seekOut += objectNormal * 0.07;
          seekOut.xy -= position.xy * 0.1 * (1.0 - seekU);
        } else {
          // The way out of its throat is under the skin of its neck.
          seekOut.xy += position.xy * 0.1 * (1.0 - seekU);
        }
      }
    } else if (limb.y > 13.5) {
      // Its eyes sit on its upper jaw, and go up with that.
      vec3 seekBall = vec3(limb.x * ${EYE[0].toFixed(2)}, ${EYE[1].toFixed(2)}, ${EYE[2].toFixed(2)});
      float seekA = 0.5 * 3.14159 - limb.x * 0.72;
      vec3 seekSeat = seekMouth(0.3, seekA);
      objectNormal = normalize(position - seekBall);
      seekOut = seekSeat + vec3(limb.x * (0.12 + 0.5 * seekGape), 0.24 + 0.5 * seekGape, 0.1) + (position - seekBall);
    }
    objectNormal = skinSide * objectNormal.x + skinTop * objectNormal.y + skinFore * objectNormal.z;
  `,
  position: /* glsl */ `
    if (seekKind == ${STALK.toFixed(1)}) {
      vec3 seekRoot = skinMid + skinTop * 1.9 + skinFore * 0.1;
      vec3 seekGoes = seekLure - seekRoot;
      vec3 seekBow = seekRoot + skinTop * (1.6 + 0.22 * length(seekGoes)) + 0.35 * seekGoes;
      float t = limb.x;
      transformed = mix(mix(seekRoot, seekBow, t), mix(seekBow, seekLure, t), t);
      vec3 seekWay = normalize(mix(seekBow - seekRoot, seekLure - seekBow, t) + 1e-4);
      vec3 seekA = normalize(cross(seekWay, vec3(0.31, 0.2, 0.93)));
      vec3 seekB = cross(seekWay, seekA);
      transformed += seekA * position.x + seekB * position.y;
    } else {
      // All that is before its neck goes straight ahead, and so does the back of its jaws.
      float seekStiff = max(0.0, seekOut.z);
      if (seekKind > 11.5) seekStiff = seekOut.z;
      else if (seekKind > 9.0) seekStiff = limb.x < 0.0 ? 0.0 : seekOut.z - position.z;
      transformed = skinMid + skinSide * seekOut.x + skinTop * seekOut.y + skinFore * seekStiff;
    }
  `,
  shared: /* glsl */ `
    uniform float seekLit[${String(LAMPS)}];
    uniform float seekBeat, seekEye, seekFull, seekGape, seekEmber;
    varying float seekKind, seekAlong;
    varying vec2 seekRound;
    float seekRise = 0.0;
    float seekLamp(int i) { return i < 0 || i >= ${String(LAMPS)} ? 0.0 : seekLit[i]; }
  `,
  tone: /* glsl */ `
    float seekOff = length(vViewPosition);
    float seekNear = smoothstep(34.0, 5.0, seekOff);
    vec3 seekLie = skinGrown(skinPoint * vec3(1.0, 1.0, 0.8));
    float seekPore = skinNoise(seekLie * 9.0);
    float seekFold = 0.0;
    if (seekKind < 9.0) {
      // Rings of slack skin, deeper on its neck, and scars that go across them.
      seekFold = skinNoise(vec3(skinPoint.xy * 0.9, skinPoint.z * 4.6 + 0.8 * sin(skinPoint.y * 1.3)));
      float seekScar = abs(skinNoise(vec3(skinPoint.y * 0.8 + skinPoint.z * 0.5, skinPoint.x * 0.6, skinPoint.z * 0.22)) - 0.5);
      seekScar = smoothstep(0.012, 0.003, seekScar) * smoothstep(0.55, 0.7, skinNoise(skinPoint * 0.31 + 9.0));
      diffuseColor.rgb *= 0.55 + 0.9 * seekFold + 0.4 * (seekPore - 0.5);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.17, 0.18), 0.6 * seekScar * seekNear);
      seekRise = seekNear * (0.05 * seekFold + 0.012 * seekPore);
      // The fins have rays in them.
      if (abs(seekKind) > 0.5) diffuseColor.rgb *= 0.7 + 1.1 * smoothstep(0.62, 0.95, 0.5 + 0.5 * cos(skinPoint.z * 9.0));
    } else if (seekKind < 11.5) {
      float seekTurn = atan(seekRound.y, seekRound.x);
      float seekRib = 0.5 + 0.5 * cos(seekTurn * ${RIBS.toFixed(1)});
      float seekVein = abs(skinNoise(vec3(seekRound * 4.0, seekAlong * 7.0)) - 0.5);
      diffuseColor.rgb *= 0.55 + 0.9 * pow(seekRib, 5.0) + 0.3 * smoothstep(0.12, 0.0, seekVein);
      seekRise = 0.05 * pow(seekRib, 4.0) + 0.02 * skinNoise(vec3(seekRound * 7.0, seekAlong * 26.0));
    }
  `,
  relief: 'seekRise',
  shine: /* glsl */ `
    skinShine = 0.0;
    if (seekKind < 9.0) {
      // Each of its lamps lights the skin round it.
      float seekBack = (-skinPoint.z - ${FIRST.toFixed(2)}) / ${GAP.toFixed(2)};
      int seekI = int(floor(seekBack + 0.5));
      vec3 seekSum = vec3(0.0);
      float seekUp = skinPoint.y - ${LAMP_UP.toFixed(2)};
      for (int k = -2; k <= 2; k++) {
        float dz = (seekBack - float(seekI + k)) * ${GAP.toFixed(2)};
        float d2 = dz * dz + seekUp * seekUp;
        seekSum += seekLamp(seekI + k) * (vec3(1.0, 0.76, 0.48) * (0.2 * exp(-d2 * 1.9) + 4.0 * exp(-d2 * 46.0)) + vec3(0.035, 0.04, 0.036) * exp(-d2 * 0.32));
      }
      float seekFacing = 0.35 + 0.65 * abs(dot(normal, normalize(vViewPosition)));
      gl_FragColor.rgb += seekSum * (0.03 + 7.0 * diffuseColor.rgb) * seekFacing;
      // Its edge takes on the colour of the water.
      float seekEdge = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.0);
      gl_FragColor.rgb += vec3(0.012, 0.03, 0.038) * seekEdge;
    } else if (seekKind < 10.5) {
      // Its face has only its own outline, and what the lamps behind it leave there.
      float seekEdge = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.2);
      gl_FragColor.rgb += (vec3(0.016, 0.036, 0.043) + 0.09 * seekLamp(0) * vec3(1.0, 0.72, 0.42) * smoothstep(0.75, 0.0, seekAlong)) * seekEdge * smoothstep(1.0, 0.8, seekAlong)
        + 0.05 * seekLamp(0) * diffuseColor.rgb;
    } else if (seekKind < 11.5) {
      // Embers, that run down between the ribs into its throat, and brighter with each beat.
      float seekTurn = atan(seekRound.y, seekRound.x);
      float seekRib = 0.5 + 0.5 * cos(seekTurn * ${RIBS.toFixed(1)});
      float seekRun = 0.5 + 0.5 * sin(seekAlong * 15.0 + seekBeat * 5.0 + 0.7 * sin(seekTurn * 3.0));
      float seekDeep = smoothstep(1.02, -0.45, seekAlong);
      seekDeep *= 0.45 + 0.55 * seekDeep;
      float seekHot = seekDeep * (0.13 + 0.62 * pow(seekRib, 5.0) * (0.3 + 0.7 * seekRun * seekRun));
      gl_FragColor.rgb += seekEmber * seekHot * mix(vec3(0.95, 0.16, 0.05), vec3(1.0, 0.45, 0.16), seekRun * seekDeep);
    } else if (seekKind > 11.5 && seekKind < 12.5) {
      // Glass, with a little of that light in it.
      float seekEdge = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.0);
      gl_FragColor.rgb += vec3(0.16, 0.19, 0.18) * seekEdge * (0.3 + seekGape) + vec3(0.3, 0.09, 0.04) * seekEmber * (1.0 - mix(1.0, 0.55, seekFull) * seekAlong);
    } else if (seekKind > 13.5) {
      vec3 seekN = normalize(skinPoint - vec3(seekAlong * ${EYE[0].toFixed(2)}, ${EYE[1].toFixed(2)}, ${EYE[2].toFixed(2)}));
      // It looks ahead, a little out to its own side, and the lids come from above and below.
      vec3 seekLook = normalize(vec3(seekAlong * 0.42, -0.05, 1.0));
      float seekAt = acos(clamp(dot(seekN, seekLook), -1.0, 1.0));
      // The upper lid hangs lower towards its nose.
      float seekSlant = seekN.y + 0.34 * seekN.x * -seekAlong;
      float seekLid = smoothstep(0.0, 0.04, seekEye * mix(0.95, 0.42, step(0.0, seekSlant)) - abs(seekSlant)) * step(0.02, seekEye);
      float seekRing = atan(seekN.y, seekN.x * seekAlong);
      float seekFibre = skinNoise(vec3(seekRing * 9.0, seekAt * 5.0, 4.0));
      float seekHole = smoothstep(0.6, 0.56, seekAt);
      float seekIris = smoothstep(0.86, 0.8, seekAt) * (1.0 - seekHole);
      vec3 seekGold = mix(vec3(0.5, 0.62, 0.3), vec3(0.95, 0.62, 0.2), smoothstep(0.4, 0.8, seekAt)) * (0.3 + 0.9 * seekFibre);
      // The mirror at the back of it gives back whatever shines in.
      float seekBackLight = pow(max(0.0, dot(normal, normalize(vViewPosition))), 7.0);
      vec3 seekSeen = seekGold * seekIris * 0.5 + vec3(0.42, 0.78, 0.62) * seekHole * (0.14 + 0.75 * seekBackLight * seekBackLight * smoothstep(0.62, 0.0, seekAt));
      vec3 seekGleam = vec3(0.9) * pow(max(0.0, dot(normal, normalize(normalize(vViewPosition) + vec3(0.25, 0.5, 0.0)))), 90.0);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, 0.12 * gl_FragColor.rgb + seekSeen + seekGleam, seekLid);
    }
  `,
};

export interface SearcherLaid extends Record<string, IUniform> {
  readonly skinSpine: { value: Vector3[] };
  readonly seekNose: { value: Vector3 };
  readonly seekLure: { value: Vector3 };
  readonly seekLit: { value: number[] };
  readonly seekGape: { value: number };
  readonly seekFull: { value: number };
  readonly seekBeat: { value: number };
  readonly seekEye: { value: number };
  readonly seekEmber: { value: number };
  readonly seekVeil: { value: number };
  /** The same for its head. */
  readonly seekHood: { value: number };
}

export const searcherLaid = (): SearcherLaid => ({
  skinSpine: { value: Array.from({ length: SPINE }, () => new Vector3()) },
  seekNose: { value: new Vector3(0, 0, 1) },
  seekLure: { value: new Vector3() },
  seekLit: { value: new Array<number>(LAMPS).fill(0) },
  seekGape: { value: 0 },
  seekFull: { value: 0 },
  seekBeat: { value: 0 },
  seekEye: { value: 0 },
  seekEmber: { value: 0 },
  seekVeil: { value: 1 },
  seekHood: { value: 1 },
});

export const searcherLook: Look = {
  name: 'searcher',
  body: searcher,
  material: () => {
    const skin = hide(0.42);
    skin.side = DoubleSide;
    return skin;
  },
  hide: { name: 'searcher', frame, marks: 0.7, depth: 0.5, glow: new Color(0xffffff) },
};

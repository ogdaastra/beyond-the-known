import {
  Color,
  MeshStandardMaterial,
  Vector3,
  type ColorRepresentation,
  type IUniform,
} from 'three';
import { WAITS } from '../rendering/warm';
import { join, share } from './kinds';

/** Colour and grain that no two square metres share. Works in the animal's own frame. */
const grain = /* glsl */ `
  float skinHash(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  float skinNoise(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(skinHash(i), skinHash(i + vec3(1,0,0)), f.x),
          mix(skinHash(i + vec3(0,1,0)), skinHash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(skinHash(i + vec3(0,0,1)), skinHash(i + vec3(1,0,1)), f.x),
          mix(skinHash(i + vec3(0,1,1)), skinHash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  // Turned out of line with the body, drawn out along it and pushed about, so that marks run the way
  // skin grows and never show the squares they are made of.
  vec3 skinGrown(vec3 p) {
    p = vec3(0.8 * p.x + 0.6 * p.y, 0.8 * p.y - 0.6 * p.x, 0.62 * p.z + 0.3 * p.x);
    return p + 0.42 * sin(p.yzx * 1.7 + vec3(0.0, 2.1, 4.2)) + 0.16 * sin(p.zxy * 4.3);
  }
`;

/**
 * Lays a body along a line that bends. `skinLay` takes how far along the body a point is, how far the
 * line is from straight there, and how fast that changes. Every slice of the body then faces the
 * way that the line goes, so nothing is squeezed or sheared.
 */
export const spine = /* glsl */ `
  vec3 skinMid, skinSide, skinTop, skinFore;
  void skinLay(float s, float nose, float len, vec2 off, vec2 slope) {
    skinFore = normalize(vec3(-slope, len));
    skinSide = normalize(vec3(skinFore.z, 0.0, -skinFore.x));
    skinTop = cross(skinFore, skinSide);
    skinMid = vec3(off, nose - s * len);
  }
  /**
   * One stroke of a tail, bent into a turn. The shoulders move least and the tail most. The way
   * that it goes is across for a tail that stands on edge, and up for one that lies flat.
   */
  void skinSwim(float s, float nose, float len, float swing, float waves, float head, float beat, vec3 move, vec2 way) {
    float wide = swing * (0.12 + move.z) * (head * (1.0 - s) * (1.0 - s) + s * s);
    float wider = swing * (0.12 + move.z) * 2.0 * (s - head * (1.0 - s));
    float at = beat - s * waves, from = s - 0.35;
    vec2 turn = move.xy * len;
    skinLay(s, nose, len, way * wide * sin(at) + 0.5 * turn * from * from,
      way * (wider * sin(at) - waves * wide * cos(at)) + turn * from);
  }
  vec3 skinTurned(vec3 v) { return skinSide * v.x + skinTop * v.y + skinFore * v.z; }
`;

/**
 * Wings, fins and flippers. `skinDown` is one stroke of any of them: how high it is, from 1 down to
 * -1, and whether it is on its way up. It comes down in less time than it goes up. `skinWing` lays a
 * wing along a curve that keeps its length, from an angle at its root to another at its tip, so a tip
 * that is told late follows its root round. `from` is where the root is, outwards and up, and `t` how
 * far out along the wing `p` is. `skinWinged` turns a normal along with it. `skinSqueeze` is one
 * stroke of a bell: 0 is open and 1 is drawn in, and it takes three times as long to open as to shut.
 */
export const wings = /* glsl */ `
  float skinLean = 0.0;
  vec2 skinDown(float beat) {
    float way = beat + 0.5 * (1.0 - cos(beat));
    return vec2(cos(way), max(0.0, -sin(way)));
  }
  vec2 skinArc(vec2 p, float t, float root, float tip) {
    skinLean = mix(root, tip, t);
    float part = 0.5 * (skinLean - root), middle = root + part;
    float far = p.x * (1.0 - part * part / 6.0);
    return vec2(far * cos(middle) - p.y * sin(skinLean), far * sin(middle) + p.y * cos(skinLean));
  }
  vec3 skinWing(vec3 p, vec2 from, float t, float root, float tip) {
    float side = p.x < 0.0 ? -1.0 : 1.0;
    vec2 at = from + skinArc(vec2(side * p.x, p.y) - from, t, root, tip);
    skinLean *= side;
    return vec3(side * at.x, at.y, p.z);
  }
  vec3 skinWinged(vec3 n) {
    float c = cos(skinLean), s = sin(skinLean);
    return vec3(n.x * c - n.y * s, n.x * s + n.y * c, n.z);
  }
  float skinSqueeze(float beat) {
    float t = fract(beat / 6.28318531);
    return smoothstep(0.0, 0.26, t) * (1.0 - smoothstep(0.24, 0.96, t));
  }
`;

/**
 * Legs that carry something. `skinPace` is one step: how far ahead of its hip a foot is, from 1 back
 * to -1, and how high it is lifted. For the share `ground` of it the foot stands, and goes back at the
 * one speed that keeps it in its place (`Walker.step`). `skinLeg` moves a point `t` of the way down
 * that leg, and lets the knee give as the foot comes up. `skinCarry` is what the body
 * over them does: it tips up by `how.x` about the height of its hips, goes over to one side by `how.y`
 * and leans with that, and is lifted by `how.z`.
 */
export const paces = /* glsl */ `
  vec2 skinPace(float beat, float ground) {
    float t = fract(beat / 6.28318531);
    if (t < ground) return vec2(1.0 - 2.0 * t / ground, 0.0);
    float s = (t - ground) / (1.0 - ground), m = -2.0 * (1.0 - ground) / ground;
    float lift = sin(3.14159265 * s);
    return vec2(s * s * (6.0 - 4.0 * s) - 1.0 + m * s * (1.0 - s) * (1.0 - 2.0 * s), lift * lift);
  }
  vec3 skinLeg(float t, vec2 pace, float reach, float high, float knee) {
    float give = sin(3.14159265 * min(1.0, t * 1.15));
    return vec3(0.0, high * pace.y * t * (0.35 + 0.65 * t),
      reach * pace.x * t + knee * give * (pace.y - 0.25 * abs(pace.x)));
  }
  vec3 skinCarry(vec3 p, float hip, vec3 how) {
    float over = p.y - hip;
    return vec3(how.y * (1.0 + 0.8 * over / hip), how.z + p.z * how.x, -over * how.x);
  }
`;

/**
 * Bends an instance that swims with its tail. `live` is its beat, its light, and how far any
 * folding part is spread. `head` is how far the nose swings, as a share of what the tail does: a
 * little for a fish, and half as far for an eel.
 */
export const swim = (
  nose: number,
  length: number,
  swing: number,
  waves: number,
  { flap = 0, folds = false, head = 0.13 } = {},
): Frame => ({
  head: `attribute vec3 live, move;\n${spine}`,
  normal: /* glsl */ `
    float skinAt = clamp((${nose.toFixed(3)} - position.z) / ${length.toFixed(3)}, 0.0, 1.0);
    skinSwim(skinAt, ${[nose, length, swing, waves, head].map((n) => n.toFixed(3)).join(', ')}, live.x, move, vec2(1.0, 0.0));
    objectNormal = skinTurned(objectNormal);
    skinLight = live.y;
  `,
  position: /* glsl */ `
    ${folds ? foldBack : fins(flap)}
    transformed = skinMid + skinTurned(transformed - vec3(0.0, 0.0, skinMid.z));
  `,
});

/** Paddles that go round slowly while it hangs in the water, and are held flat and still at speed. */
const fins = (flap: number) => /* glsl */ `
    if (limb.x > 0.0) {
      float skinRow = live.x * 0.5 - limb.y - limb.x * 0.9;
      float skinRest = 1.35 - 0.8 * move.z;
      transformed.y += ${flap.toFixed(3)} * limb.x * (skinRest * sin(skinRow) - 0.5 * move.y);
      transformed.z += ${(0.6 * flap).toFixed(3)} * limb.x * (skinRest * cos(skinRow) - move.z);
    }
`;

/** A limb with a beat below 10 is a paddle. One above 10 is a spine that lies flat until it is raised. */
const foldBack = /* glsl */ `
    if (limb.y < 9.0) {${fins(0.16)}}
    else {
      transformed.y -= limb.x * (1.0 - live.z) * 0.62;
      transformed.z -= limb.x * (1.0 - live.z) * 0.5;
      skinLight = live.z * (2.1 + 0.9 * sin(skinTime * 9.0 + position.x * 4.0));
    }
`;

/** Rooted animals that draw in. `live.x` is their sway, `live.z` how far out they are. */
export const furl: Frame = {
  head: 'attribute vec3 live;',
  // The arms are thin enough for light from above to come through, so they are never lit as walls.
  normal: /* glsl */ `
    skinLight = live.y;
    if (limb.x > 0.0)
      objectNormal = normalize(objectNormal * 0.5 + vec3(position.x * 0.8, 1.0, position.z * 0.8));
  `,
  // For the same reason both sides of them are lit alike.
  tone: '\n#undef DOUBLE_SIDED\n',
  position: /* glsl */ `
    // Shut, its arms stand together in one bundle. That goes down into the stalk last and comes out
    // of it first, and the arms open from the root to the tip.
    float skinOpen = limb.x > 0.0 ? smoothstep(0.1 + 0.3 * limb.x, 0.72 + 0.28 * limb.x, live.z) : 1.0;
    float skinFar = max(0.001, length(position.xz));
    transformed.xz *= mix(min(1.0, (0.045 + 0.02 * limb.x) / skinFar), 1.0, skinOpen);
    transformed.y += 0.2 * limb.x * (1.0 - skinOpen);
    transformed.y *= 0.26 + 0.74 * smoothstep(0.0, 0.5, live.z);
    // The water leans on all of it at once, and the tips come round late.
    float skinSway = (0.06 * transformed.y + 0.045 * limb.x * limb.x) * live.z;
    float skinWhen = live.x + skinTime * 0.8 - limb.x * 1.3;
    transformed.x += skinSway * (sin(skinWhen) + 0.4 * sin(skinTime * 1.7 + limb.y * 2.0));
    transformed.z += skinSway * (cos(skinWhen * 0.79) + 0.4 * cos(skinTime * 1.5 + limb.y * 3.0));
  `,
};

/**
 * A hollow body that swims by drawing in and letting water out behind. `live` is how far in it is,
 * its light, and where its skirt is in its own slow ripple. The band round it is the lamp. From
 * inside, that light comes out of both open ends.
 */
export const hollow = (band: boolean): Frame => ({
  // Emitted light is still visible through water that has swallowed the outline.
  fogScale: band ? 0.23 : 0.54,
  head: /* glsl */ `
    attribute vec3 live;
    varying float skinLit, skinInner;
  `,
  normal: /* glsl */ `
    float skinTail = 1.0 - smoothstep(-0.64, 0.05, position.z);
    float skinLip = smoothstep(0.34, 0.7, position.z);
    skinInner = 1.0 - smoothstep(-0.5, 0.1, dot(normalize(objectNormal.xy + 1e-4), normalize(position.xy + 1e-4)));
    skinLit = live.y / (1.0 + 0.32 * live.y);
  `,
  position: /* glsl */ `
    float skinRipple = sin(skinTime * 2.1 + position.z * 7.0 + live.z);
    float skinTurn = atan(position.y, position.x);
    float skinOpen = 1.0 - live.x;
    transformed.xy *= 1.0 - live.x * (0.1 + 0.46 * skinTail - 0.22 * skinLip)
      + skinOpen * skinRipple * (0.025 + 0.1 * skinTail);
    transformed.xy *= 1.0 + 0.06 * skinTail * sin(3.0 * skinTurn + skinTime * 1.3 + live.z);
    transformed.z += live.x * (0.08 * skinLip - 0.17 * skinTail);
  `,
  shared: /* glsl */ `
    varying float skinLit, skinInner;
    float skinVein = 0.0, skinSpot = 0.0;
  `,
  ...(band
    ? { shine: 'gl_FragColor.rgb = 0.15 * gl_FragColor.rgb + skinGlow * skinLit; skinShine = 0.0;' }
    : {
        tone: /* glsl */ `
          // Eighteen veins, wound round the body the way its ribs are, and pale freckles between.
          float skinRound = atan(skinPoint.y / 0.411, skinPoint.x / 0.306) - 0.56 * skinPoint.z;
          float skinRib = pow(max(0.0, cos(3.0 * skinRound)), 6.0);
          skinVein = smoothstep(0.3, 0.47, abs(fract(skinRound * 2.86479 + 0.09 * sin(skinPoint.z * 17.0)
            + 0.16 * skinMark) - 0.5));
          // One row of small lamps between each pair of veins, staggered from row to row.
          float skinLane = skinRound * 2.86479;
          vec2 skinDot = vec2((fract(skinLane) - 0.5) * 0.12, (fract(skinPoint.z * 9.0 + 0.5 * floor(skinLane)) - 0.5) / 9.0);
          skinSpot = (1.0 - smoothstep(0.007, 0.013, length(skinDot))) * (1.0 - skinInner);
          diffuseColor.rgb *= 1.0 - 0.55 * skinVein * (1.0 - skinRib);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75, 0.8, 0.5), 0.6 * skinSpot);
        `,
        shine: /* glsl */ `
          // The lamp fills the hollow, and comes through the flesh where that is thin.
          float skinNearLamp = exp(-3.2 * abs(skinPoint.z - 0.19));
          float skinEdge = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.0);
          // Retain the dark ribs even when the diver's lamp and a crest coincide.
          gl_FragColor.rgb = gl_FragColor.rgb / (1.0 + gl_FragColor.rgb);
          gl_FragColor.rgb += skinLit * (
            skinGlow * (skinInner * (0.03 + 0.2 * skinNearLamp) + 0.28 * skinSpot)
            + diffuseColor.rgb * (1.0 - skinInner) * (0.05 + 0.5 * skinNearLamp) * (0.35 + skinEdge) * (1.0 - 0.6 * skinVein));
          skinShine = 0.0;
        `,
      }),
});

/** Joints in a long body. They are laid along its path every frame. */
export const JOINTS = 14;

/**
 * Finds the place of a point on a body that lies along `skinSpine`: the two joints it is between, how
 * far it is from one to the next, where the path is there, and which way it goes.
 */
export const follow = (spacing: number, joints: number) => ({
  head: /* glsl */ `
    uniform vec3 skinSpine[${String(joints)}];
    vec3 skinMid, skinSide, skinTop, skinFore;
    vec3 skinJoint(int i) { return skinSpine[clamp(i, 0, ${String(joints - 1)})]; }
  `,
  place: /* glsl */ `
    float skinS = max(0.0, -position.z / ${spacing.toFixed(3)});
    int skinI = int(floor(skinS));
    float skinT = skinS - floor(skinS);
    vec3 skinA = skinJoint(skinI - 1), skinB = skinJoint(skinI), skinC = skinJoint(skinI + 1), skinD = skinJoint(skinI + 2);
    skinMid = 0.5 * (2.0 * skinB + (skinC - skinA) * skinT + (2.0 * skinA - 5.0 * skinB + 4.0 * skinC - skinD) * skinT * skinT
      + (3.0 * skinB - skinA - 3.0 * skinC + skinD) * skinT * skinT * skinT);
    skinFore = -normalize((skinC - skinA) + 2.0 * (2.0 * skinA - 5.0 * skinB + 4.0 * skinC - skinD) * skinT
      + 3.0 * (3.0 * skinB - skinA - 3.0 * skinC + skinD) * skinT * skinT);
  `,
});

/**
 * A body that follows its own path. Its nose is at z = 0, and each `spacing` metres back is one
 * joint further along `skinSpine`.
 */
export const trail = (spacing: number): Frame => ({
  head: /* glsl */ `
    ${follow(spacing, JOINTS).head}
    ${wings}
    uniform float skinBeat, skinNight, skinWave;
    varying float skinDark;
  `,
  normal: /* glsl */ `
    ${follow(spacing, JOINTS).place}
    skinSide = normalize(cross(vec3(0.0, 1.0, 0.0), skinFore));
    skinTop = cross(skinFore, skinSide);
    // Its flippers push down and back, one pair after another. The tips are the last to follow.
    vec3 skinOpen = position;
    float skinRow = skinBeat - 0.6 * limb.y + 0.1 * position.z;
    vec2 skinOar = skinDown(skinRow);
    if (limb.x > 0.0 && position.z > -32.0) {
      float skinRoot = mix(2.05, 1.25, smoothstep(-12.0, -22.0, position.z));
      skinOpen = skinWing(position, vec2(skinRoot, -0.7), limb.x, 0.2 * skinOar.x - 0.08,
        0.68 * skinDown(skinRow - 0.9).x - 0.2);
      skinOpen.z += limb.x * (0.75 * skinOar.y - 0.3 - 0.35 * skinOar.x);
      objectNormal = skinWinged(objectNormal);
    }
    objectNormal = skinSide * objectNormal.x + skinTop * objectNormal.y + skinFore * objectNormal.z;
    skinDark = skinNight;
  `,
  position: /* glsl */ `
    transformed = skinOpen;
    // One long slow stroke of its tail goes with all of that, and its head only nods.
    float skinTail = clamp((-position.z - 9.0) / 26.0, 0.0, 1.05);
    float skinLong = skinBeat * 0.5 + position.z * 0.1;
    transformed.y += 1.15 * skinTail * skinTail * sin(skinLong)
      + 0.14 * smoothstep(-9.0, 0.0, position.z) * sin(skinBeat * 0.5 + 0.6);
    // The blades at the end of it bend back against the water.
    if (position.z < -32.0) transformed.y -= 0.42 * limb.x * cos(skinLong - 0.3);
    // Nose to first joint: the head goes on straight ahead.
    transformed = skinMid + skinSide * transformed.x + skinTop * transformed.y
      + skinFore * max(0.0, transformed.z);
  `,
  shine: /* glsl */ `
    // Two rows of lights along each side, and a scatter of small ones low down. One slow wave of
    // brightness runs back through them.
    float skinHigh = skinPoint.y - 0.15 - 0.32 * sin(skinPoint.z * 0.31);
    float skinRow = length(vec2((fract(skinPoint.z * 0.62) - 0.5) / 0.62, skinHigh));
    float skinRow2 = length(vec2((fract(skinPoint.z * 1.24 + 0.3) - 0.5) / 1.24, skinHigh + 0.75));
    vec2 skinCell = vec2(skinPoint.z * 1.7, skinPoint.y * 1.7);
    float skinPick = skinHash(vec3(floor(skinCell), 3.0));
    float skinSpeck = length(fract(skinCell) - 0.25 - 0.5 * fract(skinPick * vec2(17.0, 43.0)));
    float skinPass = exp(-pow((skinPoint.z + skinWave) / 3.2, 2.0));
    float skinLamps = smoothstep(0.13, 0.03, skinRow) + 0.22 * exp(-14.0 * skinRow * skinRow)
      + 0.7 * smoothstep(0.08, 0.02, skinRow2) + 0.12 * exp(-40.0 * skinRow2 * skinRow2)
      + 0.5 * step(0.72, skinPick) * step(skinPoint.y, -0.3) * smoothstep(0.09, 0.03, skinSpeck);
    skinShine = skinLamps * smoothstep(0.7, 1.0, abs(skinPoint.x)) * max(0.0, skinDark) * (0.16 + 1.9 * skinPass);
    // Below nothing it is only a shape: the haze lies over it, and no light comes back from it.
    gl_FragColor.rgb *= 1.0 + min(0.0, skinDark);
  `,
  tone: /* glsl */ `
    // Up close: folds round the body, old scratches, and pale growth in patches.
    float skinOff = length(vViewPosition);
    float skinNear = smoothstep(26.0, 5.0, skinOff), skinClose = smoothstep(9.0, 2.0, skinOff);
    // Nothing finer than the picture can show.
    skinClose *= smoothstep(0.024, 0.007, length(fwidth(skinPoint)));
    vec3 skinLie = skinGrown(skinPoint);
    float skinFold = skinNoise(vec3(skinPoint.x * 1.2, skinPoint.y * 1.2, skinPoint.z * 7.0));
    float skinPore = skinNoise(skinLie * 23.0);
    float skinPatch = skinNoise(skinLie * 4.7);
    float skinLine = abs(skinNoise(vec3(skinPoint.y * 2.4 + skinPoint.z, skinPoint.x, skinPoint.z * 0.45)) - 0.5);
    float skinScratch = smoothstep(0.012 + 0.012 * skinPore, 0.004, skinLine) * smoothstep(0.5, 0.7, skinNoise(skinPoint * 0.6 + 4.0));
    // It creeps outwards in lobes, and has a clean edge.
    float skinCrust = 0.56 * skinNoise(skinLie * 1.1 + 11.0) + 0.29 * skinPatch + 0.15 * skinPore;
    float skinGrowth = smoothstep(0.605, 0.63, skinCrust);
    float skinRim = smoothstep(0.575, 0.605, skinCrust) * (1.0 - skinGrowth);
    diffuseColor.rgb *= 1.0 + skinNear * (0.5 * (skinFold - 0.5) + 0.45 * (skinPore - 0.5) - 0.35 * skinRim);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.53, 0.46) * (0.55 + 0.6 * skinPatch + 0.3 * skinPore), 0.42 * skinScratch * skinNear + 0.4 * skinGrowth);
    if (skinClose > 0.0) {
      // Within reach of a hand: wrinkles that cross, grain, and barnacles on what has grown there.
      float skinWrinkle = 1.0 - abs(2.0 * skinNoise(skinLie * vec3(8.0, 8.0, 13.0) + 3.0) - 1.0);
      skinWrinkle *= skinWrinkle * skinWrinkle;
      float skinGrain = skinNoise(skinLie.zxy * 71.0);
      vec3 skinPlot = skinPoint * 9.0, skinSeat = floor(skinPlot);
      float skinOwn = skinHash(skinSeat + 5.0);
      float skinShell = length(fract(skinPlot) - 0.5 - 0.2 * sin(skinOwn * vec3(40.0, 70.0, 90.0))) / (0.27 + 0.2 * fract(skinOwn * 7.0));
      float skinSits = step(0.3, skinOwn) * smoothstep(0.56, 0.61, skinCrust);
      float skinCone = skinSits * smoothstep(1.0, 0.45, skinShell);
      float skinMouth = skinSits * smoothstep(0.42, 0.3, skinShell);
      diffuseColor.rgb *= 1.0 + skinClose * (0.42 * (skinGrain - 0.5) - 0.34 * skinWrinkle * (1.0 - skinGrowth));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.61, 0.53) * (0.7 + 0.5 * skinGrain), 0.75 * skinCone * skinClose);
      diffuseColor.rgb *= 1.0 - 0.8 * skinMouth * skinClose;
      skinRise = skinClose * (0.006 * skinPore + 0.0016 * skinGrain - 0.012 * skinWrinkle * (1.0 - skinGrowth)
        + 0.007 * skinGrowth + 0.022 * skinCone - 0.022 * skinMouth - 0.006 * skinScratch);
    }
  `,
  shared: 'varying float skinDark; uniform float skinWave; float skinRise = 0.0;',
  relief: 'skinRise',
});

export interface Frame {
  readonly fogScale?: number;
  readonly head: string;
  readonly normal: string;
  readonly position: string;
  /** Fragment declarations, and code that sets \`skinShine\` itself. */
  readonly shared?: string;
  readonly shine?: string;
  /** Fragment code for more colour in the skin. */
  readonly tone?: string;
  /** How many metres the skin stands out there, as that code has found. The light falls on it so. */
  readonly relief?: string;
}

export interface Hide {
  readonly name: string;
  readonly frame: Frame;
  /** Size of the pattern in the skin: marks to the metre. */
  readonly marks: number;
  /** How strongly it shows. */
  readonly depth?: number;
  readonly glow: ColorRepresentation;
  readonly uniforms?: Record<string, IUniform>;
}

/** Turns the normal to where a skin that stands out by `rise` metres would face. */
const standOut = (rise: string) => /* glsl */ `
  {
    vec3 skinAcross = dFdx(vViewPosition), skinUp = dFdy(vViewPosition);
    vec3 skinToX = cross(skinUp, normal), skinToY = cross(normal, skinAcross);
    float skinArea = dot(skinAcross, skinToX);
    vec3 skinLean = sign(skinArea) * (dFdx(${rise}) * skinToX + dFdy(${rise}) * skinToY);
    if (abs(skinArea) > 1e-12) normal = normalize(abs(skinArea) * normal - skinLean);
  }
`;

export function hide(roughness = 0.62): MeshStandardMaterial {
  return new MeshStandardMaterial({ vertexColors: true, roughness, metalness: 0 });
}

/**
 * Movement, markings and light for a skin. The renderer adds fog and sea light to a material
 * when its mesh is added, so call this straight after that. With `herd`, it has `live` and `move` for
 * each of many, and shares its shader with other kinds if it can.
 */
export function enliven(
  material: MeshStandardMaterial,
  coat: Hide,
  time: { value: number },
  herd = false,
): void {
  const { frame, marks, depth = 0.35, glow, name, uniforms = {} } = coat;
  const base = material.onBeforeCompile.bind(material);
  const tint = { value: new Color(glow) };
  const kind = herd ? share(coat) : null;
  const place = kind && join(kind, `${String(material.side)}${String(material.transparent)}`);
  const own = place && {
    skinKind: { value: place.index },
    skinHide: { value: new Vector3(marks, depth, frame.fogScale ?? 1) },
  };
  material.onBeforeCompile = (shader, renderer) => {
    base(shader, renderer);
    const all = place?.company.shader;
    Object.assign(shader.uniforms, { skinTime: time, skinGlow: tint }, uniforms, own);
    shader.vertexShader =
      `attribute float glow;
      attribute vec2 limb;
      uniform float skinTime;
      varying vec3 skinPoint;
      varying float skinGlowing;
      varying vec2 skinSelf;
      float skinLight = 1.0;
      ${all ? `uniform vec3 skinHide;\n${all.head}` : frame.head}
      ` +
      shader.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `#include <beginnormal_vertex>
          ${all ? '' : frame.normal}
          skinPoint = position;
          skinSelf = vec2(0.0);
          #ifdef USE_INSTANCING
            // No two are quite the same size, so that is what tells one from another.
            float skinSize = length(instanceMatrix[1].xyz) - 1.0;
            skinSelf = sin(skinSize * vec2(61.0, 97.0));
          #endif
          ${all ? `vec3 skinMoved = position;\nskinOwn = vec4(0.0);\n${all.move}` : ''}`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          ${all ? 'transformed = skinMoved;' : frame.position}
          skinGlowing = glow * skinLight;`,
        );
    if (all || frame.fogScale !== undefined) {
      // The scale belongs to the whole skin. Water fog uses it directly in the fragment shader.
      const thin = all ? 'skinHide.z' : (frame.fogScale ?? 1).toFixed(3);
      shader.fragmentShader = `#define SEA_FOG_SCALE ${thin}\n` + shader.fragmentShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <fog_vertex>',
        `#include <fog_vertex>
        #ifdef USE_FOG
          vFogDepth *= ${thin};
        #endif`,
      );
    }
    shader.fragmentShader =
      `uniform vec3 skinGlow;
      varying vec3 skinPoint;
      varying float skinGlowing;
      varying vec2 skinSelf;
      ${all ? 'uniform int skinKind;\nuniform vec3 skinHide;\nvarying vec4 skinOwn;' : (frame.shared ?? '')}
      ${grain}
      ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          vec3 skinWay = skinGrown(skinPoint * ${all ? 'skinHide.x' : marks.toFixed(3)});
          float skinMark = skinNoise(skinWay);
          float skinFine = skinNoise(skinWay * 4.3 + 7.0);
          diffuseColor.rgb *= 1.0 + ${all ? 'skinHide.y' : depth.toFixed(3)} * (1.3 * smoothstep(0.2, 0.8, skinMark) + 0.7 * skinFine - 1.0);
          // Some of a kind are paler or darker, and warmer or colder.
          diffuseColor.rgb *= 1.0 + 0.13 * skinSelf.x + 0.055 * skinSelf.y * vec3(1.0, 0.1, -1.1);
          ${all ? all.tone : (frame.tone ?? '')}`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          ${frame.relief ? standOut(frame.relief) : ''}`,
        )
        .replace(
          '#include <opaque_fragment>',
          `#include <opaque_fragment>
          float skinShine = skinGlowing;
          ${all ? all.shine : (frame.shine ?? '')}
          gl_FragColor.rgb += skinGlow * skinShine * (0.75 + 0.5 * skinFine);`,
        );
  };
  material.customProgramCacheKey = () => (place ? `hides-${place.company.name}` : `hide-${name}`);
  if (place) material.userData[WAITS] = true;
  material.needsUpdate = true;
}

import { MathUtils, Vector3, Vector4 } from 'three';
import type { SeaGlow, SeaPulse, Vec3 } from '../contracts';
import { dark } from '../core/flue';

/**
 * Light in the rooms under the floor of the sea. No day comes down there, so nothing here knows the
 * hour. What there is belongs to a depth, because the rooms lie one under the other: pale and cold
 * out of the crystal, then waves of green and violet, then embers, then next to nothing.
 */

/** A colour at a depth in metres. Between two of them it changes over smoothly. */
export type Stop = readonly [metres: number, r: number, g: number, b: number];

const { clamp, lerp, smoothstep } = MathUtils;
/** How much of all that light is missing in a crack that none of it has ever come down. */
const BLACK = 0.975;
/** Light that a metre of the water in there takes. What there is to see is what a lamp falls on. */
const CRACK_LOSS = [0.062, 0.034, 0.031] as const;
const float = (value: number) => value.toFixed(4);

/** The colour at a depth, or that of the first or last stop outside them. */
export function between(stops: readonly Stop[], metres: number, target: Vector3): Vector3 {
  let from = stops[0];
  for (const to of stops) {
    if (metres <= to[0] || to === stops.at(-1)) {
      const [start, ...a] = from ?? to;
      const [end, ...b] = to;
      const t = smoothstep(metres, start, Math.max(end, start + 1e-3));
      return target.set(lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t));
    }
    from = to;
  }
  return target;
}
/**
 * Two ways lead down past the third room without going through it. Between these depths, whatever
 * is east of it has nothing of its embers, and only goes from the colour above to the one below.
 */
const PAST = { from: 556, to: 684, room: -345, clear: -300 } as const;
export const pastEmbers = (x: number, metres: number) =>
  metres > PAST.from && metres < PAST.to ? smoothstep(x, PAST.room, PAST.clear) : 0;
const further = new Vector3();
/** The colour at a depth in those ways, the same as `between` where they begin and end. */
const passing = (stops: readonly Stop[], metres: number, target: Vector3) => {
  between(stops, PAST.from, target);
  return target.lerp(between(stops, PAST.to, further), smoothstep(metres, PAST.from, PAST.to));
};
const spare = new Vector3();
const inRoom = (stops: readonly Stop[], metres: number, past: number, target: Vector3) => {
  between(stops, metres, target);
  return past > 0 ? target.lerp(passing(stops, metres, spare), past) : target;
};
/** Light lost to each metre in the rooms, for an eye that is this far out of the way of the embers. */
export const roomLoss = (metres: number, past: number, target: Vector3) =>
  inRoom(ROOM_LOSS, metres, past, target);
/** Light on somebody's own hands there. */
export const roomHands = (metres: number, past: number, target: Vector3) =>
  inRoom(HANDS, metres, past, target);

/** Between these depths the light of the open sea ends, and that of the rooms begins. */
const ENDS = [326, 345] as const;
export const ROOMS_FROM = ENDS[0];
/** How much of what is at this depth belongs to the rooms, from 0 to 1. */
export const roomShare = (metres: number) => smoothstep(metres, ENDS[0], ENDS[1]);

/** What a great thickness of water looks like in them, on the screen. */
export const ROOM_HUES: readonly Stop[] = [
  // The open sea ends on this one.
  [326, 0.115, 0.21, 0.165],
  [348, 0.2, 0.285, 0.33],
  [400, 0.19, 0.275, 0.325],
  [430, 0.12, 0.18, 0.22],
  [462, 0.062, 0.14, 0.17],
  [530, 0.055, 0.145, 0.155],
  [556, 0.034, 0.062, 0.07],
  [590, 0.09, 0.044, 0.038],
  [640, 0.135, 0.06, 0.042],
  [662, 0.095, 0.042, 0.032],
  [684, 0.014, 0.022, 0.034],
  [745, 0.01, 0.017, 0.028],
];
/** Light that each metre of it takes. Mist, a wood, smoke, and water as clear as glass. */
export const ROOM_LOSS: readonly Stop[] = [
  [348, 0.024, 0.0155, 0.0135],
  [430, 0.024, 0.0155, 0.0135],
  [462, 0.044, 0.026, 0.029],
  [556, 0.044, 0.026, 0.029],
  [590, 0.02, 0.031, 0.04],
  [662, 0.02, 0.031, 0.04],
  [690, 0.019, 0.013, 0.012],
];
/** Light on whatever looks up, and on whatever looks down. Both have their stops at one depth. */
export const FROM_ABOVE: readonly Stop[] = [
  [345, 0.8, 1.1, 1.3],
  [424, 1.5, 2.0, 2.3],
  [446, 0.24, 0.4, 0.48],
  [470, 0.75, 1.5, 1.7],
  [545, 0.85, 1.9, 1.75],
  [560, 0.4, 0.5, 0.52],
  [600, 0.95, 0.7, 0.6],
  [655, 2.1, 1.4, 1.05],
  [672, 0.09, 0.11, 0.15],
  [684, 0.091, 0.113, 0.154],
  [745, 0.1, 0.15, 0.21],
];
export const FROM_BELOW: readonly Stop[] = [
  [345, 0.75, 1.08, 1.3],
  [424, 0.5, 0.74, 0.92],
  [446, 0.12, 0.2, 0.26],
  [470, 0.85, 1.4, 1.8],
  [545, 0.5, 1.05, 1.15],
  [560, 0.4, 0.46, 0.5],
  [600, 1.7, 0.95, 0.6],
  [655, 3.6, 1.7, 0.8],
  [672, 0.12, 0.05, 0.03],
  [684, 0.05, 0.065, 0.09],
  [745, 0.05, 0.065, 0.09],
];

/** 1 is a bright morning on open ground. */
const HANDS: readonly Stop[] = [
  [345, 0.5, 0.66, 0.76],
  [430, 0.5, 0.66, 0.76],
  [462, 0.2, 0.38, 0.42],
  [548, 0.2, 0.38, 0.4],
  [590, 0.5, 0.29, 0.21],
  [655, 0.66, 0.35, 0.22],
  [686, 0.09, 0.12, 0.16],
];

/** Lights in the water that are worked out at once. */
const GLOWS = 8;
/** As many of them are always as good as there: those that are not in use have no colour. */
export const FEW_GLOWS = 3;
/**
 * Stops of colour that a shader knows, out of the whole list. Water takes its colour from no more
 * than 17 m above or below the eye, and between those there are never more than two.
 */
const NEAR = 4;
const REACH = 20;
/** Metres that a wave of light goes in one beat. */
const RUN = 230;

export const roomUniforms = () => ({
  seaGlowCount: { value: 0 },
  /** Where each is, and the metres at which half of its light is left. */
  seaGlowAt: { value: Array.from({ length: GLOWS }, () => new Vector4()) },
  seaGlowHue: { value: Array.from({ length: GLOWS }, () => new Vector3()) },
  /** Where the waves start from, and how far through its beat all of it is, from 0 to 1. */
  seaPulse: { value: new Vector4() },
  /** Colours of the water round the eye, and light from above, each with its depth in metres. */
  seaRoomHue: { value: Array.from({ length: NEAR }, () => new Vector4()) },
  seaAbove: { value: Array.from(FROM_ABOVE, () => new Vector4()) },
  /** From 0 to 1: water so bright that an eye is no longer used to the dark, and a lamp adds little. */
  seaBright: { value: 0 },
  /** From 0 to 1: how far a place is without any light but what is brought or lives there. */
  seaNight: { value: 0 },
  /** Light from below, at the same depths as the light from above. */
  seaBelow: { value: Array.from(FROM_BELOW, () => new Vector3()) },
});

/** The part that vertex shaders may use as well. */
export const roomWater = `
  uniform int seaGlowCount;
  uniform vec4 seaGlowAt[${GLOWS}];
  uniform vec3 seaGlowHue[${GLOWS}];
  uniform vec4 seaPulse;
  uniform float seaBright;
  uniform float seaNight;
  uniform vec4 seaRoomHue[${NEAR}];
  // The colour of the water no more than ${REACH} m above or below the eye.
  vec3 seaHueInRoom(float depth) {
    vec3 hue = seaRoomHue[0].rgb;
    for (int i = 1; i < ${NEAR}; i++)
      hue = mix(hue, seaRoomHue[i].rgb, smoothstep(seaRoomHue[i - 1].w, seaRoomHue[i].w, depth));
    return hue;
  }
  // False in what is drawn while none of them is in reach. See \`stand-ins.ts\`.
  const bool seaRooms = true;
  float seaRoomed(float depth) {
    return seaRooms ? smoothstep(${float(ENDS[0])}, ${float(ENDS[1])}, depth) : 0.0;
  }
  // Whatever lives in the second room lights up as a wave goes by, green and then violet.
  vec3 seaWaves(vec3 p, float depth) {
    float here = smoothstep(436.0, 460.0, depth) * (1.0 - smoothstep(552.0, 570.0, depth)) * (1.0 - seaNight);
    if (!seaRooms || here <= 0.0) return vec3(0.0);
    float far = length(p - seaPulse.xyz) + 9.0 * sin(p.x * 0.043 + 1.7 * sin(p.z * 0.031)) + 5.0 * sin(p.z * 0.071 + p.y * 0.05);
    float first = fract(seaPulse.w - far * ${float(1 / RUN)});
    float second = fract(first + 0.52);
    vec2 lit = smoothstep(vec2(0.0), vec2(0.07), vec2(first, second)) * exp(-7.0 * max(vec2(0.0), vec2(first, second) - 0.07));
    return here * (vec3(0.15, 0.60, 0.40) * lit.x + vec3(0.38, 0.22, 0.74) * lit.y);
  }
  // Light of the nearest lamps in the water on something here that faces \`up\`.
  vec3 seaGlowOn(vec3 p, vec3 up, float wrap) {
    vec3 sum = vec3(0.0);
    for (int i = 0; i < seaGlowCount; i++) {
      vec4 lamp = seaGlowAt[i];
      vec3 to = lamp.xyz - p;
      float far2 = dot(to, to), half2 = lamp.w * lamp.w;
      float ends = max(0.0, 1.0 - far2 / (30.0 * half2));
      sum += seaGlowHue[i] * (half2 / (half2 + far2)) * ends * ends
        * mix(max(0.0, dot(up, to) * inversesqrt(far2 + 0.01)), 1.0, wrap);
    }
    return sum;
  }
`;

/** What the rooms do to a surface, and the haze of light round the lamps that hang in them. */
export const roomOptics = `
  uniform vec4 seaAbove[${FROM_ABOVE.length}];
  uniform vec3 seaBelow[${FROM_ABOVE.length}];
  // What comes from above and below at a depth, on something that faces \`up\`.
  vec3 seaRoomSky(vec3 up, float depth) {
    int i = 1;
    while (i < ${FROM_ABOVE.length - 1} && depth > seaAbove[i].w) i++;
    float over = smoothstep(-1.0, 1.0, up.y);
    return mix(
      mix(seaBelow[i - 1], seaAbove[i - 1].rgb, over),
      mix(seaBelow[i], seaAbove[i].rgb, over),
      smoothstep(seaAbove[i - 1].w, seaAbove[i].w, depth));
  }
  vec3 seaRoomBare(vec3 p, vec3 up, float depth) {
    return (1.0 - seaNight) * seaRoomSky(up, depth) + 3.4 * seaWaves(p, depth);
  }
  // The same with the light of the lamps.
  vec3 seaRoomLight(vec3 p, vec3 up, float depth) {
    return seaRoomBare(p, up, depth) + seaGlowOn(p, up, 0.3);
  }
  vec3 seaHalo(vec3 ray, float path) {
    vec3 sum = vec3(0.0);
    for (int i = 0; i < seaGlowCount; i++) {
      vec4 lamp = seaGlowAt[i];
      vec3 to = lamp.xyz - cameraPosition;
      float along = dot(to, ray);
      // All of the light on the way, added up in one step. It is thickest where the ray passes nearest.
      float off2 = dot(to, to) - along * along + 0.05 * lamp.w * lamp.w;
      float in_ = inversesqrt(off2);
      float a = -along * in_, b = (path - along) * in_;
      float light = b * inversesqrt(1.0 + b * b) - a * inversesqrt(1.0 + a * a);
      float ends = max(0.0, 1.0 - off2 / (16.0 * lamp.w * lamp.w));
      sum += seaGlowHue[i] * light * ends * ends * lamp.w * in_ * exp(-seaEyeLoss * clamp(along, 0.0, path));
    }
    return 0.055 * sum;
  }
  #ifdef BTK_LAND
  // Rock that shines a little by itself. Lights no larger than a finger hang under the roof of the
  // second room.
  vec3 seaRockOwn(vec3 p, vec3 up, float depth) {
    vec3 own = vec3(0.0);
    float roof = smoothstep(0.35, -0.35, up.y) * smoothstep(446.0, 462.0, depth) * (1.0 - smoothstep(520.0, 545.0, depth)) * (1.0 - seaNight);
    if (roof > 0.0) {
      // Laid flat on whichever side the rock faces most.
      vec3 side = abs(up);
      vec2 q = 1.3 * (side.y > max(side.x, side.z) ? p.xz : side.x > side.z ? p.zy + 31.0 : p.xy + 57.0);
      vec2 cell = floor(q);
      vec3 roll = fract(sin(vec3(dot(cell, vec2(127.1, 311.7)), dot(cell, vec2(269.5, 183.3)), dot(cell, vec2(419.2, 371.9)))) * 43758.5453);
      vec2 step_ = fwidth(q);
      float size = 0.03 + 0.09 * roll.x * roll.x * roll.x;
      float shown = max(size, 0.75 * max(step_.x, step_.y));
      float away = length(q - cell - 0.08 - 0.84 * roll.xy);
      float crowd = smoothstep(0.5, 0.7, 0.72 * texture2D(coastRelief, 0.017 * (p.xz + 0.8 * p.y)).b + 0.34 * texture2D(coastRelief, 0.083 * (p.zx - 0.7 * p.y)).b);
      // They live in colonies, with bare rock in between.
      float there = step(roll.z, 0.62 * crowd * crowd);
      float power = pow(size / shown, 1.3) * (1.0 - smoothstep(0.4 * shown, shown, away)) * there;
      own += roof * power * mix(vec3(0.35, 1.0, 0.72), vec3(0.62, 0.55, 1.0), step(0.7, roll.x)) * (0.7 + 5.0 * dot(seaWaves(p, depth), vec3(0.0, 1.0, 1.0)));
    }
    return own;
  }
  #endif
`;

/**
 * How far from one of these lights anything is lit by it, in its own reach: see `ends` in the sums
 * above. Its haze goes less far than that.
 */
const SHINES = Math.sqrt(30);
/** Metres past that from which something bright still mirrors it. */
const MIRRORED = 12;

const shade = new Vector3();
/** The first of the few stops of colour that are enough for an eye at this depth. */
function nearStops(depth: number): number {
  const beyond = ROOM_HUES.findIndex(([metres]) => metres > depth - REACH);
  return clamp(beyond < 0 ? Infinity : beyond - 1, 0, ROOM_HUES.length - NEAR);
}

/** Keeps the lights that matter most from where the eye is, and lets go of one before it is missed. */
export function createRooms(uniforms: ReturnType<typeof roomUniforms>) {
  let all: readonly SeaGlow[] = [];
  let fires: readonly SeaGlow[] = [];
  const order: { glow: SeaGlow | null; weight: number }[] = Array.from(
    { length: GLOWS + 1 },
    () => ({ glow: null, weight: 0 }),
  );
  let most = GLOWS;
  /** How far the eye is out of the way of the embers, from 0 to 1. */
  let past = NaN;
  let first = -1;
  const put = (to: Vector4 | undefined, stops: readonly Stop[], i: number) => {
    const metres = stops[i]?.[0] ?? 0;
    const { x, y, z } = inRoom(stops, metres, past, shade);
    to?.set(x, y, z, metres);
  };
  function look(x: number, depth: number) {
    const now = pastEmbers(x, depth);
    const from = nearStops(depth);
    if (now === past && from === first) return;
    [past, first] = [now, from];
    uniforms.seaRoomHue.value.forEach((hue, i) => {
      put(hue, ROOM_HUES, from + i);
    });
    uniforms.seaAbove.value.forEach((light, i) => {
      put(light, FROM_ABOVE, i);
    });
    uniforms.seaBelow.value.forEach((light, i) =>
      inRoom(FROM_BELOW, FROM_BELOW[i]?.[0] ?? 0, now, light),
    );
  }
  /** How much light is shut out of the water wherever the eye is, from 0 to 1. */
  let murk = 0;
  return {
    past: () => past || 0,
    shroud(share: number) {
      murk = share;
    },
    /** From 0 to 1, how much of the light of all depths is left where the eye is. */
    lit: () => 1 - uniforms.seaNight.value,
    /** What the water there takes from every metre, in place of what it takes anywhere else. */
    clear(loss: Vector3) {
      const share = uniforms.seaNight.value / BLACK;
      if (share > 0) loss.lerp(shade.fromArray(CRACK_LOSS), share);
      return loss;
    },
    /** A slow computer works out only the nearest few. */
    setDetail(full: boolean) {
      most = full ? GLOWS : GLOWS / 2;
    },
    set(glows: readonly SeaGlow[], { from, part }: SeaPulse) {
      all = glows;
      uniforms.seaPulse.value.set(...from, part);
    },
    burn(glows: readonly SeaGlow[]) {
      fires = glows;
    },
    /**
     * `sees` tells whether any of a ball is in the picture. A light that shines on none of it is left
     * out. `left` tells how much of one there is to see through so many metres of water, from 0 to 1.
     */
    settle(
      { x, y, z }: Pick<Vector3, 'x' | 'y' | 'z'>,
      depth: number,
      sees: (at: Vec3, radius: number) => boolean = () => true,
      left: (glow: SeaGlow, metres: number) => number = () => 1,
    ) {
      look(x, depth);
      const night = depth > 0 ? BLACK * Math.max(murk, dark([x, y, z])) : 0;
      uniforms.seaNight.value = night;
      uniforms.seaBright.value =
        (1 - night) * roomShare(depth) * smoothstep(between(ROOM_HUES, depth, shade).y, 0.15, 0.25);
      for (const each of order) {
        each.glow = null;
        each.weight = 0;
      }
      const weigh = (glow: SeaGlow) => {
        const [gx, gy, gz]: Vec3 = glow.at;
        const far = (gx - x) ** 2 + (gy - y) ** 2 + (gz - z) ** 2;
        const size = glow.reach * glow.reach;
        const weight = (Math.max(...glow.colour) * size) / (size + far);
        // A short list, so put each where it belongs by moving the lesser ones down.
        let i = most;
        if (weight <= (order[i]?.weight ?? 0)) return;
        for (; i > 0 && (order[i - 1]?.weight ?? 0) < weight; i--) {
          const [to, from] = [order[i], order[i - 1]];
          if (to && from) Object.assign(to, from);
        }
        const place = order[i];
        if (place) Object.assign(place, { glow, weight });
      };
      all.forEach(weigh);
      fires.forEach(weigh);
      const least = order[most]?.weight ?? 0;
      let count = 0;
      for (let i = 0; i < most; i++) {
        const { glow, weight } = order[i] ?? {};
        if (!glow || !weight) break;
        let kept = least > 0 ? clamp((weight / least - 1) / 0.35, 0, 1) : 1;
        // The still water of the deepest room mirrors all of them.
        if (depth < ROOMS_FROM && !sees(glow.at, SHINES * glow.reach + MIRRORED)) continue;
        if (depth > 0 && depth < ROOMS_FROM && !night) {
          const [gx, gy, gz] = glow.at;
          kept *= left(glow, Math.hypot(gx - x, gy - y, gz - z) - SHINES * glow.reach);
          if (kept <= 0) continue;
        }
        uniforms.seaGlowAt.value[count]?.set(...glow.at, glow.reach);
        uniforms.seaGlowHue.value[count]?.set(...glow.colour).multiplyScalar(kept);
        count++;
      }
      uniforms.seaGlowCount.value = count;
      for (; count < FEW_GLOWS; count++) uniforms.seaGlowHue.value[count]?.set(0, 0, 0);
    },
  };
}

import { MathUtils, Vector2, Vector3, Vector4 } from 'three';
import type { SkyService, WeatherKind } from '../contracts';
import type { SkyLook } from './daylight';

const { clamp, smoothstep } = MathUtils;

/**
 * Cloud at other heights than the main sheet, and weather that is still a long way off: combed ice
 * cloud far above, heaped cloud standing on the horizon, showers going by, a bank of mist on the
 * sea, and the wall of a front with the rain hanging out of it. Include after `cloudField`.
 */
export const cloudDecks = `
  uniform vec4 decks; // Ice cloud, heaped cloud, rippled cloud, mist bank.
  uniform vec4 loft;  // Drift of the ice cloud, drift of the heaps, showers.
  uniform vec3 front; // Where it comes from, and how high it stands.
  uniform vec3 wake;  // The same for weather that has gone over and is leaving.
  uniform vec3 wallHue; // Not all that stands on the horizon is cloud.
  uniform vec4 glimmer; // Light inside the front: where along it, how strong, how wide, how stormy.

  float wallTop(vec3 ray, vec2 way, vec3 wall) {
    float facing = smoothstep(-0.45, 0.9, dot(way, wall.xy));
    float rag = textureLod(folds, way * 0.34 + vec2(0.0, ray.y * 0.5) + cover.zw * 0.5, 0.0).b - 0.5;
    return wall.z * facing * (0.10 + 0.52 * wall.z) + rag * 0.16 * wall.z * facing;
  }
  float wallBody(vec3 ray, vec2 way, vec3 wall, float top) {
    float facing = smoothstep(-0.45, 0.9, dot(way, wall.xy));
    return (1.0 - smoothstep(top - 0.035, top + 0.012, ray.y)) * smoothstep(0.02, 0.2, facing);
  }
  float heapPuff(vec2 way, float high) {
    // Further out is higher up, at the same scale as along the horizon, so nothing is drawn out.
    vec2 at = way * (0.62 + 0.62 * high) + loft.z;
    return textureLod(folds, at, 0.0).b * 0.56 + textureLod(folds, at * 2.3 + 0.2, 0.0).b * 0.28
      + textureLod(folds, at * 5.3 + 0.6, 0.0).b * 0.16;
  }
  float heapTop(vec2 way) {
    float big = textureLod(folds, way * 0.19 + loft.z * 0.3 + 0.13, 1.0).b;
    float mid = textureLod(folds, way * 0.56 + loft.z * 0.6, 1.0).b;
    return decks.y * max(0.0, (big - 0.40) * 0.58 + (mid - 0.5) * 0.30);
  }
  float heapBody(vec3 ray, vec2 way) {
    float top = heapTop(way);
    float swell = (heapPuff(way, ray.y) - 0.5) * 0.17 * decks.y;
    return smoothstep(0.0, 0.022, top + swell - ray.y) * smoothstep(0.0, 0.02, top);
  }
  /** How much of whatever is beyond the air is hidden along this ray. */
  float skyCover(vec3 ray) {
    float hidden = 0.0;
    vec2 way = normalize(ray.xz + 1e-5);
    if (cover.x > 0.1) {
      hidden = cloudBody(cloudGrain(cloudSheet(ray)));
      hidden = max(hidden, smoothstep(0.75, 0.97, cover.x));
    }
    if (front.z > 0.0) hidden = max(hidden, wallBody(ray, way, front, wallTop(ray, way, front)));
    if (wake.z > 0.0) hidden = max(hidden, wallBody(ray, way, wake, wallTop(ray, way, wake)) * 0.8);
    if (decks.y > 0.02 && ray.y < 0.4) hidden = max(hidden, heapBody(ray, way));
    return hidden;
  }

  vec3 iceCloud(vec3 sky, vec3 ray, vec3 lit, vec3 sun, float alignment) {
    vec2 p = ray.xz / (max(ray.y, 0.0) + 0.24) * 0.062 + loft.xy;
    // Combed out along a wind of its own, with hooks where it is falling.
    vec2 q = vec2(p.x * 0.83 + p.y * 0.56, p.y * 0.83 - p.x * 0.56);
    float warp = texture2D(folds, p * 0.8 + 0.4).b - 0.5;
    float fibre = texture2D(folds, vec2(q.x * 0.42, q.y * 1.9 + warp * 0.10)).b * 0.6
      + texture2D(folds, vec2(q.x * 0.95 + 0.3, q.y * 4.4 + warp * 0.20)).b * 0.4;
    float patchy = texture2D(folds, p * 0.55 + 0.17).b;
    float grain = fibre * 0.58 + patchy * 0.42;
    float edge = mix(0.66, 0.34, decks.x);
    float body = smoothstep(edge, edge + 0.34, grain) * mix(0.36, 0.60, decks.x);
    // Before a front it runs together into one milky veil.
    body = max(body, 0.30 * smoothstep(0.62, 1.0, decks.x));
    vec3 colour = mix(lit * 0.98, sun, 0.24 + 0.5 * exp(6.0 * (alignment - 1.0)));
    return mix(sky, max(sky, colour), body * smoothstep(0.02, 0.24, ray.y));
  }

  vec3 heapedCloud(vec3 sky, vec3 ray, vec3 horizon, vec3 lit, vec3 shade, vec3 sunDirection, vec3 sun) {
    vec2 way = normalize(ray.xz + 1e-5);
    float body = heapBody(ray, way);
    if (body < 0.004) return sky;
    float top = max(heapTop(way), 0.02);
    vec2 side = normalize(way + (sunDirection.xz - way * dot(way, sunDirection.xz)) * 0.045);
    float puff = heapPuff(way, ray.y);
    // Each swelling is bright on the side of the sun and on top, and blue underneath.
    float light = 0.34 + 2.6 * (puff - heapPuff(side, ray.y + 0.012)) + 0.44 * clamp(ray.y / top, 0.0, 1.2);
    float behind = smoothstep(0.2, 1.0, dot(way, normalize(sunDirection.xz + 1e-5)));
    light = clamp(light - 0.3 * behind, 0.0, 1.0);
    vec3 cloud = mix(shade * 0.94, lit * 1.12, light);
    // With the sun behind them only the edges burn.
    float rim = 1.0 - smoothstep(0.0, 0.03, top + (puff - 0.5) * 0.17 * decks.y - ray.y);
    cloud += sun * rim * behind * 0.3;
    // Their feet stand in the same air as the far hills.
    cloud = mix(horizon, cloud, 0.24 + 0.6 * smoothstep(0.0, 0.2, ray.y));
    return mix(sky, cloud, body * smoothstep(0.0, 0.03, ray.y) * 0.94);
  }

  float shower(vec3 ray, vec2 way, vec2 where, float wide) {
    float across = dot(way, vec2(-where.y, where.x)) + ray.y * 0.22;
    float ahead = smoothstep(0.2, 0.7, dot(way, where));
    float soft = exp(-across * across / (wide * wide));
    float strand = texture2D(folds, vec2(across * 2.6, 0.31 + ray.y * 0.2)).b;
    float base = 0.13 + 0.03 * sin(across * 30.0);
    return ahead * soft * (0.45 + strand) * (1.0 - smoothstep(base - 0.03, base + 0.05, ray.y));
  }

  vec3 farWeather(vec3 sky, vec3 ray, vec3 horizon, vec3 zenith, vec3 lit) {
    vec2 way = normalize(ray.xz + 1e-5);
    if (loft.w > 0.01 && ray.y < 0.22) {
      float a = loft.z * 1.7;
      vec2 one = vec2(sin(a + 0.6), -cos(a + 0.6));
      vec2 two = vec2(sin(a * 0.7 + 3.7), -cos(a * 0.7 + 3.7));
      float fall = max(shower(ray, way, one, 0.12), shower(ray, way, two, 0.19) * 0.8);
      sky = mix(sky, mix(zenith, horizon, 0.5) * 0.74, clamp(fall, 0.0, 1.0) * loft.w * 0.6);
    }
    if (decks.w > 0.01 && ray.y < 0.2) {
      // Thick and level, and brighter on top than the sky behind it.
      float near = smoothstep(-0.3, 0.8, dot(way, front.xy));
      float roll = texture2D(folds, way * 0.7 + vec2(loft.z, ray.y)).b - 0.5;
      float top = decks.w * near * (0.055 + 0.10 * decks.w * near) + roll * 0.04 * decks.w * near;
      sky = mix(sky, horizon * 1.07 + 0.012, (1.0 - smoothstep(top - 0.03, top + 0.006, ray.y)) * near * 0.92);
    }
    return sky;
  }

  vec3 frontWall(vec3 sky, vec3 ray, vec3 horizon, vec3 zenith, vec3 lit, vec3 wall, float flash) {
    vec2 way = normalize(ray.xz + 1e-5);
    float top = wallTop(ray, way, wall);
    float body = wallBody(ray, way, wall, top);
    float along = dot(way, vec2(-wall.y, wall.x));
    float storm = glimmer.w;
    vec3 slate = mix(zenith, horizon, 0.36) * (0.62 - 0.10 * storm);
    if (storm > 0.02) {
      // The anvil: a sheet of ice blown out ahead of the tallest part.
      float facing = smoothstep(0.1, 1.0, dot(way, wall.xy));
      float comb = texture2D(folds, vec2(along * 0.5 + 0.2, ray.y * 1.7)).b;
      float reach = top + storm * wall.z * facing * (0.16 + 0.24 * (comb - 0.3));
      float veil = (1.0 - smoothstep(reach - 0.10, reach, ray.y)) * smoothstep(top - 0.04, top + 0.02, ray.y);
      sky = mix(sky, mix(slate, lit, 0.62), veil * facing * 0.62 * storm);
    }
    if (body < 0.004) return sky;
    float h = ray.y / max(top, 0.001);
    float rag = texture2D(folds, way * 0.34 + vec2(0.0, ray.y * 0.5) + cover.zw * 0.5).b - 0.5;
    // A pale lip along the top, a shelf in steps under it, and rain hanging below that.
    float lip = smoothstep(top - 0.10, top - 0.015, ray.y) * (0.5 + rag * 1.6);
    float steps = texture2D(folds, vec2(along * 0.42 + cover.z * 0.5, ray.y * 1.1)).b
      + 0.5 * texture2D(folds, vec2(along * 1.3 + cover.w, ray.y * 2.9)).b - 0.75;
    vec3 mass = mix(slate, lit * 0.92, clamp(lip, 0.0, 1.0) * 0.8);
    mass += (steps > 0.0 ? lit : slate) * steps * 0.42 * smoothstep(0.42, 0.6, h) * (1.0 - 0.6 * smoothstep(0.86, 1.0, h));
    float lean = along * 2.3 + ray.y * 0.55;
    float fall = texture2D(folds, vec2(lean, 0.2 + ray.y * 0.12)).b;
    float fine = texture2D(folds, vec2(lean * 4.1, 0.6 + ray.y * 0.2)).b;
    float shaft = smoothstep(0.34, 0.66, texture2D(folds, vec2(along * 0.7 + cover.z * 0.8, 0.77)).b);
    float under = 1.0 - smoothstep(0.0, max(0.03, top * 0.52), ray.y);
    // Bright gaps between the shafts, and grey where it is coming down hardest.
    vec3 rain = mix(slate, horizon, 0.36 + 0.5 * (fall - 0.3) + 0.22 * (fine - 0.5) - 0.24 * shaft + 0.1);
    mass = mix(mass, rain, under * 0.88);
    float spark = exp(-pow((along - glimmer.x) / max(0.02, glimmer.z), 2.0)) * glimmer.y;
    spark *= smoothstep(0.32, 0.7, h) * (0.35 + 1.1 * smoothstep(0.35, 0.7, fine * 0.4 + fall * 0.6));
    mass *= wallHue;
    mass += vec3(0.44, 0.45, 0.58) * spark + vec3(0.3, 0.34, 0.46) * flash;
    return mix(sky, mass, body * mix(0.62, 0.95, smoothstep(0.0, 0.07, ray.y)));
  }
`;

/** Seconds of warning in the far glimmer of a storm between one light and the next. */
const GLIMMER_GAP = 7.5;
const GLIMMER = 1.15;
/** A wall of red dust, against the grey of a wall of rain. */
const DUST = new Vector3(1.75, 0.8, 0.46);

const toward = (from: number, to: number, seconds: number, dt: number) =>
  to + (from - to) * Math.exp(-dt / seconds);
/** From 0 to 1, the same for the same number every time. */
const roll = (n: number) => Math.abs(Math.sin(n * 91.73) * 437.51) % 1;

/** Weather that has some water in it, and so has cloud running ahead of it. */
const wet = (kind: WeatherKind | null) =>
  kind === 'rain' || kind === 'storm' || kind === 'overcast';

/** Works out how much of each kind of cloud there is. It is told the hour, and keeps the rest. */
export function createDecks() {
  const decks = new Vector4();
  const loft = new Vector4();
  const front = new Vector3();
  const wake = new Vector3();
  const glimmer = new Vector4(0, 0, 0.2, 0);
  const wallHue = new Vector3(1, 1, 1);
  const billow = new Vector2();
  const away = new Vector2();
  let last = Number.NaN;
  let leaving = 0;
  let before: WeatherKind | null = null;
  let damp = 0;
  return {
    uniforms: {
      decks: { value: decks },
      loft: { value: loft },
      front: { value: front },
      wake: { value: wake },
      glimmer: { value: glimmer },
      wallHue: { value: wallHue },
      billow: { value: billow },
    },
    /** Ice cloud from 0 to 1. The rings round the sun are made of it. */
    get ice() {
      return decks.x;
    },
    /** Drops still in the air, for a while after the rain has gone over. */
    get damp() {
      return damp;
    },
    follow(look: SkyLook, sky: SkyService, still: boolean) {
      const { seconds, weather, coming = null } = sky;
      const jumped = !(Math.abs(seconds - last) < 5);
      const dt = jumped ? 1e6 : Math.max(0, seconds - last);
      last = seconds;
      const height = sky.sun[1];
      const [x, z] = sky.drift;
      const days = sky.turn / (2 * Math.PI);

      // High cloud comes and goes by itself, and thickens a long way ahead of the rain.
      const idle = clamp(
        0.24 - 0.34 * Math.cos(seconds / 118) - 0.12 * Math.cos(seconds / 47),
        0,
        0.58,
      );
      const ahead = wet(coming) ? 0.92 : weather === 'clear' ? idle : 0.3;
      decks.x = toward(decks.x, ahead, wet(coming) ? 55 : 80, dt);
      // Heaps build over warm ground from the middle of the morning, and sink after dark.
      const warmth = smoothstep(height, 0.24, 0.66);
      const build =
        weather === 'mist'
          ? 0
          : coming === 'storm' || weather === 'storm'
            ? 1
            : 0.1 + 0.78 * warmth;
      decks.y = toward(decks.y, build * (seconds < 60 ? 0.3 : 1), 110, dt);
      const ripple = smoothstep(Math.sin(days * 10.7 - 1.1), 0.1, 0.8) * (1 - sky.gloom);
      decks.z = toward(decks.z, weather === 'clear' ? ripple : 0, 60, dt);
      decks.w = toward(decks.w, coming === 'mist' ? 1 : 0, coming === 'mist' ? 45 : 30, dt);
      const showery = weather === 'overcast' || (wet(coming) && sky.front > 0.05) ? 1 : 0;
      loft.set(
        -x * days * 1.9 + 0.31,
        -z * days * 1.9 + 0.12,
        days * 0.55,
        toward(loft.w, showery, 40, dt),
      );
      // Slowly enough that a cloud is seen to have changed, but never to be changing.
      billow.set((seconds * 0.00019) % 1, (seconds * 0.00013) % 1);

      const { swell = 0, wall = 0, dust = 0 } = sky.local ?? {};
      // Whoever stands in the dust sees nothing of what is behind it.
      front.set(-x, -z, sky.front * (1 - dust));
      wallHue.set(1, 1, 1).lerp(DUST, wall);
      // What has gone over is still there to be looked at, going away downwind.
      if (before && before !== weather && (before === 'rain' || before === 'storm') && !jumped) {
        leaving = 1;
        away.set(x, z);
      }
      if (jumped) leaving = 0;
      before = weather;
      leaving = Math.max(0, leaving - dt / 210);
      wake.set(
        away.x,
        away.y,
        0.62 * smoothstep(leaving, 0, 0.75) * (1 - sky.gloom) * (1 - sky.front),
      );
      damp = jumped ? sky.rain : Math.max(sky.rain, damp - dt / 130);

      const storm = Number(coming === 'storm' || weather === 'storm' || swell > 0.02);
      glimmer.w = toward(glimmer.w, storm, 30, dt);
      glimmer.y = 0;
      if (!still && storm && sky.front > 0.2) {
        // Slow swells of light far inside it. Never quick enough to be a flicker.
        const beat = Math.floor(seconds / GLIMMER_GAP);
        const age = seconds - beat * GLIMMER_GAP - roll(beat + 0.4) * 3;
        if (roll(beat) > 0.32 && age > 0 && age < GLIMMER) {
          glimmer.x = roll(beat + 0.7) * 1.1 - 0.55;
          glimmer.z = 0.09 + 0.2 * roll(beat + 0.2);
          glimmer.y =
            smoothstep(age, 0, 0.24) *
            (1 - smoothstep(age, 0.32, GLIMMER)) *
            (0.5 + 0.5 * look.dark);
        }
      }
    },
  };
}
export type Decks = ReturnType<typeof createDecks>;

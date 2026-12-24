import { MathUtils, type DataTexture, type Mesh } from 'three';
import type { GameServices, SeaGlow, Vec3 } from '../../contracts';
import { film } from './film';
import { boiling, BRINE, chimneys, cracks, eruptions, lakes, levels } from './plan';
import { rolls, Sheets, swarm, swarming, sheet } from './shapes';

/** Seconds after which everything here is back where it was. */
const ROUND = 240;
const { cos, PI, sin, sqrt } = Math;
const [, , kilns] = levels;
/** Just under the roof, so that the ground below it is the mouth of a chimney or the floor. */
const HIGH = kilns.floor + 74;
/** How far up the cracks are full. */
const BED = kilns.floor - 2.3;

/** The same line with some more metres on either end. */
function reaching(line: readonly (readonly [number, number])[], more: number) {
  const on = ([ax, az]: readonly [number, number], [bx, bz]: readonly [number, number]) => {
    const t = more / Math.hypot(ax - bx, az - bz);
    return [ax + (ax - bx) * t, az + (az - bz) * t] as const;
  };
  const [first, second, last, before] = [line[0], line[1], line.at(-1), line.at(-2)];
  if (!first || !second || !last || !before) return line;
  return [on(first, second), ...line, on(last, before)];
}

interface Lamp {
  readonly at: [number, number, number];
  readonly colour: [number, number, number];
  readonly reach: number;
  power: number;
  /** The chimney that it burns in, by its number. */
  readonly chimney: number | null;
}

/** What heats the third room: fire down in the chimneys and the cracks, and all that rises from it. */
export function buildKilns(
  { heightAt }: Pick<GameServices['world'], 'heightAt'>,
  grainMap: DataTexture,
) {
  const clock = { value: 0 };
  const beat = { value: 0 };
  const uniforms = { grainMap: { value: grainMap }, clock, beat };
  const tops = chimneys.map(([, , , high]) => kilns.floor - 0.5 + high);

  // It lies level in the shafts and the cracks, and the rock on either side gives it its edge.
  const fire = new Sheets();
  for (const [n, [x, z, r]] of chimneys.entries())
    fire.ringed(
      [x, z],
      [
        [0.05, 1],
        [r * 0.16, 1],
        [r * 0.3, 0.85],
        [r * 0.5, 0.6],
      ],
      1,
      { level: () => heightAt(x, z, HIGH), over: 0.7 + 0.03 * n, sides: 16 },
    );
  for (const crack of cracks)
    fire.banded(reaching(crack, 5), 3.4, 0, { level: () => BED, over: 0 });
  const molten = film({
    name: 'sounding-fire',
    head: `
      ${sheet.head}
      uniform sampler2D grainMap;
      uniform float clock, beat;`,
    points: sheet.points,
    move: sheet.move,
    uniforms,
    near: 0.4,
    shade: `
      // Crust that drifts apart over what is under it.
      float round_ = clock * 0.0261799;
      vec2 q = at.xz * 0.047 + 0.02 * vec2(sin(round_), cos(round_));
      float bend_ = texture2D(grainMap, q * 0.6).r;
      float crust = texture2D(grainMap, q + 0.09 * bend_).r;
      float fine = texture2D(grainMap, q * 2.7 - 0.05 * bend_).g;
      float open_ = 1.0 - smoothstep(0.03, 0.2, abs(crust - 0.5) + 0.12 * (fine - 0.4));
      // It is hottest along the middle, and has cooled where it touches the rock.
      float heat = (0.08 + 0.3 * along.z * along.z + 0.62 * open_) * (0.92 + 0.08 * sin(beat * 6.2831853 + bend_ * 11.0));
      vec3 colour = mix(vec3(0.22, 0.012, 0.002), vec3(3.0, 0.62, 0.07), smoothstep(0.12, 0.62, heat));
      colour = mix(colour, vec3(6.5, 3.2, 0.9), smoothstep(0.62, 1.05, heat));
      return vec4(colour * 1.25, 1.0);`,
    solid: true,
  });

  const roll = rolls(523);
  const sparks: { home: Vec3; own: [number, number, number, number] }[] = [];
  const smoke: typeof sparks = [];
  chimneys.forEach(([x, z, r], n) => {
    const top = tops[n] ?? kilns.floor;
    const many = 26 + Math.round(r * 5);
    for (let i = 0; i < many; i++) {
      const a = roll() * 2 * PI,
        far = 0.36 * r * sqrt(roll());
      sparks.push({
        home: [x + far * cos(a), top - 1.5, z + far * sin(a)],
        own: [roll(), 0.045 + 0.09 * roll() ** 3, 14 + 22 * roll(), roll()],
      });
    }
    for (let i = 0; i < 9; i++)
      smoke.push({ home: [x, top - 0.8, z], own: [i / 9, 0.36 * r, 16 + 2.2 * r, roll()] });
  });
  for (const crack of cracks)
    crack.forEach(([bx, bz], i) => {
      const [ax, az] = crack[i - 1] ?? [bx, bz];
      for (let k = 0; i && k < 9; k++) {
        const t = roll();
        sparks.push({
          home: [
            ax + (bx - ax) * t + roll() - 0.5,
            kilns.floor - 2.5,
            az + (bz - az) * t + roll() - 0.5,
          ],
          own: [roll(), 0.035 + 0.06 * roll() ** 3, 5 + 10 * roll(), roll()],
        });
      }
    });
  const ember = film({
    name: 'sounding-embers',
    head: `
      varying vec4 look; // Across the square, how bright it is, and how much of its heat is left.
      uniform float clock;`,
    points: swarming,
    move: `
      float part = fract(own.x + clock / (own.w < 0.4 ? 12.0 : own.w < 0.75 ? 16.0 : 10.0));
      float high = own.z * (1.0 - (1.0 - part) * (1.0 - part) * 0.6 - 0.4 * (1.0 - part));
      float turn = own.x * 57.0;
      vec3 middle = home;
      middle.y += high;
      // Warm water turns over as it goes up, and takes them round with it.
      float wide = 0.05 + 0.11 * high;
      middle.x += wide * (sin(turn + high * 0.34) + 0.5 * sin(turn * 1.7 + high * 0.83 + clock * 0.2618));
      middle.z += wide * (cos(turn * 1.3 + high * 0.29) + 0.5 * cos(turn * 2.1 + high * 0.71 + clock * 0.2618));
      float faint;
      float size = sized(middle, own.y * (1.0 - 0.5 * part), faint);
      float wink = 0.6 + 0.4 * sin(clock * 5.2359878 + turn * 3.0);
      transformed = middle + face(position.xy * size * 2.2);
      look = vec4(position.xy, faint * wink * smoothstep(0.0, 0.05, part) * (1.0 - smoothstep(0.55, 1.0, part)), 1.0 - part);`,
    uniforms,
    added: true,
    near: 1,
    shade: `
      float r = length(look.xy);
      float body = exp(-9.0 * r * r) + 0.22 * max(0.0, 1.0 - r) * max(0.0, 1.0 - r);
      vec3 colour = mix(vec3(1.6, 0.16, 0.02), vec3(5.0, 1.9, 0.42), smoothstep(0.35, 0.95, look.w));
      return vec4(colour * 2.6, body * look.z);`,
  });
  const reek = film({
    name: 'sounding-smoke',
    head: `
      varying vec4 look;
      uniform sampler2D grainMap;
      uniform float clock;`,
    points: swarming,
    move: `
      float part = fract(own.x + clock / 24.0);
      vec3 middle = home;
      float high = own.z * part;
      middle += vec3(0.16 * high * sin(own.w * 6.28 + high * 0.21), high, 0.16 * high * cos(own.w * 9.1 + high * 0.17));
      float size = own.y * (1.0 + 4.6 * part);
      transformed = middle + face(position.xy * size);
      look = vec4(position.xy, smoothstep(0.0, 0.08, part) * (1.0 - part) * (1.0 - part), own.x * 3.0 + own.w);`,
    uniforms,
    near: 5,
    shade: `
      float depth = cameraPosition.y + seaEyeDepth - at.y;
      float r = length(look.xy);
      vec2 q = look.xy * 0.13 + vec2(look.w * 5.3, look.w * 2.1 - clock * 0.0125);
      float torn = texture2D(grainMap, q).r * 0.65 + texture2D(grainMap, q * 2.3).g * 0.45;
      float body = smoothstep(0.3, 0.85, torn + 0.45 * (1.0 - r)) * (1.0 - smoothstep(0.45, 1.0, r));
      vec3 light = seaRoomLight(at, vec3(0.0, -0.7, 0.0), depth) + seaGlowOn(at, vec3(0.0), 1.0);
      return vec4(vec3(0.20, 0.16, 0.15) * light, 0.62 * body * look.z);`,
  });

  const meshes: Mesh[] = [
    fire.mesh('sounding-fire', molten),
    swarm('sounding-smoke', reek, smoke),
    swarm('sounding-embers', ember, sparks),
  ];

  const lamps: Lamp[] = chimneys.map(([x, z, r], n) => ({
    at: [x, (tops[n] ?? 0) + 1.2, z],
    colour: [0, 0, 0],
    reach: 5 + 1.1 * r,
    power: 0.5 + 0.13 * r,
    chimney: n,
  }));
  /** Lights along the cracks. How strong each is comes from how deep the crack turns out to be there. */
  const beds = lamps.length;
  for (const crack of cracks)
    crack.forEach(([bx, bz], i) => {
      const [ax, az] = crack[i - 1] ?? [bx, bz];
      const many = Math.round(Math.hypot(bx - ax, bz - az) / 7.5);
      for (let k = 0; k < many; k++) {
        const t = (k + 0.25 + 0.5 * roll()) / many;
        lamps.push({
          at: [ax + (bx - ax) * t, kilns.floor - 2, az + (bz - az) * t],
          colour: [0, 0, 0],
          reach: 5.5 + 2 * roll(),
          power: 0,
          chimney: null,
        });
      }
    });
  const glows: readonly SeaGlow[] = lamps;
  let settled = false;
  return {
    meshes,
    glows,
    update(dt: number, seconds: number, part: number, share: number, still: boolean) {
      if (!settled && fire.lay()) {
        settled = true;
        for (const lamp of lamps.slice(beds)) {
          const y = heightAt(lamp.at[0], lamp.at[2], kilns.floor + 10);
          if (y === null) continue;
          lamp.at[1] = BED + 0.8;
          lamp.power = 0.75 * MathUtils.smoothstep(BED - y, 0, 1.6);
        }
      }
      if (!still) clock.value = (clock.value + dt) % ROUND;
      beat.value = part;
      for (const [i, lamp] of lamps.entries()) {
        let power = lamp.power * share;
        if (lamp.chimney !== null) {
          // One that is about to boil over can be seen working up to it.
          const n = eruptions.findIndex(({ chimney }) => chimney === lamp.chimney);
          const now = n < 0 ? null : boiling(n, seconds);
          if (now !== null) power *= now < 0 ? 1 + 1.3 * (1 + now) ** 2 : 1 + 1.3 * (1 - now);
        }
        if (!still)
          power *= 1 + 0.07 * sin(seconds * 2.3 + i * 1.7) + 0.05 * sin(seconds * 5.1 + i);
        lamp.colour[0] = 2 * power;
        lamp.colour[1] = 0.74 * power;
        lamp.colour[2] = 0.2 * power;
      }
    },
    dispose() {
      for (const { geometry } of meshes) geometry.dispose();
      for (const material of [molten, ember, reek]) material.dispose();
    },
  };
}

/** Water so heavy with salt that it lies in the hollows like another sea, with a skin of its own. */
export function buildBrine(grainMap: DataTexture) {
  const clock = { value: 0 };
  const skin = new Sheets();
  for (const [n, [x, z, r]] of lakes.entries())
    for (const mist of [0, 1])
      skin.ringed(
        [x, z],
        Array.from(
          { length: 9 },
          (_, i) => [((r + 5) * (i + 0.02)) / 8, Math.min(1, (8 - i) / 2)] as const,
        ),
        n * 2 + mist,
        { flat: BRINE + mist * 0.42, sides: 40 },
      );
  const material = film({
    name: 'sounding-brine',
    head: `
      ${sheet.head}
      uniform sampler2D grainMap;
      uniform float clock;`,
    points: sheet.points,
    move: sheet.move,
    uniforms: { grainMap: { value: grainMap }, clock },
    near: 0.3,
    shade: `
      float depth = cameraPosition.y + seaEyeDepth - at.y;
      vec3 look = normalize(cameraPosition - at);
      float round_ = clock * ${((2 * PI) / ROUND).toFixed(6)};
      vec2 slow = 0.35 * vec2(cos(round_ * 2.0), sin(round_ * 2.0));
      if (mod(floor(along.w + 0.5), 2.0) > 0.5) {
        // Wisps of it lift off, creep about and sink back.
        float a = texture2D(grainMap, at.xz * 0.021 + slow * 0.6).r;
        float b = texture2D(grainMap, at.xz * 0.055 - slow).r;
        float wisp = smoothstep(0.52, 0.8, 0.6 * a + 0.5 * b);
        vec3 light = seaRoomLight(at, vec3(0.0, 0.4, 0.0), depth) + 0.6 * seaGlowOn(at, vec3(0.0), 1.0);
        return vec4(vec3(0.72, 0.74, 0.58) * light, 0.42 * wisp * along.z * smoothstep(0.02, 0.35, abs(look.y)));
      }
      vec2 a = texture2D(grainMap, at.xz * 0.031 + slow).rg;
      vec2 b = texture2D(grainMap, at.zx * 0.083 - slow * 1.3).rg;
      vec3 n = normalize(vec3(0.16 * (a.r + b.g - 0.95), 1.0, 0.16 * (a.g + b.r - 0.95)));
      float under = step(look.y, 0.0);
      if (under > 0.5) n = -n;
      float face_ = max(0.02, dot(look, n));
      float graze = pow(1.0 - face_, 4.0);
      vec3 back = reflect(-look, n);
      // What hangs over it shows in it: the glow from the roof, and every fire as a long streak.
      vec3 shown = seaFromBelow(depth - 18.0) * 0.55 * (0.4 + 0.6 * abs(back.y));
      for (int i = 0; i < 8; i++) {
        if (i >= seaGlowCount) break;
        vec3 to = seaGlowAt[i].xyz - at;
        float far = length(to);
        to /= far;
        float turn_ = max(0.0, dot(normalize(back.xz + 1e-4), normalize(to.xz + 1e-4)));
        float up_ = (back.y - to.y);
        // Drawn out towards the eye by all the little slopes, and wider the further it has come.
        shown += seaGlowHue[i] * (exp(-5.0 * up_ * up_) * pow(turn_, 90.0) + 0.35 * exp(-2.5 * up_ * up_) * pow(turn_, 14.0))
          * 2.2 * seaGlowAt[i].w / (seaGlowAt[i].w + 0.5 * far) * exp(-0.6 * seaEyeLoss * far);
      }
      vec3 light = seaRoomLight(at, n, depth);
      float bands = smoothstep(0.35, 0.75, 0.5 * a.r + 0.6 * b.r);
      // Dark and green a little way down, and white with salt along its shore.
      vec3 body = mix(vec3(0.010, 0.020, 0.016), vec3(0.075, 0.095, 0.07), 0.6 * bands) * light;
      body = mix(vec3(0.85, 0.82, 0.70) * light, body, smoothstep(0.0, 0.5, along.z));
      return vec4(mix(body, shown, 0.1 + 0.85 * graze), smoothstep(0.0, 0.3, along.z) * (0.88 + 0.1 * graze));`,
  });
  const mesh = skin.mesh('sounding-brine', material);
  return {
    mesh,
    update(dt: number, still: boolean) {
      if (!still) clock.value = (clock.value + dt) % ROUND;
    },
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}

import type { DataTexture } from 'three';
import type { Vec3 } from '../../contracts';
import { film } from './film';
import { LIP, outlet, rise, well } from './plan';
import { rolls, Sheets, swarm, swarming, sheet, squarely } from './shapes';

/** Seconds after which everything here is back where it was. */
const ROUND = 240;
/** Side of the cube round the eye that the seeds and the threads of ooze are kept in. */
const WOOD_BOX = 104;
const STILL_BOX = 52;

/** Warm water shows only by how it bends the light, in threads that go up and never settle. */
export function buildWarmth(grainMap: DataTexture) {
  const flow = { value: 0 };
  const sheets = new Sheets();
  for (const [n, pipe] of rise.entries()) {
    const points = n ? [...pipe, [outlet.x + 1, LIP + 24, outlet.z - 2, 13] as const] : pipe;
    for (const share of [0.62, 0.3])
      sheets.piped(
        points.map(([x, y, z, r], i): readonly [Vec3, number, number] => [
          [x, y, z],
          r * share,
          i === 0 || i === points.length - 1 ? 0 : 1,
        ]),
        n + share,
      );
  }
  const material = film({
    name: 'sounding-warmth',
    head: `
      ${sheet.head}
      uniform sampler2D grainMap;
      uniform float flow;`,
    points: sheet.points,
    move: sheet.move,
    uniforms: { grainMap: { value: grainMap }, flow },
    added: true,
    near: 5,
    shade: `
      float depth = cameraPosition.y + seaEyeDepth - at.y;
      vec2 q = vec2(along.x * 0.5 + along.w, along.y * 0.028 - flow);
      float bend_ = texture2D(grainMap, q * vec2(1.0, 0.6)).r;
      float n = texture2D(grainMap, q + vec2(0.14 * bend_, 0.05)).r;
      float thread = 1.0 - smoothstep(0.0, 0.05, abs(n - 0.5));
      float second = 1.0 - smoothstep(0.0, 0.035, abs(n - 0.62));
      float side = ${squarely};
      vec3 light = mix(vec3(0.24, 0.32, 0.22), seaRoomLight(at, vec3(0.0), depth) + vec3(0.10, 0.09, 0.07), seaRoomed(depth));
      return vec4(light * vec3(1.0, 0.94, 0.82), 0.5 * along.z * smoothstep(0.1, 0.6, side) * (thread + 0.6 * second) * smoothstep(0.3, 0.6, bend_));`,
  });
  const mesh = sheets.mesh('sounding-warmth', material);
  return {
    mesh,
    update(dt: number, still: boolean) {
      if (!still) flow.value = (flow.value + dt * 0.045) % 5;
    },
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}

/** Light of the second room that falls down the straight hole, and lands on the floor of the last. */
export function buildFallenLight(grainMap: DataTexture) {
  const clock = { value: 0 };
  const sheets = new Sheets();
  for (const share of [1, 0.7, 0.42])
    sheets.turned(
      [well.x, well.z],
      [
        [well.top + 4, well.r * share, 0],
        [well.top - 14, well.r * share, 0.5],
        [well.foot + 6, well.r * share, 0.9],
        [well.foot - 14, (well.r + 2.5) * share, 1],
        [well.foot - 32, (well.r + 5.5) * share, 0.8],
        [well.foot - 48, (well.r + 8) * share, 0.35],
        [well.foot - 60, (well.r + 10) * share, 0],
      ],
      share,
      { sides: 36, tile: 9 },
    );
  const material = film({
    name: 'sounding-shaft',
    head: `
      ${sheet.head}
      uniform sampler2D grainMap;
      uniform float clock;`,
    points: sheet.points,
    move: sheet.move,
    uniforms: { grainMap: { value: grainMap }, clock },
    added: true,
    near: 16,
    shade: `
      // It is as bright as the wave that is setting out just then over the top of the hole.
      vec3 wave = seaWaves(vec3(seaPulse.x, seaPulse.y, seaPulse.z), 500.0);
      float bars = texture2D(grainMap, vec2(along.x + along.w, 0.3 + clock / ${ROUND.toFixed(1)})).r;
      float side = ${squarely};
      return vec4(wave * 0.8 + vec3(0.012, 0.03, 0.03), 0.42 * along.z * smoothstep(0.0, 0.75, side) * smoothstep(0.25, 0.7, bars));`,
  });
  const mesh = sheets.mesh('sounding-shaft', material);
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

/** Seeds that hang all through the second room. Each lights up when the wave comes to where it is. */
export function buildSeeds() {
  const clock = { value: 0 };
  const roll = rolls(947);
  const seeds = Array.from({ length: 1500 }, () => ({
    home: [roll() * WOOD_BOX, roll() * WOOD_BOX, roll() * WOOD_BOX] as Vec3,
    own: [roll(), 0.03 + 0.06 * roll() ** 3, roll(), roll()] as [number, number, number, number],
  }));
  const material = film({
    name: 'sounding-seeds',
    head: `
      varying vec4 look;
      varying float share;`,
    points: `uniform float clock;\n${swarming}`,
    move: `
      float turn = own.x * 6.2831853, round_ = clock * ${((2 * Math.PI) / ROUND).toFixed(6)};
      vec3 going = home + vec3(3.0 * sin(round_ * 5.0 + turn), 2.0 * sin(round_ * 7.0 + turn * 3.0), 3.0 * cos(round_ * 4.0 + turn * 2.0));
      vec3 off = mod(going - cameraPosition, ${WOOD_BOX.toFixed(1)}) - ${(WOOD_BOX / 2).toFixed(1)};
      vec3 middle = cameraPosition + off;
      float far = length(off);
      float faint;
      float size = sized(middle, own.y, faint);
      float edge = (1.0 - smoothstep(${(WOOD_BOX * 0.36).toFixed(1)}, ${(WOOD_BOX * 0.5).toFixed(1)}, far)) * smoothstep(2.0, 5.0, far);
      transformed = middle + face(position.xy * size * 2.6);
      look = vec4(position.xy, faint * edge, own.z);
      share = own.w;`,
    uniforms: { clock },
    added: true,
    near: 2,
    shade: `
      float depth = cameraPosition.y + seaEyeDepth - at.y;
      vec3 wave = seaWaves(at, depth);
      float there = smoothstep(448.0, 458.0, depth) * (1.0 - smoothstep(548.0, 560.0, depth));
      vec3 colour = (0.05 + 0.1 * share) * mix(vec3(0.3, 1.0, 0.7), vec3(0.6, 0.5, 1.0), step(0.66, look.w)) + 3.2 * wave * (0.4 + share);
      float r = length(look.xy);
      return vec4(colour * 3.0, there * look.z * (exp(-8.0 * r * r) + 0.15 * max(0.0, 1.0 - r)));`,
  });
  const mesh = swarm('sounding-seeds', material, seeds);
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

/** Ooze that has been on its way down for so long that it hangs. Only a lamp ever shows it. */
export function buildOoze(grainMap: DataTexture) {
  const clock = { value: 0 };
  const roll = rolls(1201);
  const threads = Array.from({ length: 260 }, () => ({
    home: [roll() * STILL_BOX, roll() * STILL_BOX, roll() * STILL_BOX] as Vec3,
    own: [roll(), 0.12 + 0.75 * roll() ** 3, roll(), 1.4 + 3.4 * roll()] as [
      number,
      number,
      number,
      number,
    ],
  }));
  const material = film({
    name: 'sounding-ooze',
    head: `
      varying vec4 look;
      uniform sampler2D grainMap;`,
    points: `uniform float clock;\n${swarming}`,
    move: `
      float turn = own.x * 6.2831853, round_ = clock * ${((2 * Math.PI) / ROUND).toFixed(6)};
      vec3 going = home + vec3(sin(round_ * 2.0 + turn), 0.7 * sin(round_ * 3.0 + turn * 2.0), cos(round_ * 2.0 + turn * 3.0));
      vec3 off = mod(going - cameraPosition, ${STILL_BOX.toFixed(1)}) - ${(STILL_BOX / 2).toFixed(1)};
      vec3 middle = cameraPosition + off;
      float far = length(off);
      float edge = (1.0 - smoothstep(${(STILL_BOX * 0.34).toFixed(1)}, ${(STILL_BOX * 0.5).toFixed(1)}, far)) * smoothstep(1.2, 3.0, far);
      // A long rag of it, that hangs a little out of the upright.
      float lean = 0.35 * sin(turn * 5.0) + 0.06 * sin(round_ * 9.0 + turn);
      vec2 q = position.xy * vec2(own.y, own.y * own.w);
      q = vec2(q.x + lean * q.y, q.y);
      transformed = middle + face(vec2(q.x, 0.0)) + vec3(0.0, q.y, 0.0);
      look = vec4(position.xy, edge, own.z);`,
    uniforms: { clock, grainMap: { value: grainMap } },
    near: 2.5,
    shade: `
      float depth = cameraPosition.y + seaEyeDepth - at.y;
      vec2 q = vec2(look.x * 0.09 + look.w * 5.0, look.y * 0.16 + look.w * 3.0);
      float bend_ = texture2D(grainMap, q * 0.7).r - 0.5;
      float a = texture2D(grainMap, q + 0.12 * bend_).r;
      float torn = smoothstep(0.42, 0.75, a + 0.42 * (1.0 - abs(look.x + 0.8 * bend_)) - 0.25);
      float ends = (1.0 - smoothstep(0.55, 1.0, abs(look.y))) * (1.0 - smoothstep(0.6, 1.0, abs(look.x)));
      vec3 light = seaRoomLight(at, vec3(0.0, 0.2, 0.0), depth) + seaGlowOn(at, vec3(0.0), 1.0);
      if (seaLampPower > 0.0) {
        vec3 to = at - seaLampAt.xyz;
        float way = length(to);
        float cone = smoothstep(seaLampAlong.w, mix(seaLampAlong.w, 1.0, 0.45), dot(to / max(0.01, way), seaLampAlong.xyz));
        light += vec3(3.4, 3.3, 3.0) * seaLampPower * cone * (1.0 - smoothstep(0.35 * seaLampAt.w, seaLampAt.w, way)) / (1.0 + 0.03 * way * way);
      }
      float there = smoothstep(668.0, 682.0, depth);
      return vec4(vec3(0.86, 0.84, 0.78) * light, 0.55 * there * look.z * torn * ends);`,
  });
  const mesh = swarm('sounding-ooze', material, threads);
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

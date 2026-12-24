import type { DataTexture, Mesh } from 'three';
import type { GameServices, Vec3 } from '../../contracts';
import { film } from './film';
import { cone, draught, LIP, mouth, sandfalls } from './plan';
import { rolls, Sheets, swarm, swarming, sheet, squarely } from './shapes';

/** Seconds after which everything here is back where it was. */
const ROUND = 240;
const { cos, PI, sin, sqrt } = Math;
const head = `
  ${sheet.head}
  uniform sampler2D grainMap;
  uniform vec4 flow; // How far each layer has run, as a part of the pattern, and the draught.
`;
/** Light on loose sand: from every side, and through it. */
const lit = `
  float depth = cameraPosition.y + seaEyeDepth - at.y;
  vec3 light = mix(vec3(0.42, 0.5, 0.34), seaRoomLight(at, vec3(0.0, 0.35, 0.0), depth) + 0.7 * seaGlowOn(at, vec3(0.0), 1.0), seaRoomed(depth));
`;

/** Metres that sand falls to when it comes out of a roof: how wide it is on the way, and its end. */
function falling([x, y, z]: Vec3, r: number, foot: number, sheets: Sheets, kind: number) {
  const tall = y - foot;
  for (const [k, share] of [1, 0.66, 0.34].entries())
    sheets.turned(
      [x, z],
      Array.from({ length: 13 }, (_, j) => {
        const t = j / 12;
        // It draws together as it gathers speed, and comes apart again at the foot.
        const wide = r * share * (1.1 - 0.42 * sqrt(t) + 0.55 * Math.max(0, t - 0.82) ** 1.5 * 6);
        return [y + 1.5 - (tall + 1.5) * t, wide, Math.min(1, t * 9) * (1 - 0.9 * t ** 7)] as const;
      }),
      kind + k * 0.31,
      { sides: r > 5 ? 32 : 18, tile: 5 },
    );
}

/** Sand that runs into the hole in the trench, falls through the first room, and lies there. */
export function buildSand(
  { heightAt }: Pick<GameServices['world'], 'heightAt'>,
  grainMap: DataTexture,
) {
  const flow = { value: [0, 0, 0, 0] as [number, number, number, number] };
  const clock = { value: 0 };
  const uniforms = { grainMap: { value: grainMap }, flow, clock };
  const [great, ...small] = sandfalls;

  const columns = new Sheets();
  if (great) falling([mouth.x, -347, mouth.z], great.r, -391, columns, 0);
  // Off the lip all the way round, along the wall of the hole, and together under it.
  for (const [k, [inset, much]] of [[0.4, 1] as const, [3, 0.55] as const].entries())
    columns.turned(
      [mouth.x, mouth.z],
      [
        [LIP - 6.5, mouth.lip - 1.5 - inset, 0],
        [LIP - 9.5, mouth.lip - 5 - inset, 0.65 * much],
        [LIP - 15, mouth.throat + 1.5 - inset, 0.61 * much],
        [LIP - 22, mouth.throat - 0.8 - inset, 0.54 * much],
        [LIP - 30, mouth.throat - 2.8 - inset, 0.47 * much],
        [LIP - 42, mouth.throat - 4.6 - inset, 0.32 * much],
        [LIP - 58, mouth.throat - 5.6 - inset, 0.14 * much],
        [LIP - 68, mouth.throat - 5 - inset, 0],
      ],
      0.13 + k * 0.4,
      { sides: 44, tile: 5 },
    );
  const feet = small.map(({ at: [x, , z] }) => (z < -500 ? -422 : -419) + (x > 100 ? -1 : 0));
  small.forEach(({ at, r }, i) => {
    falling(at, r, feet[i] ?? -422, columns, i + 1);
  });
  const curtain = film({
    name: 'sounding-sand',
    head,
    points: sheet.points,
    move: sheet.move,
    uniforms,
    near: 11,
    shade: `
      ${lit}
      float seed = along.w * 0.37;
      float broad = texture2D(grainMap, vec2(along.x + seed, along.y * 0.031 - flow.x)).r;
      float fine = texture2D(grainMap, vec2(along.x * 2.0 + seed, along.y * 0.052 - flow.y)).g;
      // Close by, it comes apart into threads and grains.
      float close = 1.0 - smoothstep(6.0, 34.0, distance(at, cameraPosition));
      float grains = texture2D(grainMap, vec2(along.x * 5.0 - seed, along.y * 0.42 - 6.0 * flow.y)).g;
      float body = smoothstep(0.42, 0.8, 0.62 * broad + 0.5 * fine) * mix(1.0, 2.0 * smoothstep(0.4, 0.75, grains), 0.6 * close);
      // From far away it is one soft veil.
      body = mix(body, 0.4, 0.85 * smoothstep(20.0, 75.0, distance(at, cameraPosition)));
      float side = ${squarely};
      float much = along.z * (0.05 + 0.95 * body) * smoothstep(0.1, 0.8, side) * (0.46 + 0.28 * flow.w);
      return vec4(vec3(0.94, 0.90, 0.78) * light * (0.7 + 0.7 * mix(fine, 0.5, 1.0 - close)), much);`,
  });

  // Over the ground: towards the hole at the top, and away from where it lands at the foot.
  const ground = new Sheets()
    .ringed(
      [mouth.x, mouth.z],
      [
        [17.5, 0.6],
        [20, 1],
        [23, 1],
        [26, 0.95],
        [30, 0.85],
        [35, 0.65],
        [41, 0.35],
        [48, 0],
      ],
      0,
      { level: (x, z) => heightAt(x, z, -300), least: LIP - 16, over: 0.14, sides: 72 },
    )
    .ringed(
      [cone.x, cone.z],
      [
        [1, 0.8],
        [4, 1],
        [8, 1],
        [13, 0.9],
        [19, 0.75],
        [26, 0.55],
        [34, 0.3],
        [44, 0],
      ],
      1,
      { level: (x, z) => heightAt(x, z, -374), over: 0.14, sides: 72 },
    );
  const sliding = film({
    name: 'sounding-slide',
    head,
    points: sheet.points,
    move: sheet.move,
    uniforms,
    near: 1,
    shade: `
      ${lit}
      float way = along.w < 0.5 ? along.y * 0.034 + flow.z : along.y * 0.034 - flow.z;
      float broad = texture2D(grainMap, vec2(along.x, way)).r;
      float fine = texture2D(grainMap, vec2(along.x * 3.0 + 0.4, way * 2.0)).g;
      float body = smoothstep(0.45, 0.75, 0.6 * broad + 0.45 * fine);
      return vec4(vec3(0.98, 0.94, 0.80) * light * (0.8 + 0.7 * fine), 0.5 * along.z * body);`,
  });

  // Clumps on the way down, and the cloud that it makes where it lands.
  const roll = rolls(311);
  const puffs: { home: Vec3; own: [number, number, number, number] }[] = [];
  const falls = [
    { x: mouth.x, z: mouth.z, top: -330, foot: -387, r: 7.5, many: 150 },
    ...small.map(({ at: [x, y, z], r }, i) => ({
      x,
      z,
      top: y,
      foot: feet[i] ?? -422,
      r: r * 0.7,
      many: 26,
    })),
  ];
  for (const { x, z, top, foot, r, many } of falls)
    for (let i = 0; i < many; i++) {
      const cloud = i % 4 === 0;
      const a = roll() * 2 * PI,
        far = r * sqrt(roll());
      puffs.push({
        home: [x + far * cos(a), cloud ? foot - 0.6 : top, z + far * sin(a)],
        own: [
          roll(),
          cloud ? 1.6 + 0.35 * r * (0.5 + roll()) : 0.1 + 0.22 * roll() ** 2,
          cloud ? 1 : 0,
          cloud ? a : top - foot,
        ],
      });
    }
  const puff = film({
    name: 'sounding-dust',
    head: `
      varying vec4 look; // Across the square, how much there is, and a number of its own.
      uniform sampler2D grainMap;
      uniform vec4 flow;
      uniform float clock;`,
    points: swarming,
    move: `
      bool cloud = own.z > 0.5;
      float part = fract(own.x + clock / (cloud ? 12.0 : 8.0));
      vec3 middle = home;
      float size = own.y, faint = 1.0;
      if (cloud) {
        // It rolls outwards along the ground and thins out.
        middle += vec3(cos(own.w), 0.0, sin(own.w)) * 9.0 * part * (1.0 - 0.4 * part) * min(1.0, own.y / 3.0);
        middle.y += 0.4 * size - 3.5 * part;
        size *= 0.7 + 1.3 * part;
        faint = 0.34 * smoothstep(0.0, 0.12, part) * (1.0 - part) * (0.6 + 0.4 * flow.w);
      } else {
        middle.y -= own.w * (0.25 * part + 0.75 * part * part);
        middle.xz += 0.5 * vec2(sin(clock * 0.5236 + own.x * 40.0), cos(clock * 0.5236 + own.x * 71.0));
        size = sized(middle, size, faint);
        faint *= 0.75 * smoothstep(0.0, 0.05, part) * (1.0 - smoothstep(0.92, 1.0, part));
      }
      transformed = middle + face(position.xy * size * vec2(1.0, cloud ? 0.7 : 1.9));
      look = vec4(position.xy, faint, own.x + own.z);`,
    uniforms,
    near: 4,
    shade: `
      ${lit}
      float round_ = 1.0 - smoothstep(0.1, 1.0, length(look.xy));
      float torn = texture2D(grainMap, look.xy * 0.16 + look.w * 7.0).r;
      return vec4(vec3(0.92, 0.88, 0.76) * light, look.z * round_ * smoothstep(0.2, 0.75, torn + 0.35 * round_));`,
  });
  const meshes: Mesh[] = [
    columns.mesh('sounding-sand', curtain),
    ground.mesh('sounding-slide', sliding),
    swarm('sounding-dust', puff, puffs),
  ];
  let settled = false;
  return {
    meshes,
    update(dt: number, seconds: number, still: boolean) {
      settled ||= ground.lay();
      const pull = still ? 0.5 : draught(seconds);
      const pace = still ? 0.08 : 0.75 + 0.35 * pull;
      const [a, b, c] = flow.value;
      flow.value = [
        (a + dt * pace * 0.13) % 1,
        (b + dt * pace * 0.2) % 1,
        (c + dt * pace * 0.045) % 1,
        pull,
      ];
      if (!still) clock.value = (clock.value + dt) % ROUND;
    },
    dispose() {
      for (const { geometry } of meshes) geometry.dispose();
      for (const material of [curtain, sliding, puff]) material.dispose();
    },
  };
}

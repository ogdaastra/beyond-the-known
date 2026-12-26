import type { Mesh } from 'three';
import type { GameServices, Vec3 } from '../../contracts';
import { film, grain } from '../sounding/film';
import { rolls, sheet, Sheets, squarely, swarm, swarming } from '../sounding/shapes';
import { spills } from '../descent/plan';
import { courses } from './flow';
import { plumes, SPENT } from './plan';

const { asin, atan2, cos, hypot, max, min, PI, sin, sqrt } = Math;

/** Metres from which a stream and a column are drawn. The water has hidden them before that. */
const SEEN = { stream: 95, plume: 150 } as const;
/** Metres of a stream with its flecks in one shape, so that only what is close by is drawn. */
const PART = 64;
/** How much of the pattern goes by in a metre. */
const LONG = 0.0156;
/** Seconds after which everything here is back where it was. */
const ROUND = 512;
/** Metres that a fleck goes along with the water before it is lost to the eye. */
const DRIFT = 26;

const { head, points: rows, move } = sheet;
/** Light that the water here has of its own, so that nothing in it is ever brighter than the day. */
const light = `
  float depth = cameraPosition.y + seaEyeDepth - at.y;
  float away = distance(at, cameraPosition);
  vec3 sea = seaHue(depth) * seaHour(depth) + 0.5 * seaGlowOn(at, vec3(0.0), 1.0);
`;

/**
 * What can be seen of water that goes somewhere: threads that slide along it and flecks that are
 * carried by, and gas that climbs. All of it is moved by the graphics card.
 */
export function buildPassing({
  render,
}: {
  render: Pick<GameServices['render'], 'add' | 'remove'>;
}) {
  const grainMap = grain();
  const clock = { value: 0 };
  const uniforms = { grainMap: { value: grainMap }, clock };
  const parts: {
    readonly mesh: Mesh;
    /** Where it is, as points that are never far from any of it. */
    readonly line: readonly (readonly [x: number, y: number, z: number, ...rest: number[]])[];
    readonly seen: number;
  }[] = [];
  const roll = rolls(1201);

  // ---- Streams --------------------------------------------------------------------------------
  const threads = film({
    name: 'passing-threads',
    head: `${head}\nuniform sampler2D grainMap;\nuniform float clock;`,
    points: rows,
    move,
    uniforms,
    added: true,
    near: 7,
    shade: `
      ${light}
      // \`along.w\` is how far the water goes in a second, as a part of the pattern.
      vec2 q = vec2(along.x + 18.5 * along.w, along.y * ${String(LONG)} - clock * along.w);
      float bend_ = texture2D(grainMap, q * vec2(0.5, 1.0)).r;
      float fine = texture2D(grainMap, vec2(q.x * 3.0 + 0.3 * bend_, q.y)).g;
      float thread = smoothstep(0.52, 0.74, fine) * smoothstep(0.36, 0.62, bend_);
      float side = ${squarely};
      // From the outside it is a stream. For whoever is in it, there are the flecks, and a little of this.
      float out_ = mix(0.16, 1.0, smoothstep(6.0, 26.0, away));
      float much = along.z * smoothstep(0.05, 0.6, side) * thread * out_;
      return vec4(sea * 1.35, 0.62 * much);`,
  });
  const flecks = film({
    name: 'passing-flecks',
    head: `
      varying vec3 look; // Across it, along it, and how much of it there is.
      uniform float clock;`,
    points: swarming,
    move: `
      // \`own\` is where in its drift it is, how fast that goes, and which way.
      float part = fract(own.x + clock * own.y);
      vec3 way = vec3(cos(own.z) * cos(own.w), sin(own.w), sin(own.z) * cos(own.w));
      vec3 middle = home + way * (part - 0.5) * ${DRIFT.toFixed(1)};
      float faint;
      float thin = sized(middle, 0.008 + 0.014 * fract(own.x * 17.0), faint);
      vec3 across = normalize(cross(way, cameraPosition - middle));
      transformed = middle + across * position.x * thin + way * position.y * (0.12 + 0.3 * fract(own.x * 31.0));
      look = vec3(position.xy, max(0.12, faint) * smoothstep(0.0, 0.12, part) * (1.0 - smoothstep(0.88, 1.0, part)));`,
    uniforms,
    added: true,
    near: 1.2,
    shade: `
      ${light}
      float body = (1.0 - look.x * look.x) * (1.0 - look.y * look.y);
      return vec4(sea * 2.6 + 0.02, 0.8 * look.z * body);`,
  });
  for (const { stream, points } of courses) {
    const last = points.length - 1;
    const sheets = new Sheets();
    for (const share of [0.88, 0.62, 0.34]) {
      // Swiftest in the middle. Whole turns in one round, so that nothing jumps when it begins again.
      const pace = 0.72 * stream.pace * (1.1 - share * share);
      sheets.piped(
        points.map(({ at: [x, y, z, r] }, n): readonly [Vec3, number, number] => [
          [x, y, z],
          r * share,
          (stream.under ? 0.6 : 1) * min(1, n / 7, (last - n) / 7),
        ]),
        max(1, Math.round(pace * LONG * ROUND)) / ROUND,
        { sides: 18, tile: 7, steps: 1 },
      );
    }
    parts.push({
      mesh: sheets.mesh(`passing-${stream.id}`, threads),
      line: points.filter((_, n) => n % 4 === 0 || n === last).map(({ at }) => at),
      seen: SEEN.stream,
    });
    const each = Math.round(PART / 4);
    for (let i = 0; i < last; i += each) {
      const some = points.slice(i, i + each + 1);
      const own = some.flatMap(({ at: [x, y, z, r], pace }, n) => {
        const next = some[n + 1]?.at;
        if (!next) return [];
        const [dx, dy, dz] = [next[0] - x, next[1] - y, next[2] - z];
        const flat = hypot(dx, dz) || 1,
          long = hypot(flat, dy);
        return Array.from({ length: 9 }, () => {
          const [turn, far, on] = [2 * PI * roll(), 0.86 * r * sqrt(roll()), roll()];
          // Off to the side, and up: both square to the way that it goes.
          const [u, v] = [far * cos(turn), far * sin(turn)];
          const lean = dy / long;
          const speed = pace * (1 - (far / r) ** 2) + 0.4;
          return {
            home: [
              x + dx * on - (dz / flat) * u - (dx / flat) * lean * v,
              y + dy * on + (flat / long) * v,
              z + dz * on + (dx / flat) * u - (dz / flat) * lean * v,
            ] as const,
            own: [
              roll(),
              max(1, Math.round((speed / DRIFT) * ROUND)) / ROUND,
              atan2(dz, dx),
              asin(lean),
            ] as const,
          };
        });
      });
      parts.push({
        mesh: swarm(`passing-${stream.id}-flecks`, flecks, own),
        line: some.filter((_, n) => n % 4 === 0).map(({ at }) => at),
        seen: 45,
      });
    }
  }

  // ---- Gas ------------------------------------------------------------------------------------
  // Clouds of it, each turning over on its way up, and every cloud a great many bubbles.
  const clouds = film({
    name: 'passing-clouds',
    head: `
      varying vec4 look; // Across it, up it, how much of it there is, and metres from its middle to its edge.
      varying vec2 turned;
      uniform sampler2D grainMap;
      uniform float clock;
      vec3 chance(vec2 cell) {
        vec3 p = fract(cell.xyx * vec3(0.1031, 0.1030, 0.0973));
        p += dot(p, p.yzx + 33.33);
        return fract((p.xxy + p.yzz) * p.zyx);
      }
      // Bubbles side by side: a bright rim, and nothing in the middle.
      float beads(vec2 at, float much) {
        vec2 cell = floor(at), in_ = fract(at) - 0.5;
        vec3 own = chance(cell);
        float r = length(in_ - 0.5 * (own.xy - 0.5)) / (0.1 + 0.17 * own.z * own.z);
        return step(1.0 - much, own.x) * smoothstep(0.3, 0.85, r) * (1.0 - smoothstep(0.85, 1.0, r));
      }`,
    points: swarming,
    move: `
      // \`own\` is where in its climb it is, how wide the column is, which side of it, and how far up it goes.
      float climb = own.w;
      float part = fract(own.x + clock * floor(2.9 / climb * ${ROUND.toFixed(1)} + 1.0) / ${ROUND.toFixed(1)});
      float up = part * climb;
      float wide = own.y * (0.55 + 0.45 * clamp(up / 14.0, 0.0, 1.0)) + 0.012 * up;
      float chance_ = fract(own.z * 7.31);
      float turn = own.z + 0.5 * sin(up * 0.13 + own.x * 40.0);
      float size = wide * (0.42 + 0.34 * chance_);
      vec3 middle = home + vec3(0.0, up, 0.0);
      middle.xz += vec2(cos(turn), sin(turn)) * (wide - 0.8 * size) * sqrt(fract(own.z * 3.7));
      transformed = middle + face(position.xy * size * vec2(1.0, 1.25));
      float roll_ = own.z + (chance_ - 0.5) * up * 0.16;
      turned = mat2(cos(roll_), sin(roll_), -sin(roll_), cos(roll_)) * position.xy;
      look = vec4(position.xy, smoothstep(0.0, min(0.2, 5.0 / climb), part) * (1.0 - smoothstep(1.0 - min(0.2, 3.0 / climb), 1.0, part)), size);`,
    uniforms,
    near: 5,
    shade: `
      ${light}
      float r = length(look.xy);
      if (r > 1.0) return vec4(0.0);
      vec2 q = turned * look.w * 0.06 + look.w;
      float lumps = texture2D(grainMap, q).r;
      float fine = texture2D(grainMap, q * 2.7).g;
      // Billows: its edge is where the lumps are, and not a circle.
      float body = smoothstep(0.0, 0.5, 1.15 * (1.0 - r * r) + 0.9 * (lumps - 0.72) + 0.35 * (fine - 0.6));
      // The light comes down from above, so that each lump has a pale crown.
      float crown = 0.62 + 0.5 * look.y * (1.0 - 0.4 * r) + 1.1 * (lumps - 0.5) + 0.5 * (fine - 0.5);
      float close_ = 1.0 - smoothstep(7.0, 22.0, away);
      vec2 metres = turned * look.w;
      float seen = close_ > 0.0 ? close_ * (beads(metres * 7.0, 0.62) + 0.7 * beads(metres * 16.0 + 7.3, 0.6)) : 0.0;
      // Nothing else out there is as pale, so it is what the eye finds first.
      float carry = min(6.0, exp(0.75 * seaEyeLoss.g * away));
      vec3 silver = mix(sea, vec3(dot(sea, vec3(0.3333))), 0.3) * 1.8 + vec3(0.014, 0.024, 0.025);
      return vec4(silver * carry * (max(0.2, crown) + 1.1 * seen), min(1.0, body * look.z * (0.42 + 0.5 * seen)));`,
  });
  const bubbles = film({
    name: 'passing-bubbles',
    head: `
      varying vec3 look; // Across it, up it, and how much of it there is.
      uniform float clock;`,
    points: swarming,
    move: `
      // \`own\` is where in its climb it is, how large it is, which side of the column, and how far up it goes.
      float climb = own.w;
      float part = fract(own.x + clock * floor(3.4 / climb * ${ROUND.toFixed(1)} + 1.0) / ${ROUND.toFixed(1)});
      float up = part * climb;
      float turn = own.z + 0.35 * sin(up * 0.21 + own.x * 40.0) + 0.02 * up;
      // The same as \`wideAt\`, but for how far out in the column this one is.
      float broad = fract(own.y * 1000.0) * 10.0 * (0.55 + 0.45 * clamp(up / 14.0, 0.0, 1.0)) + 0.012 * up;
      vec3 middle = home + vec3(0.0, up, 0.0);
      middle.xz += vec2(cos(turn), sin(turn)) * broad * sqrt(fract(own.x * 23.0));
      float faint;
      float size = sized(middle, floor(own.y * 1000.0) / 1000.0 * (1.0 + 0.5 * part), faint);
      transformed = middle + face(position.xy * size * vec2(1.0, 0.8));
      look = vec3(position.xy, max(0.1, faint) * smoothstep(0.0, 0.03, part) * (1.0 - smoothstep(0.97, 1.0, part)));`,
    uniforms,
    near: 0.8,
    shade: `
      ${light}
      float r = length(look.xy);
      if (r > 1.0) return vec4(0.0);
      float rim = smoothstep(0.45, 0.95, r);
      float spark = 1.0 - smoothstep(0.05, 0.3, length(look.xy - vec2(-0.3, 0.42)));
      vec3 air = sea * (1.2 + 1.2 * rim * (0.6 + 0.4 * look.y) + 1.6 * spark) + vec3(0.02, 0.035, 0.036) * (0.4 + spark);
      return vec4(air, look.z * (0.12 + 0.6 * rim + 0.7 * spark) * (1.0 - smoothstep(0.92, 1.0, r)));`,
  });
  for (const [n, { at, r }] of [...plumes, ...spills].entries()) {
    const [x, foot, z] = at;
    const tall = -SPENT - foot;
    const count = Math.round(min(110, 9 + (3.4 * tall) / r));
    const billows = Array.from({ length: count }, (_, k) => ({
      home: at,
      own: [(k + 0.7 * roll()) / count, r, 2 * PI * roll(), tall] as const,
    }));
    // The more there is of it, the more of it is in large bubbles.
    const many = Math.round(min(900, 40 * r + tall * r * 1.1));
    const own = Array.from({ length: many }, () => ({
      home: at,
      own: [
        roll(),
        // Millimetres of size before the point, and tens of metres from the middle after it.
        (Math.round(12 + 70 * roll() ** 3) + min(0.99, (0.92 * r) / 10)) / 1000,
        roll() * 2 * PI,
        tall,
      ] as const,
    }));
    for (const mesh of [
      swarm(`passing-gas-${String(n)}`, clouds, billows),
      swarm(`passing-gas-${String(n)}-bubbles`, bubbles, own),
    ])
      parts.push({ mesh, line: [[x, 0, z]], seen: SEEN.plume });
  }

  for (const { mesh } of parts) {
    mesh.visible = false;
    mesh.userData['unreflected'] = true;
    render.add(mesh, 'world');
  }
  return {
    update(dt: number, still: boolean, [x, y, z]: Vec3) {
      if (!still) clock.value = (clock.value + dt) % ROUND;
      for (const { mesh, line, seen } of parts)
        // Out of the water nothing of it is to be seen.
        mesh.visible = y < 0.5 && line.some((at) => hypot(at[0] - x, at[2] - z) < seen);
    },
    dispose() {
      for (const { mesh } of parts) {
        render.remove(mesh);
        mesh.geometry.dispose();
      }
      for (const material of [threads, flecks, clouds, bubbles]) material.dispose();
      grainMap.dispose();
    },
  };
}

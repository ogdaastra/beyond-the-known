import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  LineSegments,
  Mesh,
  NormalBlending,
  Points,
  ShaderMaterial,
} from 'three';
import type { SkyService, Vec2, Vec3 } from '../../contracts';
import { updrafts } from './plan';

/** A place that the wind runs through, and which way it goes there. */
interface Lane {
  readonly min: Vec3;
  readonly max: Vec3;
  readonly way: Vec2;
  /** Metres a second at the height of a gust. */
  readonly push: number;
}
export const lanes: readonly Lane[] = [
  // Straight across the bridge.
  { min: [130, 20, 17], max: [177, 31, 31], way: [0.12, 0.99], push: 2.3 },
  // Between the rows of fins.
  { min: [178, 23, 20], max: [262, 40, 36], way: [1, 0.05], push: 2.7 },
  { min: [208, 23, 71], max: [252, 38, 81], way: [1, -0.05], push: 2.2 },
  { min: [177, 23, 94], max: [252, 38, 102], way: [1, 0.08], push: 2.5 },
  { min: [177, 23, 118], max: [254, 38, 134], way: [0.98, 0.2], push: 2.2 },
  // Over the top of the archive, and along the crest.
  { min: [214, 33, 163], max: [318, 46, 232], way: [0.9, 0.44], push: 1.6 },
  { min: [274, 67, 50], max: [330, 100, 107], way: [0.84, 0.54], push: 1.9 },
  { min: [330, 88, 26], max: [360, 125, 70], way: [0.78, 0.62], push: 2.9 },
];
/** Seconds from one gust to the next, and how far apart they are as they travel. */
const EVERY = 8.5;
const APART = 96;

const gustAt = (along: number, seconds: number) =>
  Math.max(0, Math.sin((seconds / EVERY - along / APART) * 2 * Math.PI)) ** 1.6;

/** What the wind does to somebody standing here in the open, in metres a second on XZ. */
export function cityWind([x, y, z]: Vec3, seconds: number, gale = 0.3): Vec2 | null {
  for (const { min, max, way, push } of lanes) {
    if (x < min[0] || x > max[0] || y < min[1] - 1 || y > max[1] || z < min[2] || z > max[2])
      continue;
    const force = gustAt(x * way[0] + z * way[1], seconds) * push * (0.75 + 0.6 * gale);
    return force < 0.08 ? null : [way[0] * force, way[1] * force];
  }
  return null;
}

const chance = (n: number) => {
  const s = Math.sin(n * 57.31 + 1.7) * 43758.5453;
  return s - Math.floor(s);
};

/** Motes that show where warm air is rising. */
function warmth() {
  const each = 170;
  const total = each * updrafts.length;
  const seeds = new Float32Array(total * 3);
  const column = new Float32Array(total * 4);
  const span = new Float32Array(total);
  updrafts.forEach(({ at, radius, from, to }, k) => {
    for (let i = 0; i < each; i++) {
      const n = k * each + i;
      for (let a = 0; a < 3; a++) seeds[n * 3 + a] = chance(n * 3 + a);
      column.set([at[0], from, at[1], radius], n * 4);
      span[n] = to - from;
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(seeds, 3));
  geometry.setAttribute('column', new BufferAttribute(column, 4));
  geometry.setAttribute('span', new BufferAttribute(span, 1));
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { seconds: { value: 0 }, light: { value: 1 } },
    vertexShader: `
      attribute vec4 column;
      attribute float span;
      uniform float seconds;
      varying float shown;
      void main() {
        float climb = fract(position.y + seconds * (0.024 + 0.02 * position.x));
        float turn = 6.2832 * position.z + seconds * 0.22 + climb * 5.0;
        float away = column.w * 0.8 * sqrt(position.x) * (1.0 + climb * 0.6);
        vec3 p = column.xyz + vec3(cos(turn) * away, 1.0 + climb * span, sin(turn) * away);
        shown = smoothstep(0.0, 0.1, climb) * smoothstep(1.0, 0.55, climb);
        vec4 seen = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * seen;
        gl_PointSize = clamp(46.0 / -seen.z, 1.0, 5.0);
      }`,
    fragmentShader: `
      uniform float light;
      varying float shown;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        gl_FragColor = vec4(vec3(1.0, 0.86, 0.7) * light, shown * smoothstep(0.5, 0.1, d) * 0.55);
      }`,
  });
  const points = new Points(geometry, material);
  points.name = 'city-warm-air';
  points.userData['aloft'] = true;
  points.frustumCulled = false;
  return points;
}

/** Dust drawn out into threads, seen only where a gust is passing. */
function threads() {
  const each = 90;
  const total = lanes.length * each * 2;
  const seeds = new Float32Array(total * 4);
  const low = new Float32Array(total * 3);
  const size = new Float32Array(total * 3);
  const way = new Float32Array(total * 2);
  let n = 0;
  for (const lane of lanes)
    for (let i = 0; i < each; i++) {
      const seed = [chance(n + 0.1), chance(n + 0.4) ** 1.7, chance(n + 0.7)] as const;
      for (const end of [0, 1]) {
        seeds.set([...seed, end], n * 4);
        low.set(lane.min, n * 3);
        size.set(
          lane.max.map((v, a) => v - (lane.min[a] ?? 0)),
          n * 3,
        );
        way.set(lane.way, n * 2);
        n++;
      }
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(low, 3));
  geometry.setAttribute('seed', new BufferAttribute(seeds, 4));
  geometry.setAttribute('size', new BufferAttribute(size, 3));
  geometry.setAttribute('way', new BufferAttribute(way, 2));
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { seconds: { value: 0 }, light: { value: 1 }, gale: { value: 0.3 } },
    vertexShader: `
      attribute vec4 seed;
      attribute vec3 size;
      attribute vec2 way;
      uniform float seconds;
      uniform float gale;
      varying float shown;
      void main() {
        vec3 p = position + seed.xyz * size;
        vec2 run = way * mod(seconds * (9.0 + 6.0 * seed.y) + seed.x * 300.0, 34.0);
        p.xz = position.xz + mod(p.xz - position.xz + run, size.xz);
        p.y += 0.25 * sin(seconds * 1.7 + seed.x * 40.0);
        float along = dot(p.xz, way);
        float gust = pow(max(0.0, sin((seconds / ${EVERY.toFixed(1)} - along / ${APART.toFixed(1)}) * 6.2832)), 1.6);
        shown = gust * (0.16 + 0.34 * gale) * (0.4 + 0.6 * seed.w);
        p.xz -= way * (1.0 - seed.w) * (1.2 + 2.6 * seed.z);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `
      uniform float light;
      varying float shown;
      void main() {
        gl_FragColor = vec4(vec3(0.93, 0.88, 0.96) * light, shown);
      }`,
  });
  const lines = new LineSegments(geometry, material);
  lines.name = 'city-wind';
  lines.userData['aloft'] = true;
  lines.frustumCulled = false;
  return lines;
}

/** Banks of mist that lie in the gorge and over the lagoon. */
function mist() {
  const beds: readonly (readonly [number, number, number, number, number])[] = [
    [152, 2.4, 30, 26, 62],
    [152, 5.2, 20, 24, 56],
    [152, 8.6, 34, 23, 48],
    [190, 1.8, 206, 62, 46],
    [196, 3.6, 214, 56, 38],
    [338, 2.2, 236, 34, 18],
  ];
  const p: number[] = [];
  const uv: number[] = [];
  for (const [x, y, z, a, b] of beds)
    for (const [u, v] of [
      [-1, -1],
      [-1, 1],
      [1, 1],
      [-1, -1],
      [1, 1],
      [1, -1],
    ] as const) {
      p.push(x + u * a, y, z + v * b);
      uv.push(u, v);
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: NormalBlending,
    uniforms: {
      seconds: { value: 0 },
      thick: { value: 0.3 },
      colour: { value: new Color(0xd9cde8) },
    },
    vertexShader: `
      varying vec2 edge;
      varying vec3 at;
      void main() {
        edge = uv;
        at = position;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float seconds;
      uniform float thick;
      uniform vec3 colour;
      varying vec2 edge;
      varying vec3 at;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float soft(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      void main() {
        vec2 p = at.xz * 0.06 + vec2(seconds * 0.02, seconds * 0.05 + at.y);
        float n = 0.6 * soft(p) + 0.4 * soft(p * 2.7 - seconds * 0.03);
        float rim = smoothstep(1.0, 0.55, abs(edge.x)) * smoothstep(1.0, 0.55, abs(edge.y));
        float near = smoothstep(2.0, 18.0, distance(cameraPosition, at));
        gl_FragColor = vec4(colour, thick * rim * near * smoothstep(0.25, 0.85, n));
      }`,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'city-mist';
  mesh.userData['aloft'] = true;
  mesh.renderOrder = 3;
  return mesh;
}

const noon = new Color(0xe6daf0);
const dusk = new Color(0x2b2a46);

/** What the air does here: warm columns, gusts between the fins, mist on the water. */
export function buildAir() {
  const group = new Group();
  group.name = 'city-air';
  const motes = warmth();
  const dust = threads();
  const banks = mist();
  group.add(motes, dust, banks);
  const set = (material: ShaderMaterial, name: string, value: number) => {
    const uniform = material.uniforms[name];
    if (uniform) uniform.value = value;
  };
  return {
    group,
    update(seconds: number, still: boolean, sky?: SkyService) {
      const day = sky?.daylight ?? 1;
      const gale = sky?.wind ?? 0.3;
      if (!still)
        for (const material of [motes.material, dust.material, banks.material])
          set(material, 'seconds', seconds);
      set(motes.material, 'light', 0.4 + 0.7 * (1 - day));
      set(dust.material, 'light', 0.18 + 0.82 * day);
      set(dust.material, 'gale', gale);
      dust.visible = !still;
      set(banks.material, 'thick', 0.16 + 0.5 * (sky?.mist ?? 0) + 0.12 * (1 - day));
      const colour = banks.material.uniforms['colour'];
      if (colour) (colour.value as Color).lerpColors(dusk, noon, day);
    },
    dispose() {
      for (const { geometry, material } of [motes, dust, banks]) {
        geometry.dispose();
        material.dispose();
      }
    },
  };
}

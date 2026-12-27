import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
  type IUniform,
} from 'three';
import { audioCueId, type SkyService, type Vec2, type Vec3 } from '../../contracts';
import { cityWind } from './air';
import { hitbox } from '../../core/hitbox';
import type { CityServices } from './mason';
import { BEAT } from './pools';

type Triple = readonly [number, number, number];

const chance = (n: number) => {
  const s = Math.sin(n * 41.37 + 2.3) * 43758.5453;
  return s - Math.floor(s);
};
const smooth = (v: number, low: number, high: number) => {
  const t = Math.min(1, Math.max(0, (v - low) / (high - low)));
  return t * t * (3 - 2 * t);
};

/** One that grows here: where, and how large it is as a share of the largest. */
type Rooted = readonly [x: number, z: number, size: number];

/**
 * A stand of plants round one spot. A few came up first and are large. The rest are their young, so
 * they are smaller and crowd round them, and each keeps as much room as it needs.
 */
function stand(count: number, radius: number, room: number, seed: number): readonly Rooted[] {
  const grown: Rooted[] = [];
  const first = Math.max(2, Math.round(count / 6));
  for (let n = 0; grown.length < count && n < count * 60; n++) {
    const [a, b, c] = [1, 2, 3].map((k) => chance(seed + n * 3.17 + k * 0.713));
    const parent = grown.length < first ? null : grown[Math.floor((b ?? 0) * grown.length)];
    const size = parent
      ? Math.max(0.42, parent[2] * (0.62 + 0.36 * (c ?? 0)))
      : 0.86 + 0.14 * (c ?? 0);
    const turn = (a ?? 0) * Math.PI * 2;
    // They have more room as it gets harder to find a place.
    const wide = parent
      ? room * (parent[2] + size) * (1.02 + 0.9 * chance(seed + n * 1.31)) * (1 + n / (count * 12))
      : radius * 0.8 * Math.sqrt(b ?? 0);
    const x = (parent?.[0] ?? 0) + Math.sin(turn) * wide;
    const z = (parent?.[1] ?? 0) + Math.cos(turn) * wide;
    if (Math.hypot(x, z) > radius) continue;
    if (grown.some(([gx, gz, of]) => Math.hypot(gx - x, gz - z) < room * (of + size))) continue;
    grown.push([x, z, size]);
  }
  return grown;
}

const cupStands: readonly Rooted[] = (
  [
    [340, 186.6, 13],
    [343.6, 183.4, 10],
    [336.2, 184.2, 7],
  ] as const
).flatMap(([x, z, count], i) =>
  stand(count, 1.9, 0.29, i * 7.7 + 1).map(([px, pz, size]): Rooted => [x + px, z + pz, size]),
);
/** Where the lidded cups stand. Whatever grazes there keeps clear of them. */
export const cupPlaces: readonly Vec2[] = cupStands.map(([x, z]) => [x, z]);

/** Shapes made of rings and strips, with a colour, a light and three numbers at every point. */
class Growth {
  private readonly at: number[] = [];
  private readonly rgb: number[] = [];
  private readonly part: number[] = [];
  private readonly faces: number[] = [];
  private readonly tint = new Color();

  point(p: Triple, colour: number, glow = 0, part: Triple = [0, 0, 0]): number {
    this.at.push(...p);
    this.tint.setHex(colour);
    this.rgb.push(this.tint.r, this.tint.g, this.tint.b);
    this.part.push(glow, ...part);
    return this.at.length / 3 - 1;
  }

  /** Rows of points, joined to the row before. `round` joins the last of each to its first. */
  rows(rows: readonly (readonly number[])[], round = false) {
    for (let j = 1; j < rows.length; j++) {
      const a = rows[j - 1] ?? [];
      const b = rows[j] ?? [];
      const count = round ? a.length : a.length - 1;
      for (let i = 0; i < count; i++) {
        const k = (i + 1) % a.length;
        const [p = 0, q = 0, r = 0, s = 0] = [a[i], a[k], b[k], b[i]];
        this.faces.push(p, q, r, p, r, s);
      }
    }
    return this;
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.at), 3));
    geometry.setAttribute('color', new BufferAttribute(new Float32Array(this.rgb), 3));
    geometry.setAttribute('part', new BufferAttribute(new Float32Array(this.part), 4));
    geometry.setIndex(this.faces);
    geometry.computeVertexNormals();
    return geometry;
  }
}

/** A stiff reed as tall as a person, open down one side. `part.y` is how high up it is. */
function reed(): BufferGeometry {
  const growth = new Growth();
  const rows: number[][] = [];
  const sides = 9;
  for (let n = 0; n <= 12; n++) {
    const t = n / 12;
    const y = n ? -0.1 + 1.85 * t : -0.35;
    const half = 0.036 * (1 - 0.55 * t) + 0.012 * Math.exp(-(((t - 0.42) / 0.05) ** 2));
    // Below the first knot it is whole. Above it, a slit that widens towards the lip.
    const gap = t < 0.42 ? 0.02 : 0.35 + 0.5 * (t - 0.42);
    rows.push(
      Array.from({ length: sides + 1 }, (_, i) => {
        const a = gap + (i / sides) * (Math.PI * 2 - 2 * gap);
        const lip = (i === 0 || i === sides) && t > 0.42;
        return growth.point(
          [Math.sin(a) * half, y, Math.cos(a) * half],
          lip ? 0xd9b98f : t > 0.94 ? 0xc79a78 : n % 3 ? 0x8d8c97 : 0x74727f,
          0,
          [t, 0, 0],
        );
      }),
    );
  }
  return growth.rows(rows).build();
}

const CUP = 0.4;
const RIM = 0.19;
const LIDS = 5;

/** A thick-walled cup under five overlapping lids. `part` is how far along a lid, its turn, and 1 for a lid. */
function cup(): BufferGeometry {
  const growth = new Growth();
  const sides = 20;
  const wall: readonly (readonly [r: number, y: number, tint: number, glow: number])[] = [
    // A wide foot, half in the ground, that runs out into roots.
    [0.25, -0.09, 0x2c2430, 0],
    [0.19, -0.015, 0x352b38, 0],
    [0.125, 0.045, 0x4a3d4e, 0],
    [0.128, 0.08, 0x54465a, 0],
    [0.185, 0.14, 0x6d5766, 0],
    [0.215, 0.24, 0x866672, 0],
    [0.2, 0.35, 0x9c7470, 0.03],
    [RIM + 0.005, CUP, 0xc58f74, 0.08],
    [RIM - 0.045, CUP - 0.01, 0xe6b083, 0.4],
    [RIM - 0.05, 0.3, 0xe0a068, 0.8],
    [0.1, 0.27, 0xffd79c, 1.7],
    [0.001, 0.275, 0xfff0c8, 2.2],
  ];
  growth.rows(
    wall.map(([r, y, tint, glow]) =>
      Array.from({ length: sides }, (_, i) => {
        const a = -(i / sides) * Math.PI * 2;
        const rib =
          y < 0.03
            ? 1 + 0.2 * Math.cos(a * 5 + 0.4) + 0.12 * Math.cos(a * 3 + 2)
            : y < CUP - 0.02 && y > 0.05 && r > 0.18
              ? 1 + 0.045 * Math.cos(a * 10)
              : 1;
        return growth.point([Math.sin(a) * r * rib, y, Math.cos(a) * r * rib], tint, glow);
      }),
    ),
    true,
  );
  for (let i = 0; i < LIDS; i++) {
    const turn = (i / LIDS) * Math.PI * 2;
    const rows: number[][] = [];
    for (let n = 0; n <= 5; n++) {
      const t = n / 5;
      const r = (RIM + 0.012) * (1 - t * 1.08);
      const wide = ((Math.PI * 1.36) / LIDS) * (1 - 0.25 * t);
      rows.push(
        Array.from({ length: 6 }, (_, k) => {
          const a = turn + (k / 5 - 0.5) * 2 * wide * 0.5;
          const y = CUP + 0.015 + 0.075 * Math.sin(t * Math.PI * 0.5) + 0.004 * i;
          return growth.point(
            [Math.sin(a) * r, y, Math.cos(a) * r],
            k === 0 || k === 5 || n === 5 ? 0xb9866c : 0x5d4b5f,
            0,
            [Math.max(0.01, t), turn, 1],
          );
        }),
      );
    }
    growth.rows(rows);
  }
  return growth.build();
}

/** A hanging lock of fine roots, a metre long and ending at nothing. `part.x` is how far down. */
function lock(): BufferGeometry {
  const growth = new Growth();
  for (let i = 0; i < 9; i++) {
    const x = (chance(i) - 0.5) * 0.34;
    const z = (chance(i + 40) - 0.5) * 0.1;
    const long = 0.72 + 0.28 * chance(i + 80);
    const rows: number[][] = [];
    for (let n = 0; n <= 8; n++) {
      const t = n / 8;
      const half = 0.011 * (1 - 0.7 * t) + 0.003;
      const y = -t * long;
      const by = 0.03 * Math.sin(i * 1.7 + t * 5);
      rows.push(
        [0, 1, 2].map((k) => {
          const a = (k / 3) * Math.PI * 2;
          return growth.point(
            [x + by + Math.cos(a) * half, y, z + Math.sin(a) * half],
            t > 0.9 ? 0xffe6cf : t < 0.12 ? 0x8f7f88 : 0xd8cbd2,
            t > 0.86 ? 0.9 : 0.05,
            [t, i, 0],
          );
        }),
      );
    }
    growth.rows(rows, true);
  }
  return growth.build();
}

/** Four clear ribbons from one foot. `part.x` is how high up. */
function ribbons(): BufferGeometry {
  const growth = new Growth();
  for (let i = 0; i < 4; i++) {
    const turn = i * 1.7;
    const tall = 1.7 + 1.5 * chance(i + 5);
    const rows: number[][] = [];
    for (let n = 0; n <= 14; n++) {
      const t = n / 14;
      const half = 0.075 * Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.9)) + 0.004;
      const a = turn + t * 1.4;
      const out = 0.06 + 0.22 * t;
      rows.push(
        [-1, 0, 1].map((k) =>
          growth.point(
            [
              Math.sin(turn) * out + Math.cos(a) * half * k,
              -0.08 + t * tall,
              Math.cos(turn) * out - Math.sin(a) * half * k,
            ],
            k ? 0xeafff8 : 0xbfe6e2,
            k ? 0.16 : 0.03,
            [t, i, 0],
          ),
        ),
      );
    }
    growth.rows(rows);
  }
  return growth.build();
}

/** Tiny fliers round an open cup. */
function flies(): BufferGeometry {
  const growth = new Growth();
  for (let i = 0; i < 7; i++) {
    const s = 0.013;
    const row = (y: number) =>
      [-1, 1].map((k) => growth.point([k * s, y * s, 0], 0xfff0c0, 2.4, [i, chance(i), 0]));
    growth.rows([row(-1), row(1)]);
  }
  return growth.build();
}

interface Kind {
  readonly name: string;
  readonly shape: () => BufferGeometry;
  readonly most: number;
  readonly uniforms: Record<string, IUniform<number | Vector3>>;
  /** Vertex code after `transformed` is known. `own` is the plant's own number. */
  readonly move: string;
  readonly clear?: boolean;
  readonly glow: number;
  /** What the journal calls it, and a box round one of them: its middle, and half its sizes. */
  readonly find?: { readonly id: string; readonly middle: number; readonly half: Vec3 };
}

function plant({ render, physics }: CityServices, kind: Kind) {
  const boxes: (() => void)[] = [];
  const geometry = kind.shape();
  const own = new InstancedBufferAttribute(new Float32Array(kind.most * 2), 2);
  geometry.setAttribute('own', own);
  const material = new MeshStandardMaterial({
    vertexColors: true,
    roughness: kind.clear ? 0.12 : 0.72,
    metalness: 0,
    side: DoubleSide,
    transparent: !!kind.clear,
    depthWrite: !kind.clear,
  });
  const mesh = new InstancedMesh(geometry, material, kind.most);
  mesh.name = `city-${kind.name}`;
  mesh.count = 0;
  mesh.visible = false;
  mesh.frustumCulled = false;
  render.add(mesh, 'world');
  // The renderer has put fog and sea light on it by now. Keep those.
  const base = material.onBeforeCompile.bind(material);
  const tint = { value: new Color(kind.glow) };
  material.onBeforeCompile = (shader, renderer) => {
    base(shader, renderer);
    Object.assign(shader.uniforms, kind.uniforms, { plantGlow: tint });
    const names = Object.entries(kind.uniforms)
      .map(
        ([name, { value }]) => `uniform ${typeof value === 'number' ? 'float' : 'vec3'} ${name};`,
      )
      .join('\n');
    shader.vertexShader =
      `attribute vec4 part;\nattribute vec2 own;\nvarying float plantShine;\n${names}\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\nplantShine = part.x;\n${kind.move}`,
      );
    shader.fragmentShader =
      'varying float plantShine;\nuniform vec3 plantGlow;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `#include <opaque_fragment>
        ${
          kind.clear
            ? `float plantRim = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.0);
        gl_FragColor.a = 0.1 + 0.4 * plantRim + 0.5 * plantShine;`
            : ''
        }
        gl_FragColor.rgb += plantGlow * plantShine;`,
      );
  };
  material.customProgramCacheKey = () => `city-plant-${kind.name}`;
  material.needsUpdate = true;
  const put = new Matrix4();
  const turned = new Quaternion();
  const leant = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const side = new Vector3();
  return {
    mesh,
    /** `lean` is in radians, to a side that is its own. */
    add(at: Vec3, turn: number, size: Vec3, seed: number, lean = 0) {
      const i = mesh.count;
      if (i >= kind.most) return;
      turned.setFromAxisAngle(up, turn);
      side.set(Math.sin(seed * 5.1), 0, Math.cos(seed * 5.1));
      turned.premultiply(leant.setFromAxisAngle(side, lean));
      put.compose(new Vector3(...at), turned, new Vector3(...size));
      mesh.setMatrixAt(i, put);
      own.setXY(i, seed, turn);
      own.needsUpdate = true;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.count = i + 1;
      mesh.visible = true;
      if (!kind.find) return;
      const { id, middle, half } = kind.find;
      const [x, y, z] = at;
      const [w, h, d] = size;
      const round: Vec3 = [half[0] * w, half[1] * h, half[2] * d];
      boxes.push(hitbox(physics, id, [x, y + middle * h, z], round, turn));
    },
    dispose() {
      for (const drop of boxes) drop();
      render.remove(mesh);
      geometry.dispose();
      material.dispose();
      mesh.dispose();
    },
  };
}

/** Beds of reeds along the ledge, seen from above. */
const reedBeds: readonly (readonly [x: number, z: number, radius: number, count: number])[] = [
  [300.4, 91.6, 1.7, 34],
  [304, 90.6, 1.5, 24],
  [296.6, 90.2, 1.5, 24],
  [307.6, 91.8, 1.3, 18],
];
const weedBeds: readonly (readonly [x: number, z: number, radius: number, count: number])[] = [
  [178, 208, 4.5, 34],
  [184.5, 213.5, 3.4, 18],
  [171, 202, 3.4, 18],
  [196, 219, 3.6, 18],
];
/** Lines of joints in the vault over the quay, from end to end. */
const joints: readonly (readonly [from: Vec2, to: Vec2, count: number])[] = [
  [[219, 141], [227, 141], 26],
  [[221.5, 145.6], [227.4, 145.6], 20],
  [[224.6, 138.6], [224.6, 150.5], 34],
  [[236.8, 139.4], [241, 139.4], 14],
];

/** What grows in the city and nowhere else. */
export function buildPlants(services: CityServices) {
  const { physics, world, bus } = services;
  const seconds = { value: 0 };
  const wind = { value: new Vector3() };
  const open = { value: 0 };
  const drawn = { value: 0 };
  const reeds = plant(services, {
    name: 'reeds',
    find: { id: 'city_wind_harps', middle: 0.9, half: [0.2, 0.95, 0.2] },
    shape: reed,
    most: 110,
    glow: 0x000000,
    uniforms: { seconds, wind },
    move: `
      // The open side comes round to face the wind, and the whole stem hums.
      float force = length(wind.xz);
      float turnTo = (force > 0.05 ? atan(-wind.x, -wind.z) : 0.6) + 0.25 * sin(own.x * 9.0) - own.y;
      float c = cos(turnTo), s = sin(turnTo);
      transformed.xz = mat2(c, -s, s, c) * transformed.xz;
      float high = part.y * part.y;
      vec2 lean = wind.xz * (0.035 + 0.012 * sin(own.x * 7.0)) * high
        + 0.006 * high * force * vec2(sin(seconds * 47.0 + own.x * 5.0), cos(seconds * 41.0 + own.x * 3.0));
      float oc = cos(own.y), os = sin(own.y);
      transformed.xz += mat2(oc, os, -os, oc) * lean;`,
  });
  const cups = plant(services, {
    name: 'cups',
    find: { id: 'city_lantern_cups', middle: 0.24, half: [0.3, 0.3, 0.3] },
    shape: cup,
    most: cupPlaces.length,
    glow: 0xffa24a,
    uniforms: { open, seconds },
    move: `
      float mine = clamp(open * 1.5 - 0.5 * fract(own.x * 0.37), 0.0, 1.0);
      mine = mine * mine * (3.0 - 2.0 * mine);
      if (part.w > 0.5) {
        // Each lid is hinged on the rim, and swings up and out.
        vec2 outward = vec2(sin(part.z), cos(part.z));
        float along = dot(transformed.xz, outward) - ${(RIM + 0.01).toFixed(3)};
        float high = transformed.y - ${CUP.toFixed(3)};
        float a = mine * (1.9 + 0.12 * sin(own.x * 3.0 + part.z));
        vec2 side = transformed.xz - outward * dot(transformed.xz, outward);
        float goes = along * cos(a) + high * sin(a);
        transformed.y = ${CUP.toFixed(3)} + high * cos(a) - along * sin(a);
        transformed.xz = side + outward * (goes + ${(RIM + 0.01).toFixed(3)});
      }
      plantShine *= 0.03 + mine * (0.92 + 0.08 * sin(seconds * 1.3 + own.x * 2.0));`,
  });
  const midges = plant(services, {
    name: 'midges',
    shape: flies,
    most: cupPlaces.length,
    glow: 0xffc070,
    uniforms: { open, seconds },
    move: `
      float t = seconds * (0.9 + 0.8 * part.z) + own.x * 4.0 + part.y * 2.4;
      transformed *= step(0.6, open);
      transformed += vec3(sin(t * 1.3) * (0.2 + 0.12 * sin(t * 0.7)), 0.55 + 0.13 * sin(t * 2.1 + part.y),
        cos(t * 1.1) * (0.2 + 0.12 * cos(t * 0.9)));`,
  });
  const roots = plant(services, {
    name: 'roots',
    find: { id: 'city_root_curtains', middle: -0.5, half: [0.26, 0.52, 0.18] },
    shape: lock,
    most: 100,
    glow: 0xffcfa4,
    uniforms: { seconds, drawn },
    move: `
      float down = part.y;
      transformed.y *= 1.0 - 0.055 * drawn;
      transformed.x += 0.05 * down * down * sin(seconds * 0.4 + own.x + part.z);
      transformed.z += 0.04 * down * down * cos(seconds * 0.33 + own.x * 1.7);
      plantShine *= 0.35 + 1.4 * drawn;`,
  });
  const weed = plant(services, {
    name: 'glass-weed',
    find: { id: 'city_glass_weed', middle: 1.4, half: [0.4, 1.5, 0.4] },
    shape: ribbons,
    most: 90,
    glow: 0xbff5ea,
    clear: true,
    uniforms: { seconds },
    move: `
      float bend = part.y * part.y;
      transformed.x += 0.38 * bend * sin(seconds * 0.5 + own.x + part.y * 1.6);
      transformed.z += 0.3 * bend * cos(seconds * 0.42 + own.x * 1.3 + part.y * 1.2 + part.z);`,
  });
  const down = (x: number, y: number, z: number, far: number) =>
    physics.raycast([x, y, z], [0, -1, 0], far, ['static', 'terrain']);

  // Every patch waits for the ground under it.
  interface Patch {
    readonly at: Vec3;
    readonly grow: () => boolean;
  }
  const bed =
    (kind: typeof reeds, [x, z, radius, count]: (typeof reedBeds)[number], from: number) =>
    (): boolean => {
      if (!down(x, from, z, 30)) return false;
      const room = (0.36 * radius) / Math.sqrt(count);
      for (const [i, [ox, oz, share]] of stand(count, radius, room, x + z).entries()) {
        const [px, pz] = [x + ox, z + oz];
        const hit = down(px, from, pz, 30);
        if (!hit || hit.normal[1] < 0.6) continue;
        const size = 0.6 + 0.6 * share;
        const wide = kind === weed ? 1 : 0.9 + 0.3 * chance(i * 3 + z);
        kind.add([px, hit.point[1], pz], chance(i * 7) * 6.283, [wide, size, wide], i + x);
      }
      return true;
    };
  const patches: Patch[] = [
    ...reedBeds.map((one): Patch => ({
      at: [one[0], 70, one[1]],
      grow: bed(reeds, one, 84),
    })),
    ...weedBeds.map((one): Patch => ({
      at: [one[0], -8, one[1]],
      grow: bed(weed, one, -1.5),
    })),
    {
      at: [340, 22, 186],
      grow: () => {
        if (!down(340, 28, 186, 12)) return false;
        cupStands.forEach(([x, z, share], i) => {
          const hit = down(x, 28, z, 12);
          if (!hit) return;
          const size = 1.3 * share;
          const tall = size * (0.88 + 0.26 * chance(i * 1.9));
          const at: Vec3 = [x, hit.point[1], z];
          cups.add(
            at,
            chance(i) * 6.283,
            [size, tall, size],
            i + 0.4,
            0.05 + 0.13 * chance(i * 3.3),
          );
          midges.add(at, 0, [size, size, size], i + 0.4);
        });
        return true;
      },
    },
    {
      at: [226, 4, 143],
      grow: () => {
        let hung = 0;
        joints.forEach(([[ax, az], [bx, bz], count], j) => {
          for (let i = 0; i < count; i++) {
            const t = (i + 0.3 + 0.4 * chance(i + j * 50)) / count;
            const x = ax + (bx - ax) * t;
            const z = az + (bz - az) * t;
            const over = physics.raycast([x, 3, z], [0, 1, 0], 12, ['static', 'terrain']);
            if (!over || over.normal[1] > -0.5) continue;
            const under = down(x, 3, z, 14);
            const water = world.sampleWater([x, 0.4, z]).surfaceY ?? 0;
            const foot = Math.max(water, under?.point[1] ?? water);
            const room = over.point[1] - foot - 0.12;
            // Over the walk they are kept above head height by whoever passes.
            const walk = foot > water + 0.3;
            const long = Math.min(room - (walk ? 2.1 : 0), 6.6) * (0.78 + 0.22 * chance(i * 3 + j));
            if (long < 0.5) continue;
            const turn = az === bz ? 0 : Math.PI / 2;
            roots.add([x, over.point[1] + 0.03, z], turn, [1.1, long, 1.1], i + j * 9);
            hung++;
          }
        });
        return hung > 0;
      },
    },
  ];
  const waiting = [...patches];
  let look = 0;
  let sounding = false;
  let mean = 0;
  return {
    update(dt: number, now: number, still: boolean, eye: Vec3, sky?: SkyService) {
      if (!still) seconds.value = now;
      look -= dt;
      if (look <= 0 && waiting.length) {
        look = 0.5;
        for (let i = waiting.length - 1; i >= 0; i--) {
          const one = waiting[i];
          if (!one || Math.hypot(one.at[0] - eye[0], one.at[2] - eye[2]) > 110) continue;
          if (world.heightAt(one.at[0], one.at[2]) !== null && one.grow()) waiting.splice(i, 1);
        }
      }
      const push = cityWind([300, 72, 92], now, sky?.wind);
      const [wx, wz] = push ?? [0, 0];
      mean += (Math.hypot(wx, wz) - mean) * Math.min(1, dt * 3);
      const ease = Math.min(1, dt * 2);
      wind.value.x += (wx * (still ? 0.3 : 1) - wind.value.x) * ease;
      wind.value.z += (wz * (still ? 0.3 : 1) - wind.value.z) * ease;
      const near = Math.hypot(300 - eye[0], 72 - eye[1], 92 - eye[2]) < 60;
      if (!sounding && mean > 0.35) {
        sounding = true;
        if (near)
          bus.emit('audio:cue', { cue: audioCueId('city_reeds'), position: [300, 72.6, 91.6] });
      } else if (mean < 0.12) sounding = false;
      const high = sky?.sun[1] ?? 1;
      const dark = Math.max(1 - smooth(high, -0.08, 0.1), smooth(sky?.eclipse ?? 0, 0.4, 0.8));
      open.value +=
        (dark - open.value) * Math.min(1, dt * (Math.abs(dark - open.value) > 0.5 ? 0.4 : 0.8));
      const t = now % BEAT;
      drawn.value = Math.exp(-t * 0.8) * Math.min(1, t / 0.25);
      midges.mesh.visible = midges.mesh.count > 0 && open.value > 0.55;
    },
    dispose() {
      for (const one of [reeds, cups, midges, roots, weed]) one.dispose();
    },
  };
}

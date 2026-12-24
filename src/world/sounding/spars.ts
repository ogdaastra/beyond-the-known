import {
  MeshLambertMaterial,
  Mesh,
  type Object3D,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import type { SeaGlow, Vec3 } from '../../contracts';
import { Mason, type CityServices } from '../city/mason';
import { rolls } from './shapes';

const { cos, hypot, PI, sin } = Math;

/** Foot, the way it leans as an angle about +Y, how far from upright, how long and how thick. */
type Spar = readonly [
  x: number,
  y: number,
  z: number,
  turn: number,
  lean: number,
  long: number,
  thick: number,
];
interface Stand {
  /** How strong its light is. */
  readonly power: number;
  readonly spars: readonly Spar[];
}

/**
 * Crystal that has grown up out of the first room, and down from its roof. A turn of 0 leans to
 * +X, and a quarter leans to -Z. Whatever leans more than a quarter hangs.
 */
export const stands: readonly Stand[] = [
  // In a ring round the sand, so that whoever comes down with it sees them light it up.
  {
    power: 1.25,
    spars: [
      [10, -420.6, -466, -0.12, 0.72, 31, 2.1],
      [10, -420.5, -469, 0.5, 0.35, 17, 1.05],
      [16, -418.6, -455, -0.7, 0.5, 13, 0.85],
      [19, -414.9, -470, 0.2, 0.95, 9, 0.6],
      [9, -421.5, -457, 2.4, 0.3, 10, 0.7],
      [21, -414.7, -460, -0.3, 1.1, 5.5, 0.4],
    ],
  },
  {
    power: 1.1,
    spars: [
      [121, -423, -500, 2.75, 0.6, 29, 1.95],
      [121, -422.3, -494, 3.5, 0.32, 15, 0.95],
      [114, -421.8, -506, 2, 0.62, 11, 0.75],
      [122, -423.1, -503, 0.4, 0.4, 9, 0.6],
      [111, -417.3, -499, 2.9, 1.05, 6, 0.42],
    ],
  },
  {
    power: 0.8,
    spars: [
      [122, -398.5, -467, 2.9, 0.75, 14, 0.9],
      [124, -398.6, -461, 2.3, 0.4, 10, 0.7],
      [119, -398.5, -472, 3.6, 0.9, 7, 0.5],
      [126, -398.5, -468, 0.2, 0.35, 6.5, 0.45],
    ],
  },
  {
    power: 0.9,
    spars: [
      [54, -418.4, -422, -1.2, 0.55, 16, 1.05],
      [59, -419.3, -420, -1.8, 0.35, 12, 0.8],
      [49, -418, -424, -0.4, 0.7, 9, 0.6],
      [62, -416.5, -424, -2.3, 1, 5.5, 0.4],
    ],
  },
  // Between there and the way down.
  {
    power: 0.55,
    spars: [
      [43, -423.7, -532, 1.9, 0.5, 11, 0.75],
      [40, -423.2, -528, 2.8, 0.75, 8, 0.52],
      [46, -422.3, -529, 0.6, 0.55, 6.5, 0.45],
    ],
  },
  {
    power: 0.95,
    spars: [
      [19, -419.3, -609, 1.9, 0.46, 25, 1.65],
      [25, -418.9, -604, 0.6, 0.6, 12, 0.8],
      [13, -417.7, -606, 2.9, 0.62, 11, 0.7],
      [21, -417.9, -600, -1.3, 0.8, 7.5, 0.5],
    ],
  },
  {
    power: 0.45,
    spars: [
      [-4, -422.8, -549, -0.6, 0.6, 9, 0.62],
      [-6, -418.6, -553, 0.6, 0.4, 7, 0.5],
    ],
  },
  {
    power: 1,
    spars: [
      [171, -422.5, -567, 3, 0.55, 27, 1.8],
      [168, -420.2, -574, 2.2, 0.35, 14, 0.9],
      [172, -423.2, -561, -2.5, 0.6, 11, 0.7],
      [163, -419.8, -570, 1.6, 0.95, 7, 0.5],
    ],
  },
  {
    power: 0.55,
    spars: [
      [128, -422.1, -529, 1.4, 0.5, 11, 0.8],
      [132, -421.3, -532, 0.2, 0.75, 8, 0.55],
      [125, -421.7, -533, 2.7, 0.6, 6.5, 0.45],
    ],
  },
  // Out of the roof.
  {
    power: 0.7,
    spars: [
      [96, -343.5, -498, 2.4, 2.65, 13, 0.85],
      [92, -343.2, -494, 1.2, 2.85, 9, 0.6],
      [99, -343.6, -494, -0.4, 2.45, 7.5, 0.5],
    ],
  },
  {
    power: 0.6,
    spars: [
      [24, -363.2, -484, -0.4, 2.5, 12, 0.8],
      [28, -363.7, -489, 0.9, 2.8, 8, 0.55],
      [22, -347.6, -480, -1.6, 2.75, 7, 0.45],
    ],
  },
  {
    power: 0.55,
    spars: [
      [148, -357.5, -541, 2.2, 2.75, 11, 0.7],
      [143, -354.5, -537, -0.9, 2.6, 8, 0.52],
    ],
  },
];
/** Where the far end of one is. */
export const tipOf = ([x, y, z, turn, lean, long]: Spar): Vec3 => [
  x + long * sin(lean) * cos(turn),
  y + long * cos(lean),
  z - long * sin(lean) * sin(turn),
];
/** The light of a stand comes out of the middle of its crystal, so mostly out of the largest of them. */
export const lightOf = ({ spars }: Stand): Vec3 => {
  let [x, y, z, all] = [0, 0, 0, 0];
  for (const spar of spars) {
    const much = spar[5] * spar[6] ** 2;
    const tip = tipOf(spar);
    x += much * (0.45 * spar[0] + 0.55 * tip[0]);
    y += much * (0.45 * spar[1] + 0.55 * tip[1]);
    z += much * (0.45 * spar[2] + 0.55 * tip[2]);
    all += much;
  }
  return [x / all, y / all, z / all];
};
/** Metres from the foot of one that it goes on into the rock. */
const ROOT = 2.5;

/** Young ones that crowd round the feet of the others and lean away from them. */
function druse(spars: readonly Spar[]): Spar[] {
  const [x, , z] = spars[0] ?? [0, 0, 0];
  const roll = rolls(Math.round(Math.abs(x * 31 + z * 17)));
  return spars.flatMap(([fx, fy, fz, , lean, long, thick]) =>
    Array.from({ length: Math.round(1.6 + long / 7) }, (): Spar => {
      const turn = roll() * 2 * PI;
      const away = thick * (0.7 + 1.1 * roll());
      const out = 0.35 + 0.75 * roll();
      const size = 0.5 + 0.13 * long * (0.3 + roll() ** 2);
      return [
        fx + away * cos(turn),
        fy,
        fz - away * sin(turn),
        turn,
        lean > PI / 2 ? PI - out : out,
        size + 0.8,
        0.09 + 0.1 * size,
      ];
    }),
  );
}
const pale = [0xc4dfea, 0xe4f1f4, 0x9fc4d8, 0xd6e6f0, 0xb4d6de, 0xcfe3e6];
const SIDES = 6;

/** One straight shaft with six uneven faces, cut off at a slant into a blunt point. */
function shaft(m: Mason, from: Vec3, to: Vec3, thick: number, turn: number) {
  const d: Vec3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const long = hypot(...d);
  const n: Vec3 = [d[0] / long, d[1] / long, d[2] / long];
  // Two ways across it, square to each other.
  const flat = hypot(n[0], n[2]) || 1;
  const u: Vec3 = [-n[2] / flat, 0, n[0] / flat];
  const v: Vec3 = [n[1] * u[2], n[2] * u[0] - n[0] * u[2], -n[1] * u[0]];
  const ring = (along: number, r: number, slant = 0): Vec3[] =>
    Array.from({ length: SIDES }, (_, i): Vec3 => {
      const a = turn + ((i + 0.24 * sin(i * 2.4 + turn)) * 2 * PI) / SIDES;
      const far = r * (i % 2 ? 0.8 : 1.06);
      const [c, k] = [far * cos(a), far * 0.82 * sin(a)];
      const t = along + slant * cos(a);
      return [0, 1, 2].map(
        (w) => (from[w] ?? 0) + (n[w] ?? 0) * t + (u[w] ?? 0) * c + (v[w] ?? 0) * k,
      ) as unknown as Vec3;
    });
  const point = thick * 1.5;
  const rings = [
    ring(0, thick),
    ring(long * 0.45, thick * 0.97),
    ring(long - point, thick * 0.86, thick * 0.35),
    ring(long, thick * 0.22, thick * 0.12),
  ];
  const middle: Vec3 = [from[0] + d[0] / 2, from[1] + d[1] / 2, from[2] + d[2] / 2];
  m.within([middle[0], middle[2]], () => {
    for (let j = 1; j < rings.length; j++) {
      const [a = [], b = []] = [rings[j - 1], rings[j]];
      for (let i = 0; i < SIDES; i++) {
        const k = (i + 1) % SIDES;
        const quad = [a[i], a[k], b[k], b[i]].filter((p) => p !== undefined);
        m.outward(
          quad,
          middle,
          pale[(i * 3 + j) % pale.length] ?? 0xc4dfea,
          0.8 + 0.3 * sin(i * 1.9 + turn) ** 2,
        );
      }
    }
    m.outward([...(rings.at(-1) ?? [])], middle, 0xe4f1f4, 1.1);
  });
}

/** Clear, and brightest deep inside, with its edges catching what light there is. */
function shining() {
  const material = new MeshLambertMaterial({
    color: 0x5d7480,
    vertexColors: true,
    flatShading: true,
  });
  material.name = 'sounding-spars';
  const breath = { value: 0 };
  // Light gets further through the haze than the look of a rock does.
  material.defines = {
    BTK_STONE: 0,
    BTK_HEWN: 1,
    SEA_OWN_LAMPS: '',
    SEA_FOG_SCALE: '0.55',
    BTK_SPAR: '',
  };
  material.userData['grow'] = (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms['breath'] = breath;
    shader.fragmentShader = shader.fragmentShader
      .replace(
        'void main() {',
        `uniform float breath;
        float sparRoll(vec3 p) {
          p = fract(p * vec3(0.1031, 0.1130, 0.0973));
          p += dot(p, p.yzx + 33.33);
          return fract((p.x + p.y) * p.z);
        }
        float sparCloud(vec3 p) {
          vec3 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(sparRoll(i), sparRoll(i + vec3(1, 0, 0)), f.x), mix(sparRoll(i + vec3(0, 1, 0)), sparRoll(i + vec3(1, 1, 0)), f.x), f.y),
            mix(mix(sparRoll(i + vec3(0, 0, 1)), sparRoll(i + vec3(1, 0, 1)), f.x), mix(sparRoll(i + vec3(0, 1, 1)), sparRoll(i + vec3(1, 1, 1)), f.x), f.y),
            f.z);
        }
        void main() {`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        vec3 sparEye = normalize(vViewPosition);
        vec3 sparFace = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
        // What is seen lies some way in behind the face, so it slides as somebody goes by.
        vec3 sparIn = seaPosition - sparEye * mat3(viewMatrix) * 1.1;
        float sparMist = 0.6 * sparCloud(sparIn * 0.5) + 0.4 * sparCloud(sparIn * vec3(1.7, 0.6, 1.7));
        float sparEdge = 1.0 - abs(dot(sparFace, sparEye));
        float sparFlaw = smoothstep(0.5, 1.0, sparCloud(sparIn * 0.9 + 11.0));
        // Each face holds a different share of it, so that the shape can be read from far away.
        vec3 sparOut = sparFace * mat3(viewMatrix);
        float sparSide = 0.5 + 0.5 * dot(sparOut, normalize(vec3(0.62, 0.35, 0.7)));
        float sparHeld = 0.22 + 0.42 * sparSide * sparSide + 0.6 * smoothstep(0.15, 0.95, sparMist) * (0.4 + 0.6 * sparSide)
          + 0.7 * sparEdge * sparEdge * sparEdge + 0.45 * sparFlaw;
        totalEmissiveRadiance += vColor.rgb * mix(vec3(0.30, 0.62, 0.86), vec3(1.0, 1.08, 1.1), smoothstep(0.15, 1.1, sparHeld))
          * 0.62 * sparHeld * (0.9 + 0.1 * sin(breath + sparIn.y * 0.12));`,
      );
  };
  return Object.assign(material, { breath });
}

export function buildSpars(services: CityServices) {
  const material = shining();
  const m = new Mason();
  for (const { spars } of stands)
    for (const [n, spar] of [...spars, ...druse(spars)].entries()) {
      const [x, y, z, turn, , long, thick] = spar;
      const tip = tipOf(spar);
      const back = (v: number, to: number) => v - ((to - v) * ROOT) / long;
      shaft(m, [back(x, tip[0]), back(y, tip[1]), back(z, tip[2])], tip, thick, turn * 3 + n);
    }
  const meshes: Mesh[] = [];
  const release = m.build(
    'sounding-spar',
    {
      ...services,
      render: {
        add: (object: Object3D) => {
          if (object instanceof Mesh) meshes.push(object as Mesh);
        },
        remove: () => undefined,
      },
    },
    material,
  );
  const glows = stands.map((stand) => ({
    at: lightOf(stand),
    colour: [0, 0, 0] as [number, number, number],
    reach: 9 + 6 * stand.power,
  }));
  return {
    meshes,
    glows: glows as readonly SeaGlow[],
    /** `part` is how far through its beat everything is, and `share` how much of its light shows. */
    update(part: number, share: number, still: boolean) {
      material.breath.value = still ? 1.6 : part * 2 * PI;
      for (const [n, { colour }] of glows.entries()) {
        const power = share * (stands[n]?.power ?? 0);
        colour[0] = 1.75 * power;
        colour[1] = 2.15 * power;
        colour[2] = 2.3 * power;
      }
    },
    dispose: release,
  };
}

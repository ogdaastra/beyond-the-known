import {
  BufferGeometry,
  Euler,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  SphereGeometry,
  SplineCurve,
  Vector2,
  Vector3,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import type { Vec3 } from '../../contracts';
import { Forge } from '../../expedition/forge';
import { eggs, taken, type Egg } from './brood';
import { gap } from './plan';
import { rings } from './rings';

/** Half of an egg from its foot to where its thread begins, in half widths of it. */
const PROFILE: readonly (readonly [r: number, y: number])[] = [
  [0.001, -1.16],
  [0.34, -1.1],
  [0.66, -0.9],
  [0.89, -0.56],
  [1, -0.12],
  [0.95, 0.32],
  [0.78, 0.74],
  [0.54, 1.12],
  [0.32, 1.44],
  [0.17, 1.72],
  [0.08, 1.98],
  [0.045, 2.3],
];
const outline = new SplineCurve(PROFILE.map(([r, y]) => new Vector2(r, y)));
export const eggShape = (sides = 34, rows = 30): LatheGeometry =>
  new LatheGeometry(
    outline.getPoints(rows).map(({ x, y }) => new Vector2(Math.max(0.001, x), y)),
    sides,
  );

/** Everything in it is worked out along the look into it. There is no second shape inside. */
function jelly(now: { readonly value: number }, wakes: { readonly value: number }) {
  const material = new MeshStandardMaterial({ color: 0x2b3a36, roughness: 0.24, metalness: 0 });
  material.userData['grow'] = (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms['now'] = now;
    shader.uniforms['wakes'] = wakes;
    shader.vertexShader = `
      attribute vec3 egg;
      varying vec3 vIn;
      varying vec3 vCam;
      varying vec3 vEgg;
      ${shader.vertexShader.replace(
        '#include <project_vertex>',
        `vIn = transformed;
        vEgg = egg;
        #ifdef USE_INSTANCING
          vCam = (inverse(modelMatrix * instanceMatrix) * vec4(cameraPosition, 1.0)).xyz;
        #else
          vCam = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
        #endif
        #include <project_vertex>`,
      )}`;
    shader.fragmentShader = `
      uniform float now;
      uniform float wakes;
      varying vec3 vIn;
      varying vec3 vCam;
      varying vec3 vEgg;
      // How far past a point the look goes, and how deep in the egg that is.
      float past(vec3 from, vec3 way, vec3 c) {
        vec3 to = c - from;
        return length(to - way * max(0.0, dot(to, way)));
      }
      vec3 inside() {
        float ripe = vEgg.y;
        float beat = fract(now * mix(0.9, 0.42, ripe) + vEgg.x);
        float heart = exp(-7.0 * beat) + 0.7 * exp(-9.0 * abs(beat - 0.24));
        vec3 way = normalize(vIn - vCam);
        // It turns round to whoever has come, and shivers when there is a light on it.
        vec3 ahead = normalize(vec3(vCam.x, 0.0, vCam.z));
        float slow = 0.35 * sin(now * 0.31 + vEgg.x * 6.0) * (1.0 - 0.6 * wakes);
        ahead = normalize(ahead + slow * vec3(-ahead.z, 0.0, ahead.x));
        vec3 aside = vec3(-ahead.z, 0.0, ahead.x);
        vec3 mid = vec3(0.05 * sin(now * 0.7 + vEgg.x * 9.0), -0.1 + 0.05 * sin(now * 0.53 + vEgg.x * 4.0), 0.0);
        float grown = mix(0.34, 1.0, ripe);
        vec3 pale = mix(vec3(0.2, 0.78, 0.68), vec3(1.0, 0.46, 0.12), smoothstep(0.2, 0.9, ripe));
        // The yolk glows, and whatever is in front of it does not.
        float core = past(vIn, way, vec3(0.0, -0.35, 0.0));
        vec3 seen = pale * (0.16 + 0.62 * exp(-core * core * 1.9)) * (0.72 + 0.4 * heart);
        float dark_ = 0.0;
        vec3 head = mid + ahead * 0.16 * grown + vec3(0.0, 0.02, 0.0);
        dark_ = max(dark_, smoothstep(0.4, 0.3, past(vIn, way, head) / grown));
        dark_ = max(dark_, smoothstep(0.46, 0.34, past(vIn, way, mid + vec3(0.0, 0.42, 0.0) * grown - ahead * 0.12 * grown) / grown));
        for (int i = 0; i < 6; i++) {
          float k = float(i);
          float a = k * 1.047 + 0.5;
          float curl = now * (0.35 + 0.05 * k) + k * 2.0 + vEgg.x * 5.0;
          // Each hangs down from under the head, and curls up again at its end.
          vec3 out_ = aside * cos(a) + ahead * (0.35 + 0.5 * sin(a));
          for (int j = 0; j < 4; j++) {
            float t = float(j) / 3.0;
            float w = curl + t * 1.6;
            vec3 arm = mid + (out_ * (0.2 + 0.42 * sin(t * 2.2)) + vec3(0.0, -0.24 - 0.5 * t + 0.34 * t * t, 0.0) + 0.08 * t * vec3(sin(w), 0.6 * cos(w * 1.3), cos(w))) * grown;
            float thin = 0.125 - 0.075 * t;
            dark_ = max(dark_, 0.92 * smoothstep(thin * 1.35, thin * 0.8, past(vIn, way, arm) / grown));
          }
        }
        seen *= 1.0 - 0.86 * dark_ * mix(0.5, 1.0, ripe);
        // Eyes come long before anything else does.
        for (int i = 0; i < 2; i++) {
          float s = i == 0 ? -1.0 : 1.0;
          vec3 eye = head + (aside * 0.25 * s + ahead * 0.25 + vec3(0.0, 0.03, 0.0)) * grown;
          float d = past(vIn, way, eye) / (0.115 * mix(0.6, 1.0, ripe));
          vec3 to = eye - vIn;
          vec2 on = vec2(dot(to - way * dot(to, way), aside), (to - way * dot(to, way)).y) / 0.115;
          float ball = smoothstep(1.0, 0.86, d);
          float slit = smoothstep(0.3, 0.2, abs(on.y) + 0.1 * abs(on.x)) * smoothstep(0.75, 0.6, abs(on.x));
          float blink = step(0.035, fract(now * 0.13 + vEgg.x * 3.7));
          vec3 gold = vec3(1.0, 0.72, 0.28) * (0.2 + 0.5 * wakes);
          seen = mix(seen, gold * (1.0 - slit) * blink, ball * smoothstep(0.3, 0.6, ripe));
          seen = mix(seen, vec3(0.0), smoothstep(1.0, 0.7, d) * (1.0 - smoothstep(0.3, 0.6, ripe)));
        }
        // Thick walls: brightest where the look goes through most of them.
        float edge = pow(1.0 - abs(dot(way, normalize(vIn * vec3(1.0, 0.8, 1.0)))), 2.5);
        seen += pale * 0.24 * edge * (0.8 + 0.3 * heart);
        seen *= mix(1.0, 0.35, smoothstep(0.9, 2.0, vIn.y));
        // A light on it goes right through it, and shows what is in there.
        return seen * mix(2.0, 13.0, ripe) * (1.0 + 0.35 * wakes) * vEgg.z;
      }
      ${shader.fragmentShader
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          vec3 own = inside();
          totalEmissiveRadiance += own;`,
        )
        .replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
          #ifdef SKY_KNOWN
            skyLamp += own * 3.0;
          #endif`,
        )}`;
  };
  material.customProgramCacheKey = () => 'flue-egg';
  return material;
}

const all: readonly Egg[] = [...eggs.early, ...eggs.late, ...eggs.row];
/** Those in the row are seen from so near that they need far less light. */
const SHY = eggs.early.length + eggs.late.length;

/** A thread that has been spun, with a wide foot where it is stuck to the rock. */
function thread(f: Forge, [x, y, z]: Vec3, roof: number, thick: number, seed: number): void {
  const long = roof - y;
  const parts = Math.max(2, Math.ceil(long / 0.9));
  const at = (t: number): Vec3 => [
    x + 0.05 * Math.sin(seed * 3 + t * 5) * Math.sin(t * Math.PI),
    y + long * t,
    z + 0.05 * Math.cos(seed * 5 + t * 4) * Math.sin(t * Math.PI),
  ];
  for (let i = 0; i < parts; i++) {
    const [a, b] = [new Vector3(...at(i / parts)), new Vector3(...at((i + 1) / parts))];
    const way = b.clone().sub(a);
    const {
      x: rx,
      y: ry,
      z: rz,
    } = new Euler().setFromQuaternion(
      new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), way.clone().normalize()),
    );
    const foot = i === parts - 1 ? 4.5 : 1;
    f.tube(0x7c8f86, thick * foot, thick, way.length(), 7, {
      at: a.addScaledVector(way, 0.5).toArray(),
      turn: [rx, ry, rz],
      tip: 0x4d5d58,
    });
  }
}

/** Whatever has come down here with a shine on it, hung up like the others and rubbed clean. */
function baubles(f: Forge): void {
  for (const { kind, at, roof, turn } of taken) {
    const [x, y, z] = at;
    const spot = (dx: number, dy: number, dz: number): Vec3 => [
      x + dx * Math.cos(turn) + dz * Math.sin(turn),
      y + dy,
      z + dz * Math.cos(turn) - dx * Math.sin(turn),
    ];
    let top = 0.4;
    if (kind === 'ball') {
      // Another ball, not as large, with its hatch open.
      top = 1;
      f.part(new SphereGeometry(0.86, 26, 18), 0x54706c, { at: [x, y, z], grain: 0.02 });
      for (const a of [0, 1.05, 2.1])
        f.hoop(0x8a6a38, 0.89, 0.022, 30, { at: [x, y, z], turn: [0, turn + a, 0] });
      f.hoop(0x8a6a38, 0.3, 0.05, 18, { at: spot(0, 0.86, 0), turn: [Math.PI / 2, 0, 0] });
      f.tube(0xa0522d, 0.3, 0.3, 0.04, 18, { at: spot(0.42, 1.06, 0), turn: [0, turn, 1.1] });
      f.hoop(0x3d4448, 0.5, 0.06, 18, { at: spot(0, -0.8, 0), turn: [Math.PI / 2, 0, 0] });
    } else if (kind === 'float') {
      top = 0.32;
      f.part(new SphereGeometry(0.31, 20, 14), 0x3f7d6c, { at: [x, y, z], grain: 0.03 });
      for (const a of [0, 0.8, 1.6, 2.4])
        f.hoop(0x5b4a33, 0.318, 0.012, 24, { at: [x, y, z], turn: [0, turn + a, 0] });
      f.hoop(0x5b4a33, 0.318, 0.012, 24, { at: [x, y, z], turn: [Math.PI / 2, 0, 0] });
    } else if (kind === 'lantern') {
      f.tube(0x8a6a38, 0.14, 0.17, 0.12, 14, { at: spot(0, -0.24, 0) });
      f.tube(0xb7cfc8, 0.1, 0.12, 0.28, 14, { at: spot(0, -0.04, 0) });
      f.tube(0x8a6a38, 0.05, 0.14, 0.12, 14, { at: spot(0, 0.16, 0) });
      for (const s of [-1, 1])
        f.tube(0x8a6a38, 0.012, 0.012, 0.48, 6, { at: spot(0.17 * s, -0.02, 0) });
      f.hoop(0x8a6a38, 0.14, 0.01, 18, { at: spot(0, 0.27, 0), turn: [0, turn, 0] });
    } else if (kind === 'torch') {
      f.tube(0xd8b33a, 0.075, 0.075, 0.46, 14, { at: spot(0, -0.05, 0) });
      f.tube(0x22282b, 0.13, 0.08, 0.14, 16, { at: spot(0, -0.34, 0), turn: [Math.PI, 0, 0] });
      f.tube(0xc9d8d4, 0.115, 0.115, 0.02, 16, { at: spot(0, -0.415, 0) });
      top = 0.2;
    } else {
      f.tube(0x8a6a38, 0.3, 0.3, 0.05, 22, { at: [x, y, z], turn: [Math.PI / 2, 0, turn] });
      f.tube(0xcfdeda, 0.26, 0.26, 0.06, 22, { at: [x, y, z], turn: [Math.PI / 2, 0, turn] });
      top = 0.3;
    }
    thread(f, [x, y + top, z], roof, 0.028, turn);
  }
}

/** From the outside of a ring inwards: how far out, how pale, how much of it hides the rock. */
const BANDS: readonly (readonly [part: number, pale: number, over: number])[] = [
  [1.2, 0.5, 0],
  [1.06, 0.9, 0.62],
  [0.95, 1, 0.8],
  [0.87, 0.6, 0.6],
  [0.8, 0.03, 0.72],
  [0.6, 0.03, 0.4],
  [0.34, 0.03, 0],
];
const [ROUND, EDGE] = [64, 16];
/** What a cup as wide as a door does to rock that it holds on to for long enough. */
function scarring(): Mesh<BufferGeometry, MeshStandardMaterial> {
  const at: number[] = [];
  const colours: number[] = [];
  const index: number[] = [];
  const up = new Vector3(0, 1, 0);
  const p = new Vector3();
  for (const [nth, { at: middle, wide, out, lies }] of rings.entries()) {
    const n = new Vector3(...out).normalize();
    const side = new Vector3().crossVectors(up, n).normalize();
    const high = new Vector3().crossVectors(n, side);
    /** How far the rock stands out there. */
    const rock = (turn: number, part: number) => {
      const near = (count: number, from: number) => {
        const t = (turn / (2 * Math.PI)) * count;
        const i = Math.floor(t);
        const [a = 0, b = 0] = [lies[from + (i % count)], lies[from + ((i + 1) % count)]];
        return a + (b - a) * (t - i);
      };
      const [rim, inner] = [near(EDGE, 0), near(EDGE / 2, EDGE)];
      return 0.01 * (inner + ((rim - inner) * (part - 0.5)) / 0.58);
    };
    const first = at.length / 3;
    for (const [band, [part, pale, over]] of BANDS.entries())
      for (let k = 0; k <= ROUND; k++) {
        const a = ((k % ROUND) / ROUND) * 2 * Math.PI;
        // Hooks all round the inside of it, and an arm that pulled more on one side.
        const hooks = band > 2 && band < 6 ? 0.055 * Math.cos(a * 16) : 0;
        const wears = 0.72 + 0.28 * Math.sin(a * 2 + nth * 1.9) * Math.sin(a * 5 + nth);
        const r = part + hooks + 0.02 * Math.sin(a * 3 + nth * 2.3);
        p.set(...middle)
          .addScaledVector(side, Math.cos(a) * r * wide)
          .addScaledVector(high, Math.sin(a) * r * wide)
          .addScaledVector(n, rock(a, r) + 0.035);
        at.push(p.x, p.y, p.z);
        colours.push(0.3 * pale, 0.28 * pale, 0.23 * pale, 0.85 * over * wears);
        if (band && k) {
          const i = first + band * (ROUND + 1) + k;
          const before = i - ROUND - 1;
          index.push(before - 1, before, i - 1, before, i, i - 1);
        }
      }
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new Float32BufferAttribute(at, 3));
  shape.setAttribute('color', new Float32BufferAttribute(colours, 4));
  shape.setIndex(index);
  shape.computeVertexNormals();
  return new Mesh(
    shape,
    new MeshStandardMaterial({
      ...{ vertexColors: true, roughness: 0.9, transparent: true, depthWrite: false },
      ...{ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 },
    }),
  );
}

/** All that hangs in the trench. The eggs are one draw, and everything dead is another. */
export function buildBrood() {
  const now = { value: 0 };
  const wakes = { value: 0 };
  const shape = eggShape();
  shape.setAttribute(
    'egg',
    new InstancedBufferAttribute(
      new Float32Array(all.flatMap(({ ripe }, i) => [(i * 0.618) % 1, ripe, i < SHY ? 1 : 0.42])),
      3,
    ),
  );
  const mesh = new InstancedMesh(shape, jelly(now, wakes), all.length);
  mesh.name = 'flue-eggs';
  mesh.frustumCulled = false;
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const place = (seconds: number, still: boolean) => {
    for (const [i, { at, size, roof, turn: way }] of all.entries()) {
      // They hang in water that goes up past them, and sway in it like bells that make no sound.
      const sway = still ? 0 : 0.035;
      const swing = [
        sway * Math.sin(seconds * 0.63 + i),
        sway * Math.cos(seconds * 0.51 + i * 1.7),
      ] as const;
      turn.setFromEuler(new Euler(swing[0], way, swing[1]));
      const long = roof - at[1];
      matrix.compose(
        new Vector3(at[0] + swing[1] * long, at[1], at[2] - swing[0] * long),
        turn,
        new Vector3().setScalar(size),
      );
      mesh.setMatrixAt(i, matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  place(0, true);
  const dead = new Forge();
  for (const [i, { at, size, roof }] of all.entries())
    thread(dead, [at[0], at[1] + size * 2.1, at[2]], roof, 0.03 + 0.022 * size, i);
  // The one that is missing has left its thread behind.
  const [gx, gy, gz] = gap;
  thread(dead, [gx, gy + 2.7, gz], gy + 5.6, 0.075, 3);
  baubles(dead);
  const hung = new Mesh(
    dead.buildSmooth(0, 0.6),
    new MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.1 }),
  );
  hung.name = 'flue-hung';
  const marks = scarring();
  marks.name = 'flue-rings';
  return {
    meshes: [mesh, hung, marks] as const,
    update(seconds: number, lamp: number, still: boolean) {
      now.value = seconds % 1000;
      wakes.value = lamp;
      place(seconds, still);
    },
    dispose() {
      for (const one of [mesh, hung, marks]) {
        one.geometry.dispose();
        one.material instanceof MeshStandardMaterial && one.material.dispose();
      }
      mesh.dispose();
    },
  };
}

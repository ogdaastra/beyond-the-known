import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Mesh,
  MeshLambertMaterial,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { z } from 'zod';
import type { Vec3 } from '../../contracts';
import type { CityServices } from '../city/mason';

/**
 * Each row crosses the water once: where the middle of it is, which way is across, how far it
 * reaches to either side, how many seconds the water has run by then, how hard it runs, and how
 * deep it is at each point from one bank to the other. `tools/terrain/streams.ts` measures them.
 */
const layout = z.object({
  across: z.number().int().min(2),
  brooks: z.array(z.object({ name: z.string(), rows: z.array(z.array(z.number())) })),
});
type Row = readonly number[];
const HEAD = 9;

function ribbon(rows: readonly Row[], across: number): BufferGeometry {
  const at = new Float32Array(rows.length * across * 3);
  const run = new Float32Array(rows.length * across * 4);
  const faces: number[] = [];
  rows.forEach((row, i) => {
    const [x = 0, y = 0, z = 0, sx = 0, sz = 0, right = 0, left = 0, clock = 0, fast = 0] = row;
    for (let k = 0; k < across; k++) {
      const o = -right + ((right + left) * k) / (across - 1);
      const n = i * across + k;
      at.set([x + sx * o, y, z + sz * o], n * 3);
      run.set([clock, o, fast, row[HEAD + k] ?? 0], n * 4);
      if (i && k) faces.push(n - across - 1, n - across, n, n - across - 1, n, n - 1);
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(at, 3));
  geometry.setAttribute('run', new BufferAttribute(run, 4));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return geometry;
}

const noise = /* glsl */ `
  float brookLot(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float brookNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f *= f * (3.0 - 2.0 * f);
    return mix(mix(brookLot(i), brookLot(i + vec2(1.0, 0.0)), f.x),
      mix(brookLot(i + vec2(0.0, 1.0)), brookLot(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float brookFolds(vec2 p) { return 0.62 * brookNoise(p) + 0.38 * brookNoise(p * 2.7 + 3.1); }
`;

/** Fresh water: clear over its bed, folded where it runs, and white where it falls. */
function skin(time: { value: number }, sky: { value: Color }): MeshLambertMaterial {
  const material = new MeshLambertMaterial({
    color: 0x2c6c6c,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
  });
  material.userData['grow'] = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, { brookTime: time, brookSky: sky });
    shader.vertexShader =
      'attribute vec4 run;\nvarying vec4 brook;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n  brook = run;',
      );
    shader.fragmentShader =
      `uniform float brookTime;\nuniform vec3 brookSky;\nvarying vec4 brook;\n${noise}` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          /* glsl */ `#include <color_fragment>
          // Seconds since this water passed the spring, so that a pattern moves with it.
          float gone = brook.x - brookTime;
          float quick = brook.z, deep = brook.w;
          vec2 lay = vec2(brook.y * mix(1.5, 3.4, quick), gone * 1.5);
          float folds = brookFolds(lay);
          float white = smoothstep(0.78 - 0.5 * quick, 1.02 - 0.42 * quick, folds + 0.16 * quick)
            * smoothstep(0.06, 0.4, quick);
          white *= 0.5 + 0.75 * brookFolds(lay * vec2(3.1, 2.2) + 7.0);
          // A thin broken line where it laps against the bank.
          white = max(white, 0.55 * smoothstep(0.52, 0.8, folds) * smoothstep(0.1, 0.03, deep));
          float bank = smoothstep(0.0, 0.045, deep);
          // In the air it breaks into threads, and the threads into spray further down.
          float falls = step(0.995, quick);
          float threads = brookFolds(vec2(brook.y * 5.2 + 0.4 * sin(gone * 2.1), gone * 0.85));
          float spray = brookFolds(vec2(brook.y * 2.3, gone * 3.4));
          float body = smoothstep(0.30, 0.66, 0.62 * threads + 0.38 * spray);
          white = mix(white, 0.45 + 0.55 * body, falls);
          diffuseColor.rgb = mix(diffuseColor.rgb * mix(1.5, 0.75, smoothstep(0.1, 1.2, deep)),
            vec3(0.86, 0.93, 0.92), white);
          diffuseColor.a = bank * max(mix(0.34, 0.8, smoothstep(0.05, 1.1, deep)), 0.9 * white);
          diffuseColor.a = mix(diffuseColor.a, smoothstep(0.0, 0.7, deep * (0.35 + 0.9 * spray)) * mix(0.24, 0.94, body), falls);`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          /* glsl */ `#include <normal_fragment_maps>
          vec3 facing;
          {
            float u = brookFolds(lay + vec2(0.12, 0.0)) - folds, v = brookFolds(lay + vec2(0.0, 0.12)) - folds;
            facing = normalize(normal + mat3(viewMatrix) * vec3(u, 0.0, v) * mix(1.6, 3.0, quick));
            normal = facing;
          }`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          /* glsl */ `#include <emissivemap_fragment>
          float glance = pow(1.0 - clamp(abs(dot(facing, normalize(vViewPosition))), 0.0, 1.0), 3.0);
          totalEmissiveRadiance += brookSky * pow(skyOpen, 0.8) * mix((0.05 + 0.75 * glance) * (1.0 - white), 0.16, falls);
          diffuseColor.a = max(diffuseColor.a, bank * glance * 0.8 * skyOpen * (1.0 - falls));`,
        );
  };
  material.customProgramCacheKey = () => 'brook';
  return material;
}

const day = new Color(0xa9bcc4);
const night = new Color(0x0a1220);

/** The fresh water of the first region, in the beds that the land has for it. */
export function brooks({ render }: Pick<CityServices, 'render'>, source = '/streamed/brooks.json') {
  const time = { value: 0 };
  const sky = { value: day.clone() };
  const material = skin(time, sky);
  let marks: { x: number; y: number; z: number; fast: number; fall: boolean; half: number }[] = [];
  const meshes: Mesh<BufferGeometry, MeshLambertMaterial>[] = [];
  let gone = false;
  const ready = fetch(source)
    .then(async (response) => {
      if (!response.ok) throw new Error(`Brooks request failed (${String(response.status)})`);
      const { across, brooks: found } = layout.parse(await response.json());
      if (gone) return;
      for (const { name, rows } of found) {
        const mesh = new Mesh(ribbon(rows, across), material);
        mesh.name = `brook-${name}`;
        meshes.push(mesh);
        render.add(mesh, 'world');
        marks.push(
          ...rows.map(([x = 0, y = 0, z = 0, , , right = 0, left = 0, , fast = 0], i) => ({
            x,
            y,
            z,
            fast,
            half: Math.min(right, left),
            // In the air there is nothing to run over.
            fall: fast >= 1 && y - (rows[i + 1]?.[1] ?? y) > 0.8,
          })),
        );
      }
    })
    .catch((error: unknown) => {
      console.warn('No fresh water', error);
    });
  return {
    ready,
    /** All of the water that can be heard from here, as one sound, and which way most of it is. */
    heard([x, y, z]: Vec3) {
      let [sum, rush] = [0, 0];
      const from: [number, number, number] = [0, 0, 0];
      for (const mark of marks) {
        const [dx, dy, dz] = [mark.x - x, mark.y - y, mark.z - z];
        const far2 = dx * dx + dy * dy + dz * dz;
        if (far2 > 14400) continue;
        // A fall is heard right across the meadow. A brook is not heard from the next field.
        const force = mark.fall ? 5 : 0.03 + 0.5 * mark.fast;
        const share = (force / (far2 + 6)) * (mark.fall ? 1 : Math.max(0, 1 - far2 / 1600));
        sum += share;
        rush += mark.fall ? share : 0;
        const near = share / Math.sqrt(far2 + 4);
        from[0] += dx * near;
        from[1] += dy * near;
        from[2] += dz * near;
      }
      if (sum <= 0) return { level: 0, from, rush: 0 };
      for (const i of [0, 1, 2] as const) from[i] /= sum;
      return {
        level: Math.min(1, 1.15 * Math.sqrt(sum)),
        from,
        rush: rush / sum,
      };
    },
    /** Metres of water over the ground there. */
    wading([x, y, z]: Vec3): number {
      for (const mark of marks) {
        const far = Math.hypot(mark.x - x, mark.z - z);
        if (!mark.fall && far < Math.max(0.9, mark.half) && mark.y > y - 0.1 && mark.y < y + 1.5)
          return mark.y - y;
      }
      return 0;
    },
    update(seconds: number, daylight: number) {
      time.value = seconds % 3600;
      sky.value.lerpColors(night, day, daylight);
    },
    dispose() {
      gone = true;
      marks = [];
      for (const mesh of meshes.splice(0)) {
        render.remove(mesh);
        mesh.geometry.dispose();
      }
      material.dispose();
    },
  };
}

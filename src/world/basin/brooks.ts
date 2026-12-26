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
import { fallShape, fallShapeOf, fallSkin } from './falls';

/**
 * Each row crosses the water once: where the middle of it is, which way is across, how far it
 * reaches to either side, how many seconds the water has run by then, how hard it runs, how much of
 * it is there, and how deep it is at each point from one bank to the other. On steep rock that is
 * followed by how much higher each of those points lies. `tools/terrain/streams.ts` measures them.
 */
const layout = z.object({
  across: z.number().int().min(2),
  brooks: z.array(
    z.object({
      name: z.string(),
      runs: z.array(z.array(z.array(z.number()))),
      falls: z.array(fallShape),
      /** Still water, as a grid of depths: its corner, which way it drains, and dry below zero. */
      pools: z.array(
        z.object({
          from: z.tuple([z.number(), z.number(), z.number()]),
          step: z.number(),
          wide: z.number().int().min(2),
          way: z.tuple([z.number(), z.number()]),
          deep: z.array(z.number()),
          share: z.array(z.number()),
        }),
      ),
    }),
  ),
});
type Brook = z.infer<typeof layout>['brooks'][number];
const HEAD = 10;
/** Metres a second at which the skin of still water drifts. */
const DRIFT = 0.7;

/** All the water of one stream that lies on something. */
function bed({ runs, pools }: Brook, across: number): BufferGeometry {
  const at: number[] = [];
  const run: number[] = [];
  const share: number[] = [];
  const faces: number[] = [];
  for (const rows of runs)
    rows.forEach((row, i) => {
      const [x = 0, y = 0, z = 0, sx = 0, sz = 0, right = 0, left = 0, clock = 0, fast = 0] = row;
      for (let k = 0; k < across; k++) {
        const o = -right + ((right + left) * k) / (across - 1);
        const n = share.length;
        at.push(x + sx * o, y + (row[HEAD + across + k] ?? 0), z + sz * o);
        run.push(clock, o, fast, row[HEAD + k] ?? 0);
        share.push(row[HEAD - 1] ?? 1);
        // Nothing is drawn where all of it is the pool's.
        if (i && k && ((row[HEAD - 1] ?? 1) > 0 || (rows[i - 1]?.[HEAD - 1] ?? 1) > 0))
          faces.push(n - across - 1, n - across, n, n - across - 1, n, n - 1);
      }
    });
  for (const { from, step, wide, way, deep, share: own } of pools) {
    const first = share.length;
    deep.forEach((depth, n) => {
      const [x, z] = [from[0] + (n % wide) * step, from[2] + Math.floor(n / wide) * step];
      at.push(x, from[1], z);
      run.push((x * way[0] + z * way[1]) / DRIFT, z * way[0] - x * way[1], 0, depth);
      share.push(own[n] ?? 0);
      const four = [n - wide - 1, n - wide, n - 1, n];
      if (n % wide === 0 || n < wide || !four.some((c) => (deep[c] ?? -1) > 0 && (own[c] ?? 0) > 0))
        return;
      const [a, b, c, d] = four.map((each) => each + first) as [number, number, number, number];
      faces.push(a, c, d, a, d, b);
    });
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  geometry.setAttribute('run', new BufferAttribute(new Float32Array(run), 4));
  geometry.setAttribute('share', new BufferAttribute(new Float32Array(share), 1));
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

/** Fresh water: clear over its bed, folded where it runs, and white where it is steep. */
function skin(time: { value: number }, sky: { value: Color }): MeshLambertMaterial {
  const material = new MeshLambertMaterial({
    color: 0x2c6c6c,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    forceSinglePass: true,
  });
  material.userData['grow'] = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, { brookTime: time, brookSky: sky });
    shader.vertexShader =
      'attribute vec4 run;\nattribute float share;\nvarying vec4 brook;\nvarying float brookShare;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n  brook = run;\n  brookShare = share;',
      );
    shader.fragmentShader =
      `uniform float brookTime;\nuniform vec3 brookSky;\nvarying vec4 brook;\nvarying float brookShare;\n${noise}` +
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
          diffuseColor.rgb = mix(diffuseColor.rgb * mix(1.5, 0.75, smoothstep(0.1, 1.2, deep)),
            vec3(0.86, 0.93, 0.92), white);
          diffuseColor.a = bank * max(mix(0.34, 0.8, smoothstep(0.05, 1.1, deep)), 0.9 * white);`,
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
          totalEmissiveRadiance += brookSky * pow(skyOpen, 0.8) * (0.05 + 0.75 * glance) * (1.0 - white);
          diffuseColor.a = max(diffuseColor.a, bank * glance * 0.8 * skyOpen) * brookShare;`,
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
  const airborne = fallSkin(noise, time, sky);
  let marks: { x: number; y: number; z: number; fast: number; fall: number; half: number }[] = [];
  const meshes: Mesh<BufferGeometry, MeshLambertMaterial>[] = [];
  let gone = false;
  const ready = fetch(source)
    .then(async (response) => {
      if (!response.ok) throw new Error(`Brooks request failed (${String(response.status)})`);
      const { across, brooks: found } = layout.parse(await response.json());
      if (gone) return;
      for (const brook of found) {
        const { name, runs, falls } = brook;
        const put = (mesh: Mesh<BufferGeometry, MeshLambertMaterial>) => {
          meshes.push(mesh);
          render.add(mesh, 'world');
        };
        const water = new Mesh(bed(brook, across), material);
        water.name = `brook-${name}`;
        put(water);
        if (falls.length) {
          const air = new Mesh(fallShapeOf(falls), airborne);
          air.name = `brook-${name}-falls`;
          // In front of the pool that it lands in.
          air.renderOrder = 1;
          put(air);
        }
        for (const [x = 0, y = 0, z = 0, , , right = 0, left = 0, , fast = 0] of runs.flat())
          marks.push({ x, y, z, fast, half: Math.min(right, left), fall: 0 });
        for (const { at, way, speed, drop, half } of falls) {
          const n = Math.max(1, Math.round(drop / 1.75));
          for (let i = 1; i <= n; i++) {
            const down = (drop * i) / n;
            const ahead = speed * Math.sqrt(down / 4.9);
            marks.push({
              x: at[0] + way[0] * ahead,
              y: at[1] - down,
              z: at[2] + way[1] * ahead,
              fast: 1,
              half,
              fall: drop,
            });
          }
        }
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
        const force = mark.fall ? Math.min(5, 1.6 * mark.fall) : 0.03 + 0.5 * mark.fast;
        const share = (force / (far2 + 6)) * (mark.fall ? 1 : Math.max(0, 1 - far2 / 1600));
        sum += share;
        // Low ones splash. Only a high one roars.
        rush += share * Math.min(1, mark.fall / 5);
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
      airborne.dispose();
    },
  };
}

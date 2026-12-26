import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  MeshLambertMaterial,
  type Color,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { z } from 'zod';
import { pick } from './stone';

const point = z.tuple([z.number(), z.number(), z.number()]);

/** Water in the air: the edge it leaves, which way, how wide and fast, how far down it lands, and
 * how far round that place foam has something to lie on. `tools/terrain/streams.ts` finds them. */
export const fallShape = z.object({
  at: point,
  way: z.tuple([z.number(), z.number()]),
  half: z.number(),
  speed: z.number(),
  drop: z.number(),
  foot: z.number(),
});
export type Fall = z.infer<typeof fallShape>;

const GRAVITY = 9.8;
/** What a corner belongs to. The shader tells them apart by it. */
const [WATER, FOAM, MIST, DROP] = [0, 1, 2, 3];
/** Points across one tongue of water. */
const ACROSS = 5;

/** A tongue of the fall: where across the edge it starts, how wide it is, and how it leaves. */
interface Tongue {
  readonly middle: number;
  readonly half: number;
  /** How much faster than the rest it leaves the edge, and how far it bulges towards the front. */
  readonly push: number;
  readonly round: number;
  /** How early it breaks up, from 0 for a thick one to 1 for threads. */
  readonly thin: number;
}

/**
 * A fall is never one sheet. A thin veil hangs at the back, a few thick tongues of uneven width
 * leave the edge at different speeds in front of it, and loose threads fly out furthest.
 */
function tongues({ half, at }: Fall): Tongue[] {
  const lot = (i: number, k: number) => pick(i, at[0] + k * 3.7, at[2]);
  const list: Tongue[] = [{ middle: 0, half: half * 0.94, push: 0.86, round: 0.1, thin: 0.55 }];
  const thick = Math.max(2, Math.round(half * 3.2));
  for (let i = 0; i < thick; i++) {
    const wide = (half / thick) * (0.75 + 0.95 * lot(i, 1));
    list.push({
      middle: Math.max(
        wide - half,
        Math.min(half - wide, half * (((2 * i + 1) / thick - 1) * 0.92 + 0.3 * (lot(i, 2) - 0.5))),
      ),
      half: wide,
      push: 0.94 + 0.2 * lot(i, 3),
      round: 0.45 * wide,
      thin: 0.05 + 0.3 * lot(i, 4),
    });
  }
  for (let i = 0; i < thick; i++)
    list.push({
      middle: half * 1.7 * (lot(i, 5) - 0.5),
      half: 0.07 + 0.1 * lot(i, 6),
      push: 1.12 + 0.24 * lot(i, 7),
      round: 0.03,
      thin: 0.75 + 0.25 * lot(i, 8),
    });
  return list;
}

/** Every fall of one stream in one piece, from the back to the front. */
export function fallShapeOf(falls: readonly Fall[]): BufferGeometry {
  const at: number[] = [];
  const normal: number[] = [];
  const kind: number[] = [];
  const flow: number[] = [];
  const faces: number[] = [];
  /** `a` to `d` mean something else for each kind of part. */
  const corner = (
    p: readonly [number, number, number],
    n: readonly [number, number, number],
    what: readonly [kind: number, seed: number, size: number, more: number],
    [a, b, c, d]: readonly [number, number, number, number],
  ) => {
    at.push(...p);
    normal.push(...n);
    kind.push(...what);
    flow.push(a, b, c, d);
    return at.length / 3 - 1;
  };

  for (const fall of falls) {
    const { at: lip, way, speed, drop, half, foot } = fall;
    const [dx, dz] = way;
    // To the left of the way it goes.
    const [sx, sz] = [dz, -dx];
    const [x, y, z] = lip;
    const place = (ahead: number, across: number, up: number): [number, number, number] => [
      x + dx * ahead + sx * across,
      y + up,
      z + dz * ahead + sz * across,
    ];
    // Water that comes down a steep bed is white before it gets to the edge.
    const rough = Math.min(1, Math.max(0, speed - 1.6) * 1.6);
    const last = Math.sqrt((2 * drop) / GRAVITY);
    const lot = (i: number, k: number) => pick(i, x + k * 5.3, z + k);

    // Where it lands: a round of churned water. The pattern on it is painted, and runs outwards.
    const land = speed * last;
    const wide = Math.min(foot, 0.6 + 1.1 * half + 0.34 * Math.sqrt(drop));
    if (wide > 0.5) {
      const middle = corner(
        place(land, 0, 0.02 - drop),
        [0, 1, 0],
        [FOAM, lot(0, 9), wide, drop],
        [0, 0, 0, half],
      );
      const n = 20;
      for (let ring = 1; ring <= 2; ring++)
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          const r = ring / 2;
          const [u, v] = [Math.cos(a) * r, Math.sin(a) * r];
          const c = corner(
            // It lies as wide as the fall is.
            place(land + u * wide, v * (wide + half * 0.5), 0.02 - drop),
            [0, 1, 0],
            [FOAM, lot(0, 9), wide, drop],
            [u * wide, v * (wide + half * 0.5), r, half],
          );
          const side = middle + 1 + ((i + 1) % n);
          if (ring === 1) faces.push(middle, c, side);
          else {
            const beside = side + n;
            faces.push(c - n, c, beside, c - n, beside, side);
          }
        }
    }

    tongues(fall).forEach(({ middle, half: broad, push, round, thin }, i) => {
      const steps = 4 + Math.ceil(last / 0.11);
      const seed = lot(i, 11) * 50;
      for (let k = 0; k <= steps; k++) {
        // It comes over the edge as a part of the stream, and then there is nothing under it.
        const t = -0.2 + ((last + 0.22) * k) / steps;
        const air = Math.max(0, t);
        const ahead = speed * (t + (push - 1) * 0.5 * (1 - Math.exp(-3 * air)));
        const down = 0.5 * GRAVITY * air * air;
        const steep = (GRAVITY * air) / speed;
        const lean = Math.hypot(1, steep);
        // Falling water draws together first, and is torn apart further down.
        const spread = 1 - 0.16 * Math.min(1, air * 2.4) + 0.62 * Math.max(0, air - 0.45);
        for (let c = 0; c < ACROSS; c++) {
          const u = (2 * c) / (ACROSS - 1) - 1;
          const bulge = round * (1 - u * u) * Math.min(1, 0.25 + air * 3);
          const [out, up] = [steep / lean, 1 / lean];
          const turn = u * Math.min(0.85, (round / broad) * 1.7);
          const face = Math.sqrt(1 - turn * turn);
          const me = corner(
            place(ahead + bulge * out, middle * spread + u * broad * spread, bulge * up - down),
            [dx * out * face + sx * turn, up * face, dz * out * face + sz * turn],
            [WATER, seed, broad, thin],
            [air, u, rough, middle + u * broad],
          );
          if (k && c) faces.push(me - ACROSS - 1, me - ACROSS, me, me - ACROSS - 1, me, me - 1);
        }
      }
    });

    // What is thrown up again: soft clouds, and drops that fly in short arcs.
    const clouds = Math.min(16, 3 + Math.round(drop * 0.9));
    const drops = Math.min(34, 14 + Math.round(drop * 3));
    for (let i = 0; i < clouds + drops; i++) {
      const cloud = i < clouds;
      const across = (lot(i, 12) * 2 - 1) * half * 0.95;
      const from = place(land + (lot(i, 13) - 0.4) * 0.5, across, 0.03 - drop);
      const strong = Math.min(1, 0.36 + drop / 14);
      const size = cloud ? strong * (0.45 + 0.75 * lot(i, 14)) : 0.012 + 0.016 * lot(i, 14);
      const first = at.length / 3;
      for (const [u, v] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ] as const)
        corner(
          from,
          [0, 1, 0],
          [cloud ? MIST : DROP, lot(i, 15), size, strong],
          [
            u,
            v,
            (lot(i, 16) * 2 - 1) * (cloud ? 0.5 : 1.1) * dz + dx * (cloud ? 0.5 : 0.6) * lot(i, 17),
            -(lot(i, 16) * 2 - 1) * (cloud ? 0.5 : 1.1) * dx +
              dz * (cloud ? 0.5 : 0.6) * lot(i, 17),
          ],
        );
      faces.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  geometry.setAttribute('part', new BufferAttribute(new Float32Array(kind), 4));
  geometry.setAttribute('flow', new BufferAttribute(new Float32Array(flow), 4));
  geometry.setIndex(faces);
  geometry.computeBoundingSphere();
  // The clouds rise out of it.
  if (geometry.boundingSphere) geometry.boundingSphere.radius += 1.5;
  return geometry;
}

/** Water in the air, the foam where it lands, and what it throws up. */
export function fallSkin(
  noise: string,
  time: { value: number },
  sky: { value: Color },
): MeshLambertMaterial {
  const material = new MeshLambertMaterial({
    color: 0x3f8580,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    forceSinglePass: true,
  });
  material.userData['grow'] = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, { brookTime: time, brookSky: sky });
    shader.vertexShader =
      `uniform float brookTime;
      attribute vec4 part, flow;
      varying vec4 fallPart, fallFlow;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        fallPart = part;
        fallFlow = flow;
        if (part.x > 1.5) {
          // It turns to whoever looks at it, and lives a moment before it starts again.
          bool cloud = part.x < 2.5;
          float life = fract(brookTime * (cloud ? 0.34 + 0.3 * part.y : 1.5 + part.y) + part.y * 17.0);
          vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          float wide = part.z * (cloud ? 0.45 + 1.1 * life : 1.0);
          float turn = part.y * 40.0 + (cloud ? life * 0.7 : 0.0);
          vec2 lean = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * flow.xy;
          transformed += (right * lean.x + up * lean.y) * wide;
          transformed.xz += flow.zw * life * (cloud ? 1.0 : 0.55 + 0.4 * part.w);
          transformed.y += cloud ? wide * 0.35 + part.w * (0.9 * life - 0.25 * life * life)
            : (0.5 + 0.9 * part.w) * (0.6 + part.y) * 4.0 * life * (1.0 - life) * 0.55;
          fallFlow.z = life;
        }`,
      );
    shader.fragmentShader =
      `uniform float brookTime;\nuniform vec3 brookSky;\nvarying vec4 fallPart, fallFlow;\n${noise}` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          /* glsl */ `#include <color_fragment>
          float white = 1.0, cover = 0.0, shade = 1.0;
          const vec3 froth = vec3(0.95, 0.98, 0.97);
          if (fallPart.x < 0.5) {
            float age = fallFlow.x, side = abs(fallFlow.y), thin = fallPart.w;
            // Moves with the water, so it draws out longer the faster that falls.
            float gone = age - brookTime;
            float across = fallFlow.w + fallPart.y;
            float sway = 0.05 * sin(gone * 5.0 + fallPart.y);
            // The further it has fallen, the finer the pieces that it is torn into.
            float torn = smoothstep(0.06, 0.95, age), late = smoothstep(0.5, 1.6, age);
            float ropes = brookNoise(vec2((across + sway) * 7.0, gone * 1.7));
            float threads = brookNoise(vec2((across - sway) * 19.0, gone * 3.1 + 9.0));
            float clots = brookNoise(vec2(across * 4.6 + 5.0, gone * 7.5));
            float shreds = brookNoise(vec2((across + 0.3 * clots) * 5.5 + 9.0, gone * 17.0));
            float spray = brookNoise(vec2((across + 0.3 * shreds) * 13.0, gone * 31.0));
            float body = mix(0.5 * ropes + 0.3 * threads + 0.2 * clots,
              0.24 * ropes + 0.12 * threads + 0.22 * clots + 0.26 * shreds + 0.16 * spray, late);
            // Glass where it bends over the edge, white once air has got into it.
            float glass = 1.0 - smoothstep(0.04, 0.34, age + 0.22 * (body - 0.5) + 0.34 * fallFlow.z);
            white = mix(smoothstep(0.34, 0.68, body + 0.26 * torn), 0.12 * threads, glass);
            // Its sides are never straight.
            side = clamp(side + (0.25 + 0.5 * late) * (0.6 * clots + 0.4 * shreds - 0.4), 0.0, 1.0);
            float rim = (1.0 - side * side) * smoothstep(1.0, 0.86, abs(fallFlow.y));
            // Holes open in it from the sides, more of them the longer it has been in the air.
            float need = mix(0.12, 0.36, torn) + 0.24 * thin - 0.04;
            cover = smoothstep(need, need + mix(0.16, 0.3, torn), body * mix(0.35, 1.25, sqrt(rim)));
            cover *= smoothstep(0.0, 0.22, rim) * mix(0.55, 0.97, white) * mix(1.0, 0.62, thin);
            cover *= smoothstep(-0.01, 0.05, age + 0.04);
            // The far side of every rope of water is in its own shadow.
            shade = mix(0.7 + 0.5 * smoothstep(0.25, 0.7, ropes * 0.6 + threads * 0.4),
              0.82 + 0.4 * smoothstep(0.3, 0.7, body), late);
          } else if (fallPart.x < 1.5) {
            vec2 lay = fallFlow.xy;
            float r = fallFlow.z;
            vec2 way = lay / max(0.08, length(lay));
            // Foam drifts outwards. Two of the same, taking turns, hide that each starts again.
            float one = fract(brookTime * 0.55), two = fract(brookTime * 0.55 + 0.5);
            vec2 grain = vec2(fallPart.y * 31.0);
            float a = brookFolds((lay - way * one * 0.75) * 3.6 + grain);
            float b = brookFolds((lay - way * two * 0.75) * 3.6 + grain + 13.0);
            float froths = mix(a, b, abs(1.0 - 2.0 * one));
            float fine = brookNoise((lay - way * mix(one, two, step(0.5, abs(1.0 - 2.0 * one))) * 0.5) * 13.0 + grain);
            // Boils under the fall, then breaks into flecks, and ripples go on beyond them.
            float core = 1.0 - smoothstep(0.12, 0.8, r + 0.55 * (froths - 0.5));
            float ring = sin(length(lay) * 13.0 - brookTime * 6.5 + 3.0 * froths);
            float flecks = smoothstep(0.42 + 0.26 * r, 0.66 + 0.26 * r, froths + 0.16 * (fine - 0.5));
            white = clamp(core * (0.62 + 0.6 * fine) + flecks, 0.0, 1.0);
            cover = max(0.92 * core * (0.55 + 0.45 * froths), 0.75 * flecks);
            cover = max(cover, 0.16 * smoothstep(0.3, 1.0, ring)) * (1.0 - smoothstep(0.55, 1.0, r));
            shade = 0.78 + 0.3 * fine;
          } else {
            float life = fallFlow.z, r = length(fallFlow.xy);
            if (fallPart.x < 2.5) {
              float puff = brookFolds(fallFlow.xy * 1.7 + fallPart.y * 37.0 + life);
              cover = smoothstep(1.0, 0.1, r + 0.5 * (puff - 0.4)) * 0.3
                * smoothstep(0.0, 0.18, life) * (1.0 - life);
            } else cover = 0.8 * smoothstep(1.0, 0.45, r) * (1.0 - life * life);
          }
          diffuseColor.rgb = mix(diffuseColor.rgb, froth, white) * shade;
          diffuseColor.a = cover;
          if (cover < 0.004) discard;`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          /* glsl */ `#include <emissivemap_fragment>
          {
            // The sky in the smooth part of it, and light that comes through from behind.
            float glance = pow(1.0 - clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0), 3.0);
            totalEmissiveRadiance += mix(brookSky, vec3(dot(brookSky, vec3(0.34))), 0.4 + 0.45 * white)
              * pow(skyOpen, 0.8) * shade
              * mix(0.08 + 0.3 * glance, 0.55, white);
          }`,
        );
  };
  material.customProgramCacheKey = () => 'brook-fall';
  return material;
}

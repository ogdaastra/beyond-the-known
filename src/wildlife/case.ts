import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshStandardMaterial,
} from 'three';
import { entityId, type ColliderHandle, type GameServices, type Vec3 } from '../contracts';
import { hitshape } from '../world/hitbox';

/** Where the empty case lies, and which way its open head end faces. */
export const CASE = { at: [-103, 170] as const, below: 14, turn: 0.62 };

const FIND = 'basin_empty_case';
const LONG = 8.6;
const RINGS = 74;
const SIDES = 44;
/** Half the gap down its back, as an angle. */
const SPLIT = 0.3;

const bump = (t: number, at: number, wide: number) => Math.exp(-(((t - at) / wide) ** 2));

/** Half the width of the body at `t`, from the head at 0 to the tail at 1. */
const girth = (t: number) =>
  1.62 * Math.sin(Math.min(1, t * 3.1 + 0.42) * Math.PI * 0.5) * (1 - 0.93 * t ** 2.1);

/** The skin that something shed in one piece: split down its back, and long since empty. */
export function shedCase(): BufferGeometry {
  const points: number[] = [];
  const tints: number[] = [];
  const thin: number[] = [];
  const faces: number[] = [];
  const colour = new Color();
  const point = (
    x: number,
    y: number,
    z: number,
    tint: number,
    clear: number,
    torn = 0,
  ): number => {
    points.push(x, y, z);
    colour.set(tint);
    tints.push(colour.r, colour.g, colour.b);
    thin.push(clear, torn);
    return points.length / 3 - 1;
  };

  // The body: hoops of thicker skin with thinner stuff between them.
  for (let n = 0; n <= RINGS; n++) {
    const t = n / RINGS;
    const wide = girth(t);
    const hoop = Math.abs(((t * 15) % 1) - 0.5) * 2;
    const rib = Math.max(0, hoop - 0.55) / 0.45;
    // It opened widest over the shoulders. Behind that the seam only parted.
    const gap = SPLIT * (0.25 + 2.5 * bump(t, 0.24, 0.2));
    const curl = bump(t, 0.24, 0.2);
    for (let i = 0; i <= SIDES; i++) {
      const u = (i / SIDES) * 2 - 1;
      // From one lip of the split, down under the body, to the other.
      const a = Math.PI / 2 + gap + ((u + 1) / 2) * (Math.PI * 2 - 2 * gap);
      const lip = Math.max(0, (Math.abs(u) - 0.86) / 0.14);
      const out =
        wide * (1 + 0.035 * rib + 0.11 * lip * lip * curl) + 0.02 * Math.sin(t * 90 + u * 5);
      const x = Math.cos(a) * out;
      // It has sagged between the hoops, and lies on what was its belly.
      const sag = 0.1 * wide * Math.max(0, Math.sin(a)) * (0.5 + 0.5 * Math.sin(t * 17 + 1));
      const y = Math.max(0.02, wide * 0.8 + Math.sin(a) * out * 0.92 - sag);
      // The end that it came out by is ragged.
      const frayed = bump(t, 0, 0.03) * (0.22 * Math.sin(u * 23) + 0.16 * Math.sin(u * 9.3 + 2));
      const z = (0.5 - t) * LONG + 0.16 * lip * Math.sin(t * 40) + frayed;
      const old = Math.sin(t * 31 + u * 9) * Math.sin(u * 17 + t * 12);
      point(
        x + 0.5 * Math.sin((t - 0.2) * 2.2) * t,
        y,
        z,
        rib > 0.35 ? 0x9a7750 : old > 0.4 ? 0xc6ad84 : 0xdac8a4,
        rib > 0.35 ? 0.3 : 1,
        // The wind has got in near the tail, and along the lips of the split.
        Math.max(0.55 * t, 0.75 * lip * lip) * (rib > 0.35 ? 0.45 : 1),
      );
    }
    if (n === 0) continue;
    const row = SIDES + 1;
    const o = (n - 1) * row;
    for (let i = 0; i < SIDES; i++)
      faces.push(o + i, o + row + i, o + row + i + 1, o + i, o + row + i + 1, o + i + 1);
  }

  /** A hollow sleeve that something drew a limb out of. */
  const sleeve = (spine: readonly Vec3[], half: (t: number) => number) => {
    const around = 9;
    let last = -1;
    spine.forEach((p, n) => {
      const t = n / (spine.length - 1);
      const a = spine[Math.max(0, n - 1)] ?? p;
      const b = spine[Math.min(spine.length - 1, n + 1)] ?? p;
      const way = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
      const long = Math.max(1e-4, Math.hypot(...way));
      const [wx, wy, wz] = way.map((v) => v / long) as [number, number, number];
      const flat = Math.max(1e-4, Math.hypot(wx, wz));
      const side = [wz / flat, 0, -wx / flat] as const;
      const top = [-(wx * wy) / flat, flat, -(wz * wy) / flat] as const;
      const first = points.length / 3;
      for (let i = 0; i < around; i++) {
        const turn = (i / around) * Math.PI * 2;
        const [c, s, h] = [Math.cos(turn), Math.sin(turn), half(t)];
        point(
          p[0] + (side[0] * c + top[0] * s) * h,
          // Empty, it has gone flat where it lies on the ground.
          Math.max(0.012, p[1] + top[1] * s * h * (0.45 + 0.55 * Math.min(1, p[1] / 0.5))),
          p[2] + (side[2] * c + top[2] * s) * h,
          Math.sin(t * 34) > 0.72 ? 0x9a7750 : 0xd2bd96,
          0.7,
          0.42 * t,
        );
      }
      if (last >= 0)
        for (let i = 0; i < around; i++) {
          const j = (i + 1) % around;
          faces.push(last + i, first + i, first + j, last + i, first + j, last + j);
        }
      last = first;
    });
  };
  const limb = (side: number, from: number, reach: number, back: number, turned: number) => {
    const wide = girth(from);
    const z = (0.5 - from) * LONG;
    const steps = 22;
    const spine: Vec3[] = [];
    for (let n = 0; n <= steps; n++) {
      const t = n / steps;
      // Out of the side, down to the ground at the first joint, and then wherever it fell.
      const down = Math.min(1, t / 0.36);
      const lies = Math.max(0, t - 0.36) / 0.64;
      const x = side * (wide * 0.9 + reach * (0.34 * down + 0.66 * lies) - 0.1 * lies * lies);
      const y = 0.6 * wide * (1 - down) ** 1.4 + 0.3 * Math.sin(Math.PI * down) + 0.05;
      const drift = back * lies ** 1.5 + turned * Math.sin(lies * 4.4) * lies;
      spine.push([x, y + 0.1 * bump(t, 0.7, 0.06), z - drift - 0.12 * down]);
    }
    const joint = (t: number) => 0.28 * bump(t, 0.36, 0.04) + 0.34 * bump(t, 0.7, 0.035);
    sleeve(spine, (t) => 0.21 * (1 - 0.84 * t) * (1 + joint(t)));
    // Three claws at the end of it.
    const end = spine.at(-1) ?? [0, 0, 0];
    for (const spread of [-0.6, 0, 0.6])
      sleeve(
        [0, 0.5, 1].map((t): Vec3 => [
          end[0] + side * 0.24 * t * Math.cos(spread),
          0.05 + 0.05 * Math.sin(Math.PI * t),
          end[2] - 0.24 * t * Math.sin(spread),
        ]),
        (t) => 0.034 * (1 - 0.95 * t),
      );
  };
  // Three to a side. The third on the left has broken off short.
  limb(1, 0.2, 1.9, -0.7, 0.2);
  limb(-1, 0.21, 1.6, -1.1, -0.15);
  limb(1, 0.36, 2.2, 0.8, -0.25);
  limb(-1, 0.35, 2.3, 0.3, 0.3);
  limb(1, 0.52, 1.5, 1.9, 0.12);
  limb(-1, 0.53, 0.5, 0.3, 0);

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(tints, 3));
  geometry.setAttribute('thin', new Float32BufferAttribute(thin, 2));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

/** The skin of it, before the renderer has seen it. */
export function horn(): MeshStandardMaterial {
  return new MeshStandardMaterial({
    vertexColors: true,
    side: DoubleSide,
    roughness: 0.42,
    metalness: 0,
  });
}

/** Lets daylight through, the way old horn does, and through the holes in it. */
export function weather(material: MeshStandardMaterial, day: { value: number }): void {
  const base = material.onBeforeCompile.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    base(shader, renderer);
    shader.uniforms.caseDay = day;
    shader.vertexShader =
      'attribute vec2 thin; varying vec2 caseThin; varying vec3 casePoint;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        caseThin = thin;
        casePoint = position;`,
      );
    shader.fragmentShader =
      `uniform float caseDay; varying vec2 caseThin; varying vec3 casePoint;
      float caseDot(vec3 p) { return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.55); }
      float caseNoise(vec3 p) {
        vec3 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        vec2 o = vec2(0.0, 1.0);
        return mix(
          mix(mix(caseDot(i), caseDot(i + o.yxx), f.x),
              mix(caseDot(i + o.xyx), caseDot(i + o.yyx), f.x), f.y),
          mix(mix(caseDot(i + o.xxy), caseDot(i + o.yxy), f.x),
              mix(caseDot(i + o.xyy), caseDot(i + o.yyy), f.x), f.y), f.z);
      }
      ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float caseWorn = 0.62 * caseNoise(casePoint * vec3(3.1, 3.1, 1.9))
            + 0.38 * caseNoise(casePoint * vec3(9.0, 9.0, 6.0));
          float caseTorn = caseWorn - (1.04 - 0.66 * caseThin.y);
          if (caseTorn > 0.0) discard;
          // Fine lines run the length of it, and old sand has settled low down.
          float caseLine = sin(atan(casePoint.y - 0.9, casePoint.x) * 74.0 + casePoint.z * 1.3);
          float caseSand = smoothstep(0.42, 0.05, casePoint.y + 0.2 * (caseWorn - 0.5));
          diffuseColor.rgb *= (0.93 + 0.07 * caseLine) * (0.78 + 0.44 * caseWorn);
          // Whatever is left round a hole has gone dark and dry.
          diffuseColor.rgb *= 1.0 - 0.6 * smoothstep(-0.075, 0.0, caseTorn);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.36, 0.27), 0.65 * caseSand);`,
        )
        .replace(
          '#include <opaque_fragment>',
          `#include <opaque_fragment>
          gl_FragColor.rgb += diffuseColor.rgb * vec3(1.0, 0.76, 0.5) * caseThin.x
            * (1.0 - caseSand) * caseDay * 0.3;`,
        );
  };
  material.customProgramCacheKey = () => 'land-shed-case';
  material.needsUpdate = true;
}

/** The empty case on the shore, and the walls that stop anybody walking through its sides. */
export class ShedCase {
  private mesh: Mesh<BufferGeometry, MeshStandardMaterial> | null = null;
  private readonly walls: ColliderHandle[] = [];
  private forget: (() => void) | null = null;
  private readonly day = { value: 1 };

  update(
    { render, physics, world }: Pick<GameServices, 'render' | 'physics' | 'world'>,
    day: number,
  ): void {
    this.day.value = day;
    if (this.mesh) return;
    const { at, turn } = CASE;
    const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
    const place = (x: number, z: number) =>
      [at[0] + x * cos + z * sin, at[1] + z * cos - x * sin] as const;
    const under = (x: number, z: number) => world.heightAt(x, z, CASE.below);
    const floor = under(...at);
    const head = under(...place(0, LONG / 2));
    const tail = under(...place(0, -LONG / 2));
    if (floor === null || head === null || tail === null) return;
    const geometry = shedCase();
    this.bed(geometry, (x, z) => (under(...place(x, z)) ?? floor) - floor);
    const mesh = new Mesh(geometry, horn());
    mesh.name = 'land-shed-case';
    mesh.position.set(at[0], floor, at[1]);
    mesh.rotation.y = turn;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    render.add(mesh, 'world');
    weather(mesh.material, this.day);
    this.mesh = mesh;
    this.forget = hitshape(physics, FIND, mesh);
    // Short walls down each side, open at the head.
    for (const side of [-1, 1])
      for (let i = 0; i < 6; i++) {
        const t = 0.1 + i * 0.14;
        const z = (0.5 - t) * LONG;
        const x = side * girth(t) * 0.98 + 0.5 * Math.sin((t - 0.2) * 2.2) * t;
        const [wx, wz] = place(x, z);
        const y = under(wx, wz) ?? floor;
        this.walls.push(
          physics.addCollider({
            shape: { kind: 'box', halfExtents: [0.09, girth(t) * 0.62, LONG * 0.075] },
            position: [wx, y + girth(t) * 0.55, wz],
            turn,
            group: 'static',
            userData: entityId(FIND),
          }),
        );
      }
  }

  /** Settle it on uneven ground. */
  private bed(geometry: BufferGeometry, rise: (x: number, z: number) => number): void {
    const at = geometry.getAttribute('position');
    for (let i = 0; i < at.count; i++) at.setY(i, at.getY(i) + rise(at.getX(i), at.getZ(i)));
    at.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
  }

  dispose({ render, physics }: Pick<GameServices, 'render' | 'physics'>): void {
    for (const wall of this.walls.splice(0)) physics.removeCollider(wall);
    if (!this.mesh) return;
    this.forget?.();
    this.forget = null;
    render.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh = null;
  }
}

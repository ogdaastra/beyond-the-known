import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshLambertMaterial } from 'three';
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js';

/** Seconds from the first flake that comes loose until the last one is gone. */
export const CRUMBLES = 4.4;
/** Metres across that a flake is at the most. */
const FLAKE = 0.07;

/**
 * Something that rust alone held together. It comes apart into flakes of its own plating, the thin
 * edges and the top of it first, and they sink through the water, rocking as they go, into the silt.
 */
export class Crumble {
  readonly mesh: Mesh<BufferGeometry, MeshLambertMaterial>;
  private readonly age = { value: 0 };
  private readonly drift = { value: 1 };

  /** Drawn where `whole` is, in the same colours. */
  constructor(whole: Mesh, still: boolean) {
    this.drift.value = still ? 0 : 1;
    const material = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
    material.onBeforeCompile = (shader) => {
      shader.uniforms['age'] = this.age;
      shader.uniforms['drift'] = this.drift;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          /* glsl */ `#include <common>
          attribute vec4 flake;
          uniform float age, drift;`,
        )
        .replace(
          '#include <project_vertex>',
          /* glsl */ `
          vec3 loose = transformed - flake.xyz;
          float since = max(0.0, age - 1.9 * fract(flake.w));
          float seed = 6.2832 * fract(flake.w * 7.31);
          float rock = drift * since;
          float c = cos(rock * (1.5 + sin(seed))), s = sin(rock * (1.5 + sin(seed)));
          loose.yz = mat2(c, s, -s, c) * loose.yz;
          loose.xy = mat2(c, -s, s, c) * loose.xy;
          transformed = flake.xyz + loose * (1.0 - smoothstep(0.9, 2.5, since));
          vec4 lying = modelMatrix * vec4(transformed, 1.0);
          // It starts slowly, and then the water lets it go no faster.
          float sunk = 0.3 * (since - 0.5 * (1.0 - exp(-2.0 * since)));
          lying.y -= drift * sunk;
          lying.xz += drift * 0.16 * since * vec2(cos(seed), sin(seed));
          lying.xz += drift * 0.05 * min(1.0, since) * vec2(sin(3.0 * since + seed), cos(2.3 * since + seed));
          vec4 mvPosition = viewMatrix * lying;
          gl_Position = projectionMatrix * mvPosition;`,
        );
    };
    material.customProgramCacheKey = () => 'crumble';
    // The shapes are kept in millimetres.
    const flake = FLAKE / whole.matrixWorld.getMaxScaleOnAxis();
    const loose = plain(whole.geometry);
    const geometry = new TessellateModifier(1.5 * flake, 4).modify(loose);
    if (geometry !== loose) loose.dispose();
    geometry.setAttribute('flake', flakes(geometry, flake));
    this.mesh = new Mesh(geometry, material);
    this.mesh.name = 'crumbling';
    this.mesh.matrixAutoUpdate = false;
    this.mesh.matrix.copy(whole.matrixWorld);
    this.mesh.matrixWorldNeedsUpdate = true;
    this.mesh.frustumCulled = false;
  }

  /** Returns whether anything of it is left. */
  update(dt: number): boolean {
    this.age.value += dt;
    return this.age.value < CRUMBLES;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/** The same with every number written out, because the packed ones lose their meaning when cut. */
function plain(geometry: BufferGeometry): BufferGeometry {
  const out = new BufferGeometry();
  const { index } = geometry;
  for (const name of ['position', 'normal', 'color']) {
    const packed = geometry.getAttribute(name);
    const count = index?.count ?? packed.count;
    const values = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const at = index ? index.getX(i) : i;
      values.set([packed.getX(at), packed.getY(at), packed.getZ(at)], i * 3);
    }
    out.setAttribute(name, new BufferAttribute(values, 3));
  }
  return out;
}

/**
 * Which flake each corner belongs to: the middle of it, and when it comes loose. That is its own
 * chance, and sooner near the top. Faces that lie close together and look the same way are one flake.
 */
function flakes(geometry: BufferGeometry, size: number): BufferAttribute {
  const place = geometry.getAttribute('position');
  const way = geometry.getAttribute('normal');
  geometry.computeBoundingBox();
  const top = geometry.boundingBox?.max.y ?? 1;
  const tall = Math.max(1e-6, top - (geometry.boundingBox?.min.y ?? 0));
  const all = new Map<string, { at: number[]; sum: [number, number, number] }>();
  for (let i = 0; i + 2 < place.count; i += 3) {
    const middle = (axis: 'getX' | 'getY' | 'getZ') =>
      (place[axis](i) + place[axis](i + 1) + place[axis](i + 2)) / 3;
    const [x, y, z] = [middle('getX'), middle('getY'), middle('getZ')];
    const key = [
      ...[x, y, z].map((v) => Math.floor(v / size)),
      ...[way.getX(i), way.getY(i), way.getZ(i)].map(Math.round),
    ].join();
    let flake = all.get(key);
    if (!flake) all.set(key, (flake = { at: [], sum: [0, 0, 0] }));
    flake.at.push(i);
    flake.sum[0] += x;
    flake.sum[1] += y;
    flake.sum[2] += z;
  }
  const out = new Float32Array(place.count * 4);
  for (const { at, sum } of all.values()) {
    const [x, y, z] = sum.map((v) => v / at.length) as typeof sum;
    const when = 0.45 * ((top - y) / tall) + 0.54 * Math.random();
    for (const i of at) for (let k = 0; k < 3; k++) out.set([x, y, z, when], (i + k) * 4);
  }
  return new BufferAttribute(out, 4);
}

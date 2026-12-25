import { BufferAttribute, DoubleSide, Mesh, MeshLambertMaterial, type BufferGeometry } from 'three';
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js';

/** Seconds from the first flake that comes loose until the last one is gone. */
export const CRUMBLES = 3.2;
/** Metres across that a flake is at the most. */
const FLAKE = 0.09;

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
          float since = max(0.0, age - 1.3 * fract(flake.w));
          float seed = 6.2832 * fract(flake.w * 7.31);
          float rock = drift * since;
          float c = cos(rock * (1.5 + sin(seed))), s = sin(rock * (1.5 + sin(seed)));
          loose.yz = mat2(c, s, -s, c) * loose.yz;
          loose.xy = mat2(c, -s, s, c) * loose.xy;
          transformed = flake.xyz + loose * (1.0 - smoothstep(0.5, 1.9, since));
          vec4 lying = modelMatrix * vec4(transformed, 1.0);
          // It starts slowly, and then the water lets it go no faster.
          float sunk = 0.42 * (since - 0.5 * (1.0 - exp(-2.0 * since)));
          lying.y -= drift * sunk;
          lying.xz += drift * 0.16 * since * vec2(cos(seed), sin(seed));
          lying.xz += drift * 0.05 * min(1.0, since) * vec2(sin(3.0 * since + seed), cos(2.3 * since + seed));
          vec4 mvPosition = viewMatrix * lying;
          gl_Position = projectionMatrix * mvPosition;`,
        );
    };
    material.customProgramCacheKey = () => 'crumble';
    const cut = new TessellateModifier(FLAKE, 5).modify(whole.geometry);
    const geometry = cut.index ? cut.toNonIndexed() : cut;
    if (geometry !== cut) cut.dispose();
    geometry.setAttribute('flake', flakes(geometry));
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

/** The middle of each triangle, and when it comes loose: its own chance, and sooner near the top. */
function flakes(geometry: BufferGeometry): BufferAttribute {
  const place = geometry.getAttribute('position');
  geometry.computeBoundingBox();
  const top = geometry.boundingBox?.max.y ?? 1;
  const tall = Math.max(0.01, top - (geometry.boundingBox?.min.y ?? 0));
  const out = new Float32Array(place.count * 4);
  for (let i = 0; i + 2 < place.count; i += 3) {
    const middle = (axis: 'getX' | 'getY' | 'getZ') =>
      (place[axis](i) + place[axis](i + 1) + place[axis](i + 2)) / 3;
    const [x, y, z] = [middle('getX'), middle('getY'), middle('getZ')];
    const when = 0.45 * ((top - y) / tall) + 0.54 * Math.random();
    for (let k = 0; k < 3; k++) out.set([x, y, z, when], (i + k) * 4);
  }
  return new BufferAttribute(out, 4);
}

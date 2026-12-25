import {
  BufferGeometry,
  DataTexture,
  Float32BufferAttribute,
  LinearFilter,
  LinearMipmapLinearFilter,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  RepeatWrapping,
  type Object3D,
} from 'three';
import type { TerrainTile } from '../../contracts';

const depth = 0.58;

/** Metres that one tile of the froth covers. */
const TILE = 5.2;
const SIZE = 256;

/**
 * Froth seen from above, as a tile that repeats. Red is the thin walls between its bubbles and
 * green is where it has gathered. It is laid flat over the water, the same size both ways: how wide
 * the strand is depends on the slope, so a pattern tied to that would be drawn out into streaks.
 */
export function froth() {
  const CELLS = 15;
  let seed = 911;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const points = Array.from({ length: CELLS * CELLS }, () => [random(), random()] as const);
  const turn = (Math.PI * 2) / SIZE;
  const LUMPS = 32;
  const lumps = Array.from({ length: LUMPS * LUMPS }, random);
  /** Uneven from one hand's width to the next, and the same at opposite edges. */
  const lump = (i: number, j: number) => {
    const u = Math.floor(i),
      v = Math.floor(j);
    const s = MathUtils.smoothstep(i - u, 0, 1),
      t = MathUtils.smoothstep(j - v, 0, 1);
    const at = (m: number, n: number) => lumps[(m % LUMPS) + (n % LUMPS) * LUMPS] ?? 0;
    return MathUtils.lerp(
      MathUtils.lerp(at(u, v), at(u + 1, v), s),
      MathUtils.lerp(at(u, v + 1), at(u + 1, v + 1), s),
      t,
    );
  };
  const pixels = new Uint8Array(SIZE * SIZE * 4);
  for (let j = 0, at = 0; j < SIZE; j++) {
    for (let i = 0; i < SIZE; i++, at += 4) {
      const a = i * turn,
        b = j * turn;
      const gathered =
        0.5 +
        0.2 * Math.sin(a + 2 * b + 1.4 * Math.sin(b)) +
        0.17 * Math.sin(2 * a - b + 1.1 * Math.sin(2 * a + 1)) +
        0.13 * Math.sin(3 * a + 2 * b + 4);
      // Pulled about by the water, so that no bubble is a neat cell.
      const [p, q] = [(i * LUMPS) / SIZE, (j * LUMPS) / SIZE];
      const x = (i * CELLS) / SIZE + 0.3 * Math.sin(3 * b + Math.sin(2 * a)) + 0.75 * lump(p, q),
        y = (j * CELLS) / SIZE + 0.3 * Math.sin(2 * a + Math.sin(3 * b)) + 0.75 * lump(q, p);
      const u = Math.floor(x),
        v = Math.floor(y);
      let first = 9,
        second = 9;
      for (let m = v - 1; m <= v + 1; m++) {
        for (let n = u - 1; n <= u + 1; n++) {
          const wrap = (k: number) => ((k % CELLS) + CELLS) % CELLS;
          const [px, py] = points[wrap(m) * CELLS + wrap(n)] ?? [0, 0];
          const away = Math.hypot(n + px - x, m + py - y);
          if (away < first) [first, second] = [away, first];
          else if (away < second) second = away;
        }
      }
      const wall = 1 - MathUtils.smoothstep(second - first, 0, 0.1 + 0.42 * gathered);
      // The walls are torn here and there, or it would look like a net.
      const torn = MathUtils.smoothstep(lump(p + 9, q + 17) + 0.5 * gathered, 0.35, 0.95);
      pixels[at] = 255 * wall * torn;
      pixels[at + 1] = 255 * MathUtils.clamp(gathered, 0, 1);
      pixels[at + 3] = 255;
    }
  }
  const map = new DataTexture(pixels, SIZE, SIZE);
  map.name = 'shore-froth';
  map.wrapS = map.wrapT = RepeatWrapping;
  map.minFilter = LinearMipmapLinearFilter;
  map.magFilter = LinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

// `down` is 0 at the waterline and 1 where the strand ends, so it narrows on steep slopes. Both
// borders are transparent, and the upper one wanders, so the edges of the ground never show in it.
const lay = `
  vec2 froth = texture2D(map, vMapUv).rg;
  float line = seaDown - 0.08 - 0.22 * froth.g;
  float foam = max(
    (1.0 - smoothstep(0.0, 0.1, abs(line))) * (0.34 + 0.66 * froth.r),
    (1.0 - smoothstep(0.03, 0.34, abs(line - 0.1))) * froth.r * smoothstep(0.2, 0.7, froth.g));
  diffuseColor.rgb = mix(vec3(0.041, 0.468, 0.445), vec3(0.88, 0.913, 0.783), foam);
  diffuseColor.a = (0.24 + 0.62 * foam) * (1.0 - min(1.0, seaDown * seaDown))
    * smoothstep(0.0, 0.1, seaDown - 0.07 * froth.g);
`;

function wash() {
  const material = new MeshBasicMaterial({
    map: froth(),
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  material.defines = { BTK_STRAND: 1 };
  material.userData['grow'] = ((shader) => {
    shader.vertexShader =
      'attribute float down;\nvarying float seaDown;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nseaDown = down;',
      );
    shader.fragmentShader =
      'varying float seaDown;\n' + shader.fragmentShader.replace('#include <map_fragment>', lay);
  }) satisfies MeshBasicMaterial['onBeforeCompile'];
  return material;
}

/** What the foam needs to know about a tile: its corners, its faces, and what to hang it from. */
interface Shore {
  readonly tile: Pick<TerrainTile, 'positions' | 'colours' | 'solid'>;
  readonly root: Object3D;
}

/** Foam where the land goes under water at this level. */
export function createStrand(level = 0) {
  const parts = new Map<Object3D, Mesh<BufferGeometry, MeshBasicMaterial>>();
  let material: MeshBasicMaterial | undefined;
  return {
    // Project only the faces that cross the shallow band. Interpolating the true heights finds the
    // waterline inside each of them.
    add({ tile: { positions, colours, solid }, root }: Shore) {
      if (!solid || parts.has(root)) return;
      const xyz: number[] = [],
        uv: number[] = [],
        down: number[] = [];
      const { x, z } = root.position;
      const y = (n: number) => (positions[3 * n + 1] ?? 0) - level;
      for (let i = 0; i < solid.length; i += 3) {
        const a = solid[i] ?? 0,
          b = solid[i + 1] ?? 0,
          c = solid[i + 2] ?? 0;
        const [ya, yb, yc] = [y(a), y(b), y(c)];
        if (Math.max(ya, yb, yc) <= -depth || Math.min(ya, yb, yc) >= 0) continue;
        // No swell reaches into a cave.
        if ((colours[4 * a + 3] ?? 0) < 22000) continue;
        for (const id of [a, b, c]) {
          const u = positions[3 * id] ?? 0,
            v = positions[3 * id + 2] ?? 0;
          xyz.push(u, level + 0.008, v);
          uv.push((x + u) / TILE, (z + v) / TILE);
          down.push(-y(id) / depth);
        }
      }
      if (!xyz.length) return;
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new Float32BufferAttribute(xyz, 3));
      geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
      geometry.setAttribute('down', new Float32BufferAttribute(down, 1));
      material ??= wash();
      const mesh = new Mesh(geometry, material);
      mesh.name = 'basin-strand';
      mesh.renderOrder = 2;
      root.add(mesh);
      parts.set(root, mesh);
    },
    remove(root: Object3D) {
      const mesh = parts.get(root);
      if (!mesh) return;
      root.remove(mesh);
      parts.delete(root);
      mesh.geometry.dispose();
      if (parts.size === 0 && material) {
        material.map?.dispose();
        material.dispose();
        material = undefined;
      }
    },
  };
}

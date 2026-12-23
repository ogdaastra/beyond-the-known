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
  SRGBColorSpace,
  type Object3D,
} from 'three';
import type { TerrainTile } from '../../world/terrain/tile-file';

const depth = 0.58;

// The width coordinate follows sea depth, so the strand narrows on steep slopes.
// Both borders are transparent. Repeat the broken edge along the shore only.
function wash() {
  const w = 256,
    h = 64;
  const pixels = new Uint8Array(w * h * 4);
  for (let i = 0; i < w; i++) {
    const a = (i * 2 * Math.PI) / w;
    const ripple = Math.sin(5 * a + 2.3 * Math.cos(a * 3));
    const lip =
      0.17 + 0.056 * Math.sin(3 * a) + 0.036 * Math.cos(9 * a + ripple) + 0.022 * Math.sin(19 * a);
    const breaks = 0.58 + 0.22 * Math.cos(a * 5) + 0.18 * Math.sin(a * 2);
    for (let j = 1; j < h - 1; j++) {
      const v = j / (h - 1);
      const swash = Math.sin(23 * a + 0.22 * j + 3 * ripple);
      const speck = Math.sin(i * 15.12 + j * 21.19) * 782.75;
      const grain = speck - Math.floor(speck);
      const line = v - lip + 0.025 * swash + 0.046 * (grain - 0.5);
      const edge = 1 - MathUtils.smoothstep(Math.abs(line), 0.006, 0.06 + 0.05 * breaks);
      const lace =
        (1 - MathUtils.smoothstep(Math.abs(line - 0.085), 0.02, 0.22)) *
        MathUtils.smoothstep(grain + 0.18 * swash, 0.38, 0.89);
      const froth = Math.max(edge * (0.86 + 0.14 * grain), lace);
      const offset = (w * j + i) * 4;
      pixels[offset] = 57 + 184 * froth;
      pixels[offset + 1] = 182 + 63 * froth;
      pixels[offset + 2] = 178 + 51 * froth;
      pixels[offset + 3] = 255 * (0.24 + 0.74 * froth * breaks) * (1 - v * v) * Math.min(1, v * 20);
    }
  }
  const map = new DataTexture(pixels, w, h);
  map.wrapS = RepeatWrapping;
  map.minFilter = LinearMipmapLinearFilter;
  map.magFilter = LinearFilter;
  map.generateMipmaps = true;
  map.colorSpace = SRGBColorSpace;
  map.needsUpdate = true;
  return new MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false });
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
        uv: number[] = [];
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
          uv.push((x + u) * 0.14 + (z + v) * 0.09, -y(id) / depth);
        }
      }
      if (!xyz.length) return;
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new Float32BufferAttribute(xyz, 3));
      geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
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

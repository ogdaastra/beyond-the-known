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

export function createStrand() {
  const parts = new Map<Object3D, Mesh<BufferGeometry, MeshBasicMaterial>>();
  let material: MeshBasicMaterial | undefined;
  return {
    // Project only indexed terrain faces crossing the shallow band. Interpolating
    // the original signed heights locates the waterline inside each triangle.
    add(tile: Mesh) {
      const index = tile.geometry.index;
      if (!index || parts.has(tile)) return;
      const positions = tile.geometry.getAttribute('position');
      const xyz: number[] = [],
        uv: number[] = [];
      const { x, y, z } = tile.position;
      for (let i = 0; i < index.count; i += 3) {
        const a = index.getX(i),
          b = index.getX(i + 1),
          c = index.getX(i + 2);
        const ya = positions.getY(a) + y,
          yb = positions.getY(b) + y,
          yc = positions.getY(c) + y;
        if (Math.max(ya, yb, yc) <= -depth || Math.min(ya, yb, yc) >= 0) continue;
        for (const id of [a, b, c]) {
          const u = positions.getX(id),
            v = positions.getZ(id);
          xyz.push(u, 0.008 - y, v);
          uv.push((x + u) * 0.14 + (z + v) * 0.09, -(positions.getY(id) + y) / depth);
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
      tile.add(mesh);
      parts.set(tile, mesh);
    },
    remove(tile: Object3D) {
      const mesh = parts.get(tile);
      if (!mesh) return;
      tile.remove(mesh);
      parts.delete(tile);
      mesh.geometry.dispose();
      if (parts.size === 0 && material) {
        material.map?.dispose();
        material.dispose();
        material = undefined;
      }
    },
  };
}

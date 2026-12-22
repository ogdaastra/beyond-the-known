import {
  BufferGeometry,
  Color,
  DataTexture,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  InstancedMesh,
  LinearFilter,
  Matrix4,
  MeshBasicMaterial,
  Points,
  PointsMaterial,
  Vector3,
} from 'three';
import type { GameServices } from '../../contracts';

// Clumps on the flanks of the two shelves. Leave the centre line open.
// Metres in the same world space as heightAt. An unloaded floor removes its clump.
const beds = [
  [-50, -14, 1.55],
  [-43, -18, 1.25],
  [-49, -24, 1.75],
  [-53, -30, 1.2],
  [-46, -37, 1.65],
  [-56, -39, 1.9],
  [-65, -41, 1.35],
  [-70, -46, 2.3],
  [-75, -49, 1.65],
  [-66, -53, 1.9],
  [-78, -59, 1.35],
  [-74, -67, 1.8],
] as const;
const offsets = [
  [0, 0, 1],
  [-1.35, -0.5, 0.57],
  [1.2, 0.55, 0.67],
  [0.25, 1.42, 0.38],
] as const;

// Three overlapping, fluted funnels. Alternate dark and light folds as the
// lip opens. A narrow pale rim catches the last blue light at depth.
function funnel() {
  const xyz: number[] = [],
    rgb: number[] = [],
    indices: number[] = [];
  const tint = new Color();
  for (const [direction, height] of [
    [-1, 0.58],
    [1, 0.75],
    [0, 1],
  ] as const) {
    let prev = 0;
    for (const [y, r, hex] of [
      [0, 0.048, 0x09162c],
      [0.5, 0.105, 0x163554],
      [0.8, 0.32, 0x30959c],
      [0.96, 0.37, 0x69dfa4],
      [1, 0.34, 0xffe294],
    ] as const) {
      const row = xyz.length / 3;
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6 + 0.43 * y;
        const radius = r * (i % 2 ? 0.78 : 1) * height;
        xyz.push(
          direction * (0.069 + 0.37 * y) + radius * Math.cos(a),
          height * y * (i % 2 ? 0.95 : 1),
          0.15 * direction * y + radius * Math.sin(a),
        );
        tint.setHex(hex).multiplyScalar((i % 2 ? 0.47 : 1) * (0.85 + 0.15 * Math.cos(a)));
        rgb.push(tint.r, tint.g, tint.b);
        if (y > 0) {
          const j = (i + 1) % 12;
          indices.push(prev + i, row + i, row + j, prev + i, row + j, prev + j);
        }
      }
      prev = row;
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(xyz, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(rgb, 3));
  geometry.setIndex(indices);
  return geometry;
}

export function attachShelf(
  bus: GameServices['bus'],
  render: Pick<GameServices['render'], 'add' | 'remove' | 'camera'>,
  world: Pick<GameServices['world'], 'heightAt'>,
) {
  const cups = new InstancedMesh(
    funnel(),
    new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }),
    beds.length * offsets.length,
  );
  cups.name = 'shelf-funnels';
  const sheen = new Color();
  const matrix = new Matrix4(),
    scale = new Vector3();
  function anchor() {
    let n = 0;
    for (const [cx, cz, h] of beds)
      for (const [dx, dz, s] of offsets) {
        const x = cx + dx,
          z = cz + dz,
          y = world.heightAt(x, z);
        if (y === null || y > -3) continue;
        matrix
          .makeRotationY(0.42 * x + 1.3 * z)
          .scale(scale.setScalar(h * s))
          .setPosition(x, y - 0.055, z);
        // Deep cups return more cool light, still attenuated by the sea pass.
        const deep = Math.min(1, Math.max(0, (-y - 7) / 13));
        cups.setColorAt(n, sheen.setRGB(1, 1.14 + 2.6 * deep, 1.6 + 5 * deep));
        cups.setMatrixAt(n++, matrix);
      }
    cups.count = n;
    cups.instanceMatrix.needsUpdate = true;
    if (cups.instanceColor) cups.instanceColor.needsUpdate = true;
    cups.computeBoundingSphere();
  }
  anchor();
  const load = bus.on('world:chunk-loaded', anchor);
  const unload = bus.on('world:chunk-unloaded', anchor);
  render.add(cups);

  // A small, wrapping volume keeps the same flecks in world space between
  // strokes. The simulation clock stops drift in menus. No random frame noise.
  const seeds = new Float32Array(240 * 3);
  for (let i = 0; i < seeds.length; i++) seeds[i] = 16 * ((Math.sin(13.17 * i + 4.6) * 547.3) % 1);
  const pos = new Float32BufferAttribute(new Float32Array(seeds.length), 3);
  pos.setUsage(DynamicDrawUsage);
  // Round and soft-edged. Without this a fleck beside the eye is a plain grey square.
  const side = 32;
  const speck = new Uint8Array(side * side * 4).fill(255);
  for (let i = 0; i < side * side; i++) {
    const r = Math.hypot((i % side) - 15.5, Math.floor(i / side) - 15.5) / 15.5;
    speck[i * 4 + 3] = 255 * Math.min(1, Math.max(0, 1 - r) * 2.2);
  }
  const map = new DataTexture(speck, side, side);
  map.magFilter = map.minFilter = LinearFilter;
  map.needsUpdate = true;
  const cloud = new Points(
    new BufferGeometry().setAttribute('position', pos),
    new PointsMaterial({
      color: 0xa3dbd1,
      size: 0.026,
      map,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    }),
  );
  cloud.name = 'shelf-drift';
  cloud.frustumCulled = false;
  cloud.visible = false;
  render.add(cloud);
  const last = new Vector3(Infinity, 0, 0);
  let previous = -1;
  const medium = bus.on('player:medium-changed', ({ medium, around }) => {
    // The drift follows the eye, so it would float indoors as well.
    cloud.visible = medium === 'water' && around === undefined;
  });
  const wrap = (v: number, centre: number) => v - 16 * Math.floor((v - centre + 8) / 16);
  return {
    update(seconds: number, still: boolean) {
      const eye = render.camera.position;
      // Cull the entire bed beyond its extent and the sea visibility range.
      cups.visible = cups.count > 0 && (eye.x + 60) ** 2 + (eye.z + 40) ** 2 < 72 * 72;
      if (!cloud.visible) return;
      const t = still ? 0 : seconds;
      if (previous === t && last.equals(eye)) return;
      previous = t;
      last.copy(eye);
      for (let i = 0; i < pos.count; i++) {
        const phase = t * (0.042 + 0.008 * (i % 5));
        const y = wrap((seeds[i * 3 + 1] ?? 0) + phase, eye.y);
        pos.setXYZ(
          i,
          wrap((seeds[i * 3] ?? 0) + phase * 1.4, eye.x),
          y < -0.04 ? y : eye.y - 20,
          wrap((seeds[i * 3 + 2] ?? 0) - phase * 0.52, eye.z),
        );
      }
      pos.needsUpdate = true;
    },
    dispose() {
      load();
      unload();
      medium();
      for (const item of [cups, cloud]) {
        render.remove(item);
        item.geometry.dispose();
        item.material.dispose();
      }
      map.dispose();
      cups.dispose();
    },
  };
}

import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Vector3,
} from 'three';
import type { GameServices } from '../../contracts';

// Authored shelf anchors flanking the second-region swim route (z = -168..-228).
// Keep the central swim spine (|x| < 2.2) and side-bench turns unobstructed.
// Each entry is [x, z, scale].
const routeFlanks = [
  // Bench 1 approach shoulders (z = -170..-188)
  [-3.6, -172, 1.15],
  [3.5, -174, 1.05],
  [-3.8, -180, 1.25],
  [3.7, -182, 1.2],
  [-3.9, -187, 1.1],
  [3.8, -189, 1.15],
  // Central descent corridor (z = -194..-216) — visible directly ahead from Bench 1
  [-3.5, -195, 1.3],
  [3.4, -196, 1.25],
  [-3.3, -201, 1.35],
  [3.5, -202, 1.2],
  [-3.6, -207, 1.3],
  [3.4, -208, 1.35],
  [-3.5, -213, 1.25],
  [3.6, -214, 1.3],
  // Deep bay entrance and flanks (z = -219..-228)
  [-4.2, -219, 1.4],
  [4.1, -220, 1.35],
  [-4.6, -225, 1.3],
  [4.4, -226, 1.25],
  // West & east side-bench shoulders
  [-13.5, -191, 1.2],
  [-17.5, -195, 1.15],
  [14.5, -184, 1.15],
  [15.5, -217, 1.25],
  [-15.5, -223, 1.3],
  [-19.5, -225, 1.2],
] as const;

const clusterOffsets = [
  [0.55, 0.35, 1.0],
  [-0.45, 0.65, 0.72],
  [0.2, -0.6, 0.58],
] as const;

// Two-tier hexagonal mineral shelf plate: dark slate foot, sea-teal riser,
// and a subtle weathered top lip that catches both ambient shafts and the dive lamp.
function shelfPlateGeometry(): BufferGeometry {
  const xyz: number[] = [];
  const rgb: number[] = [];
  const indices: number[] = [];
  const tint = new Color();
  const sides = 7;

  const rings: readonly (readonly [number, number, number])[] = [
    [-0.18, 1.08, 0x10222c],
    [0.08, 1.0, 0x1f424e],
    [0.14, 0.86, 0x35646f],
    [0.3, 0.78, 0x244a58],
    [0.36, 0.64, 0x5c807c],
    [0.39, 0.0, 0x456b6e],
  ];

  let prev = 0;
  for (const [r, [y, rad, hex]] of rings.entries()) {
    const row = xyz.length / 3;
    if (rad === 0) {
      xyz.push(0, y, 0);
      tint.setHex(hex);
      rgb.push(tint.r, tint.g, tint.b);
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        indices.push(prev + i, prev + j, row);
      }
      break;
    }
    for (let i = 0; i < sides; i++) {
      const a = (i * Math.PI * 2) / sides + 0.19 * r;
      const wobble = 0.9 + 0.14 * Math.sin(i * 2.3 + r);
      xyz.push(rad * wobble * Math.cos(a), y, rad * wobble * Math.sin(a) * 0.76);
      tint.setHex(hex).multiplyScalar(0.86 + 0.14 * Math.cos(a - 0.6));
      rgb.push(tint.r, tint.g, tint.b);
      if (r > 0) {
        const j = (i + 1) % sides;
        indices.push(prev + i, row + i, row + j, prev + i, row + j, prev + j);
      }
    }
    prev = row;
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(xyz, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(rgb, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

// Low fluted benthic rosette with three angled cups and a pale sea-glass rim
// that softly traces the shelf edge at depth without casting extra lights.
function seabedClusterGeometry(): BufferGeometry {
  const xyz: number[] = [];
  const rgb: number[] = [];
  const indices: number[] = [];
  const tint = new Color();

  const petals: readonly (readonly [number, number, number])[] = [
    [-0.95, 0.68, 0.25],
    [0.95, 0.76, -0.2],
    [0.0, 1.0, 0.0],
  ];
  const levels: readonly (readonly [number, number, number])[] = [
    [0.0, 0.055, 0x0b1c2d],
    [0.45, 0.11, 0x194359],
    [0.82, 0.28, 0x35969d],
    [1.0, 0.33, 0xaef2dc],
  ];
  const segs = 8;

  for (const [leanX, height, leanZ] of petals) {
    let prev = 0;
    for (const [l, [yFrac, radiusBase, hex]] of levels.entries()) {
      const row = xyz.length / 3;
      for (let i = 0; i < segs; i++) {
        const a = (i * Math.PI * 2) / segs + 0.35 * yFrac;
        const r = radiusBase * (i % 2 ? 0.8 : 1.0) * height;
        xyz.push(
          leanX * (0.08 + 0.28 * yFrac) + r * Math.cos(a),
          height * yFrac * (i % 2 ? 0.94 : 1.0),
          leanZ * yFrac + r * Math.sin(a),
        );
        tint.setHex(hex).multiplyScalar((i % 2 ? 0.65 : 1.0) * (0.88 + 0.12 * Math.cos(a)));
        rgb.push(tint.r, tint.g, tint.b);
        if (l > 0) {
          const j = (i + 1) % segs;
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

/**
 * Instanced seabed shelf plates and pale-rimmed benthic clusters flanking the
 * second-region story route. Culled completely outside the second region so
 * Arrival Basin pays zero draw calls.
 */
export function attachRuinsSeabed(
  bus: GameServices['bus'],
  render: Pick<GameServices['render'], 'add' | 'remove' | 'camera'>,
  world: Pick<GameServices['world'], 'heightAt'>,
) {
  const plateGeo = shelfPlateGeometry();
  const plateMat = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.06,
  });
  const plates = new InstancedMesh(plateGeo, plateMat, routeFlanks.length);
  plates.name = 'ruins-shelf-plates';

  const clusterGeo = seabedClusterGeometry();
  const clusterMat = new MeshBasicMaterial({
    vertexColors: true,
    side: DoubleSide,
  });
  const clusters = new InstancedMesh(
    clusterGeo,
    clusterMat,
    routeFlanks.length * clusterOffsets.length,
  );
  clusters.name = 'ruins-seabed-clusters';

  const matrix = new Matrix4();
  const scaleVec = new Vector3();
  const sheen = new Color();

  function anchor() {
    let pCount = 0;
    let cCount = 0;
    for (const [cx, cz, s] of routeFlanks) {
      const py = world.heightAt(cx, cz);
      if (py !== null && py <= -4.5) {
        const yaw = 0.37 * cx + 0.91 * cz;
        matrix
          .makeRotationY(yaw)
          .scale(scaleVec.set(s * 1.15, s * 0.85, s * 1.05))
          .setPosition(cx, py - 0.04, cz);
        plates.setMatrixAt(pCount++, matrix);
      }

      const inward = cx < 0 ? 1 : -1;
      for (const [ox, oz, cs] of clusterOffsets) {
        const x = cx + inward * ox;
        const z = cz + oz;
        const cy = world.heightAt(x, z);
        if (cy === null || cy > -4.5) continue;
        matrix
          .makeRotationY(0.61 * x + 1.17 * z)
          .scale(scaleVec.setScalar(s * cs * 0.82))
          .setPosition(x, cy - 0.04, z);
        // Slightly cooler, brighter rim lift as depth increases along Bench 2.
        const deep = Math.min(1, Math.max(0, (-cy - 10) / 14));
        clusters.setColorAt(
          cCount,
          sheen.setRGB(0.95 + 0.25 * deep, 1.1 + 1.3 * deep, 1.25 + 2.2 * deep),
        );
        clusters.setMatrixAt(cCount++, matrix);
      }
    }
    plates.count = pCount;
    plates.instanceMatrix.needsUpdate = true;
    plates.computeBoundingSphere();

    clusters.count = cCount;
    clusters.instanceMatrix.needsUpdate = true;
    if (clusters.instanceColor) clusters.instanceColor.needsUpdate = true;
    clusters.computeBoundingSphere();
  }

  anchor();
  const onLoad = bus.on('world:chunk-loaded', anchor);
  const onUnload = bus.on('world:chunk-unloaded', anchor);
  render.add(plates);
  render.add(clusters);

  return {
    update() {
      const eye = render.camera.position;
      const nearRuins = eye.x * eye.x + (eye.z + 200) * (eye.z + 200) < 82 * 82;
      plates.visible = nearRuins && plates.count > 0;
      clusters.visible = nearRuins && clusters.count > 0;
    },
    dispose() {
      onLoad();
      onUnload();
      render.remove(plates);
      render.remove(clusters);
      plateGeo.dispose();
      plateMat.dispose();
      clusterGeo.dispose();
      clusterMat.dispose();
    },
  };
}

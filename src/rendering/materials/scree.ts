import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedMesh,
  LOD,
  Matrix4,
  MeshLambertMaterial,
  Vector3,
} from 'three';
import type { LandTile } from '../../contracts';
import { GROWS, SORTED } from '../scene-detail';

const span = 128;
const patchSize = 12;
/** Metres within which a patch is drawn, before the better presets stretch it, and at most. */
const REACH = 27;
const FURTHEST = 90;
const turn = Math.PI * 2;

function cobble() {
  const xyz: number[] = [],
    rgb: number[] = [],
    faces: number[] = [];
  const tint = new Color();
  // An off-axis stack of fracture planes. Recess the seam under the pale cap.
  const sides = 8;
  for (const [y, r, c] of [
    [-0.85, 0.61, 0x443d40],
    [-0.1, 1, 0x807066],
    [0.34, 0.94, 0xb69882],
    [0.42, 0.8, 0x745852],
    [0.53, 0.89, 0xe6cdae],
    [0.9, 0.62, 0xfff0cf],
  ] as const) {
    const row = xyz.length / 3;
    for (let j = 0; j < sides; j++) {
      const a = (j * turn) / sides;
      const radius = r * (0.94 + 0.12 * Math.sin(a * 3.0 + 0.75) + 0.056 * Math.sin(5 * a + 2 * y));
      xyz.push(
        radius * Math.cos(a) + 0.2 * y,
        y + 0.13 * Math.cos(a + 1.45) + 0.05 * Math.sin(3 * a),
        radius * Math.sin(a),
      );
      tint.setHex(c).multiplyScalar(0.89 + 0.11 * Math.cos(3 * a + 0.5));
      rgb.push(tint.r, tint.g, tint.b);
      if (row) {
        const i = row + j,
          k = row + ((j + 1) % sides);
        faces.push(i - sides, i, k, i - sides, k, k - sides);
      }
    }
  }
  const top = xyz.length / 3 - sides;
  for (let i = 1; i < sides - 1; i++) faces.push(0, i, i + 1, top, top + i + 1, top + i);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(xyz, 3));
  g.setAttribute('color', new Float32BufferAttribute(rgb, 3));
  g.setIndex(faces);
  g.computeVertexNormals();
  return g;
}

// Fine growth in the shelter of the larger fragments. Each blade twists
// away from the root and rolls back around a pale central rib.
function tuft() {
  const xyz: number[] = [],
    rgb: number[] = [],
    faces: number[] = [];
  for (let i = 0; i < 17; i++) {
    const a = i * 2.39996,
      h = 1 - 0.032 * i,
      r = 0.16 + 0.045 * i;
    const dx = Math.cos(a),
      dz = Math.sin(a);
    for (let j = 0; j < 5; j++) {
      const t = j / 4,
        lean = r * (0.11 + t * t),
        width = (0.031 + 0.052 * Math.sin(2.98 * t)) * (1 - 0.6 * t);
      const y = h * (t - 0.11 * t ** 3) - 0.057;
      const row = xyz.length / 3;
      const light = 0.18 + t * 0.65;
      for (const k of [-1, 0, 1]) {
        const bend = lean + (k === 0 ? 0.54 * width : 0);
        xyz.push(dx * bend - dz * k * width, y, dz * bend + dx * k * width);
        const edge = k === 0 ? 1.26 : 0.85;
        rgb.push(light * (0.65 + 0.47 * t) * edge, light ** 1.55 * edge, light * 0.68 * edge);
      }
      if (j)
        for (let k = 0; k < 2; k++) {
          const p = row + k;
          faces.push(p - 3, p - 2, p, p, p - 2, p + 1);
        }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(xyz, 3));
  g.setAttribute('color', new Float32BufferAttribute(rgb, 3));
  g.setIndex(faces);
  g.computeVertexNormals();
  return g;
}

interface Patch {
  /** Centre, measured from the corner of the tile. */
  readonly cx: number;
  readonly cz: number;
  /** What lies there. Nothing is laid out until somebody comes near for the first time. */
  members?: readonly InstancedMesh[];
  /** Height of its middle, once laid out. */
  y: number;
  near: boolean;
}

/** Patches laid out in one tile between two frames. */
const AT_ONCE = 6;

/** Transforms and colours of one batch. */
interface Lot {
  readonly places: number[];
  readonly paint: number[];
}
const width = ({ places }: Lot, i: number) =>
  Math.hypot(places[16 * i] ?? 0, places[16 * i + 1] ?? 0, places[16 * i + 2] ?? 0);

/** Loose stone and thin grass, lying on whatever ground suits it. */
export function createScree() {
  const cobbles = cobble(),
    grass = tuft();
  const material = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const blades = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
  const matrix = new Matrix4(),
    scale = new Vector3(),
    tint = new Color(),
    eye = new Vector3();

  /** Largest first, so that a distant batch can leave out its smallest. */
  function batch(lot: Lot, geometry: BufferGeometry, skin: MeshLambertMaterial, name: string) {
    const count = lot.places.length / 16;
    const order = Array.from({ length: count }, (_, i) => [i, width(lot, i)] as const).sort(
      (a, b) => b[1] - a[1],
    );
    const mesh = new InstancedMesh(geometry, skin, count);
    mesh.name = name;
    mesh.userData[SORTED] = true;
    mesh.receiveShadow = true;
    const paint = new Float32Array(3 * count);
    for (const [to, [i]] of order.entries()) {
      for (let k = 0; k < 16; k++)
        mesh.instanceMatrix.array[16 * to + k] = lot.places[16 * i + k] ?? 0;
      for (let k = 0; k < 3; k++) paint[3 * to + k] = lot.paint[3 * i + k] ?? 0;
    }
    mesh.instanceColor = new InstancedBufferAttribute(paint, 3);
    return mesh;
  }

  // Coveys follow the drainage lines. A heavier upwind fragment is followed
  // by a trail of diminishing flakes. Leave open runs of unbroken sand.
  function lay(patch: Patch, ox: number, oz: number, groundAt: LandTile['groundAt']) {
    const stones: Lot = { places: [], paint: [] },
      clumps: Lot = { places: [], paint: [] };
    const { cx, cz } = patch;
    const u = cx - patchSize / 2,
      v = cz - patchSize / 2;
    let seed = (Math.imul(ox + u, 73856093) ^ Math.imul(oz + v, 19349663) ^ 0x341bf9) >>> 0;
    const random = () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    random();
    let sum = 0;
    for (let j = 0; j < 48; j++) {
      const x = u + patchSize * random(),
        z = v + patchSize * random();
      if (x >= span || z >= span) continue;
      const a = x + ox,
        b = z + oz;
      const vein =
        Math.sin(0.54 * a - 0.87 * b + Math.sin(0.98 * b)) + 0.66 * Math.cos(0.89 * a + 0.33 * b);
      const lie = groundAt(a, b);
      // Stone gathers at the feet of rock and along water. Sand and ash bury it.
      const { up = 0, kind = 'rock', damp = 0, y: bed = 0 } = lie ?? {};
      const loose =
        kind === 'gravel' || kind === 'cave' ? 0.3 : kind === 'sand' || kind === 'ash' ? -0.34 : 0;
      const roll = random();
      if (!lie || up < 0.62 || bed < -45 || roll > 0.52 + loose + vein * 0.36) continue;
      const green =
        kind === 'moss'
          ? 0.75
          : kind === 'soil'
            ? 0.12 + 0.6 * damp
            : kind === 'sand'
              ? -0.1
              : -0.6;
      const yaw = 0.54 + 0.4 * Math.sin(b * 0.53) + 0.24 * random();
      const size = 0.045 + 0.21 * random() ** 2;
      const fragments = 4 + Math.floor(10 * random());
      const tone = random();
      for (let k = 0; k < fragments; k++) {
        const drift = k === 0 ? 0 : size * random() * 8;
        const across = size * (random() - 0.5) * 3;
        const fx = x + Math.cos(yaw) * drift - Math.sin(yaw) * across,
          fz = z + Math.sin(yaw) * drift + Math.cos(yaw) * across;
        if (fx <= 0 || fz <= 0 || fx >= span || fz >= span) continue;
        const under = groundAt(fx + ox, fz + oz);
        if (!under || Math.abs(under.y - bed) > 2.5) continue;
        const { y } = under;
        const r = size * (k === 0 ? 1 : 0.105 + 0.61 * random() ** 2);
        const h = r * (0.21 + 0.45 * random());
        matrix
          .makeRotationY(-yaw + 1.64 * (random() - 0.5))
          .scale(scale.set(r, h, r * (0.35 + 0.51 * random())))
          .setPosition(fx - cx, y - 0.08 * h, fz - cz);
        matrix.toArray(stones.places, stones.places.length);
        sum += y;
        tint
          .setHex(
            y < 0
              ? tone < 0.55
                ? 0x73cdcc
                : 0x6190b5
              : tone < 0.29
                ? 0xffebc7
                : tone < 0.59
                  ? 0xb98966
                  : 0x787478,
          )
          .multiplyScalar(0.56 + 0.64 * random());
        tint.toArray(stones.paint, stones.paint.length);
        const marsh = 1 - Math.min(1, Math.abs(y - 0.4) * 0.27);
        if (vein > 0.4 - marsh * 0.65 - green && (k === 1 || k === 4 || k === 6 || k === 7)) {
          const size = (0.065 + 0.31 * tone ** 2) * (1 + marsh * 0.42) * (k === 1 ? 1 : 0.69);
          matrix
            .makeRotationY(yaw + k * 2.7)
            .scale(scale.set(size * 0.85, size, size * 0.85))
            .setPosition(fx - cx, y, fz - cz);
          matrix.toArray(clumps.places, clumps.places.length);
          tint.setHex(
            y < 0
              ? tone > 0.56
                ? 0x79e9c7
                : 0xa2d7df
              : tone < 0.32
                ? 0xd39363
                : tone < 0.64
                  ? 0xdda561
                  : 0xc36255,
          );
          tint.toArray(clumps.paint, clumps.paint.length);
        }
      }
    }
    const count = stones.places.length / 16;
    patch.y = count ? sum / count : 0;
    const members: InstancedMesh[] = [];
    if (count) members.push(batch(stones, cobbles, material, 'scree-flakes'));
    if (clumps.places.length) members.push(batch(clumps, grass, blades, 'scree-grass'));
    for (const member of members) member.position.set(cx, 0, cz);
    return members;
  }

  /** One of each, never seen, so that they are ready to be drawn before the first is laid out. */
  function samples() {
    const lot: Lot = { places: new Matrix4().toArray(), paint: [1, 1, 1] };
    return [batch(lot, cobbles, material, 'scree'), batch(lot, grass, blades, 'scree')].map(
      (sample) => {
        sample.visible = false;
        return sample;
      },
    );
  }

  return {
    /** Returns how to take it all away again. */
    scatter({ root, tile, groundAt }: LandTile): (() => void) | undefined {
      if (!tile.solid) return undefined;
      const { x: ox, z: oz } = root.position;
      const group = new LOD();
      group.name = 'basin-scree';
      group.userData[GROWS] = true;
      const unseen = samples();
      group.add(...unseen);
      const patches: Patch[] = [];
      for (let u = patchSize / 2; u < span; u += patchSize)
        for (let v = patchSize / 2; v < span; v += patchSize)
          patches.push({ cx: u, cz: v, y: 0, near: false });
      group.update = (camera) => {
        group.worldToLocal(eye.setFromMatrixPosition(camera.matrixWorld));
        const further = (group.userData['further'] as number | undefined) ?? 1;
        // The largest stone is a couple of pixels across from the furthest of these.
        const reach = further === Infinity ? Infinity : Math.min(REACH * further, FURTHEST);
        let spare = AT_ONCE;
        for (const patch of patches) {
          const within = reach * (patch.near ? 1 : 0.87);
          const flat = Math.hypot(eye.x - patch.cx, eye.z - patch.cz);
          let near = flat < within;
          if (near && !patch.members) {
            if (!spare) continue;
            spare--;
            patch.members = lay(patch, ox, oz, groundAt);
          }
          near &&= Math.hypot(flat, eye.y - patch.y) < within;
          if (near === patch.near || !patch.members) continue;
          patch.near = near;
          if (!patch.members.length) continue;
          if (!near) group.remove(...patch.members);
          else {
            group.add(...patch.members);
            for (const member of patch.members) member.updateWorldMatrix(false, false);
          }
        }
      };
      root.add(group);
      return () => {
        group.removeFromParent();
        for (const mesh of unseen) mesh.dispose();
        for (const { members } of patches) for (const mesh of members ?? []) mesh.dispose();
      };
    },
    dispose() {
      for (const made of [cobbles, grass, material, blades]) made.dispose();
    },
  };
}

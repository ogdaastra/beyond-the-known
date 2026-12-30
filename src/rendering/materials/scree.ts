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
import { flatLength } from '../../core/length';
import { WORN_SEEN, wornAt, wornMap } from '../../core/worn';
import { GROWS, SPECK, UNREFLECTED } from '../scene-detail';
import { inLevels } from '../strewn';

const span = 128;
const patchSize = 12;
/** Patches along one side of what is drawn at once. */
const BLOCK = 2;
const blockSize = patchSize * BLOCK;
/** Metres within which the edge of a block is drawn, before the better presets stretch it, and at most. */
const REACH = 27;
const FURTHEST = 90;
const turn = Math.PI * 2;

/** A stone with this many sides, and with some of its rings left out. */
function cobble(sides = 8, rings: readonly number[] = [0, 1, 2, 3, 4, 5]) {
  const xyz: number[] = [],
    rgb: number[] = [],
    faces: number[] = [];
  const tint = new Color();
  // An off-axis stack of fracture planes. Recess the seam under the pale cap.
  const all = [
    [-0.85, 0.61, 0x443d40],
    [-0.1, 1, 0x807066],
    [0.34, 0.94, 0xb69882],
    [0.42, 0.8, 0x745852],
    [0.53, 0.89, 0xe6cdae],
    [0.9, 0.62, 0xfff0cf],
  ] as const;
  for (const ring of rings) {
    const [y, r, c] = all[ring] ?? all[0];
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
/** `every` leaves out all but every so many blades, and makes up for it with the width of the rest. */
function tuft(joints = 4, ribs: readonly number[] = [-1, 0, 1], every = 1) {
  const xyz: number[] = [],
    rgb: number[] = [],
    faces: number[] = [];
  for (let i = 0; i < 17; i += every) {
    const a = i * 2.39996,
      h = 1 - 0.032 * i,
      r = 0.16 + 0.045 * i;
    const dx = Math.cos(a),
      dz = Math.sin(a);
    for (let j = 0; j <= joints; j++) {
      const t = j / joints,
        lean = r * (0.11 + t * t),
        width = every * (0.031 + 0.052 * Math.sin(2.98 * t)) * (1 - 0.6 * t);
      const y = h * (t - 0.11 * t ** 3) - 0.057;
      const row = xyz.length / 3;
      const light = 0.18 + t * 0.65;
      for (const k of ribs) {
        const bend = lean + (k === 0 ? 0.54 * width : 0);
        xyz.push(dx * bend - dz * k * width, y, dz * bend + dx * k * width);
        // Without a rib the edges take on what it added.
        const edge = k === 0 ? 1.26 : ribs.length > 2 ? 0.85 : 1;
        rgb.push(light * (0.65 + 0.47 * t) * edge, light ** 1.55 * edge, light * 0.68 * edge);
      }
      if (j)
        for (let k = 1; k < ribs.length; k++) {
          const p = row + k - 1,
            q = p - ribs.length;
          faces.push(q, q + 1, p);
          // From root to tip in one go, the tip is as good as a point.
          if (joints > 1) faces.push(p, q + 1, p + 1);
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

/** Blocks laid out in one tile while everything is made ready, behind the loading screen. */
const AT_ONCE = 2;
/** Milliseconds between two of them in play, wherever they are. One takes a good part of a frame. */
const PAUSE = 14;
/** Loose stone this many times larger than the smallest thing worth drawing is still too small. */
const FLECK = 2.5;

/** Transforms and colours of one batch. */
interface Lot {
  readonly places: number[];
  readonly paint: number[];
}

/** Grass is trodden flat where people walk again and again, and small stones are kicked aside. */
function treadDown(material: MeshLambertMaterial, bends: boolean): void {
  material.userData['grow'] = ((shader) => {
    shader.uniforms['wornMap'] = wornMap;
    shader.vertexShader =
      'uniform sampler2D wornMap;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          vec3 foot = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz;
          float away = distance(foot.xz, cameraPosition.xz);
          if (away < ${WORN_SEEN[1].toFixed(1)} && foot.y > 0.5) {
            float trod = ${wornAt('foot.xz', 'away')};
            float lot = fract(foot.x * 7.31 + foot.z * 3.17);
            ${bends ? 'transformed.y *= 1.0 - 0.8 * smoothstep(0.05 + 0.2 * lot, 0.3 + 0.2 * lot, trod);' : ''}
            transformed *= 1.0 - smoothstep(0.42 + 0.3 * lot, 0.6 + 0.3 * lot, trod);
          }
        }`,
      );
  }) satisfies MeshLambertMaterial['onBeforeCompile'];
  material.customProgramCacheKey = () => (bends ? 'scree-grass' : 'scree-stone');
}

/** Loose stone and thin grass, lying on whatever ground suits it. */
export function createScree() {
  // There are thousands of these, and most are a few pixels across.
  const cobbles = inLevels([
    { geometry: cobble(), error: 0 },
    { geometry: cobble(6, [0, 1, 4, 5]), error: 0.09 },
    { geometry: cobble(5, [0, 1, 5]), error: 0.16 },
    { geometry: cobble(4, [1, 5]), error: 0.34 },
  ]);
  const grass = inLevels([
    { geometry: tuft(), error: 0 },
    { geometry: tuft(3, [-1, 1]), error: 0.03 },
    { geometry: tuft(2, [-1, 1]), error: 0.07 },
    { geometry: tuft(1, [-1, 1]), error: 0.16 },
    { geometry: tuft(1, [-1, 1], 2), error: 0.28 },
  ]);
  const material = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const blades = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
  treadDown(material, false);
  treadDown(blades, true);
  let laidAt = -Infinity;
  const matrix = new Matrix4(),
    scale = new Vector3(),
    tint = new Color(),
    eye = new Vector3();

  function batch(
    { places, paint }: Lot,
    geometry: BufferGeometry,
    skin: MeshLambertMaterial,
    name: string,
  ) {
    const mesh = new InstancedMesh(geometry, skin, places.length / 16);
    mesh.name = name;
    mesh.userData[UNREFLECTED] = true;
    mesh.userData[SPECK] = FLECK;
    mesh.receiveShadow = true;
    mesh.instanceMatrix.array.set(places);
    mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(paint), 3);
    return mesh;
  }

  // Coveys follow the drainage lines. A heavier upwind fragment is followed
  // by a trail of diminishing flakes. Leave open runs of unbroken sand.
  function strew(
    { cx, cz }: Patch,
    u: number,
    v: number,
    ox: number,
    oz: number,
    groundAt: LandTile['groundAt'],
    stones: Lot,
    clumps: Lot,
  ): number {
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
    return sum;
  }

  /** Lay out everything in one block. */
  function lay(patch: Patch, ox: number, oz: number, groundAt: LandTile['groundAt']) {
    const stones: Lot = { places: [], paint: [] },
      clumps: Lot = { places: [], paint: [] };
    const { cx, cz } = patch;
    let sum = 0;
    for (let i = 0; i < BLOCK * BLOCK; i++) {
      const u = cx - blockSize / 2 + patchSize * (i % BLOCK),
        v = cz - blockSize / 2 + patchSize * Math.floor(i / BLOCK);
      if (u < span && v < span) sum += strew(patch, u, v, ox, oz, groundAt, stones, clumps);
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
      for (let u = blockSize / 2; u - blockSize / 2 < span; u += blockSize)
        for (let v = blockSize / 2; v - blockSize / 2 < span; v += blockSize)
          patches.push({ cx: u, cz: v, y: 0, near: false });
      group.update = (camera) => {
        group.worldToLocal(eye.setFromMatrixPosition(camera.matrixWorld));
        const further = (group.userData['further'] as number | undefined) ?? 1;
        // The largest stone is a couple of pixels across from the furthest of these.
        const reach = further === Infinity ? Infinity : Math.min(REACH * further, FURTHEST);
        let spare = AT_ONCE;
        for (const patch of patches) {
          const within = reach * (patch.near ? 1 : 0.87) + (blockSize - patchSize) / 2;
          const flat = flatLength(eye.x - patch.cx, eye.z - patch.cz);
          let near = flat < within;
          if (near && !patch.members) {
            const now = performance.now();
            if (!spare || (reach !== Infinity && now - laidAt < PAUSE)) continue;
            laidAt = now;
            spare--;
            patch.members = lay(patch, ox, oz, groundAt);
          }
          near &&= flatLength(flat, eye.y - patch.y) < within;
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

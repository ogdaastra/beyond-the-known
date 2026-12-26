import { InstancedMesh, Matrix4, MeshLambertMaterial, Quaternion, Vector3 } from 'three';
import { entityId, type ColliderHandle, type Vec3 } from '../../contracts';
import { hitfaces, hitshape } from '../../core/hitbox';
import { carved, Mason, tone, type CityServices } from '../city/mason';
import { limb, turned as carve } from '../city/turned';
import { bed, bones, LONG, print, solidBones } from './works-bones';
import { footing, Form, mix, roll, rope, round, turned, type Piece } from './works-forms';
import { show } from './works-kilns';
import { boom, EMPTY, places, ring, spoke } from './works-plan';

const { PI, sin } = Math;
const PIPES = 'sounding_throat_pipes';
/** From the middle of the ring to the middle of one that lies in it. */
export const OUT = ring.head + LONG / 2;

/** Eleven of them, each on its belly with its jaws to the middle. */
function layBones({ render, physics, world }: CityServices) {
  const geometry = bones();
  const material = new MeshLambertMaterial({ vertexColors: true, emissive: 0x14130f });
  const lying = places.slice(1);
  const mesh = new InstancedMesh(geometry, material, lying.length);
  mesh.name = 'sounding-bones';
  const solid: ColliderHandle[] = [];
  const limbs = solidBones();
  const [matrix, spin, size, spot] = [
    new Matrix4(),
    new Quaternion(),
    new Vector3(),
    new Vector3(),
  ];
  const [pitch, across] = [new Quaternion(), new Vector3(1, 0, 0)];
  const up = new Vector3(0, 1, 0);
  lying.forEach((turn, i) => {
    // No two of them were quite of a size.
    const scale = 0.93 + 0.13 * roll(i, 4);
    const [x, z] = spoke(turn, OUT);
    const [hx, hz] = spoke(turn, OUT - 11);
    const [tx, tz] = spoke(turn, OUT + 13);
    const [head, tail] = [footing(world, hx, ring.y, hz), footing(world, tx, ring.y, tz)];
    const level = (head * 13 + tail * 11) / 24;
    spin.setFromAxisAngle(up, turn + PI + 0.07 * (roll(i, 9) - 0.5));
    pitch.setFromAxisAngle(across, Math.atan2(tail - head, 24));
    spot.set(x, level - 0.12, z);
    matrix.compose(spot, spin.multiply(pitch), size.setScalar(scale));
    mesh.setMatrixAt(i, matrix);
    const [at, faces]: [number[], number[]] = [[], []];
    const point = new Vector3();
    for (const { at: line, r } of limbs) {
      const from = at.length / 3;
      for (const [px, py, pz] of line)
        for (let k = 0; k < 3; k++) {
          const a = (k * 2 * PI) / 3;
          point.set(px + r * Math.cos(a), py + r * sin(a), pz).applyMatrix4(matrix);
          at.push(point.x, point.y, point.z);
        }
      for (let j = 1; j < line.length; j++)
        for (let k = 0; k < 3; k++) {
          const [a, b] = [from + (j - 1) * 3 + k, from + (j - 1) * 3 + ((k + 1) % 3)];
          faces.push(a, b, b + 3, a, b + 3, a + 3);
        }
    }
    solid.push(
      physics.addCollider({
        group: 'static',
        position: [0, 0, 0],
        shape: { kind: 'trimesh', vertices: new Float32Array(at), indices: new Uint32Array(faces) },
        userData: entityId(PIPES),
      }),
    );
  });
  mesh.computeBoundingSphere();
  render.add(mesh, 'world');
  // It is the same in all of them, so any bone of any of them will do.
  const drop = hitshape(physics, PIPES, mesh);
  return () => {
    drop();
    for (const each of solid) physics.removeCollider(each);
    render.remove(mesh);
    mesh.dispose();
    geometry.dispose();
    material.dispose();
  };
}

/** The place that is left: the same shape in the ooze, time after time, and larger every time. */
function layEmpty(services: CityServices) {
  const form = new Form();
  const facing = EMPTY + PI;
  const sizes = [0.36, 0.56, 0.78, 1.02];
  // All of them with the jaws in the same place.
  const middle = (size: number): Vec3 => {
    const [x, z] = spoke(EMPTY, ring.head + (size * LONG) / 2);
    return [x, ring.y, z];
  };
  for (const [i, size] of sizes.entries())
    print(form, services.world, {
      at: middle(size),
      turn: facing + 0.03 * sin(i * 2.4),
      size,
      notched: true,
      tall: 0.26 + 0.07 * i,
      wide: 0.7 + 0.12 * i,
      colour: 0x959b93,
    });
  const off = show(services, 'sounding-empty', form, 0x080a09);
  const size = Math.max(...sizes);
  const { vertices, indices } = bed(services.world, { at: middle(size), turn: facing, size });
  const drop = hitfaces(services.physics, 'sounding_empty_place', vertices, indices);
  return () => {
    drop();
    off();
  };
}

/** What was let down the straight hole, and where it has been carried to. */
function layEar(services: CityServices) {
  const { world } = services;
  const m = new Mason();
  const { x, y, z } = ring;
  const at: Vec3 = [x, footing(world, x, y, z), z];
  m.mark('sounding_ear');
  m.within([x, z], () => {
    // It stands on its rim, a little to one side, held up by what was pushed under it.
    const lean: Vec3 = [0.12, 1, -0.07];
    turned(
      m,
      [at[0], at[1] + 0.1, at[2]],
      lean,
      [
        [0, 0.8],
        [0.03, 0.9],
        [0.14, 0.91],
        [0.24, 0.82],
        [0.5, 0.68],
        [0.85, 0.57],
        [1.15, 0.51],
        [1.18, 0.54],
        [1.25, 0.54],
        [1.28, 0.49],
        [1.4, 0.4],
        [1.5, 0.22],
        [1.53, 0.08],
      ],
      tone.alloy,
      { sides: 28 },
    );
    // The loop that it hung by.
    const top: Vec3 = [at[0] + 0.18, at[1] + 1.56, at[2] - 0.105];
    limb(
      m,
      Array.from({ length: 9 }, (_, i): Vec3 => {
        const a = (i / 8) * 1.24 * PI - 0.12 * PI;
        return [top[0] + 0.19 * Math.cos(a), top[1] + 0.1 + 0.19 * sin(a), top[2]];
      }),
      (t) => [0.05, 0.055 + 0.02 * sin(PI * t)],
      [0, 0, 1],
      () => tone.bright,
    );
    for (let k = 0; k < 7; k++) {
      const a = (k * 2 * PI) / 7 + 0.3;
      const r = 0.98 + 0.14 * roll(k);
      const long = 0.28 + 0.12 * roll(k, 2);
      // Stones from the floor, worn round, as they came to hand.
      carve(
        m,
        (u, h, v) => [
          at[0] + (r + v) * sin(a) + u * Math.cos(a),
          at[1] + h,
          at[2] + (r + v) * Math.cos(a) - u * sin(a),
        ],
        [
          { wide: 0.7 * long, deep: 0.16, up: -0.1 },
          { wide: long, deep: 0.25, up: 0.06 },
          { wide: 0.9 * long, deep: 0.22, up: 0.2, tilt: [0.03, 0.03] },
          { wide: 0.5 * long, deep: 0.11, up: 0.29, tilt: [0.03, 0.03] },
        ],
        [0x8f8b80, 0x8f8b80, 0x9a968a],
        { square: 2.2 + roll(k, 6), sides: 12 },
      );
    }
  });
  m.mark(null);
  // The line goes back over the floor, through the gap, to the foot of the hole.
  const { tip } = boom;
  const start: Vec3 = [tip[0] - 0.4, -742, tip[2]];
  const gap = spoke(EMPTY + 0.13, OUT + 24);
  const over = [
    ...Array.from({ length: 22 }, (_, i) => mix(start, [gap[0], y, gap[1]], i / 22)),
    ...Array.from({ length: 13 }, (_, i) => mix([gap[0], y, gap[1]], [x + 0.2, y, z], i / 13)),
  ];
  m.within([x, z], () => {
    rope(
      m,
      [
        [tip[0] - 0.2, tip[1] - 180, tip[2]],
        ...over.map(([px, , pz], i): Vec3 => {
          const [qx, qz] = [px + 1.3 * sin(i * 0.9), pz + 1.5 * sin(i * 0.63 + 1)];
          return [qx, footing(world, qx, y + 1, qz) + 0.07, qz];
        }),
        [at[0] + 0.5, at[1] + 1.1, at[2] + 0.9],
        [at[0] + 0.19, at[1] + 1.8, at[2] - 0.12],
      ],
      0xa8825c,
      0.06,
    );
  });
  return m.build('sounding-ear', services, carved(0x141a1e));
}

const seen = (far: number) => round(ring.x, ring.z, far, -800, -664);
const at: Vec3 = [ring.x, ring.y, ring.z];
export const inTheStill: readonly Piece[] = [
  { at, near: seen(135), lay: layBones },
  { at, near: seen(135), lay: layEmpty },
  { at, near: seen(230), lay: layEar },
];

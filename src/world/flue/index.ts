import type { Vector3 } from 'three';
import type { ColliderHandle, GameServices, SeaGlow, Vec3 } from '../../contracts';
import { entityId } from '../../contracts';
import { eggs, finds, rings, taken } from './brood';
import { buildBrood, eggShape } from './eggs';
import { field } from './plan';

type Services = {
  readonly render: Pick<GameServices['render'], 'add' | 'remove' | 'setSeaGlows'>;
  readonly physics: Pick<GameServices['physics'], 'addCollider' | 'removeCollider'>;
};

/** Every light that hangs down there, from the first small ones to the row over the last floor. */
const glows: readonly SeaGlow[] = [
  { at: eggs.early[5]?.at ?? [0, 0, 0], colour: [0.05, 0.3, 0.26], reach: 4 },
  { at: eggs.late[1]?.at ?? [0, 0, 0], colour: [0.6, 0.27, 0.1], reach: 6 },
  ...[2, 6, 10, 14].map((i): SeaGlow => ({
    at: eggs.row[i]?.at ?? [0, 0, 0],
    colour: [0.66, 0.3, 0.11],
    reach: 8,
  })),
];
const none: readonly SeaGlow[] = [];
const pulse = { from: [0, 0, 0] as Vec3, part: 0 };

/** What lives in the trench in the west before it lives, and what else hangs there. */
export function mountFlue({ render, physics }: Services) {
  const brood = buildBrood();
  for (const mesh of brood.meshes) {
    mesh.visible = false;
    render.add(mesh);
  }
  const solids: ColliderHandle[] = [];
  const shape = eggShape(9);
  const points = shape.getAttribute('position');
  const faces = shape.getIndex()?.array ?? [];
  /** One shape for the scanner out of all that belongs to a find. */
  const solid = (id: keyof typeof finds, parts: readonly { at: Vec3; size: number }[]) => {
    const vertices: number[] = [];
    const indices: number[] = [];
    for (const { at, size } of parts) {
      const first = vertices.length / 3;
      for (let i = 0; i < points.count; i++)
        vertices.push(
          at[0] + points.getX(i) * size,
          at[1] + points.getY(i) * size,
          at[2] + points.getZ(i) * size,
        );
      for (const i of faces) indices.push(first + i);
    }
    solids.push(
      physics.addCollider({
        group: 'static',
        position: [0, 0, 0],
        rotation: [0, 0, 0, 1],
        shape: {
          kind: 'trimesh',
          vertices: new Float32Array(vertices),
          indices: new Uint32Array(indices),
        },
        userData: entityId(id),
      }),
    );
  };
  solid('flue_first_eggs', eggs.early);
  solid('flue_ripe_eggs', eggs.late);
  solid('flue_row', eggs.row);
  solid(
    'flue_lost_lamps',
    taken.map(({ kind, at }) => ({ at, size: kind === 'ball' ? 0.88 : 0.33 })),
  );
  solid(
    'flue_ring_scars',
    rings.map(([x, y, z, r, nx, ny, nz]) => ({
      // Flat things on a wall. The scanner finds them by a bump of the same width.
      at: [x - nx * 0.8 * r, y - ny * 0.8 * r, z - nz * 0.8 * r] as Vec3,
      size: r,
    })),
  );
  shape.dispose();

  let lit = false;
  return {
    /** `lamp` is how much light falls on them, from 0 to 1. */
    update(eye: Pick<Vector3, 'x' | 'y' | 'z'>, seconds: number, lamp: number, still: boolean) {
      const { x, y, z } = eye;
      const near = x > field.minX && x < field.maxX && z > field.minZ && z < field.maxZ && y < -140;
      for (const mesh of brood.meshes) mesh.visible = near;
      if (near) brood.update(seconds, lamp, still);
      if (near || lit) render.setSeaGlows?.(near ? glows : none, pulse);
      lit = near;
    },
    dispose() {
      if (lit) render.setSeaGlows?.(none, pulse);
      for (const mesh of brood.meshes) render.remove(mesh);
      for (const handle of solids.splice(0)) physics.removeCollider(handle);
      brood.dispose();
    },
  };
}

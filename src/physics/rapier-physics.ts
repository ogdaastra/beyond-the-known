import type * as RapierModule from '@dimforge/rapier3d-compat';
import type { Collider, ColliderDesc, Vector } from '@dimforge/rapier3d-compat';
import {
  SYSTEM_ORDER,
  type ColliderDesc as Desc,
  type ColliderShape,
  type CollisionGroup,
  type GameSystem,
  type PhysicsService,
  type RayGroup,
  type Vec3,
} from '../contracts';

type Rapier = typeof RapierModule;
export interface RapierPhysics extends PhysicsService {
  step(dt: number): void;
  dispose(): void;
}

const bits: Record<CollisionGroup, number> = {
  terrain: 1,
  // What was built is both, and what grew or fell there only the first. A ray that is after `static`
  // meets all of it, and one after `built` goes through plants and loose stones.
  static: 2 | 64,
  growth: 2,
  dynamic: 4,
  player: 8,
  creature: 16,
  trigger: 32,
};
const rays: Record<RayGroup, number> = { ...bits, static: 2, built: 64 };
const membership = (group: CollisionGroup): number => (bits[group] << 16) | 0xffff;
const vector = ([x, y, z]: Vec3): Vector => ({ x, y, z });
/** Metres that a character keeps from everything solid. */
const SKIN = 0.01;
/** Shares of a step: with less than the first the feet may be caught, and with the second they were. */
const CAUGHT = 0.5;
const FREED = 0.6;
const none: readonly Desc[] = [];

function shapeFor(R: Rapier, shape: ColliderShape): ColliderDesc {
  const D = R.ColliderDesc;
  switch (shape.kind) {
    case 'box':
      return D.cuboid(...shape.halfExtents);
    case 'sphere':
      return D.ball(shape.radius);
    case 'capsule':
      return D.capsule(shape.halfHeight, shape.radius);
    case 'trimesh':
      return D.trimesh(shape.vertices, shape.indices);
    case 'hull': {
      const hull = D.convexHull(shape.points);
      if (!hull) throw new RangeError('Expected points that are not all in one plane');
      return hull;
    }
    case 'heightfield': {
      const { rows, cols, heights, scale } = shape;
      if (
        !Number.isInteger(rows) ||
        !Number.isInteger(cols) ||
        rows < 1 ||
        cols < 1 ||
        heights.length !== (rows + 1) * (cols + 1)
      )
        throw new RangeError('Expected (rows+1) × (cols+1) height samples');
      return D.heightfield(
        rows,
        cols,
        heights,
        vector(scale),
        R.HeightFieldFlags.FIX_INTERNAL_EDGES,
      );
    }
  }
}

let init: Promise<void> | undefined;
export async function createRapierPhysics(): Promise<RapierPhysics> {
  const R = await import('@dimforge/rapier3d-compat');
  await (init ??= R.init());
  const world = new R.World({ x: 0, y: 0, z: 0 });
  const colliders = new Map<number, Collider>();
  const metadata = new Map<number, { group: CollisionGroup; userData: string | null }>();
  /** The shapes that belong to something with a name. */
  const named = new Map<string, { readonly id: number; desc: Desc }[]>();
  const lists = new Map<string, readonly Desc[]>();
  const ray = new R.Ray(vector([0, 0, 0]), vector([0, 0, 0]));
  let nextId = 1;
  let dirty = false;
  /** Whoever has moved since the last step, and the group they are in. */
  const strayed = new Map<Collider, number>();
  let disposed = false;

  function assertLive(): void {
    if (disposed) throw new Error('Physics world disposed');
  }

  /**
   * What `world.step` does, without its search through every collider for some that were made or
   * removed behind its back, which took longer than the step. All of them come and go through here.
   */
  function settle(): void {
    world.physicsPipeline.step(
      world.gravity,
      world.integrationParameters,
      world.islands,
      world.broadPhase,
      world.narrowPhase,
      world.bodies,
      world.colliders,
      world.softBodies,
      world.impulseJoints,
      world.multibodyJoints,
      world.ccdSolver,
    );
    dirty = false;
    strayed.clear();
  }

  // Rapier refreshes its query BVH on step. Batch static edits until the first
  // query, including queries made by the player before the first fixed update.
  // This world contains only standalone colliders, so no dynamics advance here.
  // Whoever walks moves in every step, and most queries never meet them: those can do without.
  function syncQueries(meets = 0xffff, mover?: Collider): void {
    assertLive();
    if (dirty) settle();
    else
      for (const [who, group] of strayed)
        if (who !== mover && group & meets) {
          settle();
          return;
        }
  }

  function remove(collider: Collider): void {
    metadata.delete(collider.handle);
    strayed.delete(collider);
    world.removeCollider(collider, false);
    dirty = true;
  }

  return {
    step(dt) {
      assertLive();
      // Nothing here moves by itself, so there is nothing to work out until somebody asks.
      world.timestep = dt;
    },
    addCollider(desc) {
      assertLive();
      const shape = shapeFor(R, desc.shape)
        .setTranslation(...desc.position)
        .setSensor(desc.sensor ?? false)
        .setCollisionGroups(membership(desc.group));
      const half = (desc.turn ?? 0) / 2;
      const lean = (desc.lean ?? 0) / 2;
      if (desc.rotation) {
        const [x, y, z, w] = desc.rotation;
        shape.setRotation({ x, y, z, w });
      } else if (half || lean)
        shape.setRotation({
          x: Math.sin(half) * Math.sin(lean),
          y: Math.sin(half) * Math.cos(lean),
          z: Math.cos(half) * Math.sin(lean),
          w: Math.cos(half) * Math.cos(lean),
        });
      const collider = world.createCollider(shape);
      const id = nextId++;
      colliders.set(id, collider);
      metadata.set(collider.handle, {
        group: desc.group === 'growth' ? 'static' : desc.group,
        userData: desc.userData ?? null,
      });
      dirty = true;
      if (desc.userData !== undefined) {
        const own = named.get(desc.userData);
        if (own) own.push({ id, desc });
        else named.set(desc.userData, [{ id, desc }]);
        lists.delete(desc.userData);
      }
      return { id };
    },
    shapesOf(userData) {
      const ready = lists.get(userData);
      if (ready) return ready;
      const own = named.get(userData);
      if (!own) return none;
      const list = own.map(({ desc }) => desc);
      lists.set(userData, list);
      return list;
    },
    removeCollider({ id }) {
      const collider = colliders.get(id);
      if (!collider) return;
      const name = metadata.get(collider.handle)?.userData;
      const own = name && named.get(name);
      if (own) {
        lists.delete(name);
        own.splice(
          own.findIndex((one) => one.id === id),
          1,
        );
        if (!own.length) named.delete(name);
      }
      colliders.delete(id);
      remove(collider);
    },
    moveCollider({ id }, position, rotation) {
      const collider = colliders.get(id);
      if (!collider) return;
      const [x, y, z, w] = rotation;
      collider.setTranslation(vector(position));
      collider.setRotation({ x, y, z, w });
      dirty = true;
      const name = metadata.get(collider.handle)?.userData;
      const own = name ? named.get(name)?.find((one) => one.id === id) : undefined;
      if (!name || !own) return;
      own.desc = { ...own.desc, position, rotation };
      lists.delete(name);
    },
    createCharacter(desc) {
      assertLive();
      let half = desc.height / 2;
      if (!(desc.radius > 0 && half >= desc.radius && desc.stepHeight >= 0))
        throw new RangeError('Invalid capsule or step height');
      const feet: [number, number, number] = [...desc.position];
      const center = vector(feet);
      center.y += half;
      const group = desc.vessel ? 'dynamic' : 'player';
      const capsule = world.createCollider(
        R.ColliderDesc.capsule(half - desc.radius, desc.radius)
          .setTranslation(center.x, center.y, center.z)
          .setCollisionGroups(membership(group)),
      );
      metadata.set(capsule.handle, { group, userData: null });
      // Whoever is aboard is inside the vessel, and never in its way.
      const solid = desc.vessel ? (bits.dynamic << 16) | (0xffff & ~bits.player) : undefined;
      dirty = true;
      const controller = world.createCharacterController(SKIN);
      let afloat = false;
      function tread(): void {
        controller.setMaxSlopeClimbAngle(afloat ? Math.PI / 2 : desc.maxSlope);
        controller.setMinSlopeSlideAngle(afloat ? 0 : desc.maxSlope);
        if (afloat || !(desc.stepHeight > 0)) controller.disableAutostep();
        else controller.enableAutostep(desc.stepHeight, desc.radius / 2, false);
        if (afloat || desc.vessel) controller.disableSnapToGround();
        else controller.enableSnapToGround(Math.max(0.05, desc.stepHeight));
      }
      tread();
      // Sweep the end of the capsule along the extension. Querying the whole
      // proposed body would also hit ground already supporting the feet.
      const cap = new R.Ball(desc.radius);
      const up = vector([0, 1, 0]);
      const down = vector([0, -1, 0]);
      const probe = vector(feet);
      const upright = R.RotationOps.identity();
      /** How far the end of the capsule at this height can go before it meets something. */
      function clear(y: number, way: Vector, far: number): number {
        syncQueries(0xffff, capsule);
        probe.x = feet[0];
        probe.y = y;
        probe.z = feet[2];
        const hit = world.castShape(
          probe,
          upright,
          way,
          cap,
          0,
          far,
          false, // Ignore separating contact at the start, e.g. the floor under the upper end.
          R.QueryFilterFlags.EXCLUDE_SENSORS,
          undefined,
          capsule,
        );
        return hit ? hit.time_of_impact : Infinity;
      }
      const movement = vector([0, 0, 0]);
      const applied: [number, number, number] = [0, 0, 0];
      const result = { position: feet, grounded: false, applied };
      let removed = false;
      function place(x: number, y: number, z: number): void {
        center.x = feet[0] = x;
        center.y = (feet[1] = y) + half;
        center.z = feet[2] = z;
        capsule.setTranslation(center);
        strayed.set(capsule, bits[group]);
      }
      /** Go as far along `movement` as everything solid allows. */
      function sweep(): void {
        controller.computeColliderMovement(
          capsule,
          movement,
          R.QueryFilterFlags.EXCLUDE_SENSORS,
          solid,
        );
        controller.computedMovement(movement);
        result.grounded = controller.computedGrounded();
      }
      /**
       * Feet that have come right down on the ground can catch on the seam between two of its
       * triangles, and stop dead on land as flat as a floor. From a hair higher they get over it.
       * Whatever is really in the way is still there from up there.
       */
      function freeSeam(delta: Vec3): void {
        const far = Math.hypot(delta[0], delta[2]);
        if (!result.grounded || far < 1e-4) return;
        const along = () => (movement.x * delta[0] + movement.z * delta[2]) / (far * far);
        if (along() > CAUGHT) return;
        const { x, y, z } = movement;
        // So little that nothing too steep to walk up gives way to it, however often it is tried.
        const lift = Math.min(SKIN, far / 3);
        center.y += lift;
        capsule.setTranslation(center);
        movement.x = delta[0];
        movement.y = delta[1] - lift;
        movement.z = delta[2];
        sweep();
        if (along() > FREED) movement.y += lift;
        else {
          movement.x = x;
          movement.y = y;
          movement.z = z;
          result.grounded = true;
        }
      }
      return {
        position: feet,
        get grounded() {
          return result.grounded;
        },
        move(delta) {
          if (removed) throw new Error('Character disposed');
          syncQueries(solid ?? 0xffff, capsule);
          movement.x = delta[0];
          movement.y = delta[1];
          movement.z = delta[2];
          sweep();
          if (!afloat && !desc.vessel) freeSeam(delta);
          applied[0] = movement.x;
          applied[1] = movement.y;
          applied[2] = movement.z;
          place(feet[0] + movement.x, feet[1] + movement.y, feet[2] + movement.z);
          return result;
        },
        trySetHeight(height, shift = 0) {
          assertLive();
          if (removed) throw new Error('Character disposed');
          const next = height / 2;
          if (!Number.isFinite(height) || next < desc.radius) return false;
          if (next === half) return true;
          const change = height - 2 * half;
          let lift = Math.max(0, Math.min(shift, -change));
          if (change > 0) {
            const most = Math.min(change, -shift);
            if (most > 0)
              lift = -Math.max(0, Math.min(most, clear(feet[1] + desc.radius, down, most) - SKIN));
            const rest = change + lift;
            if (rest > 0 && clear(feet[1] + 2 * half - desc.radius, up, rest) < Infinity)
              return false;
          }
          half = next;
          capsule.setHalfHeight(half - desc.radius);
          place(feet[0], feet[1] + lift, feet[2]);
          return true;
        },
        setAfloat(next) {
          if (removed) throw new Error('Character disposed');
          if (next === afloat) return;
          afloat = next;
          tread();
        },
        teleport(position) {
          assertLive();
          if (removed) throw new Error('Character disposed');
          place(...position);
          result.grounded = false;
        },
        dispose() {
          if (removed || disposed) return;
          removed = true;
          world.removeCharacterController(controller);
          remove(capsule);
        },
      };
    },
    raycast(origin, direction, maxDistance, groups) {
      const length = Math.hypot(...direction);
      if (!(maxDistance > 0 && length > 0 && Number.isFinite(length))) return null;
      let mask = groups ? 0 : 0xffff;
      if (groups) for (const group of groups) mask |= rays[group];
      if (!mask) return null;
      syncQueries(mask);
      ray.origin.x = origin[0];
      ray.origin.y = origin[1];
      ray.origin.z = origin[2];
      ray.dir.x = direction[0] / length;
      ray.dir.y = direction[1] / length;
      ray.dir.z = direction[2] / length;
      const hit = world.castRayAndGetNormal(
        ray,
        maxDistance,
        true,
        undefined,
        (0xffff0000 | mask) >>> 0,
      );
      if (!hit) return null;
      const data = metadata.get(hit.collider.handle);
      if (!data) return null;
      const { timeOfImpact: distance, normal } = hit;
      const point = ray.pointAt(distance);
      return {
        point: [point.x, point.y, point.z],
        normal: [normal.x, normal.y, normal.z],
        distance,
        ...data,
      };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      colliders.clear();
      metadata.clear();
      named.clear();
      lists.clear();
      world.free();
    },
  };
}

export function createPhysicsSystem(physics: RapierPhysics): GameSystem {
  return {
    id: 'physics',
    order: SYSTEM_ORDER.physics,
    fixedUpdate(dt) {
      physics.step(dt);
    },
    dispose() {
      physics.dispose();
    },
  };
}

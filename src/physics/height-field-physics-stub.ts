import type {
  CharacterBody,
  CharacterDesc,
  CharacterMoveResult,
  ColliderDesc,
  ColliderHandle,
  CollisionGroup,
  PhysicsService,
  RaycastHit,
  Vec3,
} from '../contracts';

export type HeightSampler = (x: number, z: number) => number;

/**
 * Stand-in PhysicsService: characters slide over a height function, raycasts hit only that
 * surface, primitive colliders affect only stance clearance.
 * Use Rapier for movement against objects or mesh/heightfield overhangs.
 */
export function createHeightFieldPhysicsStub(heightAt: HeightSampler = () => 0): PhysicsService {
  const obstacles = new Map<number, ColliderDesc>();
  let nextCollider = 1;
  return {
    createCharacter(desc: CharacterDesc): CharacterBody {
      let position: Vec3 = desc.position;
      let height = desc.height;
      let grounded = false;
      return {
        get position() {
          return position;
        },
        get grounded() {
          return grounded;
        },
        move(delta: Vec3): CharacterMoveResult {
          const [x, y, z] = [
            position[0] + delta[0],
            position[1] + delta[1],
            position[2] + delta[2],
          ];
          const ground = heightAt(x, z);
          const clampedY = Math.max(y, ground);
          grounded = clampedY - ground < 1e-4;
          const applied: Vec3 = [x - position[0], clampedY - position[1], z - position[2]];
          position = [x, clampedY, z];
          return { position, grounded, applied };
        },
        trySetHeight(next, shift = 0) {
          const r = desc.radius;
          if (!Number.isFinite(next) || next < 2 * r) return false;
          const [x, y, z] = position;
          let feet = y + Math.max(0, Math.min(shift, height - next));
          if (next > height) {
            feet = Math.min(y, Math.max(y + Math.max(shift, height - next), heightAt(x, z)));
            const bottom = position[1] + height - r;
            const top = feet + next - r;
            for (const {
              shape,
              position: [x, y, z],
            } of obstacles.values()) {
              const dx = Math.abs(x - position[0]);
              const dz = Math.abs(z - position[2]);
              const dy = Math.max(bottom - y, y - top, 0);
              if (shape.kind === 'box') {
                const [w, h, d] = shape.halfExtents;
                if (
                  Math.hypot(Math.max(0, dx - w), Math.max(0, dy - h), Math.max(0, dz - d)) <
                  r - 1e-8
                )
                  return false;
              } else if (shape.kind === 'sphere' || shape.kind === 'capsule') {
                const half = shape.kind === 'capsule' ? shape.halfHeight : 0;
                if (Math.hypot(dx, Math.max(0, dy - half), dz) < r + shape.radius - 1e-8)
                  return false;
              }
            }
          }
          height = next;
          position = [x, feet, z];
          return true;
        },
        teleport(target: Vec3) {
          position = target;
        },
        dispose() {
          // Nothing to release.
        },
      };
    },
    addCollider(desc: ColliderDesc): ColliderHandle {
      const id = nextCollider++;
      if (!desc.sensor) obstacles.set(id, desc);
      return { id };
    },
    removeCollider(handle: ColliderHandle) {
      obstacles.delete(handle.id);
    },
    raycast(
      origin: Vec3,
      direction: Vec3,
      maxDistance: number,
      groups?: readonly CollisionGroup[],
    ): RaycastHit | null {
      if (groups && !groups.includes('terrain')) return null;
      // March along the ray until it passes below the height function.
      const steps = Math.max(1, Math.ceil(maxDistance / 0.25));
      for (let i = 1; i <= steps; i += 1) {
        const t = (i / steps) * maxDistance;
        const x = origin[0] + direction[0] * t;
        const y = origin[1] + direction[1] * t;
        const z = origin[2] + direction[2] * t;
        const ground = heightAt(x, z);
        if (y <= ground) {
          return {
            point: [x, ground, z],
            normal: [0, 1, 0],
            distance: t,
            group: 'terrain',
            userData: null,
          };
        }
      }
      return null;
    },
  };
}

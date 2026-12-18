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
 * surface, colliders are accepted and ignored. Lets gameplay be written against the real
 * interface before Agent 1's Rapier implementation lands. Not for shipping.
 */
export function createHeightFieldPhysicsStub(heightAt: HeightSampler = () => 0): PhysicsService {
  let nextCollider = 1;
  return {
    createCharacter(desc: CharacterDesc): CharacterBody {
      let position: Vec3 = desc.position;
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
        teleport(target: Vec3) {
          position = target;
        },
        dispose() {
          // Nothing to release.
        },
      };
    },
    addCollider(_desc: ColliderDesc): ColliderHandle {
      return { id: nextCollider++ };
    },
    removeCollider(_handle: ColliderHandle) {
      // Colliders are not simulated by the stub.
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

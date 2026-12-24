import { InstancedMesh, Matrix4, Vector3, type Mesh } from 'three';
import { entityId, type GameServices, type Vec3 } from '../contracts';

type Physics = Pick<GameServices['physics'], 'addCollider' | 'removeCollider'>;

const none: Vec3 = [0, 0, 0];

/**
 * Nobody can see these shapes or bump into them. They are only there for the scanner, round a find
 * that is not solid, or too thin to point at. `id` is the find. Drop the returned function to take
 * the shape away again.
 *
 * Whatever a `Mason` puts down needs none of this: see `Mason.mark`.
 */
export function hitbox(
  physics: Physics,
  id: string,
  position: Vec3,
  halfExtents: Vec3,
  turn = 0,
): () => void {
  const handle = physics.addCollider({
    group: 'trigger',
    sensor: true,
    position,
    turn,
    shape: { kind: 'box', halfExtents },
    userData: entityId(id),
  });
  return () => {
    physics.removeCollider(handle);
  };
}

/** The same, round something with no edges at all, such as a sound that has one place. */
export function hitball(physics: Physics, id: string, position: Vec3, radius: number): () => void {
  const handle = physics.addCollider({
    group: 'trigger',
    sensor: true,
    position,
    shape: { kind: 'sphere', radius },
    userData: entityId(id),
  });
  return () => {
    physics.removeCollider(handle);
  };
}

/** The same, from corners and faces. */
export function hitfaces(
  physics: Physics,
  id: string,
  vertices: Float32Array,
  indices: Uint32Array,
): () => void {
  const handle = physics.addCollider({
    group: 'trigger',
    sensor: true,
    position: none,
    shape: { kind: 'trimesh', vertices, indices },
    userData: entityId(id),
  });
  return () => {
    physics.removeCollider(handle);
  };
}

/** The same, in exactly the shape of something drawn, where it is now. */
export function hitshape(physics: Physics, id: string, mesh: Mesh): () => void {
  mesh.updateWorldMatrix(true, false);
  const place = mesh.geometry.getAttribute('position');
  const index = mesh.geometry.getIndex();
  const vertices: number[] = [];
  const indices: number[] = [];
  const own = new Matrix4();
  const point = new Vector3();
  const count = mesh instanceof InstancedMesh ? mesh.count : 1;
  for (let i = 0; i < count; i++) {
    const first = vertices.length / 3;
    if (mesh instanceof InstancedMesh) mesh.getMatrixAt(i, own);
    own.premultiply(mesh.matrixWorld);
    for (let v = 0; v < place.count; v++) {
      point.fromBufferAttribute(place, v).applyMatrix4(own);
      vertices.push(point.x, point.y, point.z);
    }
    const corners = index?.count ?? place.count;
    for (let k = 0; k < corners; k++) indices.push(first + (index ? index.getX(k) : k));
  }
  return hitfaces(physics, id, new Float32Array(vertices), new Uint32Array(indices));
}

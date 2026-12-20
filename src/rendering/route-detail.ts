import { InstancedMesh, Matrix4, Sphere, type Object3D } from 'three';

/**
 * Three normally submits a whole patch if one member is in view. Compact
 * the visible transforms and matching colours for the low world draw only.
 * Keep the source arrays, bounds, instance IDs and physics untouched.
 */
export function createRouteDetail() {
  const sphere = new Sphere();
  const matrix = new Matrix4();
  const restore: (() => void)[] = [];
  const hooks = new WeakMap<Object3D, () => void>();
  let active = false;
  function register(object: Object3D) {
    if (
      !(object instanceof InstancedMesh) ||
      hooks.has(object) ||
      !(object.name === 'basin-outcrops' || object.name.startsWith('coastal-')) ||
      object.intersectsFrustum !== InstancedMesh.prototype.intersectsFrustum
    )
      return;
    const mesh = object as InstancedMesh;
    const transforms = mesh.instanceMatrix,
      colours = mesh.instanceColor;
    if (
      !colours ||
      mesh.morphTexture ||
      mesh.count < 4 ||
      !(transforms.array instanceof Float32Array) ||
      !(colours.array instanceof Float32Array)
    )
      return;
    const source = transforms.array,
      tints = colours.array;
    const packed = new Float32Array(source.length),
      pigment = new Float32Array(tints.length);
    const geometry = mesh.geometry;
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    const bounds = geometry.boundingSphere;
    if (!bounds) return;
    let originalCount = 0;
    const reset = () => {
      mesh.count = originalCount;
      transforms.array = source;
      colours.array = tints;
      transforms.needsUpdate = colours.needsUpdate = true;
    };
    const original = mesh.intersectsFrustum.bind(mesh);
    mesh.intersectsFrustum = (frustum) => {
      if (!original(frustum)) return false;
      if (
        !active ||
        mesh.geometry !== geometry ||
        transforms.array !== source ||
        colours.array !== tints ||
        mesh.instanceColor !== colours ||
        mesh.instanceMatrix !== transforms
      )
        return true;
      let count = 0;
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix);
        sphere.copy(bounds).applyMatrix4(matrix).applyMatrix4(mesh.matrixWorld);
        if (!frustum.intersectsSphere(sphere)) continue;
        for (let j = 0; j < 16; j++) packed[16 * count + j] = source[16 * i + j] ?? 0;
        for (let j = 0; j < 3; j++) pigment[3 * count + j] = tints[3 * i + j] ?? 0;
        count++;
      }
      if (count === 0) return false;
      if (count < mesh.count) {
        originalCount = mesh.count;
        mesh.count = count;
        transforms.array = packed;
        colours.array = pigment;
        transforms.needsUpdate = colours.needsUpdate = true;
        restore.push(reset);
      }
      return true;
    };
    hooks.set(mesh, () => {
      Reflect.deleteProperty(mesh, 'intersectsFrustum');
    });
  }
  function remove(object: Object3D) {
    hooks.get(object)?.();
    hooks.delete(object);
  }
  return {
    register,
    remove,
    begin() {
      active = true;
    },
    end() {
      active = false;
      for (let i = 0; i < restore.length; i++) restore[i]?.();
      restore.length = 0;
    },
  };
}

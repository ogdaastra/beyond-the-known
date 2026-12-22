import {
  InstancedMesh,
  Matrix4,
  Sphere,
  type Object3D,
  type PerspectiveCamera,
  type InstancedBufferAttribute,
} from 'three';

/**
 * Three normally submits a whole patch if one member is in view. Compact
 * the visible transforms and matching colours for the current world draw.
 * Keep the source arrays, bounds, instance IDs and physics untouched.
 */
export function createRouteDetail() {
  const sphere = new Sphere();
  const matrix = new Matrix4();
  const restore: (() => void)[] = [];
  const hooks = new WeakMap<Object3D, () => void>();
  let eye: PerspectiveCamera | undefined;
  let pixels = 0;
  let minDiameter = 1.25;
  function register(object: Object3D) {
    if (
      !(object instanceof InstancedMesh) ||
      hooks.has(object) ||
      !(
        object.name === 'basin-outcrops' ||
        object.name === 'scree-flakes' ||
        object.name === 'scree-grass' ||
        object.name.startsWith('coastal-') ||
        object.name === 'shelf-funnels' ||
        object.name === 'ruins-shelf-plates' ||
        object.name === 'ruins-seabed-clusters'
      ) ||
      object.intersectsFrustum !== InstancedMesh.prototype.intersectsFrustum
    )
      return;
    const mesh = object as InstancedMesh;
    const transforms = mesh.instanceMatrix;
    // Streamed beds can start empty and acquire colours only after a tile loads.
    if (mesh.morphTexture || transforms.count < 4 || !(transforms.array instanceof Float32Array))
      return;
    const source = transforms.array;
    const packed = new Float32Array(source.length);
    const pigment = new Float32Array(transforms.count * 3);
    let colourBuffer: InstancedBufferAttribute | null = null;
    let originalColours: Float32Array | undefined;
    const geometry = mesh.geometry;
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    const bounds = geometry.boundingSphere;
    if (!bounds) return;
    let originalCount = 0;
    const reset = () => {
      mesh.count = originalCount;
      transforms.array = source;
      transforms.needsUpdate = true;
      if (colourBuffer && originalColours) {
        colourBuffer.array = originalColours;
        colourBuffer.needsUpdate = true;
      }
    };
    const original = mesh.intersectsFrustum.bind(mesh);
    mesh.intersectsFrustum = (frustum) => {
      if (!original(frustum)) return false;
      if (
        !eye ||
        mesh.geometry !== geometry ||
        transforms.array !== source ||
        mesh.instanceMatrix !== transforms
      )
        return true;
      const colours = mesh.instanceColor;
      if (colours && !(colours.array instanceof Float32Array)) return true;
      const tints = colours?.array;
      let count = 0;
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix);
        sphere.copy(bounds).applyMatrix4(matrix).applyMatrix4(mesh.matrixWorld);
        if (!frustum.intersectsSphere(sphere)) continue;
        // On Low, suppress speckle from tiny distant decorations. Use depth
        // to the near edge and the actual drawing buffer, including zoom.
        const depth = -sphere.center.applyMatrix4(eye.matrixWorldInverse).z - sphere.radius;
        if (sphere.radius * pixels < depth * minDiameter) continue;
        for (let j = 0; j < 16; j++) packed[16 * count + j] = source[16 * i + j] ?? 0;
        if (tints) for (let j = 0; j < 3; j++) pigment[3 * count + j] = tints[3 * i + j] ?? 0;
        count++;
      }
      if (count === 0) return false;
      if (count < mesh.count) {
        originalCount = mesh.count;
        mesh.count = count;
        transforms.array = packed;
        transforms.needsUpdate = true;
        colourBuffer = colours;
        if (colours && tints instanceof Float32Array) {
          originalColours = tints;
          colours.array = pigment;
          colours.needsUpdate = true;
        }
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
    begin(camera: PerspectiveCamera, bufferHeight: number, low = true) {
      minDiameter = low ? 1.25 : 0;
      eye = camera;
      pixels = bufferHeight * camera.projectionMatrix.elements[5];
    },
    end() {
      eye = undefined;
      for (let i = 0; i < restore.length; i++) restore[i]?.();
      restore.length = 0;
    },
  };
}

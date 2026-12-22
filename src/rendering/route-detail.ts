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
 * Keep the source arrays, bounds, instance IDs and physics untouched, and
 * upload again only when what is drawn has changed.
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
    // How many packed instances the graphics card holds. None while it holds the source.
    let held = 0;
    const reset = () => {
      mesh.count = originalCount;
      transforms.array = source;
      if (colourBuffer && originalColours) colourBuffer.array = originalColours;
    };
    /** Draw the source as it is, and send it again if a packed copy went before it. */
    const whole = () => {
      if (held) {
        transforms.needsUpdate = true;
        if (colourBuffer) colourBuffer.needsUpdate = true;
      }
      held = 0;
      return true;
    };
    const original = mesh.intersectsFrustum.bind(mesh);
    mesh.intersectsFrustum = (frustum) => {
      if (!original(frustum)) return false;
      // Already packed for this draw.
      if (transforms.array !== source) return true;
      const colours = mesh.instanceColor;
      if (
        !eye ||
        mesh.geometry !== geometry ||
        mesh.instanceMatrix !== transforms ||
        (colours && !(colours.array instanceof Float32Array))
      )
        return whole();
      const tints = colours?.array;
      let count = 0;
      let moved = false;
      let tinted = colours !== colourBuffer;
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix);
        sphere.copy(bounds).applyMatrix4(matrix).applyMatrix4(mesh.matrixWorld);
        if (!frustum.intersectsSphere(sphere)) continue;
        // On Low, suppress speckle from tiny distant decorations. Use depth
        // to the near edge and the actual drawing buffer, including zoom.
        const depth = -sphere.center.applyMatrix4(eye.matrixWorldInverse).z - sphere.radius;
        if (sphere.radius * pixels < depth * minDiameter) continue;
        for (let j = 0; j < 16; j++) {
          const value = source[16 * i + j] ?? 0;
          if (packed[16 * count + j] === value) continue;
          packed[16 * count + j] = value;
          moved = true;
        }
        if (tints)
          for (let j = 0; j < 3; j++) {
            const value = tints[3 * i + j] ?? 0;
            if (pigment[3 * count + j] === value) continue;
            pigment[3 * count + j] = value;
            tinted = true;
          }
        count++;
      }
      if (count === 0) return false;
      if (count === mesh.count) return whole();
      originalCount = mesh.count;
      mesh.count = count;
      transforms.array = packed;
      if (moved || count > held) transforms.needsUpdate = true;
      colourBuffer = colours;
      if (colours && tints instanceof Float32Array) {
        originalColours = tints;
        colours.array = pigment;
        if (tinted || count > held) colours.needsUpdate = true;
      }
      held = count;
      restore.push(reset);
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

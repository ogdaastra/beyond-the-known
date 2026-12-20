import { InstancedMesh, Matrix4, MeshBasicMaterial, TorusGeometry } from 'three';

/** Paired columns of bubbles. One draw, with a stationary version for reduced motion. */
export function ventPlumes() {
  const mesh = new InstancedMesh(
    new TorusGeometry(1, 0.16, 4, 10),
    new MeshBasicMaterial({ color: 0x9dedeb, transparent: true, opacity: 0.74, depthWrite: false }),
    40,
  );
  mesh.name = 'vent-plumes';
  const matrix = new Matrix4();
  let time = 0;
  function paint() {
    for (let i = 0; i < mesh.count; i++) {
      const side = i % 2 ? 1 : -1;
      const t = (i * 0.381966 + time * 0.29) % 1;
      const phase = i * 9.7 + t * 4;
      const radius = (0.019 + 0.037 * t) * Math.min(1, (1 - t) * 6);
      matrix.makeRotationY(1.57 + 0.38 * Math.cos(phase)).scale(scale.setScalar(radius));
      matrix.setPosition(
        0.85 + 0.13 * Math.sin(phase),
        0.54 + 2.9 * t,
        side * (1.55 + 0.21 * Math.cos(phase)),
      );
      mesh.setMatrixAt(i, matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
  const scale = mesh.scale.clone();
  paint();
  mesh.computeBoundingSphere();
  if (mesh.boundingSphere) mesh.boundingSphere.radius += 1;
  return {
    mesh,
    update(dt: number) {
      time = (time + dt) % 100;
      paint();
    },
    dispose(this: void) {
      mesh.dispose();
      mesh.geometry.dispose();
      mesh.material.dispose();
    },
  };
}

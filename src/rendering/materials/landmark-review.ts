import { BufferGeometry, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { landmarkGeometry, landmarkKeys } from './landmarks';

// A separate, uniformly scaled turntable above the kit, outside its shadow frustum.
// Build only the current piece. Navigation and LOD changes are the only updates.
export function landmarkReview() {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.82 });
  const mesh = new Mesh(new BufferGeometry(), material);
  mesh.visible = false;
  let index = landmarkKeys.indexOf('arc');
  let level: 0 | 1 = 0;
  function rebuild() {
    const key = landmarkKeys[index];
    if (!key) throw new Error('Invalid review index');
    mesh.geometry.dispose();
    mesh.geometry = landmarkGeometry(key, level);
    const box = mesh.geometry.boundingBox;
    if (!box) throw new Error('Missing review bounds');
    const size = box.getSize(new Vector3());
    const scale = 4 / Math.max(size.x, size.z, size.y * 1.38);
    mesh.scale.setScalar(scale);
    mesh.position.copy(box.getCenter(new Vector3())).multiplyScalar(-scale);
    mesh.position.y += 50;
    mesh.visible = true;
    return (
      'Study ' +
      String(index + 1) +
      ' / ' +
      String(landmarkKeys.length) +
      '  ·  Select Landmarks again to advance'
    );
  }
  return {
    mesh,
    next() {
      if (mesh.visible) index = (index + 1) % landmarkKeys.length;
      return rebuild();
    },
    detail(value: 0 | 1) {
      level = value;
      if (mesh.visible) rebuild();
    },
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}

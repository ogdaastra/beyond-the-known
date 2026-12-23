import {
  BufferGeometry,
  DataTexture,
  DynamicDrawUsage,
  Float32BufferAttribute,
  LinearFilter,
  Points,
  PointsMaterial,
  Vector3,
} from 'three';
import type { GameServices } from '../../contracts';

/** Flecks that hang in the water round a swimmer, so that there is something to move past. */
export function attachDrift(
  bus: GameServices['bus'],
  render: Pick<GameServices['render'], 'add' | 'remove' | 'camera'>,
) {
  // A small, wrapping volume keeps the same flecks in world space between
  // strokes. The simulation clock stops drift in menus. No random frame noise.
  const seeds = new Float32Array(240 * 3);
  for (let i = 0; i < seeds.length; i++) seeds[i] = 16 * ((Math.sin(13.17 * i + 4.6) * 547.3) % 1);
  const pos = new Float32BufferAttribute(new Float32Array(seeds.length), 3);
  pos.setUsage(DynamicDrawUsage);
  // Round and soft-edged. Without this a fleck beside the eye is a plain grey square.
  const side = 32;
  const speck = new Uint8Array(side * side * 4).fill(255);
  for (let i = 0; i < side * side; i++) {
    const r = Math.hypot((i % side) - 15.5, Math.floor(i / side) - 15.5) / 15.5;
    speck[i * 4 + 3] = 255 * Math.min(1, Math.max(0, 1 - r) * 2.2);
  }
  const map = new DataTexture(speck, side, side);
  map.magFilter = map.minFilter = LinearFilter;
  map.needsUpdate = true;
  const cloud = new Points(
    new BufferGeometry().setAttribute('position', pos),
    new PointsMaterial({
      color: 0xa3dbd1,
      size: 0.026,
      map,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    }),
  );
  cloud.name = 'sea-drift';
  cloud.frustumCulled = false;
  cloud.visible = false;
  render.add(cloud);
  const last = new Vector3(Infinity, 0, 0);
  let previous = -1;
  const medium = bus.on('player:medium-changed', ({ medium, around }) => {
    // The drift follows the eye, so it would float indoors as well.
    cloud.visible = medium === 'water' && around === undefined;
  });
  const wrap = (v: number, centre: number) => v - 16 * Math.floor((v - centre + 8) / 16);
  return {
    update(seconds: number, still: boolean) {
      const eye = render.camera.position;
      if (!cloud.visible) return;
      const t = still ? 0 : seconds;
      if (previous === t && last.equals(eye)) return;
      previous = t;
      last.copy(eye);
      for (let i = 0; i < pos.count; i++) {
        const phase = t * (0.042 + 0.008 * (i % 5));
        const y = wrap((seeds[i * 3 + 1] ?? 0) + phase, eye.y);
        pos.setXYZ(
          i,
          wrap((seeds[i * 3] ?? 0) + phase * 1.4, eye.x),
          y < -0.04 ? y : eye.y - 20,
          wrap((seeds[i * 3 + 2] ?? 0) - phase * 0.52, eye.z),
        );
      }
      pos.needsUpdate = true;
    },
    dispose() {
      medium();
      render.remove(cloud);
      cloud.geometry.dispose();
      cloud.material.dispose();
      map.dispose();
    },
  };
}

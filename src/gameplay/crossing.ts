import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  Group,
  InstancedMesh,
  Matrix4,
  Color,
  MeshStandardMaterial,
  MeshBasicMaterial,
} from 'three';
import {
  SYSTEM_ORDER,
  type GameSystem,
  type ColliderHandle,
  type Unsubscribe,
  type PuzzleId,
} from '../contracts';

// Three continuous collision spans. The segmented deck is visual only, so
// joints cannot catch the player's capsule. Keep the surface swim clear below.
const spans = [
  { x: -36.5, z: -60, length: 16, east: true, direction: -1 },
  { x: -46, z: -114, length: 111, east: false, direction: -1 },
  { x: -22.25, z: -168, length: 44.5, east: true, direction: 1 },
] as const;
const height = 1.36;

export function crossing(
  puzzle: PuzzleId,
  open: () => boolean,
  reduced: () => boolean,
): GameSystem {
  const off: Unsubscribe[] = [];
  let advance: ((dt: number) => void) | undefined;
  return {
    id: 'crossing',
    order: SYSTEM_ORDER.gameplay,
    init({ bus, physics, render, clock }) {
      const root = new Group();
      root.name = 'field-crossing';
      const box = new RoundedBoxGeometry(1, 1, 1, 2, 0.072);
      const stone = new MeshStandardMaterial({ color: 0x47535a, roughness: 0.8 });
      const lit = new MeshBasicMaterial({ toneMapped: false });
      const deck = new InstancedMesh(box, stone, 256);
      const bronze = new MeshStandardMaterial({
        color: 0xc18955,
        metalness: 0.42,
        roughness: 0.46,
      });
      const trim = new InstancedMesh(box, bronze, 1024);
      trim.count = 0;
      const seam = new InstancedMesh(box, lit, 320);
      seam.name = 'crossing-lights';
      const cool = new Color(0x8cf9df);
      const warm = new Color(0xffbc60);
      deck.count = seam.count = 0;
      const transform = new Matrix4();
      for (const { x, z, length, east, direction } of spans) {
        const pieces = Math.ceil(length / 2);
        const size = length / pieces;
        const place = (
          mesh: InstancedMesh,
          d: number,
          h: number,
          side: number,
          w: number,
          t: number,
          b: number,
          tint = cool,
        ) => {
          transform.makeScale(east ? w : b, t, east ? b : w);
          transform.setPosition(x + (east ? d : side), h, z + (east ? side : d));
          if (mesh === seam) mesh.setColorAt(mesh.count, tint);
          mesh.setMatrixAt(mesh.count++, transform);
        };
        for (let i = 0; i < pieces; i++) {
          const d = direction * ((i + 0.5) * size - length * 0.5);
          place(deck, d, height - 0.16, 0, size - 0.035, 0.32, 3);
          for (const side of [-1, 1]) {
            // Paired raised edges around each light channel and short
            // transverse ribs keep the centre of the deck unobstructed.
            for (const edge of [1.2, 1.38])
              place(trim, d, height, side * edge, size - 0.124, 0.026, 0.033);
            for (const offset of [-0.68, 0.68])
              place(trim, d + offset, height - 0.16, side * 1.49, 0.088, 0.244, 0.07);
            place(seam, d, height + 0.005, side * 1.29, size - 0.18, 0.015, 0.065);
          }
          // Tall, split posts announce each turn above the waterline.
          // Keep the approach open on the inside of both corners.
          const landing = i === pieces - 1;
          if (landing || i === 0 || i % 7 === 4) {
            for (const side of [-1, 1]) {
              if (!east && (landing || i === 0) && side > 0) continue;
              if (east && direction < 0 && ((landing && side < 0) || (i === 0 && side > 0)))
                continue;
              if (east && direction > 0 && i === 0 && side > 0) continue;
              const h = landing || i === 0 ? (side < 0 ? 2.1 : 1.45) : 0.52;
              const edge = side * 1.54;
              place(deck, d, height + h / 2 - 0.34, edge, 0.29, h + 0.68, 0.26);
              place(seam, d, height + h - 0.22, edge, 0.32, 0.14, 0.29, warm);
              place(seam, d, height + h * 0.39, edge - side * 0.135, 0.055, h * 0.62, 0.022);
            }
          }
          if (i % 4 === 1) {
            for (const side of [-1, 1]) place(deck, d, height - 0.27, side * 1.5, 0.6, 0.6, 0.18);
            place(seam, d, height + 0.008, 0, 0.085, 0.016, 0.98, warm);
            place(seam, d + direction * 0.24, height + 0.008, 0, 0.085, 0.016, 0.4, warm);
          }
        }
      }
      // Build the bounds once with the whole path present. Reveal in walking
      // order without touching collision or uploading instance buffers again.
      seam.computeBoundingSphere();
      const total = seam.count;
      let elapsed = 0;
      advance = (dt) => {
        if (clock.paused || seam.count === total) return;
        elapsed += dt;
        seam.count = reduced() ? total : Math.min(total, Math.ceil((elapsed * total) / 4));
      };
      root.add(deck, trim, seam);
      const handles: ColliderHandle[] = [];
      const clear = () => {
        for (const handle of handles.splice(0)) physics.removeCollider(handle);
      };
      const restore = () => {
        seam.count = total;
        root.visible = open();
        if (!root.visible) {
          clear();
          return;
        }
        if (handles.length) return;
        for (const { x, z, length, east } of spans) {
          handles.push(
            physics.addCollider({
              group: 'static',
              position: [x, height - 0.16, z],
              shape: {
                kind: 'box',
                halfExtents: east ? [length / 2, 0.16, 1.5] : [1.5, 0.16, length / 2],
              },
            }),
          );
        }
      };
      render.add(root);
      restore();
      off.push(
        bus.on('save:loaded', restore),
        bus.on('puzzle:state-changed', (event) => {
          if (event.puzzle !== puzzle || event.state !== 'solved' || root.visible) return;
          restore();
          if (!open()) return;
          elapsed = 0;
          if (!reduced()) seam.count = 0;
          bus.emit('passage:opened', { puzzle, position: [-29.5, height, -60] });
        }),
        () => {
          clear();
          render.remove(root);
          deck.dispose();
          trim.dispose();
          bronze.dispose();
          seam.dispose();
          box.dispose();
          stone.dispose();
          lit.dispose();
        },
      );
    },
    update(dt) {
      advance?.(dt);
    },
    dispose() {
      advance = undefined;
      for (const stop of off.splice(0)) stop();
    },
  };
}

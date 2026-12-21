import {
  BoxGeometry,
  Group,
  InstancedMesh,
  Matrix4,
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
  { x: -37.25, z: -60, length: 14.5, east: true },
  { x: -46, z: -114, length: 111, east: false },
  { x: -22.25, z: -168, length: 44.5, east: true },
] as const;
const height = 1.36;

export function crossing(puzzle: PuzzleId, open: () => boolean): GameSystem {
  const off: Unsubscribe[] = [];
  return {
    id: 'crossing',
    order: SYSTEM_ORDER.gameplay,
    init({ bus, physics, render }) {
      const root = new Group();
      root.name = 'field-crossing';
      const box = new BoxGeometry();
      const stone = new MeshStandardMaterial({ color: 0x47535a, roughness: 0.8 });
      const lit = new MeshBasicMaterial({ color: 0xb5ffdb });
      const deck = new InstancedMesh(box, stone, 256);
      const seam = new InstancedMesh(box, lit, 256);
      deck.count = seam.count = 0;
      const transform = new Matrix4();
      for (const { x, z, length, east } of spans) {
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
        ) => {
          transform.makeScale(east ? w : b, t, east ? b : w);
          transform.setPosition(x + (east ? d : side), h, z + (east ? side : d));
          mesh.setMatrixAt(mesh.count++, transform);
        };
        for (let i = 0; i < pieces; i++) {
          const d = (i + 0.5) * size - length * 0.5;
          place(deck, d, height - 0.16, 0, size - 0.035, 0.32, 3);
          for (const side of [-1, 1]) {
            place(seam, d, height + 0.005, side * 1.29, size - 0.18, 0.015, 0.065);
          }
          if (i % 4 === 1) {
            for (const side of [-1, 1]) place(deck, d, height - 0.27, side * 1.5, 0.6, 0.6, 0.18);
            place(seam, d, height + 0.008, 0, 0.1, 0.016, 1.2);
          }
        }
      }
      root.add(deck, seam);
      const handles: ColliderHandle[] = [];
      const clear = () => {
        for (const handle of handles.splice(0)) physics.removeCollider(handle);
      };
      const restore = () => {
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
          if (open()) bus.emit('passage:opened', { puzzle, position: [-30, height, -60] });
        }),
        () => {
          clear();
          render.remove(root);
          deck.dispose();
          seam.dispose();
          box.dispose();
          stone.dispose();
          lit.dispose();
        },
      );
    },
    dispose() {
      for (const stop of off.splice(0)) stop();
    },
  };
}

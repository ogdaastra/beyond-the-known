import { Color, InstancedMesh, Matrix4, MeshBasicMaterial, TorusGeometry } from 'three';
import {
  SYSTEM_ORDER,
  type GameSystem,
  type GameClock,
  type PuzzleId,
  type Unsubscribe,
  type Vec3,
} from '../contracts';

/** The flow assists intentional ascent, never takes control of a hovering diver. */
export function inReturnFlow([x, y, z]: Vec3) {
  return y < -26 && (x + 29) ** 2 + (z + 224) ** 2 < 5.5 ** 2;
}

export function returnFlow(
  puzzle: PuzzleId,
  active: () => boolean,
  reduced: () => boolean,
): GameSystem {
  const rings = new InstancedMesh(
    new TorusGeometry(1, 0.026, 5, 40, Math.PI * 1.65),
    new MeshBasicMaterial({ toneMapped: false }),
    9,
  );
  rings.name = 'return-flow';
  const matrix = new Matrix4();
  const color = new Color();
  for (let i = 0; i < 9; i++) {
    const r = 1.42 + i * 0.29;
    matrix
      .makeRotationX(-Math.PI / 2)
      .multiply(new Matrix4().makeRotationZ(i * 2.4))
      .scale(rings.scale.clone().setScalar(r));
    matrix.setPosition(-21 - Math.min(8, i * 1.6), -26.25 - i * 2.8, -224);
    rings.setMatrixAt(i, matrix);
    rings.setColorAt(i, color.setRGB(0.84 - 0.065 * i, 1, 0.42 + 0.06 * i));
  }
  // Compute while all instances participate. The first animated frame draws none.
  rings.computeBoundingSphere();
  const off: Unsubscribe[] = [];
  let clock: GameClock | undefined;
  let elapsed = 0;
  let animate = false;
  return {
    id: 'return-flow',
    order: SYSTEM_ORDER.gameplay + 6,
    init({ bus, render, clock: gameClock }) {
      clock = gameClock;
      const restore = () => {
        animate = false;
        rings.visible = active();
        rings.count = 9;
      };
      restore();
      render.add(rings);
      off.push(
        bus.on('save:loaded', restore),
        bus.on('puzzle:state-changed', (event) => {
          if (event.puzzle !== puzzle || event.state !== 'solved' || rings.visible) return;
          rings.visible = true;
          elapsed = 0;
          animate = !reduced();
          rings.count = animate ? 0 : 9;
          bus.emit('revelation:staged', { puzzle, position: [-18, -26, -224] });
        }),
        () => {
          render.remove(rings);
          rings.dispose();
          rings.geometry.dispose();
          rings.material.dispose();
        },
      );
    },
    update(dt) {
      if (!animate || clock?.paused) return;
      elapsed += dt;
      rings.count = reduced() ? 9 : Math.min(9, Math.max(0, Math.floor((elapsed - 0.6) / 0.32)));
      if (rings.count === 9) animate = false;
    },
    dispose() {
      for (const stop of off.splice(0)) stop();
    },
  };
}

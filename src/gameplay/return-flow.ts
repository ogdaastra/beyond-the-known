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
  return y < -1.8 && (x + 29) ** 2 + (z + 224) ** 2 < 5.5 ** 2;
}

export function returnFlow(
  puzzle: PuzzleId,
  active: () => boolean,
  reduced: () => boolean,
  position: Vec3 = [-18, -26, -224],
): GameSystem {
  const rings = new InstancedMesh(
    new TorusGeometry(1, 0.026, 5, 40, Math.PI * 1.65),
    new MeshBasicMaterial({ toneMapped: false }),
    18,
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
  // Continue the lower arcs up to the surface. The narrowing gaps and the
  // changing colour show which way the current leads even with motion off.
  for (let i = 0; i < 9; i++) {
    const r = 3.7 - 0.18 * i;
    matrix
      .makeRotationX(-Math.PI / 2)
      .multiply(new Matrix4().makeRotationZ(i * 0.66))
      .scale(rings.scale.clone().setScalar(r));
    matrix.setPosition(-29, -24 + i * 2.88, -224);
    rings.setMatrixAt(i + 9, matrix);
    rings.setColorAt(i + 9, color.setRGB(0.2 + i * 0.075, 0.96, 1 - 0.055 * i));
  }
  const total = rings.count;
  // Compute while all instances participate. The first animated frame draws none.
  rings.computeBoundingSphere();
  const off: Unsubscribe[] = [];
  let clock: GameClock | undefined;
  let elapsed = 0;
  let animate = false;
  let hint: (() => void) | undefined;
  return {
    id: 'return-flow',
    order: SYSTEM_ORDER.gameplay + 6,
    init({ bus, render, input, clock: gameClock }) {
      clock = gameClock;
      let inside = false;
      hint = () => {
        const { x, y, z } = render.camera.position;
        const near = rings.visible && inReturnFlow([x, y, z]);
        if (near && !inside) {
          const key = input.bindings().swim_up[0]?.replace(/^(Digit|Key)/, '') ?? 'Swim up';
          bus.emit('ui:notification', {
            kind: 'system',
            text: `Rising current · hold ${key} to ride it up.`,
          });
        }
        inside = near;
      };
      const restore = () => {
        inside = false;
        animate = false;
        rings.visible = active();
        rings.count = total;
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
          rings.count = animate ? 0 : total;
          bus.emit('revelation:staged', { puzzle, position });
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
      if (clock?.paused) return;
      hint?.();
      if (!animate) return;
      elapsed += dt;
      rings.count = reduced()
        ? total
        : Math.min(total, Math.max(0, Math.floor((elapsed - 0.6) / 0.19)));
      if (rings.count === total) animate = false;
    },
    dispose() {
      hint = undefined;
      for (const stop of off.splice(0)) stop();
    },
  };
}

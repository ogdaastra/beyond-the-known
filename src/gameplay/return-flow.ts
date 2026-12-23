import { InstancedMesh, Matrix4, MeshBasicMaterial, SphereGeometry } from 'three';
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

const FOOT = -48;
const TOP = -0.6;

/** Water that climbs the shaft once it has been let in, and the loose air that it carries up. */
export function returnFlow(
  puzzle: PuzzleId,
  active: () => boolean,
  reduced: () => boolean,
  position: Vec3 = [-18, -26, -224],
): GameSystem {
  const air = new InstancedMesh(
    new SphereGeometry(1, 7, 5),
    new MeshBasicMaterial({ color: 0x9ddcd8, transparent: true, opacity: 0.34, depthWrite: false }),
    150,
  );
  air.name = 'return-flow';
  air.frustumCulled = false;
  const matrix = new Matrix4();
  const paint = (seconds: number) => {
    for (let i = 0; i < air.count; i++) {
      const own = (i * 0.618034) % 1;
      const t = (i * 0.754877 + seconds * (0.034 + 0.02 * own)) % 1;
      const around = i * 2.4 + t * 5;
      const far = (0.5 + 3.6 * ((i * 0.37) % 1)) * (0.8 + 0.3 * Math.sin(t * 9 + i));
      const size = (0.03 + 0.07 * own * own) * (0.7 + 0.8 * t);
      matrix
        .makeScale(size, size * 0.8, size)
        .setPosition(
          -29 + far * Math.cos(around),
          FOOT + (TOP - FOOT) * t,
          -224 + far * Math.sin(around),
        );
      air.setMatrixAt(i, matrix);
    }
    air.instanceMatrix.needsUpdate = true;
  };
  paint(0);
  const off: Unsubscribe[] = [];
  let clock: GameClock | undefined;
  let hint: (() => boolean) | undefined;
  return {
    id: 'return-flow',
    order: SYSTEM_ORDER.gameplay + 6,
    init({ bus, render, input, clock: gameClock }) {
      clock = gameClock;
      let inside = false;
      hint = () => {
        const { x, y, z } = render.camera.position;
        const near = air.visible && inReturnFlow([x, y, z]);
        if (near && !inside) {
          const key = input.bindings().swim_up[0]?.replace(/^(Digit|Key)/, '') ?? 'Swim up';
          bus.emit('ui:notification', {
            kind: 'system',
            text: `Rising current · hold ${key} to ride it up.`,
          });
        }
        inside = near;
        return air.visible && Math.hypot(x + 29, z + 224) < 60;
      };
      const restore = () => {
        inside = false;
        air.visible = active();
      };
      restore();
      render.add(air);
      off.push(
        bus.on('save:loaded', restore),
        bus.on('puzzle:state-changed', (event) => {
          if (event.puzzle !== puzzle || event.state !== 'solved' || air.visible) return;
          air.visible = true;
          bus.emit('revelation:staged', { puzzle, position });
        }),
        () => {
          render.remove(air);
          air.dispose();
          air.geometry.dispose();
          air.material.dispose();
        },
      );
    },
    update() {
      if (clock?.paused) return;
      if (hint?.() && clock && !reduced()) paint(clock.elapsed);
    },
    dispose() {
      hint = undefined;
      for (const stop of off.splice(0)) stop();
    },
  };
}

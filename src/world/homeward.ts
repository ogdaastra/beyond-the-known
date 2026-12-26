import {
  entityId,
  type EntityId,
  type GameServices,
  type PuzzleId,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { cradle } from './hollow/plan';
import { carved, Mason, type CityServices } from './city/mason';
import { skin } from './city/voussoirs';
import type { StreamedWorld } from './world';

/** Somewhere to stand and be taken back to the landing. */
interface Cradle {
  readonly target: EntityId;
  readonly position: Vec3;
}
export const returnCradle: Cradle = {
  target: entityId('world_return_cradle'),
  position: [-21, -24.45, -225.45],
};
/** Against the west wall of the court, beside the benches. */
export const courtCradle: Cradle = {
  target: entityId('city_return_cradle'),
  position: [180, 25.05, 115.4],
};
/** On the ring in the hollow. */
export const ringCradle: Cradle = {
  target: entityId('hollow_return_cradle'),
  position: [cradle.at[0], cradle.at[1] + 0.95, cradle.at[2]],
};

/** A stem that opens like a cup, and four fingers of metal round something that glows. */
function stand([x, y, z]: Vec3, target: string, services: CityServices): () => void {
  const m = new Mason();
  const [blue, dark, gold, opal] = [0x3d5b6e, 0x2a4354, 0xe0a468, 0x94fffa];
  const sides = 20;
  const ring = (r: number, up: number) =>
    Array.from({ length: sides }, (_, i): Vec3 => {
      const a = -(i / sides) * 2 * Math.PI;
      return [x + r * Math.cos(a), y + up, z + r * Math.sin(a)];
    });
  /** How far out and up, and what is painted below that. */
  const turned = (profile: readonly (readonly [number, number, number])[], light: number) => {
    const rings = profile.map(([r, up]) => ring(r, up));
    rings.forEach((far, i) => {
      const near = rings[i - 1];
      if (near) skin(m, near, far, profile[i]?.[2] ?? blue, [light, light * 1.05]);
    });
    m.face(rings.at(-1) ?? [], profile.at(-1)?.[2] ?? blue, [light]);
  };
  m.mark(target);
  m.within([x, z], () => {
    turned(
      [
        [0.66, -1.9, blue],
        [0.62, -1.3, blue],
        [0.5, -1.14, blue],
        [0.3, -0.98, blue],
        [0.27, -0.86, blue],
        [0.31, -0.84, gold],
        [0.31, -0.78, gold],
        [0.28, -0.76, gold],
        [0.38, -0.62, blue],
        [0.6, -0.5, blue],
        [0.64, -0.44, blue],
        [0.6, -0.4, gold],
        [0.5, -0.41, gold],
        [0.24, -0.5, dark],
      ],
      2.2,
    );
    // It is drawn out at its foot and at its head, like a drop that hangs between the fingers.
    turned(
      [
        [0.03, -0.4, opal],
        [0.17, -0.27, opal],
        [0.31, -0.02, opal],
        [0.33, 0.12, opal],
        [0.26, 0.3, opal],
        [0.12, 0.46, opal],
        [0.03, 0.56, opal],
      ],
      4,
    );
    for (let k = 0; k < 4; k++) {
      const a = 0.4 + (k * Math.PI) / 2;
      const tall = k === 1 ? 0.72 : 1;
      const point = (r: number, up: number, off: number): Vec3 => [
        x + r * Math.cos(a) - off * Math.sin(a),
        y + up,
        z + r * Math.sin(a) + off * Math.cos(a),
      ];
      m.chain(
        Array.from({ length: 8 }, (_, i): Vec3[] => {
          const t = (i / 7) * tall;
          const r = 0.5 + 0.17 * Math.sin(t * 2.6) - 0.3 * t ** 3;
          const w = 0.085 * (1 - 0.55 * t);
          return [
            point(r - 0.05, -0.46 + 1.35 * t, -w),
            point(r + 0.045, -0.46 + 1.35 * t, -w * 0.6),
            point(r + 0.045, -0.46 + 1.35 * t, w * 0.6),
            point(r - 0.05, -0.46 + 1.35 * t, w),
          ];
        }),
        () => gold,
      );
    }
  });
  return m.build('homeward', services, carved(0x205455));
}

// The return is optional. Keep the swim and the long way home available.
export function mountReturn(
  { bus, render, physics }: GameServices,
  world: StreamedWorld,
  { target: returnTarget, position }: Cradle,
  puzzle: PuzzleId,
  active: () => boolean,
  {
    register,
    move,
    hold,
  }: {
    register: () => Unsubscribe;
    move: (destination: Vec3) => void;
    hold: (moving: boolean) => void;
  },
) {
  let remove: Unsubscribe | undefined;
  let busy = false,
    disposed = false;
  const paint = () => {
    if (active() && !remove) {
      const drop = stand(position, returnTarget, { bus, render, physics, world });
      const off = register();
      remove = () => {
        off();
        drop();
      };
    } else if (!active() && remove) {
      remove();
      remove = undefined;
    }
  };
  paint();
  const notify = (text: string) => {
    bus.emit('ui:notification', { kind: 'system', text });
  };
  const travel = async () => {
    const destination = world.spawnPoint();
    busy = true;
    hold(true);
    try {
      await world.prepareGround(destination);
      if (disposed || !active()) return;
      move(destination);
      notify('Back at the landing.');
      bus.emit('save:requested', { reason: 'checkpoint' });
    } catch {
      if (disposed) return;
      // A failed destination fetch may have evicted the old terrain.
      try {
        await world.prepareGround(position);
        notify('Return unavailable. Try again.');
      } catch {
        notify('Ground unavailable. Retry the return or reload your save.');
      }
    } finally {
      busy = false;
      if (!disposed) hold(false);
    }
  };
  const focus = bus.on('interaction:focus-changed', ({ target }) => {
    if (target === returnTarget && remove) notify('Return to the landing');
  });
  const use = bus.on('interaction:performed', ({ target, verb }) => {
    if (target === returnTarget && verb === 'use' && remove && !busy) void travel();
  });
  const change = bus.on('puzzle:state-changed', (e) => {
    if (e.puzzle === puzzle) paint();
  });
  const restore = bus.on('save:loaded', paint);
  return () => {
    disposed = true;
    change();
    restore();
    focus();
    use();
    remove?.();
  };
}

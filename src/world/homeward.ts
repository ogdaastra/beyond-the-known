import {
  entityId,
  type EntityId,
  type GameServices,
  type PuzzleId,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { cradle } from './hollow/plan';
import { Stonework } from './stonework';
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
  const stonework = new Stonework();
  const blue = 0x153148,
    gold = 0xf0aa5f,
    opal = 0x94fffa;
  stonework.add(
    position,
    0,
    [
      [-4, 0, 0.63, 0.6, blue],
      [-1.35, 0, 0.73, 0.68, gold],
      [-1.2, 0, 0.64, 0.62, blue],
      [-0.85, 0, 0.34, 0.34, blue],
      [-0.63, 0, 0.64, 0.62, gold],
      [-0.53, 0, 0.56, 0.56, opal],
      [-0.44, 0, 0.5, 0.5, blue],
    ],
    12,
  );
  stonework.add(
    position,
    0,
    [
      [-0.4, 0, 0.11, 0.11, gold],
      [0, 0, 0.4, 0.4, opal],
      [0.55, 0, 0.1, 0.1, opal],
    ],
    8,
  );
  for (const side of [-1, 1])
    stonework.add(position, (side * Math.PI) / 2, [
      [-0.73, 0.46, 0.14, 0.16, blue],
      [-0.1, 0.72, 0.14, 0.16, gold],
      [0.52, 0.67, 0.12, 0.12, opal],
      [1.1, 0.18, 0.04, 0.04, gold],
    ]);
  const stand = stonework.build('homeward');
  if (!stand) throw new Error('Missing return');
  stand.mesh.material.emissive.setHex(0x205455);
  stand.mesh.material.color.setRGB(3, 5, 6);
  let remove: Unsubscribe | undefined;
  let busy = false,
    disposed = false;
  const paint = () => {
    if (active() && !remove) {
      const handle = physics.addCollider({
        group: 'static',
        position: [0, 0, 0],
        shape: stand.shape,
        userData: returnTarget,
      });
      render.add(stand.mesh);
      const off = register();
      remove = () => {
        off();
        render.remove(stand.mesh);
        physics.removeCollider(handle);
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
    stand.dispose();
  };
}

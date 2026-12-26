import { BufferGeometry, Mesh, type Object3D } from 'three';
import type { ColliderDesc } from '../../src/contracts';
import { mountBasin } from '../../src/world/basin';
import { mountCity } from '../../src/world/city';
import type { CityServices } from '../../src/world/city/mason';
import { mountDescent } from '../../src/world/descent';
import { mountExpanse } from '../../src/world/expanse';
import { mountFracture } from '../../src/world/fracture';
import { mountHollow } from '../../src/world/hollow';
import { mountLookout } from '../../src/world/lookout';
import { mountPassages } from '../../src/world/passages';
import { buildShelf } from '../../src/world/shelf';
import { inTheFall } from '../../src/world/sounding/works-fall';
import { inTheKilns } from '../../src/world/sounding/works-kilns';
import { inTheStill } from '../../src/world/sounding/works-still';
import { inTheWood } from '../../src/world/sounding/works-wood';
import { mountWrecks } from '../../src/world/wrecks';
import type { Faces } from '../terrain/faces';

/** One drawn piece of a ruin, in the place where it stands. */
export interface Drawn {
  readonly ruin: string;
  readonly name: string;
  readonly object: Mesh;
}
export interface Ruins {
  readonly drawn: Drawn[];
  readonly solid: ColliderDesc[];
}

/**
 * Builds every ruin as the game does, with nothing behind it that draws or moves. What lies loose in
 * the deepest rooms asks for the ground, and is left out without the land.
 */
export function gather(only?: string, land?: Faces): Ruins {
  const drawn: Drawn[] = [];
  const solid: ColliderDesc[] = [];
  let ruin = '';
  const none = () => () => undefined;
  const services = {
    render: {
      add(object: Object3D) {
        object.updateMatrixWorld(true);
        object.traverse((each) => {
          if (each instanceof Mesh)
            drawn.push({ ruin, name: each.name || object.name, object: each as Drawn['object'] });
        });
      },
      remove: none,
    },
    physics: {
      addCollider: (definition: ColliderDesc) => ({ id: solid.push(definition) }),
      removeCollider: none,
    },
    bus: { on: none, emit: none },
    world: {
      addWaterMover: none,
      heightAt(x: number, z: number, below = Infinity) {
        if (!land) return 0;
        const floors = land.column(x, z).filter(({ y, up }) => up && y <= below);
        return floors.length ? Math.max(...floors.map(({ y }) => y)) : null;
      },
    },
  } as unknown as CityServices;
  const list: Record<string, () => unknown> = {
    basin: () => mountBasin(services, new BufferGeometry()),
    city: () => mountCity(services),
    expanse: () => mountExpanse(services),
    fracture: () => mountFracture(services),
    hollow: () => mountHollow(services),
    descent: () => mountDescent(services),
    passages: () => mountPassages(services),
    lookout: () => mountLookout(services, 'none' as never, () => false),
    shelf: () => buildShelf(services),
    wrecks: () => mountWrecks(services),
    sounding() {
      if (!land) return;
      for (const piece of [
        ...inTheFall,
        ...inTheWood({ skin: null, bars: null }),
        ...inTheKilns,
        ...inTheStill,
      ]) {
        const made = piece.lay(services);
        if (typeof made !== 'function') while (!made.next().done);
      }
    },
  };
  for (const [name, mount] of Object.entries(list)) {
    if (only && only !== name) continue;
    ruin = name;
    mount();
  }
  return { drawn, solid };
}

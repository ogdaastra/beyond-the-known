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
import { mountSoundingWorks } from '../../src/world/sounding/works-mount';
import { buildShelf } from '../../src/world/shelf';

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

/** Builds every ruin as the game does, with nothing behind it that draws or moves. */
export function gather(only?: string): Ruins {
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
    world: { addWaterMover: none, heightAt: () => 0 },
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
    sounding: () => mountSoundingWorks(services),
  };
  for (const [name, mount] of Object.entries(list)) {
    if (only && only !== name) continue;
    ruin = name;
    mount();
  }
  return { drawn, solid };
}

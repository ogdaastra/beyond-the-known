import type { Object3D } from 'three';
import type { Vec3 } from '../../contracts';
import { carved, Mason, type CityServices } from '../city/mason';
import { glowing } from '../glow';
import { nearest, passing } from './flow';
import { posts } from './plan';
import { layRoad } from './road';
import { buildPassing } from './scene';

/** Metres from which the posts are drawn. */
const SEEN = 120;
/** Metres from its edge at which a column can be heard, and a stream. */
const HEARD = { gas: 42, stream: 13 } as const;

/** What leads from one region to the next under water: streams, columns of gas and an old road. */
export function mountPassages(services: CityServices) {
  const { render, world } = services;
  const parts: Object3D[] = [];
  const kept: CityServices = {
    ...services,
    render: {
      add(object, layer) {
        parts.push(object);
        render.add(object, layer);
      },
      remove(object) {
        render.remove(object);
      },
    },
  };
  const [stones, metal, lights] = [new Mason(), new Mason(), new Mason()];
  layRoad({ stones, metal, lights });
  const off = [
    stones.build('old-road', kept, carved(0x14181f)),
    metal.build('old-road-metal', kept, carved()),
    lights.build('old-road-lights', kept, glowing({ base: 0.9, swing: 0.9 })),
    world.addWaterMover?.(passing) ?? (() => undefined),
  ];
  const scene = buildPassing(services);
  return {
    update(dt: number, still: boolean, eye: Vec3) {
      const near = posts.some(({ at }) => Math.hypot(at[0] - eye[0], at[2] - eye[2]) < SEEN);
      for (const part of parts) part.visible = near;
      scene.update(dt, still, eye);
    },
    /** How it sounds from here, under water, as `BrookVoice` takes it. */
    heard([x, y, z]: Vec3) {
      const { far, at, gas } = nearest([x, y, z]);
      const reach = gas ? HEARD.gas : HEARD.stream;
      if (far >= reach) return { level: 0, from: [0, 0, 0] as Vec3, rush: 0 };
      const way = [at[0] - x, at[1] - y, at[2] - z] as const;
      const away = Math.max(6, Math.hypot(...way));
      return {
        level: (gas ? 1 : 0.7) * (1 - far / reach) ** 2,
        from: [way[0] / away, way[1] / away, way[2] / away] as Vec3,
        rush: gas ? 0.35 : 0.8,
      };
    },
    dispose() {
      scene.dispose();
      for (const release of off.reverse()) release();
    },
  };
}

import type { Vec3 } from '../contracts';
import { turnPoint } from './habitat-shapes';
import type { Habitats, Home } from './habitats';
import { cabinFeet } from './survey-craft';

/** Somewhere of the explorer's own to be set down. */
export interface Floor {
  /** As it is said in the middle of a sentence. */
  readonly name: string;
  readonly feet: Vec3;
  readonly yaw: number;
}

export const craftFloor: Floor = {
  name: 'the survey craft',
  feet: cabinFeet,
  yaw: Math.PI / 2,
};

/** The best room to wake or arrive in comes first. Nobody is ever put down in an airlock. */
const order = ['room', 'dome', 'pod', 'bell', 'junction', 'corridor'];

export function floorOf(habitats: Habitats, home: Home): Floor | null {
  const rank = (module: string) => order.indexOf(habitats.module(module).shape);
  const [room] = habitats
    .rooms(home)
    .filter(({ module }) => rank(module) >= 0)
    .sort((a, b) => rank(a.module) - rank(b.module));
  if (!room) return null;
  const { inside } = habitats.shape(room);
  const [x, z] = inside
    ? turnPoint((inside.x0 + inside.x1) / 2, (inside.z0 + inside.z1) / 2, room.turn)
    : [0, 0];
  return {
    name: home.title || 'your habitat',
    feet: home.toWorld(room.x + x, room.y + 0.04, room.z + z),
    yaw: home.heading + (room.turn * Math.PI) / 2,
  };
}

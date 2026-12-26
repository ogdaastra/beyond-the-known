import { Sphere } from 'three';
import { depositModel } from './deposit-models';
import { buffersOf, pack, type Packed } from './packed';

export interface FindRequest {
  readonly id: number;
  readonly model: string;
  readonly look: number;
}
export interface FindReply {
  readonly id: number;
  readonly shape: Packed;
  /** The ball round it: its middle, and how far it goes. An opening one needs more than it seems. */
  readonly ball: readonly [x: number, y: number, z: number, radius: number];
}

/** A crowded one takes a tenth of a second, which would be felt in the game. */
self.onmessage = ({ data: { id, model, look } }: MessageEvent<FindRequest>) => {
  const { geometry, looks } = depositModel(model);
  const made = (looks?.[look] ?? geometry)();
  if (!made.boundingSphere) made.computeBoundingSphere();
  const { center, radius } = made.boundingSphere ?? new Sphere(undefined, 1);
  const shape = pack(made);
  self.postMessage(
    { id, shape, ball: [center.x, center.y, center.z, radius] } satisfies FindReply,
    {
      transfer: buffersOf(shape),
    },
  );
};

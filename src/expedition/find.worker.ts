import { Sphere } from 'three';
import { depositModel } from './deposit-models';
import { simplestShapes } from '../core/simplest';
import { shellFor } from './find-shell';
import { buffersOf, pack, type Packed } from './packed';

export interface FindRequest {
  readonly id: number;
  readonly model: string;
  readonly look: number;
}
export interface FindReply {
  readonly id: number;
  readonly shape: Packed;
  /** Copies of it for further away. They take as long to make as the shape. */
  readonly simpler: readonly { readonly shape: Packed; readonly error: number }[];
  /** What of it is hard. */
  readonly shell: Float32Array[];
  /** The ball round it: its middle, and how far it goes. An opening one needs more than it seems. */
  readonly ball: readonly [x: number, y: number, z: number, radius: number];
}

/** A crowded one takes a tenth of a second, which would be felt in the game. */
self.onmessage = ({ data: { id, model, look } }: MessageEvent<FindRequest>) => {
  const kind = depositModel(model);
  const made = (kind.looks?.[look] ?? kind.geometry)();
  if (!made.boundingSphere) made.computeBoundingSphere();
  const { center, radius } = made.boundingSphere ?? new Sphere(undefined, 1);
  const shell = shellFor(kind, made);
  const simpler = simplestShapes(made).map(({ geometry, error }) => ({
    shape: pack(geometry),
    error,
  }));
  const shape = pack(made);
  self.postMessage(
    { id, shape, simpler, shell, ball: [center.x, center.y, center.z, radius] } satisfies FindReply,
    {
      transfer: [shape, ...simpler.map((copy) => copy.shape)].flatMap(buffersOf),
    },
  );
};

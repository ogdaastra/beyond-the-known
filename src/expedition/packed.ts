import { BufferAttribute, BufferGeometry } from 'three';

/** The numbers of a shape, by the name that each list has in it, as they are sent between threads. */
export interface Packed {
  readonly lists: Readonly<Record<string, readonly [values: Float32Array, each: number]>>;
  readonly index: Uint32Array | Uint16Array;
}

export function pack(geometry: BufferGeometry): Packed {
  return {
    lists: Object.fromEntries(
      Object.entries(geometry.attributes).map(([name, { array, itemSize }]) => [
        name,
        [array as Float32Array, itemSize] as const,
      ]),
    ),
    index: geometry.index?.array as Uint32Array,
  };
}

export function unpack({ lists, index }: Packed): BufferGeometry {
  const geometry = new BufferGeometry();
  for (const [name, [values, each]] of Object.entries(lists))
    geometry.setAttribute(name, new BufferAttribute(values, each));
  geometry.setIndex(new BufferAttribute(index, 1));
  return geometry;
}

/** What goes over to the other thread and is gone from this one. */
export const buffersOf = ({ lists, index }: Packed): ArrayBufferLike[] => [
  index.buffer,
  ...Object.values(lists).map(([values]) => values.buffer),
];

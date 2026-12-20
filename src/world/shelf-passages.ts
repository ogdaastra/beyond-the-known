import type { Vec3 } from '../contracts';

// One through-cave per shelf tile. The depth of each channel and the
// rise of its ceiling match the baked floor and the open-water exit.
export const shelfPassages = [
  { name: 'shelf-west', position: [-32, -12, -178], lift: 4 },
  { name: 'shelf-east', position: [24, -19, -198], lift: 6 },
] as const;

export interface Passage {
  readonly name: string;
  readonly position: Vec3;
  readonly lift: number;
}

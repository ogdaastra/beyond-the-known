import type { BufferGeometry, Object3D, Vector3 } from 'three';
import type { Vec3 } from './math';
import type { ItemId } from './ids';

/** What can be seen of a supply while somebody uses it. */
export interface Used {
  /** Its cap is off. */
  readonly open: boolean;
  /** It is shut under a lid with a mouthpiece, as it has to be under water. */
  readonly sealed: boolean;
  /** What has not been taken off it yet, a pad or a patch, is there. */
  readonly whole: boolean;
  readonly bites: 0 | 1 | 2;
  /** What is still in it, from 0 to 1. */
  readonly left: number;
  /** How far whatever glows in it has come up, from 0 to 1. */
  readonly warm: number;
}

/** A supply as a hand has it, as large as a real one. */
export interface Handled {
  readonly root: Object3D;
  /** `up` is straight up, in the space that the hands are drawn in. */
  show(used: Used, dt: number, up: Vector3): void;
}

/** Where the hands get it from. */
export interface HandledSupplies {
  /** Never drawn. What they are made of gets ready with it. */
  readonly sample: Object3D;
  /** Null for whatever nobody uses by hand. */
  get(item: ItemId): Handled | null;
}

/** The head of a hand shower, for whoever holds it. Its handle goes up along Y from the hose. */
export interface ShowerHead {
  readonly shape: BufferGeometry;
  /** Where the water comes out, in metres, and which way it goes. */
  readonly nozzle: Vec3;
  readonly jet: Vec3;
}
/** One of them on a wall. */
export interface Shower {
  /** Where the head hangs, and where the hose comes out of the wall. */
  readonly hook: Vec3;
  readonly outlet: Vec3;
  /** Is there any water in it, and is it still there? */
  readonly works: () => boolean;
}

/** Something that takes both hands. It lies across them, with X from the left palm to the right. */
export interface Heavy {
  /** Its origin is the middle of it. */
  readonly root: Object3D;
  /** Metres from there to where either palm lies against it, and how far below the middle that is. */
  readonly half: number;
  readonly low: number;
  /** It is drawn, and can be seen. */
  readonly ready: boolean;
}
/** Where the hands get those from. */
export interface HeavyThings {
  /** Never drawn. What they are made of gets ready with it. */
  readonly sample: Object3D;
  /** Null for whatever one hand is enough for. */
  get(item: ItemId): Heavy | null;
}

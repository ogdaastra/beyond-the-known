import type { BufferGeometry, Matrix4, Vector3 } from 'three';
import type { Vec3 } from './math';

/** Where its two shells hang together, and how far they reach from there, on one of size 1. */
const hinge = { y: 0.2, z: -0.32, reach: 0.64 } as const;
/** How far the upper shell is lifted, in radians, when it is shut, and how much more when it gapes. */
const [SHUT, GAPES] = [0.01, 1.04];
/** Radians that the lid is kept up by a wrist, on a clam of size 1. */
const WRIST = 0.2;
/** Where on the way from the hinge to the lip a blow lands, and how far to the right of the middle. */
const STRUCK = 0.84;
const ASIDE = 0.05;

const angle = (open: number): number => SHUT + GAPES * open;
const dome = (v: number): number => 0.27 * Math.sin(Math.PI * (0.12 + 0.88 * v));

/**
 * The shape of a fingertrap clam, for whatever draws one and for the hand that is stuck in it. Places
 * are on one of size 1, with +Z out of its mouth, and it is open from 0 to 1.
 */
export const CLAM = {
  hinge,
  /** How far its lid is lifted, in radians. */
  angle,
  /** How high the shell bulges on its way from the hinge to the lip. */
  dome,
  /** Half shut on somebody's wrist. The wrist is as thick for a small one. */
  bitten: (size: number): number => (WRIST / size - SHUT) / GAPES,
  /** The middle of its mouth, between the lips. */
  mouth(open: number): Vec3 {
    const lift = angle(open);
    const { y, z, reach } = hinge;
    return [0, y + 0.5 * reach * Math.sin(lift), z + 0.5 * reach * (1 + Math.cos(lift)) - 0.01];
  },
  /** The part of its lid that is struck. */
  lid(open: number): Vec3 {
    const [s, c] = [Math.sin(angle(open)), Math.cos(angle(open))];
    const [far, high] = [STRUCK * hinge.reach, dome(STRUCK)];
    return [ASIDE, hinge.y + high * c + far * s, hinge.z + far * c - high * s];
  },
} as const;

/** What somebody has to get their hand out of one again. */
export type Striker =
  'scanner' | 'pick' | 'cutter' | 'probe' | 'tongs' | 'builder' | 'fists' | 'hauler';

/** One that has shut on nothing once, and knows better the next time. */
export interface WaryClam {
  readonly key: string;
  readonly size: number;
  /** How it stands now, with whatever shakes it. */
  readonly pose: Matrix4;
  /** How far open it is, from 0 to 1. */
  readonly open: number;
  /** What it looks like at this moment. Null before it has been drawn. */
  form(): { readonly geometry: BufferGeometry; readonly matrix: Matrix4 } | null;
  /** Turn its mouth to them, no faster than so many radians. */
  face(x: number, z: number, most: number): void;
  /** Hold its lid there, whatever its own time says. Null lets go of it. */
  gape(open: number | null): void;
  /** Something hits it, that hard from 0 to 1, and chips fly. */
  strike(hard: number, from: Vector3): void;
  /** It has had enough. It slams shut, and keeps shut for so many seconds. */
  shut(seconds: number): void;
}

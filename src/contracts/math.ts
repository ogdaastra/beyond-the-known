/**
 * Plain-data math types used in contracts, events and saves.
 * Contracts never expose mutable THREE.Vector3 instances: systems must be testable
 * without a renderer, and event payloads must be serialisable.
 */

export type Vec3 = readonly [x: number, y: number, z: number];
export type Vec2 = readonly [x: number, y: number];
/** Quaternion as [x, y, z, w]. */
export type Quat = readonly [x: number, y: number, z: number, w: number];

export const VEC3_ZERO: Vec3 = [0, 0, 0];
export const VEC3_UP: Vec3 = [0, 1, 0];

/** World units are metres. +Y is up. The planet surface is treated as locally flat. */
export const METRES_PER_UNIT = 1;

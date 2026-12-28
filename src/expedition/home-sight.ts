import type { Sphere } from 'three';
import { Box3, Matrix4, Vector3, type Camera } from 'three';

/** Part of the picture, from -1 to 1 each way. */
interface Frame {
  readonly left: number;
  readonly low: number;
  readonly right: number;
  readonly high: number;
}

/** The sea and the sky round a home, which every window looks out on. */
export const OUTSIDE = 0;
/** A hole or a pane between two spaces, in the frame of the home. Somebody may see through it. */
export interface Opening {
  readonly between: readonly [number, number];
  readonly box: Box3;
  /** The way from the first of them to the second, if it lies in one plane, through its middle. */
  readonly way?: Vector3;
}
interface Way extends Opening {
  readonly to: number;
  /** 1 if it goes along `way`, and -1 if against it. */
  readonly along: number;
}

/** Metres in front of an eye from which on a point can be put in its picture. */
const CLOSE = 0.02;
/** Looks through a doorway or a pane that one search may take before everything counts as seen. */
const ENOUGH = 1500;

/** Half as thick as a doorway may be. */
const DEEP = 0.3;

const place = new Matrix4();
const middle = new Vector3();
/** What `inPicture` found last. */
const seen = { left: 0, low: 0, right: 0, high: 0 };
const round = new Box3();

/**
 * Which rooms of a home an eye can see. A room is seen through its doorways and its windows, and only
 * the part of the picture that a doorway fills can hold anything of what lies beyond it. It never
 * leaves out anything that could be seen, but may keep what could not.
 */
export class HomeSight {
  /** Through which parts of the picture each space is seen. */
  private readonly frames: Frame[][];
  private readonly ways: Way[][];
  private all = true;

  constructor(spaces: number, openings: readonly Opening[]) {
    this.frames = Array.from({ length: spaces }, () => []);
    this.ways = Array.from({ length: spaces }, () => []);
    for (const opening of openings) {
      const [a, b] = opening.between;
      this.ways[a]?.push({ ...opening, to: b, along: 1 });
      this.ways[b]?.push({ ...opening, to: a, along: -1 });
    }
  }

  /** Looks round from the spaces that the eye may be in. */
  look(camera: Camera, home: Matrix4, from: readonly number[]): void {
    place.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(home);
    eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(back.copy(home).invert());
    const { x, y, z } = eye;
    for (const frames of this.frames) frames.length = 0;
    const waiting: { space: number; frame: Frame }[] = [];
    const add = (space: number, frame: Frame) => {
      const known = this.frames[space];
      // Only if there is more to see through this than was known already.
      if (!known || known.some((one) => holds(one, frame))) return;
      known.push(frame);
      waiting.push({ space, frame });
    };
    for (const space of from) add(space, WHOLE);
    this.all = false;
    let left = ENOUGH;
    for (let next = waiting.shift(); next; next = waiting.shift()) {
      const { space, frame } = next;
      for (const { to, box, way, along } of this.ways[space] ?? []) {
        if (left-- < 0) {
          this.all = true;
          return;
        }
        // Nobody looks into a room through the back of its wall.
        if (way && box.getCenter(middle).sub(eye).dot(way) * along < -DEEP) continue;
        if (!inPicture(box, x, y, z)) continue;
        const through = {
          left: Math.max(seen.left, frame.left),
          right: Math.min(seen.right, frame.right),
          low: Math.max(seen.low, frame.low),
          high: Math.min(seen.high, frame.high),
        };
        if (through.left < through.right && through.low < through.high) add(to, through);
      }
    }
  }

  /** Whether any of a ball that stands in one of the spaces can be seen. */
  sees(space: number, ball: Sphere): boolean {
    if (this.all) return true;
    const frames = this.frames[space];
    if (!frames?.length) return false;
    if (!inPicture(ball.getBoundingBox(round), eye.x, eye.y, eye.z)) return false;
    return frames.some(
      ({ left, right, low, high }) =>
        seen.left < right && seen.right > left && seen.low < high && seen.high > low,
    );
  }
}

const holds = (one: Frame, other: Frame): boolean =>
  one.left <= other.left &&
  one.right >= other.right &&
  one.low <= other.low &&
  one.high >= other.high;
const WHOLE: Frame = { left: -1, low: -1, right: 1, high: 1 };
const back = new Matrix4();
const eye = new Vector3();

/** Puts what `box` fills of the picture into `seen`. False if all of it is behind the eye. */
function inPicture({ min, max }: Box3, x: number, y: number, z: number): boolean {
  Object.assign(seen, WHOLE);
  if (x > min.x && x < max.x && y > min.y && y < max.y && z > min.z && z < max.z) return true;
  const e = place.elements;
  Object.assign(seen, { left: Infinity, right: -Infinity, low: Infinity, high: -Infinity });
  for (let i = 0; i < 8; i++) {
    const [px, py, pz] = [i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z];
    for (let k = 0; k < 4; k++) corners[i * 4 + k] = row(e, k, px, py, pz);
  }
  for (let i = 0; i < 8; i++) {
    const w = corners[i * 4 + 3] ?? 0;
    if (w >= CLOSE) reach(corners[i * 4] ?? 0, corners[i * 4 + 1] ?? 0, w);
    // An edge that goes past the eye counts as far as it is before it.
    for (const bit of [1, 2, 4]) {
      const j = i | bit;
      const other = corners[j * 4 + 3] ?? 0;
      if (j === i || w >= CLOSE === other >= CLOSE) continue;
      const t = (CLOSE - w) / (other - w);
      const at = (k: number) => {
        const from = corners[i * 4 + k] ?? 0;
        return from + ((corners[j * 4 + k] ?? 0) - from) * t;
      };
      reach(at(0), at(1), CLOSE);
    }
  }
  return seen.left < 1 && seen.right > -1 && seen.low < 1 && seen.high > -1;
}

const corners = new Float64Array(32);
const row = (e: readonly number[], k: number, x: number, y: number, z: number) =>
  (e[k] ?? 0) * x + (e[k + 4] ?? 0) * y + (e[k + 8] ?? 0) * z + (e[k + 12] ?? 0);
function reach(x: number, y: number, w: number): void {
  seen.left = Math.min(seen.left, x / w);
  seen.right = Math.max(seen.right, x / w);
  seen.low = Math.min(seen.low, y / w);
  seen.high = Math.max(seen.high, y / w);
}

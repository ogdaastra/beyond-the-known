import { BufferAttribute, type BufferGeometry, Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { canSimplify, simplerShapes, triangles } from '../core/simplify';
import type { Packed } from './packed';
import { depositModel } from './deposit-models';
import { keepsake, keepsakeNames } from './keepsakes';
import { make } from './printed';
import { drawInHand, isSupply } from './printed/in-hand';
import { loose } from './printed/loose';
import { Smith } from './printed/smith';

const { max, min, PI } = Math;

/** Metres that the longest side of anything raw has. */
const RAW = 0.22;
/** Nothing that lies about is longer than this, or whoever carries it could not be seen under it. */
const LONGEST = 0.52;
/** Triangles that one of them may have in the hand, from a few strokes off, and from far off. */
const MOST = [9000, 2600, 420] as const;

/** An item that somebody wants to see lying there. */
export interface Asked {
  readonly id: number;
  readonly item: string;
  /** Only what is left of it is wanted. */
  readonly spent: boolean;
  /** The deposit it comes out of, or the drawing of a keepsake. */
  readonly model: string | null;
}
/** The ground that the hoard lies on, for whoever draws what lies on it. */
export interface GroundAsked {
  readonly ground: Float32Array;
}
export interface GroundReply {
  readonly floor: Packed;
}
/** `find` is painted like whatever is gathered, and everything else like what is made. */
export type Skinned = 'find' | 'made';
export interface LostShape {
  readonly skin: Skinned;
  /** From the finest to the coarsest. */
  readonly levels: readonly BufferGeometry[];
  readonly clear: BufferGeometry | null;
  /** Metres that it is high, and half of its longest side. */
  readonly height: number;
  readonly half: number;
}
export interface LostReply {
  readonly id: number;
  readonly shape:
    | (Pick<LostShape, 'skin' | 'height' | 'half'> & {
        readonly levels: readonly Packed[];
        readonly clear: Packed | null;
      })
    | null;
}

/** What each point is made of goes through the simplifier as if it were two places on a picture. */
function lent(geometry: BufferGeometry, back: boolean): void {
  if (back) {
    const [a, b] = [geometry.getAttribute('uv'), geometry.getAttribute('uv1')];
    const finish = new Float32Array(a.count * 4);
    for (let i = 0; i < a.count; i++)
      finish.set([a.getX(i), a.getY(i), b.getX(i), b.getY(i)], i * 4);
    geometry.setAttribute('finish', new BufferAttribute(finish, 4));
    geometry.deleteAttribute('uv');
    geometry.deleteAttribute('uv1');
    return;
  }
  const finish = geometry.getAttribute('finish');
  const [a, b] = [new Float32Array(finish.count * 2), new Float32Array(finish.count * 2)];
  for (let i = 0; i < finish.count; i++) {
    a.set([finish.getX(i), finish.getY(i)], i * 2);
    b.set([finish.getZ(i), finish.getW(i)], i * 2);
  }
  geometry.setAttribute('uv', new BufferAttribute(a, 2));
  geometry.setAttribute('uv1', new BufferAttribute(b, 2));
  geometry.deleteAttribute('finish');
}

/** The finest copy with no more than so many triangles, or the coarsest that there is. */
function within(geometry: BufferGeometry, most: number): BufferGeometry {
  if (triangles(geometry) <= most) return geometry;
  const made = 'finish' in geometry.attributes;
  const source = geometry.clone();
  source.computeBoundingSphere();
  if (made) lent(source, false);
  if (!canSimplify(source)) return geometry;
  const copies = simplerShapes(source).map((one) => one.geometry);
  const best = copies.find((one) => triangles(one) <= most) ?? copies.at(-1);
  if (!best) return geometry;
  if (made) lent(best, true);
  return best;
}

interface Drawn {
  readonly skin: Skinned;
  readonly solid: BufferGeometry;
  readonly clear: BufferGeometry | null;
  readonly size: number | null;
}

/** What it is made of, before anybody has laid it down anywhere. */
export function draw({ item, spent, model }: Omit<Asked, 'id'>): Drawn | null {
  if (spent && isSupply(item)) {
    const { body } = drawInHand(item);
    return body ? { skin: 'made', size: null, ...body } : null;
  }
  const own = loose[item];
  if (own) {
    const smith = new Smith();
    own[1](smith);
    return { skin: 'made', size: null, ...smith.finish(own[0]) };
  }
  const piece = make(item, false);
  if (piece) return { skin: 'made', size: null, ...piece };
  if (!model) return null;
  const raw = !keepsakeNames.includes(model);
  const solid = raw ? depositModel(model).geometry() : keepsake(model);
  return { skin: 'find', solid, clear: null, size: raw ? RAW : null };
}

/**
 * One of an item as it lies on the ground: on its side if it is tall, with its lowest point at the
 * height of its origin and its middle over it.
 */
export function lostShape(asked: Omit<Asked, 'id'>): LostShape | null {
  const drawn = draw(asked);
  if (!drawn) return null;
  const { skin, solid, clear, size } = drawn;
  const parts = clear ? [solid, clear] : [solid];
  const [low, high] = [new Vector3(1e9, 1e9, 1e9), new Vector3(-1e9, -1e9, -1e9)];
  const measure = () => {
    low.setScalar(1e9);
    high.setScalar(-1e9);
    for (const part of parts) {
      part.computeBoundingBox();
      if (!part.boundingBox) continue;
      low.min(part.boundingBox.min);
      high.max(part.boundingBox.max);
    }
    return high.clone().sub(low);
  };
  let span = measure();
  // Whatever cannot stand by itself has fallen over, onto its broad side if it has one, and with its
  // front up. Nobody would notice that of a heap.
  if (skin === 'made' && span.y > 1.35 * min(span.x, span.z)) {
    const flat = span.z <= span.x;
    const over = new Euler(flat ? -PI / 2 : 0, 0, flat ? 0 : PI / 2);
    for (const part of parts) part.applyMatrix4(new Matrix4().makeRotationFromEuler(over));
    span = measure();
  }
  const longest = max(span.x, span.y, span.z);
  const scale = size === null ? min(1, LONGEST / longest) : size / longest;
  const shift = new Vector3(-(low.x + high.x) / 2, -low.y, -(low.z + high.z) / 2);
  const placed = new Matrix4()
    .compose(new Vector3(), new Quaternion(), new Vector3(scale, scale, scale))
    .multiply(new Matrix4().makeTranslation(shift));
  for (const part of parts) part.applyMatrix4(placed);
  let last = solid;
  return {
    skin,
    levels: MOST.map((most) => (last = within(last, most))),
    clear: clear && within(clear, 1500),
    height: span.y * scale,
    half: (max(span.x, span.z) * scale) / 2,
  };
}

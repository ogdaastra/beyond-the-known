import { Matrix4, Quaternion, Vector3, type BufferGeometry } from 'three';
import { dice, lumps } from '../carve';
import type { Settled } from '../habitats';
import type { Seat, Skin } from './seats';
import { settlers, type Settler } from './settlers';
import { kept, zonesNear, type Zones } from './zones';

/** What the land knows about one kind of plant. The same as `Lodger` in the scenery. */
export interface Lodger {
  readonly stance: 'up' | 'ground' | 'hang' | 'wall' | 'roof' | 'afloat' | undefined;
  readonly girth: readonly [number, number];
  readonly form: BufferGeometry;
  readonly weight: number;
}

/** One kind that has found its way here. */
export interface Guest extends Settler, Pick<Lodger, 'stance' | 'girth' | 'weight'> {
  readonly name: string;
  readonly share: number;
  /** Points all over its shape, and how far those are from its middle, one high. */
  readonly points: readonly Vector3[];
  readonly wide: number;
}

/** One plant on a home, as it is once it is grown, in the frame of the home. */
export interface Sprig {
  readonly kind: string;
  /** Its axes one after the other, each of length 1, and its foot. */
  readonly pose: Matrix4;
  readonly tall: number;
  readonly girth: number;
  /** When it took hold, and how long it grows, as shares of the time that a whole reef takes. */
  readonly born: number;
  readonly life: number;
}

/** Everything there is to know about the place that a plant could take on one piece. */
export interface Site {
  readonly seed: number;
  /** The piece that it holds on to. Null is the ground round it. */
  readonly own: number | null;
  readonly skin: Skin;
  readonly zones: Zones;
  /** Level of the sea, or of the roof over it, in the frame of the home. */
  readonly surface: number;
  /** Tallest that anything gets there. */
  readonly most: number;
  /** Triangles that all of it may have, for every square metre. */
  readonly budget: number;
  /** Stands to try for every square metre. */
  readonly stands: number;
}

const UP = new Vector3(0, 1, 0);
const TESTED = 36;
/** What gets no taller than this grows in the shelter of the others, and in larger numbers. */
const SMALL = 1;

/** The kinds that settled here, and what they look like. Those that the game no longer has are left out. */
export function guestsOf(settled: Settled, look: (name: string) => Lodger | null): Guest[] {
  return Object.entries(settled).flatMap(([name, share]) => {
    const [settler, lodger] = [settlers[name], look(name)];
    if (!settler || !lodger || share <= 0) return [];
    const { form, stance, girth, weight } = lodger;
    const all = form.getAttribute('position');
    const points: Vector3[] = [];
    let wide = 0;
    const step = Math.max(1, Math.floor(all.count / TESTED));
    for (let i = 0; i < all.count; i++) {
      const point = new Vector3().fromBufferAttribute(all, i);
      wide = Math.max(wide, Math.hypot(point.x, point.z));
      if (i % step === 0) points.push(point);
    }
    return [{ ...settler, name, share, stance, girth, weight, points, wide }];
  });
}

/**
 * What of the plants about a home will grow on it. Each home gets its own mixture of what is there:
 * chance decides which larva comes by first.
 */
export function settle(about: ReadonlyMap<string, number>, seed: number): Settled {
  const roll = dice(seed);
  const known = [...about]
    .filter(([name]) => settlers[name])
    .map(([name, count]) => ({ name, count, luck: roll(0.35, 1.7) }));
  const here = known
    .filter(({ count }) => count > 0)
    .map(({ name, count, luck }) => ({ name, share: count ** 0.6 * luck }));
  const most = Math.max(0.01, ...here.map(({ share }) => share));
  // On bare sand a hull is the only thing for a long way that anything can hold on to.
  const strays = known
    .filter(({ count }) => !count)
    .sort((a, b) => b.luck - a.luck)
    .slice(0, Math.max(0, 5 - here.length))
    .map(({ name, luck }) => ({ name, share: most * 0.3 * luck }));
  const all = [...here.sort((a, b) => b.share - a.share).slice(0, 10), ...strays];
  const sum = all.reduce((total, { share }) => total + share, 0) || 1;
  return Object.fromEntries(
    all.map(({ name, share }) => [name, Math.round((1000 * share) / sum) / 1000]),
  );
}

const turn = new Quaternion();
const spun = new Quaternion();
const axis = new Vector3();
const side = new Vector3();
const down = new Vector3();
const point = new Vector3();

/** Which way a plant grows out of the hull there. */
function poseOf({ at, out }: Seat, { stance }: Guest, roll: () => number): Matrix4 {
  const pose = new Matrix4();
  if (stance === 'wall' || stance === 'hang') {
    down.set(0, -1, 0).addScaledVector(out, out.y).normalize();
    side.crossVectors(out, down).normalize();
    return pose.makeBasis(side, out, down).setPosition(at);
  }
  // Up to the light from a roof, and out into the water from a wall before that.
  const top = out.y > 0.7;
  if (stance === 'ground') axis.copy(out);
  else if (top) axis.copy(UP).lerp(out, 0.4);
  else axis.copy(out).addScaledVector(UP, 0.45 + 0.35 * roll());
  const lean = stance === 'ground' ? 0 : top ? 0.3 : 0.2;
  axis.x += lean * (roll() - 0.5);
  axis.z += lean * (roll() - 0.5);
  turn.setFromUnitVectors(UP, axis.normalize());
  turn.multiply(spun.setFromAxisAngle(UP, roll() * Math.PI * 2));
  return pose.makeRotationFromQuaternion(turn).setPosition(at);
}

/**
 * Everything that will ever grow on one piece of a home. The same every time. It stops for breath now
 * and then, because all of it takes longer than there is in one frame.
 */
export function* planOf(
  site: Site,
  guests: readonly Guest[],
): Generator<undefined, readonly Sprig[]> {
  const { seed, own, skin, zones, surface, most, budget, stands } = site;
  const roll = dice(seed);
  const free: Seat[] = [];
  for (const [i, seat] of skin.seats.entries()) {
    if (i % 40 === 39) yield;
    point.copy(seat.at).addScaledVector(seat.out, 0.07);
    if (point.y < surface - 0.3 && !kept(zones, point, own)) free.push(seat);
  }
  const area = free.length * skin.each;
  let left = area * budget;
  // It comes in patches, with bare hull between them.
  const drift = roll(0, 50);
  const chance = free.map(({ at, out }) => {
    const patch = 0.5 + 1.7 * lumps(at.x * 0.55 + drift, at.y * 0.55, at.z * 0.55 - drift);
    return Math.max(0, patch) * (out.y > 0.7 ? 1 : 0.42);
  });
  const sprigs: (Sprig & { readonly at: Vector3; readonly room: number })[] = [];

  const tryAt = (seat: Seat, guest: Guest, share: number, born: number): boolean => {
    const pose = poseOf(seat, guest, roll);
    const { size, girth, points, wide } = guest;
    let tall = Math.min(most, size[0] + (size[1] - size[0]) * share);
    const broad = roll(girth[0], girth[1]);
    const near = zonesNear(zones, seat.at, 1.6 + tall * Math.max(1.1, broad * wide));
    for (let tries = 0; tries < 4 && tall >= size[0] * 0.8; tries++, tall *= 0.74) {
      const thick = tall * broad;
      const room = thick * wide;
      if (sprigs.some((s) => s.at.distanceTo(seat.at) < 0.5 * (s.room + room))) continue;
      const clear = points.every((p) => {
        point.set(p.x * thick, p.y * tall, p.z * thick).applyMatrix4(pose);
        return point.y < surface - 0.2 && !kept(near, point, own);
      });
      if (!clear) continue;
      sprigs.push({
        ...{ kind: guest.name, pose, tall, girth: thick, born, room, at: seat.at },
        // What gets large also takes longer.
        life: 0.12 + 0.28 * Math.min(1, tall / 1.4),
      });
      left -= guest.weight;
      return true;
    }
    return false;
  };

  const pick = (top: boolean, when: number, small: boolean): Guest | null => {
    const fit = guests.filter(
      ({ on, after, size }) =>
        (on === 'both' || (on === 'top') === top) &&
        after <= when + 0.02 &&
        (!small || size[1] <= SMALL),
    );
    // Rich shapes are fewer, or a home would cost as much to draw as the sea bed round it.
    const odds = fit.map(({ share, weight }) => share * Math.min(1, 900 / weight));
    let at = roll() * odds.reduce((sum, n) => sum + n, 0);
    return fit.find((_, i) => (at -= odds[i] ?? 0) <= 0) ?? null;
  };

  const all = chance.reduce((sum, n) => sum + n, 0);
  const count = Math.round(area * stands * roll(0.85, 1.15));
  for (let n = 0; n < count && left > 0 && all > 0; n++) {
    yield;
    let at = roll() * all;
    const i = chance.findIndex((odd) => (at -= odd) <= 0);
    const seat = free[i];
    if (!seat) continue;
    const when = roll();
    const top = seat.out.y > 0.7;
    const guest = pick(top, when, false);
    if (!guest) continue;
    const born = 0.03 + 0.7 * when ** 1.3;
    if (!tryAt(seat, guest, 0.4 + 0.6 * roll(), born)) continue;
    // Its own young around it, and something small that likes the shelter.
    const spread = 0.4 + 0.5 * guest.size[1];
    const beside = free.filter((one) => one.at.distanceTo(seat.at) < spread);
    const young = Math.floor(roll() * (guest.size[1] <= SMALL ? 8 : 5));
    for (let k = 0; k < young && beside.length && left > 0; k++) {
      const next = beside[Math.floor(roll() * beside.length)];
      if (!next) continue;
      const other = roll() < 0.72 ? guest : pick(next.out.y > 0.7, when, true);
      if (other && (other.on === 'both' || (other.on === 'top') === next.out.y > 0.7))
        tryAt(next, other, 0.7 * roll() ** 1.3, Math.min(0.8, born + 0.03 + 0.12 * roll()));
    }
  }
  // The oldest come first, so that a slower machine leaves out the last ones.
  return sprigs.sort((a, b) => a.born - b.born);
}

/** How large each of them is by now, by kind, as rows of 16 numbers in the world. */
export function rowsAt(
  sprigs: readonly Sprig[],
  age: number,
  world: Matrix4,
): Map<string, Float32Array> {
  const rows = new Map<string, number[]>();
  const matrix = new Matrix4();
  const size = new Vector3();
  for (const { kind, pose, tall, girth, born, life } of sprigs) {
    const t = Math.min(1, (age - born) / life);
    if (t <= 0) continue;
    // Quick at first, and slower the larger it is.
    const grown = 1 - (1 - t) ** 2;
    const by = 0.1 + 0.9 * grown;
    size.set(girth * by, tall * by, girth * by);
    matrix.multiplyMatrices(world, pose).scale(size);
    let list = rows.get(kind);
    if (!list) rows.set(kind, (list = []));
    list.push(...matrix.elements);
  }
  return new Map([...rows].map(([kind, list]) => [kind, new Float32Array(list)]));
}

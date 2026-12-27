import { flick, Passers, type WebAudio } from './audio';
import { SYSTEM_ORDER, type GameServices, type GameSystem, type Vec3 } from './contracts';
import type { LivingSea, Shoal } from './wildlife';

const { hypot, max, random } = Math;

/** Seconds between two of them, from the least to the most. */
const [LEAST, MOST] = [28, 80];
/** Metres from which one of a shoal may come over. */
const [FROM, TO] = [1.3, 5];
/** Metres from the middle of the head that it goes past, and metres that it goes on for after that. */
const ASIDE = 0.27;
const ON = 2.6;
/** So close to that place, and it has gone past. */
const PAST = 0.3;
/** Seconds that it has to get there, and that it then swims on before it turns back. */
const TRIES = 2.6;
const SWIMS = 0.7;
/** Somebody who swims faster than this is not brushed by anything, and nothing is so bold in the quiet. */
const SLOW = 1.6;
const UNEASY = 0.3;

interface Going {
  readonly shoal: Shoal;
  readonly which: number;
  readonly side: -1 | 1;
  heading: Vec3;
  /** Seconds that it has been on its way, and since it went past. */
  since: number;
  gone: number;
}

/**
 * Now and then one of a shoal leaves the others and goes right past somebody's ear, close enough to be
 * felt. It is a real one: whoever turns their head in time can see it.
 */
export function brushPast(
  audio: WebAudio,
  { render, clock }: GameServices,
  sea: LivingSea,
  quiet: () => number,
): GameSystem {
  const passers = new Passers();
  audio.attach(passers);
  let restIn = LEAST;
  let going: Going | null = null;
  let told = false;

  const spot = (shoal: Shoal, which: number): Vec3 => {
    const { body } = shoal;
    return [body[which * 6] ?? 0, body[which * 6 + 1] ?? 0, body[which * 6 + 2] ?? 0];
  };
  /** Where the side of their head is, just clear of the ear. */
  const beside = (side: -1 | 1): Vec3 => {
    const { position, matrixWorld } = render.camera;
    const [x, y, z] = matrixWorld.elements;
    const off = side * ASIDE;
    return [position.x + off * x, position.y + off * y - 0.02, position.z + off * z];
  };

  const begin = (): Going | null => {
    const eye = render.camera.position.toArray();
    for (const shoal of sea.schools) {
      if (shoal.fear > 0.3 || shoal.driven || shoal.host || shoal.huddle > 0.2) continue;
      const which = shoal.nearest(eye, TO);
      if (which < 0) continue;
      const at = spot(shoal, which);
      if (hypot(at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]) < FROM) continue;
      // It passes on the side that it comes from, and never through them.
      const [right, left] = [beside(1), beside(-1)];
      const far = ([x, y, z]: Vec3) => hypot(at[0] - x, at[1] - y, at[2] - z);
      const side = far(right) < far(left) ? 1 : -1;
      return { shoal, which, side, heading: [0, 0, 0], since: 0, gone: 0 };
    }
    return null;
  };

  return {
    id: 'brush-past',
    order: SYSTEM_ORDER.audio + 6,
    update(dt) {
      if (clock.paused) return;
      const { visitor } = sea.sea;
      const open = visitor.near && visitor.under && !visitor.craft;
      if (!going) {
        restIn -= dt;
        if (restIn > 0) return;
        restIn = 1;
        if (!open || visitor.speed > SLOW || quiet() > UNEASY) return;
        going = begin();
        if (!going) return;
        const { shoal, which } = going;
        passers.past(flick, () => spot(shoal, which), 0.8 + 0.4 * random());
      }
      const { shoal, which, side } = going;
      const at = spot(shoal, which);
      const to = beside(side);
      const [dx, dy, dz] = [to[0] - at[0], to[1] - at[1], to[2] - at[2]];
      const far = hypot(dx, dy, dz);
      going.since += dt;
      if (going.gone) going.gone += dt;
      else {
        going.heading = [dx / max(far, 0.01), dy / max(far, 0.01), dz / max(far, 0.01)];
        if (far < PAST) {
          going.gone = dt;
          if (!told) {
            told = true;
            audio.remark('A fish brushes past your ear.');
          }
        }
      }
      if (going.gone > SWIMS || going.since > TRIES + SWIMS || !open || shoal.misses(which)) {
        going = null;
        restIn = LEAST + random() * (MOST - LEAST);
        return;
      }
      const [hx, hy, hz] = going.heading;
      const from = going.gone ? at : to;
      shoal.stray = { which, to: [from[0] + ON * hx, from[1] + ON * hy, from[2] + ON * hz] };
    },
  };
}

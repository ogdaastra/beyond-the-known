import {
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type Shaker,
  type Vec3,
} from './contracts';
import type { HandVoice, Thud } from './audio/hand-voice';
import type { Palm } from './player/feeler';
import { BEAT } from './world/city/pools';

const { floor, hypot, max, min } = Math;

/** What a palm lies on: rock, a room of theirs, or something that nothing goes through. */
export type Under = 'rock' | 'room' | 'none';

export interface Reach {
  /** Both hands, as they feel for what is beside them. */
  palms(): readonly Pick<
    Palm,
    'side' | 'kind' | 'held' | 'landed' | 'down' | 'at' | 'normal' | 'time'
  >[];
  under(palm: Pick<Palm, 'at' | 'normal'>): Under;
  /** Where the strongest beat comes from. */
  beat(eye: Vec3): Vec3 | null;
  shakers(): Iterable<Shaker>;
  /** How hard whatever runs behind that wall is working, from 0 to 1. */
  hum(at: Vec3): number;
  /** Leave the hands that lie still where they are for so many seconds more. */
  stay(seconds: number): void;
  /** Whoever holds a controller has it in their hand as well. */
  shakes(what: Thud, loud: number): void;
  /** Say in words what can only be heard. */
  remark(text: string): void;
}

/** How much of it goes through a hand that is laid down, that holds them off, and that slides along. */
const HOLD: Readonly<Record<Palm['kind'], number>> = { lies: 1, stops: 0.6, trails: 0.3 };
/** Seconds by which the beat is in the rock before it is in the water. */
export const EARLY = 0.3;
/** How loud the beat is anywhere and at its source, and metres in which the difference goes. */
const EVERYWHERE = 0.45;
const THERE = 0.8;
const SOURCE = 260;
/** What the floor and the walls of a room let through of anything that comes from the ground. */
const FOOTED = 0.55;
/** Seconds between two feet of something that is too far off for anybody to count them, at the least. */
const [STEP, UNEVEN] = [0.45, 0.42];
/** Seconds between two looks round for what is heavy. */
const LOOKS = 0.2;
/** A hand waits this much longer than the next beat, and no longer than this for something heavy. */
const LINGERS = 3;
const PATIENCE = 40;
/** How loud something heavy has to be for somebody to keep listening to it, and to put it into words. */
const PLAIN = 0.12;
/** Seconds before the same thing is said again. */
const AGAIN = 240;

const words = {
  beat: 'A beat comes up through your palm.',
  step: 'Your palm picks up heavy steps.',
  drag: 'Something big is moving. The rock shakes with it.',
  wall: 'The wall hums under your palm.',
} as const;

/**
 * How much of something heavy is left after so many metres of rock. That is a good part of it nearly
 * all the way, which is what makes it worth a hand: far off, it is already there.
 */
export function left(metres: number, carries: number): number {
  const rest = max(0, 1 - metres / carries);
  return min(1, 6 * rest) * (0.3 + 0.7 * rest);
}

/** What a wall that has power hums with by itself, and metres in which a machine is half as plain in it. */
const LIVE = 0.3;
const RUNS = 4;
/** How much a wall hums of the machines behind it, from 0 to 1. */
export function palmHum(
  at: Vec3,
  machines: Iterable<{ readonly position: Vec3; readonly level: number }>,
): number {
  let all = 0;
  for (const {
    position: [x, y, z],
    level,
  } of machines)
    all += level / (1 + (hypot(x - at[0], y - at[1], z - at[2]) / RUNS) ** 2);
  return min(1, LIVE + 0.5 * all);
}

/**
 * Rock carries what water loses. Whoever lays a palm on it hears the beat a moment before it is in the
 * water, and what is heavy long before it is near. The wall of a room lets them hear what runs in it.
 */
export function handHearing(
  voice: Pick<HandVoice, 'expect' | 'set' | 'thud'>,
  { render, clock }: Pick<GameServices, 'render' | 'clock'>,
  reach: Reach,
): GameSystem {
  const said = new Map<keyof typeof words, number>();
  let beat: number | null = null;
  let out = false;
  let down = false;
  let rests = false;
  let under: Under = 'none';
  let hum = 0;
  let drag = 0;
  let lookIn = 0;
  let next = 0;
  let waited = 0;

  const say = (what: keyof typeof words) => {
    const last = said.get(what);
    // Time that was slept through, or taken back, starts it anew.
    if (last !== undefined && clock.elapsed >= last && clock.elapsed - last < AGAIN) return;
    said.set(what, clock.elapsed);
    reach.remark(words[what]);
  };
  const thud = (what: Thud, loud: number) => {
    if (loud <= 0) return;
    voice.thud(what, loud);
    reach.shakes(what, loud);
    if (loud >= PLAIN) say(what);
  };

  return {
    id: 'hand-hearing',
    // After the animals and the hands of this frame.
    order: SYSTEM_ORDER.audio + 7,
    update(dt) {
      const none = { contact: 0, side: 1, rock: 0, wall: 0, drag: 0 } as const;
      if (clock.paused) {
        voice.set(none);
        return;
      }
      const count = floor((clock.elapsed + EARLY) / BEAT);
      // Only a beat that somebody was there for. After a sleep or a load there is none to make up for.
      const strikes = beat !== null && count === beat + 1;
      beat = count;

      let best: ReturnType<Reach['palms']>[number] | null = null;
      let contact = 0;
      let going = false;
      for (const palm of reach.palms()) {
        going ||= palm.held;
        const now = palm.landed ? HOLD[palm.kind] * palm.down.value : 0;
        if (now <= contact) continue;
        contact = now;
        best = palm;
      }
      if (going && !out) voice.expect();
      out = going;
      if (!best) {
        down = rests = false;
        drag = 0;
        voice.set(none);
        return;
      }
      const eye = render.camera.position.toArray();
      lookIn -= dt;
      const looks = !down || lookIn <= 0;
      if (!down) waited = next = 0;
      down = true;
      // Nobody takes their hand away just before the beat. One that was put out to stop them may stay too.
      const still = best.kind === 'lies';
      if (still && !rests) reach.stay(BEAT - (clock.elapsed % BEAT) + LINGERS);
      rests = still;
      if (looks) {
        lookIn = LOOKS;
        under = reach.under(best);
        hum = under === 'room' ? reach.hum(best.at.toArray()) : 0;
        drag = 0;
      }
      const through = under === 'rock' ? 1 : under === 'room' ? FOOTED : 0;
      if (through) {
        if (strikes) {
          const from = reach.beat(eye);
          const near = from
            ? max(0, 1 - hypot(from[0] - eye[0], from[1] - eye[1], from[2] - eye[2]) / SOURCE)
            : 0;
          thud('beat', through * (EVERYWHERE + (THERE - EVERYWHERE) * near));
        }
        next -= dt;
        let steps = 0;
        for (const { at, far, carries, moves, feet } of reach.shakers()) {
          const loud = through * left(far, carries);
          if (loud <= 0) continue;
          if (feet === undefined) {
            if (looks) drag = max(drag, loud * min(1, moves));
            continue;
          }
          steps = max(steps, moves > 0 ? loud : 0);
          for (const foot of feet ?? [])
            thud(
              'step',
              through * left(hypot(foot[0] - eye[0], foot[1] - eye[1], foot[2] - eye[2]), carries),
            );
          // Too far off to see any foot come down, but they do.
          if (feet || moves <= 0 || next > 0 || at[0] === Infinity) continue;
          next = STEP + UNEVEN * Math.random();
          thud('step', loud * (0.8 + 0.2 * Math.random()));
        }
        if (looks && drag >= PLAIN) say('drag');
        // Whoever hears something like that listens on.
        if (looks && max(steps, drag) >= PLAIN && still && waited < PATIENCE) reach.stay(LINGERS);
      }
      waited += dt;
      if (looks && hum > 0.2) say('wall');
      voice.set({
        ...{ contact, side: best.side, drag },
        rock: under === 'rock' ? 1 : 0,
        wall: hum,
      });
    },
  };
}

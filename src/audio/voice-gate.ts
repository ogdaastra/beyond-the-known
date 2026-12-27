import type { Heard } from './mic-ear';

const { exp, max, min } = Math;

/** What the microphone has now: in decibels, over the room from 0 to 1, and as what it is known. */
export interface Sounding {
  readonly decibels: number;
  readonly level: number;
  readonly heard: Heard | null;
  /** Seconds since a key or a button went down or up. */
  readonly key: number;
}

/** How far over the room something has to be, and seconds that the way stays open after it. */
const OVER = 0.1;
const STAYS = 0.3;
/** Seconds round a key in which only a voice or a whistle counts. */
const KEYS = 0.3;
/** How loud somebody is taken to talk at first, and how loud a voice is made, in decibels. */
const AT_FIRST = -34;
const TARGET = -26;
const [LEAST, MOST] = [-12, 26];
/** Seconds of talking to find out how loud somebody talks, at first and later. A shout stays one. */
const [FIRST, LEARNS] = [0.15, 3];
/**
 * A voice drops by so many decibels again and again. What does not, for so many seconds, is the sound
 * going round and round from the headphones to the microphone, and the louder it is the less it needs.
 */
const DROPS = 6;
const HOWLS = { any: 8, loud: 1.5, over: 10 } as const;
/** Decibels by which the last peak is forgotten in a second, and seconds of quiet after a howl. */
const FORGETS = 3;
const QUIET = 1;

/** Decides when somebody's own voice goes out into the world of the game, and how loud. */
export class VoiceGate {
  open = false;
  private usual = AT_FIRST;
  private talked = 0;
  private left = 0;
  private peak = -Infinity;
  private steady = 0;
  /** Seconds of quiet that are still owed after a howl. */
  private owed = 0;

  /** Decibels that make a quiet microphone as loud as any other. */
  get gain(): number {
    return min(MOST, max(LEAST, TARGET - this.usual));
  }

  hear({ decibels, level, heard, key }: Sounding, dt: number): void {
    const there = level > OVER && (key > KEYS || heard === 'voice' || heard === 'whistle');
    if (heard === 'voice') {
      this.talked += dt;
      const over = min(LEARNS, FIRST + this.talked / 2);
      this.usual += (decibels - this.usual) * (1 - exp(-dt / over));
    }
    this.left = there ? STAYS : max(0, this.left - dt);

    this.peak = max(decibels, this.peak - FORGETS * dt);
    this.steady = there && decibels > this.peak - DROPS ? this.steady + dt : 0;
    const loud = decibels > this.usual + HOWLS.over;
    if (this.steady > (loud ? HOWLS.loud : HOWLS.any)) this.owed = QUIET;
    if (this.owed && !there) this.owed = max(0, this.owed - dt);
    this.open = this.left > 0 && !this.owed;
  }

  shut(): void {
    this.open = false;
    this.left = this.steady = 0;
    this.peak = -Infinity;
  }
}

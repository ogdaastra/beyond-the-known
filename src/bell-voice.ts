import { BellVoice, type InBell, type WebAudio } from './audio';
import { SYSTEM_ORDER, type GameServices, type GameSystem, type Vec3 } from './contracts';
import type { DivingBell } from './expedition/bell/diving-bell';
import type { Mood } from './expedition/bell/brooder';

const { abs, max, min, sin } = Math;

/** How much of her arms goes over the rock in each of her moods, from 0 to 1. */
const MOVES: Readonly<Record<Mood, number>> = {
  ...{ away: 0, coming: 0.9, feeling: 0.22, between: 1 },
  ...{ leaving: 0.9, taking: 0.85, keeping: 0.1 },
};
const nowhere: Vec3 = [0, -1, 0];
const silent: InBell = {
  ...{ inside: false, deep: 0, winch: 0, rises: 0 },
  ...{ pull: 0, drags: 0, from: nowhere },
};

/** What goes on in the glass ball for as long as somebody sits in it. Only main uses it. */
export function bellVoice(
  audio: WebAudio,
  clock: GameServices['clock'],
  /** It is built after the ears are. */
  bell: () => DivingBell | undefined,
): GameSystem {
  const voice = new BellVoice((): InBell => {
    const here = bell()?.heard;
    if (!here?.inside || clock.paused) return silent;
    const { brooder, draught, from, out, pull, speed } = here;
    const deep = min(1, max(0, out - 3) / 120);
    // She pulls herself along, one arm after another.
    const hauls = 0.6 + 0.4 * sin(clock.elapsed * 1.15) * sin(clock.elapsed * 0.43);
    const near = brooder.about ? 1 / (1 + max(0, brooder.far) / 7) : 0;
    return {
      ...{ inside: true, deep, from },
      winch: min(1, abs(speed) / 4),
      rises: min(1, draught / 4.5),
      pull: min(1, pull / 8),
      drags: MOVES[brooder.mood] * near * hauls,
    };
  });
  audio.attach(voice);
  let wait = 0;
  return {
    id: 'bell-voice',
    order: SYSTEM_ORDER.audio + 5,
    update(dt) {
      wait -= dt;
      if (wait > 0) return;
      wait = 0.1;
      voice.update();
    },
  };
}
